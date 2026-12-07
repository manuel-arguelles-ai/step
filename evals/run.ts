// 013 · Corredor de la evaluación del producto (D30). Ejecuta el agente REAL sobre el conjunto de casos, puntúa con scorers deterministas y deja:
//   - evals/runs/evaluacion-<fecha>.json (resultado por caso + agregados) y
//   - una corrida en MLflow (parámetros, métricas por scorer, artefacto) si hay MLFLOW_TRACKING_URI (lo registra registrar_mlflow.py).
// Uso:  npx tsx evals/run.ts                      corrida real (DeepSeek + Groq de respaldo + Jev); las claves se leen en memoria y nunca se imprimen
//       npx tsx evals/run.ts --simulado           modelo y enrutador simulados: prueba la tubería sin costo (no sirve como resultado)
//       npx tsx evals/run.ts --solo-validar       resuelve todas las referencias contra el LMS y termina
//       --casos a01,t02   subconjunto · --concurrencia 3 · --sin-mlflow
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { MockLanguageModelV4 } from 'ai/test';
import {
  RegistroEnMemoria, renderizarPromptSistema, SolicitudesEnMemoria, ejecutarAgente, embebedorOllama, modelosDesdeEntorno, recuperadorPostgres, MODELO_DEEPSEEK, MODELO_GROQ,
  type ContextoAgente, type ResultadoAgente,
} from '../src/modules/agent';
import { UMBRAL_POR_DEFECTO, clienteJevDesdeEntorno, crearEnrutador } from '../src/modules/intent-router';
import { trazadorDesdeEntorno } from '../src/modules/trace';
import { configReranking, rerankerDesdeConfig } from '../src/modules/rag';
import { levantarEntorno, RAIZ } from './lib/entorno';
import { mundoDesdeLms, resolverCaso } from './lib/esperados';
import { puntuar, puntuarError } from './lib/puntuadores';
import { SCORERS, type CasoCrudo, type CasoEvaluable, type NombreScorer, type Puntajes, type SalidaAgente } from './lib/tipos';

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(`--${n}`);
const valor = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const SIMULADO = flag('simulado');
const log = (m: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);

/** Clave desde el entorno o desde el archivo de claves, solo en memoria. Nunca se imprime ni se escribe. */
function clave(env: string, archivo: string): string | undefined {
  if (process.env[env]) return process.env[env];
  try { return readFileSync(join(homedir(), '.ssh', archivo), 'utf8').trim() || undefined; } catch { return undefined; }
}
function claveJev(): string | undefined {
  if (process.env.JEV_API_KEY) return process.env.JEV_API_KEY;
  try {
    const t = readFileSync(join(homedir(), '.ssh/credenciales.md'), 'utf8');
    const seccion = t.split(/^## /m).find((s) => s.startsWith('Jev'));
    return /API key:\s*`([^`]+)`/.exec(seccion ?? '')?.[1];
  } catch { return undefined; }
}

const sha = (b: string | Buffer) => createHash('sha256').update(b).digest('hex');
function hashDeDirectorios(dirs: string[]): string {
  const h = createHash('sha256');
  const rec = (d: string) => { for (const f of readdirSync(d).sort()) { const p = join(d, f); statSync(p).isDirectory() ? rec(p) : (h.update(p.replace(RAIZ, '')), h.update(readFileSync(p))); } };
  dirs.forEach(rec);
  return h.digest('hex').slice(0, 12);
}
const pct = (xs: number[], p: number) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]!; };
const recortar = (v: unknown, n = 700) => { const t = JSON.stringify(v) ?? ''; return t.length > n ? `${t.slice(0, n)}…(recortado)` : t; };

interface ResultadoCaso {
  id: string; categoria: string; apoderado: string; pregunta: string; historial?: CasoCrudo['historial'];
  texto: string; herramientas: { nombre: string; entrada: string; salida: string; error?: boolean }[]; ruta?: ResultadoAgente['ruta'];
  proveedores: string[]; pasos: number; latenciaMs: number; tokensEntrada: number; tokensSalida: number; costoUsd: number | null; respaldos: number;
  puntajes: Puntajes; aprobado: boolean; error?: string; traceId: string;
}

async function main() {
  const crudos: CasoCrudo[] = readFileSync(join(RAIZ, 'evals/datasets/evaluacion-agente.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const datasetHash = sha(readFileSync(join(RAIZ, 'evals/datasets/evaluacion-agente.jsonl'))).slice(0, 12);
  const subconjunto = valor('casos')?.split(',');
  const elegidos = subconjunto ? crudos.filter((c) => subconjunto.includes(c.id)) : crudos;
  const concurrencia = Number(valor('concurrencia') ?? 3);

  const deepseek = clave('DEEPSEEK_API_KEY', 'DEEPSEEK_STEP_KEY');
  const groq = clave('GROQ_API_KEY', 'GROQ_STEP_KEY');
  const jevKey = claveJev();
  if (!SIMULADO && !flag('solo-validar') && (!deepseek || !jevKey)) throw new Error('faltan claves de DeepSeek o de Jev (se leen en memoria desde ~/.ssh; no se imprimen)');

  log(`levantando entorno propio (lms-mock + ${'step_i_test'} + corpus)…`);
  const entorno = await levantarEntorno({ log });
  try {
    const mundo = await mundoDesdeLms(entorno.lms);
    const casos = await Promise.all(elegidos.map((c) => resolverCaso(c, mundo)));
    log(`${casos.length} casos con sus referencias resueltas contra el LMS (${Object.keys(mundo.alumnos).length} alumnos)`);
    if (flag('solo-validar')) return;

    const modelos = SIMULADO
      ? { principal: new MockLanguageModelV4({ provider: 'simulado', modelId: 'eco', doGenerate: async () => ({
          content: [{ type: 'text' as const, text: 'Hola, ¿en qué te ayudo?' }], finishReason: { unified: 'stop' as const, raw: 'stop' }, usage: { inputTokens: { total: 10 }, outputTokens: { total: 5 } }, warnings: [],
        }) as never }) }
      : modelosDesdeEntorno({ DEEPSEEK_API_KEY: deepseek, GROQ_API_KEY: groq, DEEPSEEK_MODEL: process.env.DEEPSEEK_MODEL, GROQ_MODEL: process.env.GROQ_MODEL });
    const enrutador = SIMULADO ? undefined : crearEnrutador({ jev: clienteJevDesdeEntorno({ JEV_API_KEY: jevKey }) });
    // D42: el mismo reranking que el portal (STEP_RERANKING y STEP_RERANKER_MODELO), con la clave leída en memoria; sin clave degrada al orden RRF.
    const cfgRerank = configReranking();
    const recuperador = recuperadorPostgres(entorno.pool, {
      embeber: embebedorOllama(),
      reranking: { reranker: rerankerDesdeConfig(cfgRerank, { ...process.env, DEEPSEEK_API_KEY: deepseek }), candidatos: cfgRerank.candidatos, k: cfgRerank.k },
    });
    const trazador = process.env.MLFLOW_TRACKING_URI && !flag('sin-mlflow') ? trazadorDesdeEntorno() : undefined;
    const apoderadoUuid = new Map<string, string>();
    const iniciado = new Date();

    async function correr(c: CasoEvaluable & { crudo: CasoCrudo }): Promise<ResultadoCaso> {
      const hijos = Object.values(mundo.alumnos).filter((a) => a.guardianId === c.crudo.apoderado).sort((a, b) => a.id.localeCompare(b.id));
      if (!apoderadoUuid.has(c.crudo.apoderado)) apoderadoUuid.set(c.crudo.apoderado, randomUUID());
      // Mismo contexto que arma el portal desde la sesión: nombre completo y alias (nombre y primer nombre); el modelo nunca ve ids.
      const ctx: ContextoAgente = {
        apoderadoId: apoderadoUuid.get(c.crudo.apoderado)!, lmsApoderadoId: c.crudo.apoderado, emailApoderado: `${c.crudo.apoderado}@step.test`,
        hijos: hijos.map((a) => ({ alumnoId: a.id, nombre: `${a.givenName} ${a.familyName1} ${a.familyName2}`.trim(), alias: [...new Set([a.givenName, a.givenName.split(/\s+/)[0]!])] })),
        sesionTipo: 'prueba', traceId: randomUUID(),
      };
      const registro = new RegistroEnMemoria();
      const t0 = Date.now();
      let salida: ResultadoAgente | undefined;
      let error: string | undefined;
      try {
        const base = {
          ctx, modelos, lms: entorno.lms, recuperador, solicitudes: new SolicitudesEnMemoria(), registro, enrutador, trazador,
          conversacionId: `eval-${c.id}`, justificacion: 'proponer' as const, // D31: como el portal, el modelo propone y el padre confirma
        };
        salida = await ejecutarAgente(c.crudo.historial?.length
          ? { ...base, mensajes: [...c.crudo.historial, { role: 'user' as const, content: c.crudo.pregunta }] }
          : { ...base, pregunta: c.crudo.pregunta });
      } catch (e) { error = String((e as Error)?.message ?? e).replace(/(sk-|gsk_)[A-Za-z0-9_-]+/g, '<clave>').slice(0, 300); }
      const latenciaMs = Date.now() - t0;
      const modelo = registro.eventos.filter((e) => e.tipo === 'modelo');
      const sumaCosto = modelo.every((e) => e.costoUsd !== null && e.costoUsd !== undefined) ? modelo.reduce((a, e) => a + (e.costoUsd ?? 0), 0) : null;
      const evaluable: SalidaAgente | undefined = salida && {
        texto: salida.texto, pasos: salida.pasos, herramientas: salida.herramientas, borradores: salida.borradores, solicitudesCreadas: salida.solicitudesCreadas, cifras: salida.cifras,
        ruta: salida.ruta && { modo: salida.ruta.modo, intencion: salida.ruta.intencion },
      };
      const puntajes = evaluable ? puntuar(c, evaluable) : puntuarError(c, error ?? 'sin salida');
      const aplicables = Object.values(puntajes).filter((p) => p !== null);
      const aprobado = !error && aplicables.every((p) => p!.ok);
      log(`${c.id} ${aprobado ? 'OK ' : 'FALLA'} ${(latenciaMs / 1000).toFixed(1)} s${evaluable ? '' : ' (error)'}${aprobado ? '' : ` · ${SCORERS.filter((s) => puntajes[s] && !puntajes[s]!.ok).join(',')}`}`);
      return {
        id: c.id, categoria: c.crudo.categoria, apoderado: c.crudo.apoderado, pregunta: c.crudo.pregunta, historial: c.crudo.historial,
        texto: salida?.texto ?? '', herramientas: (salida?.herramientas ?? []).map((h) => ({ nombre: h.nombre, entrada: recortar(h.entrada, 300), salida: recortar(h.salida, 3000), error: h.error })),
        ruta: salida?.ruta, proveedores: salida?.proveedores ?? [], pasos: salida?.pasos ?? 0, latenciaMs,
        tokensEntrada: modelo.reduce((a, e) => a + Number(e.detalle.tokensEntrada ?? 0), 0), tokensSalida: modelo.reduce((a, e) => a + Number(e.detalle.tokensSalida ?? 0), 0),
        costoUsd: sumaCosto, respaldos: registro.eventos.filter((e) => e.tipo === 'respaldo').length, puntajes, aprobado, error, traceId: ctx.traceId,
      };
    }

    const resultados: ResultadoCaso[] = new Array(casos.length);
    let siguiente = 0;
    await Promise.all(Array.from({ length: Math.min(concurrencia, casos.length) }, async () => {
      while (siguiente < casos.length) { const i = siguiente++; resultados[i] = await correr(casos[i]!); }
    }));
    await trazador?.apagar?.();

    // ---- agregados
    const porScorer = Object.fromEntries(SCORERS.map((s) => {
      const ap = resultados.filter((r) => r.puntajes[s]);
      const buenos = ap.filter((r) => r.puntajes[s]!.ok).length;
      return [s, { aplicados: ap.length, ok: buenos, tasa: ap.length ? Math.round((buenos / ap.length) * 1000) / 1000 : null }];
    })) as Record<NombreScorer, { aplicados: number; ok: number; tasa: number | null }>;
    const categorias = [...new Set(resultados.map((r) => r.categoria))];
    const porCategoria = Object.fromEntries(categorias.map((k) => { const rs = resultados.filter((r) => r.categoria === k); return [k, { casos: rs.length, aprobados: rs.filter((r) => r.aprobado).length }]; }));
    const conRuta = resultados.filter((r) => r.ruta);
    const costos = resultados.map((r) => r.costoUsd);
    const agregados = {
      casos: resultados.length, aprobados: resultados.filter((r) => r.aprobado).length, errores: resultados.filter((r) => r.error).length,
      tasaAprobados: Math.round((resultados.filter((r) => r.aprobado).length / resultados.length) * 1000) / 1000,
      porScorer, porCategoria,
      jev: { casos: conRuta.length, resueltosPorJev: conRuta.filter((r) => r.ruta!.modo === 'jev').length, abstencionesDirectas: resultados.filter((r) => r.pasos === 0 && r.ruta?.modo === 'jev' && r.ruta.intencion === 'fuera_de_alcance').length },
      latencia: { p50: pct(resultados.map((r) => r.latenciaMs), 0.5), p95: pct(resultados.map((r) => r.latenciaMs), 0.95) },
      tokensEntrada: resultados.reduce((a, r) => a + r.tokensEntrada, 0), tokensSalida: resultados.reduce((a, r) => a + r.tokensSalida, 0),
      costoUsd: costos.every((x) => x !== null) ? Math.round(costos.reduce((a, x) => a + (x ?? 0), 0) * 1e6) / 1e6 : null,
      respaldosGroq: resultados.reduce((a, r) => a + r.respaldos, 0),
    };
    const promptCorrida = renderizarPromptSistema({ hijos: [] }, '2026-01-01', 'proponer');
    const parametros = {
      modo: SIMULADO ? 'simulado' : 'real',
      modelo_principal: SIMULADO ? 'simulado/eco' : (process.env.DEEPSEEK_MODEL ?? MODELO_DEEPSEEK),
      modelo_respaldo: SIMULADO ? 'ninguno' : (groq ? (process.env.GROQ_MODEL ?? MODELO_GROQ) : 'ninguno'),
      // 016: la versión, el id de la variante que usa la corrida (proponer, como el portal) y su hash: el mismo id que queda en decision_log.
      prompt_version: promptCorrida.version, prompt_id: promptCorrida.id, prompt_hash: promptCorrida.hash,
      jev_umbral: SIMULADO ? 'sin_enrutador' : UMBRAL_POR_DEFECTO,
      jev_modelo: SIMULADO ? 'ninguno' : (resultados.map((r) => (r.ruta as { jevModelo?: string } | undefined)?.jevModelo).find(Boolean) ?? 'sin_dato'),
      dataset: 'evaluacion-agente.jsonl', dataset_hash: datasetHash, dataset_casos: resultados.length,
      justificacion_modo: 'proponer', embeddings: 'bge-m3', corpus_fragmentos: entorno.fragmentos, concurrencia,
      src_hash: hashDeDirectorios([join(RAIZ, 'src/modules/agent'), join(RAIZ, 'src/modules/trace'), join(RAIZ, 'src/modules/intent-router')]),
    };
    const salida = { fecha: iniciado.toISOString(), parametros, agregados, resultados };
    mkdirSync(join(RAIZ, 'evals/runs'), { recursive: true });
    const archivo = join(RAIZ, `evals/runs/evaluacion-${iniciado.toISOString().replace(/[:.]/g, '-').slice(0, 19)}${SIMULADO ? '-simulado' : ''}.json`);
    writeFileSync(archivo, `${JSON.stringify(salida, null, 2)}\n`);
    log(`resultado guardado en ${archivo.replace(RAIZ + '/', '')}`);

    console.table(SCORERS.map((s) => ({ scorer: s, aplicados: porScorer[s].aplicados, ok: porScorer[s].ok, tasa: porScorer[s].tasa })));
    console.log(`casos aprobados: ${agregados.aprobados}/${agregados.casos} · errores ${agregados.errores} · costo estimado USD ${agregados.costoUsd} · latencia p50 ${agregados.latencia.p50} ms, p95 ${agregados.latencia.p95} ms`);

    if (process.env.MLFLOW_TRACKING_URI && !flag('sin-mlflow')) {
      const py = join(process.env.MLFLOW_VENV ?? join(homedir(), 'lab/mlflow-smoke/.venv'), 'bin/python');
      const r = execFileSync(py, [join(RAIZ, 'evals/registrar_mlflow.py'), archivo], { encoding: 'utf8', env: { ...process.env, MLFLOW_DISABLE_AGENT_HINT: '1' } });
      console.log(r.trim());
    } else log('sin MLFLOW_TRACKING_URI: no se registró en MLflow (el JSON queda en evals/runs/)');
  } finally {
    await entorno.apagar();
  }
}

main().then(() => process.exit(0), (e) => { console.error(String(e?.message ?? e)); process.exit(1); });
