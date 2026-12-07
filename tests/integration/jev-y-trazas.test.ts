// 009 · integración: decision_log real (Postgres step_e_test, rol step_app) y trazas reales en un MLflow propio levantado en un puerto libre.
// Humo opcional al final: DeepSeek y Jev de verdad (se salta sin DEEPSEEK_API_KEY y JEV_API_KEY; nunca imprimo las claves).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import pg from 'pg';
import { migrar } from '../../db/migrate';
import { conContexto } from '@/modules/db';
import { crearClienteLms } from '@/modules/lms';
import { SolicitudesEnMemoria, ejecutarAgente, modelosDesdeEntorno, type ContextoAgente, type EventoDecision } from '@/modules/agent';
import { clienteJevDesdeEntorno, crearEnrutador, type ClienteJev } from '@/modules/intent-router';
import { crearTrazador, registroDecisionesPg, type TrazadorOtel } from '@/modules/trace';
import { CTX_DOS_HIJOS, POLITICA_ASISTENCIA, lmsDoble, llamada, modeloConGuion, recuperadorFijo, texto } from '../unit/dobles';

const BASE_E = 'step_e_test';
const RAIZ = resolve(import.meta.dirname, '../..');
const VENV = process.env.MLFLOW_VENV ?? join(homedir(), 'lab/mlflow-smoke/.venv');
const hayMlflow = existsSync(join(VENV, 'bin/mlflow'));
const puerto = () => new Promise<number>((ok, mal) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); }); s.on('error', mal); });
const dbConf = (user: string, max = 4): pg.PoolConfig => ({ host: '127.0.0.1', port: Number(process.env.STEP_DB_PORT ?? 5433), database: BASE_E, user, max });

type TrazaMlflow = { trace_id: string; tags: Record<string, string>; trace_metadata: Record<string, string> };
type SpanMlflow = { name: string; parent_span_id: string | null; attributes: Record<string, string> };

let pool: pg.Pool;
let auditoria: pg.Pool;
let tmp: string;
let mlflow: { url: string; experimento: string; env: NodeJS.ProcessEnv } | undefined;

const mlflowSh = (accion: 'up' | 'down', entorno: NodeJS.ProcessEnv) => execFileSync(join(RAIZ, 'scripts/mlflow.sh'), [accion], { env: entorno, encoding: 'utf8', timeout: 150000 });

async function trazasPorEtiqueta(traceId: string): Promise<TrazaMlflow[]> {
  // La ingesta de MLflow es asíncrona: reintento unos segundos.
  for (let i = 0; i < 30; i++) {
    const r = await fetch(`${mlflow!.url}/api/3.0/mlflow/traces/search`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locations: [{ type: 'MLFLOW_EXPERIMENT', mlflow_experiment: { experiment_id: mlflow!.experimento } }], filter: `tag.trace_id = '${traceId}'`, max_results: 5 }),
    });
    const j = (await r.json()) as { traces?: TrazaMlflow[] };
    if (j.traces?.length) return j.traces;
    await new Promise((x) => setTimeout(x, 500));
  }
  return [];
}
async function spansDe(mlflowTraceId: string): Promise<SpanMlflow[]> {
  const r = await fetch(`${mlflow!.url}/ajax-api/2.0/mlflow/get-trace-artifact?request_id=${mlflowTraceId}`);
  return ((await r.json()) as { spans: SpanMlflow[] }).spans;
}
const filas = async (traceId: string) => (await auditoria.query('select * from decision_log where trace_id = $1 order by id', [traceId])).rows;

const adminUno = async () => {
  const a = new pg.Client({ host: '127.0.0.1', port: Number(process.env.STEP_DB_PORT ?? 5433), user: 'postgres', database: 'postgres' });
  await a.connect();
  return a;
};

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'step-e-'));
  // Mi base propia: el clúster de 5433 lo comparten otros procesos y no lo reinicio.
  const a = await adminUno();
  try { await a.query(`drop database if exists ${BASE_E} with (force)`); } finally { await a.end(); }
  await migrar(BASE_E);
  pool = new pg.Pool(dbConf('step_app'));
  auditoria = new pg.Pool(dbConf('step_audit', 2)); // D38: la lectura del registro es de step_audit
  if (hayMlflow) {
    const entorno = { ...process.env, MLFLOW_DIR: join(tmp, 'mlflow'), MLFLOW_PORT: String(await puerto()), MLFLOW_VENV: VENV };
    const salida = mlflowSh('up', entorno);
    mlflow = { url: `http://127.0.0.1:${entorno.MLFLOW_PORT}`, experimento: /MLFLOW_EXPERIMENT_ID=(\d+)/.exec(salida)![1]!, env: entorno };
  }
}, 180000);

afterAll(async () => {
  await pool?.end();
  await auditoria?.end();
  if (mlflow) mlflowSh('down', mlflow.env);
  const a = await adminUno();
  try { await a.query(`drop database if exists ${BASE_E} with (force)`); } finally { await a.end(); }
  if (tmp) rmSync(tmp, { recursive: true, force: true });
}, 60000);

const evento = (extra: Partial<EventoDecision> = {}): EventoDecision => ({
  traceId: crypto.randomUUID(), instante: new Date().toISOString(), tipo: 'ruteo', apoderadoId: CTX_DOS_HIJOS.apoderadoId, sesionTipo: 'prueba',
  detalle: { modo: 'jev', intencion: 'notas' }, modo: 'jev', entradaHash: 'a'.repeat(64), ...extra,
});

describe('R4 registro real sobre decision_log', () => {
  it('inserta con el trace_id y el contexto de la sesión (sesion_tipo sale de app.sesion_tipo)', async () => {
    const registro = registroDecisionesPg(pool, { sal: 'sal' });
    const e = evento({ tipo: 'modelo', modo: 'modelo', modeloVersion: 'deepseek.chat/deepseek-flash', promptsVersion: '2026-11-27.1', latenciaMs: 812.4, costoUsd: 0.000123, detalle: { paso: 1 } });
    await registro.registrar(e);
    const [f] = await filas(e.traceId);
    expect(f).toMatchObject({
      trace_id: e.traceId, actor: 'agente', sesion_tipo: 'prueba', capa: 'modelo', tipo: 'modelo', modo: 'modelo',
      modelo_version: 'deepseek.chat/deepseek-flash', prompts_version: '2026-11-27.1', latencia_ms: 812,
    });
    expect(f.entrada_hash).toBe('a'.repeat(64));
    expect(Number(f.costo_usd)).toBeCloseTo(0.000123, 6);
    expect(f.decision).toEqual({ evento: 'modelo', paso: 1 });
    expect(f.evidencia).toEqual({ apoderadoId: CTX_DOS_HIJOS.apoderadoId });
  });

  it('step_app inserta pero no puede leer, actualizar, borrar ni truncar el registro', async () => {
    const registro = registroDecisionesPg(pool, { sal: 'sal' });
    await registro.registrar(evento());
    await expect(pool.query('select * from decision_log')).rejects.toThrow(/permission denied/);
    await expect(pool.query("update decision_log set actor = 'x'")).rejects.toThrow(/permission denied/);
    await expect(pool.query('delete from decision_log')).rejects.toThrow(/permission denied/);
    await expect(pool.query('truncate decision_log')).rejects.toThrow(/permission denied/);
  });

  it('una sesión de prueba no puede escribir sesion_tipo google: el trigger lo compara con el contexto (005, H6)', async () => {
    const mal = conContexto(pool, { rol: 'apoderado', apoderadoId: CTX_DOS_HIJOS.apoderadoId, sesionTipo: 'prueba' }, (c) => c.query(
      `insert into decision_log(trace_id,actor,sesion_tipo,capa,tipo,entrada_hash,decision,modo) values ($1,'x','google','jev','ruteo','h','{}','jev')`, [crypto.randomUUID()]));
    await expect(mal).rejects.toThrow(/no coincide/);
  });

  it('un trace_id inválido no se inserta (falla antes de tocar la base)', async () => {
    await expect(registroDecisionesPg(pool).registrar(evento({ traceId: 'x' }))).rejects.toThrow();
  });

  it('019: el evento cola (espera y reintento por 429) entra con los tipos que el CHECK de 003 admite', async () => {
    const registro = registroDecisionesPg(pool, { sal: 'sal' });
    const traceId = crypto.randomUUID();
    await registro.registrar(evento({ traceId, tipo: 'cola', modo: undefined, latenciaMs: 2500, detalle: { proveedor: 'deepseek', motivo: 'espera_cola', esperaMs: 2500, reintento: false } }));
    await registro.registrar(evento({ traceId, tipo: 'cola', modo: undefined, latenciaMs: 30, detalle: { proveedor: 'jev', motivo: 'reintento_429', esperaMs: 30, reintento: true, status: 429 } }));
    const [a, b] = await filas(traceId);
    expect(a).toMatchObject({ tipo: 'modelo', capa: 'modelo', actor: 'agente', latencia_ms: 2500, decision: { evento: 'cola', proveedor: 'deepseek', motivo: 'espera_cola' } });
    expect(b).toMatchObject({ tipo: 'ruteo', capa: 'jev', actor: 'jev', decision: { evento: 'cola', proveedor: 'jev', status: 429 } });
  });
});

describe.skipIf(!hayMlflow)('R5 conversación completa: N filas y una traza con el mismo trace_id', () => {
  it('modelo simulado + Jev simulado: filas en decision_log y traza en MLflow con la etiqueta trace_id, sin correos ni nombres', async () => {
    const traceId = crypto.randomUUID();
    const ctx: ContextoAgente = { ...CTX_DOS_HIJOS, traceId };
    const d = lmsDoble();
    const jev: ClienteJev = { async clasificar() { return { categoria: 'asistencia', probabilidad: 0.93, probabilidades: { asistencia: 0.93 }, modelo: 'jev-sim' }; } };
    const trazador: TrazadorOtel = crearTrazador({ url: `${mlflow!.url}/v1/traces`, experimentId: mlflow!.experimento, sal: 'sal' });
    const modelo = modeloConGuion(llamada('consultar_asistencia', { hijo: 'ambos' }), texto('Ana Lucía Quispe Rojas tiene 90,0 % y Luis Alberto Quispe Rojas 85,0 %.'));
    const r = await ejecutarAgente({
      ...d, ctx, registro: registroDecisionesPg(pool, { sal: 'sal' }), solicitudes: new SolicitudesEnMemoria(), recuperador: recuperadorFijo([POLITICA_ASISTENCIA]),
      pregunta: `Soy ${ctx.emailApoderado}: ¿cómo va la asistencia de mis hijos?`, modelos: { principal: modelo },
      enrutador: crearEnrutador({ jev }), trazador, conversacionId: 'conv-integracion', salHash: 'sal',
    });
    await trazador.apagar();
    expect(r.ruta).toMatchObject({ modo: 'jev', intencion: 'asistencia' });

    // decision_log: ruteo + 2 llamadas al modelo + 1 herramienta, todas con el mismo trace_id y modo jev.
    const f = await filas(traceId);
    expect(f.map((x) => x.tipo).sort()).toEqual(['herramienta', 'modelo', 'modelo', 'ruteo']);
    expect(f.every((x) => x.trace_id === traceId && x.sesion_tipo === 'prueba' && x.modo === 'jev' && /^[0-9a-f]{64}$/.test(x.entrada_hash))).toBe(true);
    expect(JSON.stringify(f)).not.toContain(ctx.emailApoderado);
    expect(f.find((x) => x.tipo === 'ruteo')!.decision).toMatchObject({ evento: 'ruteo', modo: 'jev', intencion: 'asistencia', probabilidad: 0.93 });

    // MLflow: la traza existe por etiqueta y por id (tr-<uuid sin guiones>), con usuario seudónimo y sesión.
    const trazas = await trazasPorEtiqueta(traceId);
    expect(trazas).toHaveLength(1);
    expect(trazas[0]!.trace_id).toBe(`tr-${traceId.replaceAll('-', '')}`);
    expect(trazas[0]!.tags.trace_id).toBe(traceId);
    expect(trazas[0]!.trace_metadata['mlflow.trace.session']).toBe('conv-integracion');
    expect(trazas[0]!.trace_metadata['mlflow.trace.user']).toMatch(/^u_[0-9a-f]{16}$/);
    const spans = await spansDe(trazas[0]!.trace_id);
    expect(spans.map((s) => s.name).sort()).toEqual(['agent.turn', 'llm.1', 'llm.2', 'router.intent', 'tool.consultar_asistencia']);
    const todo = JSON.stringify(spans);
    expect(todo).not.toContain(ctx.emailApoderado);
    expect(todo).not.toContain('Ana Lucía Quispe Rojas');
    expect(todo).not.toContain('Luis Alberto Quispe Rojas');
  }, 60000);

  it('con MLflow caído el padre recibe su respuesta y las filas de decision_log igual se escriben (R6)', async () => {
    const traceId = crypto.randomUUID();
    const d = lmsDoble();
    const trazador = crearTrazador({ url: 'http://127.0.0.1:1/v1/traces', experimentId: '0' }); // puerto cerrado
    const r = await ejecutarAgente({
      ...d, ctx: { ...CTX_DOS_HIJOS, traceId }, registro: registroDecisionesPg(pool, { sal: 'sal' }), solicitudes: new SolicitudesEnMemoria(), recuperador: recuperadorFijo([]),
      pregunta: 'hola', modelos: { principal: modeloConGuion(texto('Hola, ¿en qué te ayudo?')) }, trazador,
    });
    await trazador.apagar();
    expect(r.texto).toContain('Hola');
    expect((await filas(traceId)).map((x) => x.tipo)).toEqual(['modelo']);
  }, 60000);
});

describe.skipIf(!hayMlflow || !process.env.DEEPSEEK_API_KEY || !process.env.JEV_API_KEY)('humo real: DeepSeek + Jev + MLflow + decision_log', () => {
  it('una pregunta de punta a punta; el trace_id aparece en MLflow y en decision_log', async () => {
    const lms = crearClienteLms({ baseUrl: inject('lmsBaseUrl'), serviceKey: inject('lmsServiceKey') });
    const hijos = await lms.hijosDeApoderado('gua-01');
    const traceId = crypto.randomUUID();
    const ctx: ContextoAgente = {
      apoderadoId: 'aaaaaaaa-0000-4000-8000-00000000000a', lmsApoderadoId: 'gua-01', emailApoderado: 'padre01@step.test',
      hijos: hijos.map((h) => ({ alumnoId: h.id, nombre: `${h.givenName} ${h.familyName1}`, alias: [h.givenName.split(' ')[0]!] })),
      sesionTipo: 'prueba', traceId,
    };
    const { principal } = modelosDesdeEntorno({ DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY });
    const trazador = crearTrazador({ url: `${mlflow!.url}/v1/traces`, experimentId: mlflow!.experimento });
    const t0 = Date.now();
    const r = await ejecutarAgente({
      ctx, pregunta: '¿cómo va la asistencia de mis hijos?', modelos: { principal }, lms, registro: registroDecisionesPg(pool),
      recuperador: { buscar: async () => [] }, solicitudes: new SolicitudesEnMemoria(), enrutador: crearEnrutador({ jev: clienteJevDesdeEntorno() }), trazador,
      conversacionId: `conv-real-${traceId.slice(0, 8)}`,
    });
    await trazador.apagar();
    const ms = Date.now() - t0;
    const f = await filas(traceId);
    const trazas = await trazasPorEtiqueta(traceId);
    console.log(JSON.stringify({
      traceId, mlflowTraceId: trazas[0]?.trace_id, ms, ruta: r.ruta, proveedores: r.proveedores, herramientas: r.herramientas.map((h) => h.nombre), noRespaldadas: r.cifras.noRespaldadas,
      filas: f.map((x) => ({ id: x.id, tipo: x.tipo, capa: x.capa, actor: x.actor, modo: x.modo, herramienta: x.herramienta, modelo: x.modelo_version, latencia_ms: x.latencia_ms, costo_usd: x.costo_usd })),
      spans: trazas[0] ? (await spansDe(trazas[0].trace_id)).map((s) => s.name) : [],
    }, null, 2));
    expect(r.herramientas.some((h) => h.nombre === 'consultar_asistencia' && !h.error)).toBe(true);
    expect(f.length).toBeGreaterThanOrEqual(3);
    expect(trazas).toHaveLength(1);
    expect(trazas[0]!.trace_id).toBe(`tr-${traceId.replaceAll('-', '')}`);
  }, 180000);
});
