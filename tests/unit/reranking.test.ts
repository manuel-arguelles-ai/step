// Spec 018 (D42): reranking tras buscar_hibrido. Módulo rag, recuperador con reranking, evento en decision_log y span RERANKER.
import { describe, expect, it } from 'vitest';
import { MockLanguageModelV4 } from 'ai/test';
import { InMemorySpanExporter } from '@opentelemetry/sdk-trace-base';
import {
  configReranking, rerankerDesdeConfig, rerankerLlmListwise, rerankerNinguno, RERANKER_POR_DEFECTO, type CandidatoRerank,
} from '@/modules/rag';
import {
  crearHerramientas, publicarTurno, recuperadorPostgres, RegistroEnMemoria, retirarTurno, SolicitudesEnMemoria, turnoAbierto,
  type SpanTraza, type TurnoTraza,
} from '@/modules/agent';
import { crearTrazador, eventoAFila } from '@/modules/trace';
import type { Pool } from '@/modules/db';
import { CTX_DOS_HIJOS, lmsDoble, texto } from './dobles';

const cand = (id: number, t = `texto ${id}`): CandidatoRerank => ({ id, texto: t });
const CINCO = [cand(11), cand(12), cand(13), cand(14), cand(15)];

describe('R1 reranker ninguno (línea base RRF)', () => {
  it('conserva el orden RRF, corta en k y no degrada', async () => {
    const r = await rerankerNinguno().rerank('¿cuánto es la mora?', CINCO, 3);
    expect(r.ordenados.map((c) => c.id)).toEqual([11, 12, 13]);
    expect(r.modelo).toBe('ninguno');
    expect(r.degradado).toBe(false);
    expect(r.puntajes).toHaveLength(3);
  });
});

describe('R2 y R3 reranker llm-listwise', () => {
  const salida = (o: unknown) => async () => ({ texto: typeof o === 'string' ? o : JSON.stringify(o), tokensEntrada: 900, tokensSalida: 60 });

  it('reordena según la salida del modelo, completa con el orden RRF y corta en k', async () => {
    let visto = '';
    const r = await rerankerLlmListwise({
      modeloId: 'deepseek/deepseek-flash',
      completar: async (p) => { visto = p.prompt; return salida({ orden: [{ i: 4, puntaje: 3 }, { i: 2, puntaje: 2 }] })(); },
    }).rerank('¿Hasta qué día pago la pensión?', CINCO, 3);
    expect(r.ordenados.map((c) => c.id)).toEqual([14, 12, 11]);
    expect(r.puntajes).toEqual([3, 2, null]);
    expect(r.degradado).toBe(false);
    expect(r.modelo).toBe('deepseek/deepseek-flash');
    expect(r.tokensEntrada).toBe(900);
    // Un solo llamado con la consulta y los candidatos numerados desde 1.
    expect(visto).toContain('¿Hasta qué día pago la pensión?');
    expect(visto).toContain('[1] texto 11');
    expect(visto).toContain('[5] texto 15');
  });

  it('a igual puntaje respeta el orden que dio el modelo, y acepta el JSON entre cercas de código', async () => {
    const r = await rerankerLlmListwise({
      completar: salida('```json\n{"orden":[{"i":5,"puntaje":1},{"i":3,"puntaje":3},{"i":1,"puntaje":1}]}\n```'),
    }).rerank('x', CINCO, 5);
    expect(r.ordenados.map((c) => c.id)).toEqual([13, 15, 11, 12, 14]);
    expect(r.degradado).toBe(false);
  });

  it.each([
    ['texto que no es JSON', 'no sé'],
    ['puntaje fuera de 0 a 3', { orden: [{ i: 1, puntaje: 7 }] }],
    ['índice fuera de rango', { orden: [{ i: 9, puntaje: 2 }] }],
    ['índice repetido', { orden: [{ i: 2, puntaje: 2 }, { i: 2, puntaje: 1 }] }],
  ])('salida inválida (%s): degrada al orden RRF', async (_n, o) => {
    const r = await rerankerLlmListwise({ completar: salida(o) }).rerank('x', CINCO, 3);
    expect(r.degradado).toBe(true);
    expect(r.motivo).toBe('salida_invalida');
    expect(r.ordenados.map((c) => c.id)).toEqual([11, 12, 13]);
  });

  it('si tarda más que el timeout, degrada sin esperar al modelo', async () => {
    const t0 = Date.now();
    const r = await rerankerLlmListwise({ timeoutMs: 40, completar: () => new Promise(() => {}) }).rerank('x', CINCO, 2);
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(r).toMatchObject({ degradado: true, motivo: 'timeout' });
    expect(r.ordenados.map((c) => c.id)).toEqual([11, 12]);
  });

  it('si el proveedor falla, degrada con motivo error', async () => {
    const r = await rerankerLlmListwise({ completar: async () => { throw new Error('503'); } }).rerank('x', CINCO, 2);
    expect(r).toMatchObject({ degradado: true, motivo: 'error' });
  });

  it('sin clave de DeepSeek ni modelo inyectado, degrada sin llamar a nadie', async () => {
    const r = await rerankerLlmListwise({ env: {} }).rerank('x', CINCO, 2);
    expect(r).toMatchObject({ degradado: true, motivo: 'sin_clave' });
  });

  it('con un modelo del AI SDK llama una sola vez con temperatura 0', async () => {
    const modelo = new MockLanguageModelV4({ provider: 'deepseek', modelId: 'deepseek-flash', doGenerate: async () => texto('{"orden":[{"i":2,"puntaje":3}]}') });
    const r = await rerankerLlmListwise({ modelo }).rerank('x', CINCO, 2);
    expect(modelo.doGenerateCalls).toHaveLength(1);
    expect(modelo.doGenerateCalls[0]!.temperature).toBe(0);
    // Hallazgo de la primera corrida: con el razonamiento de DeepSeek encendido la temperatura se ignora y la latencia se dispara.
    expect(modelo.doGenerateCalls[0]!.providerOptions).toMatchObject({ deepseek: { thinking: { type: 'disabled' } } });
    expect(r.ordenados.map((c) => c.id)).toEqual([12, 11]);
    expect(r.modelo).toBe('deepseek/deepseek-flash');
  });

  it('con un solo candidato o ninguno no llama al modelo', async () => {
    let llamadas = 0;
    const re = rerankerLlmListwise({ completar: async () => { llamadas++; return { texto: '{}' }; } });
    expect((await re.rerank('x', [cand(1)], 3)).ordenados.map((c) => c.id)).toEqual([1]);
    expect((await re.rerank('x', [], 3)).ordenados).toEqual([]);
    expect(llamadas).toBe(0);
  });
});

describe('R4 configuración por variables', () => {
  it('por defecto usa el reranker que fijó D42, 20 candidatos y el k de quien llama', () => {
    expect(configReranking({})).toEqual({ modo: RERANKER_POR_DEFECTO, candidatos: 20, k: undefined, timeoutMs: 8000 });
  });
  it('STEP_RERANKING es un booleano (true|false) y STEP_RERANKER_MODELO elige la implementación', () => {
    expect(configReranking({ STEP_RERANKING: 'false', STEP_RERANK_CANDIDATOS: '12', STEP_RERANK_K: '5', STEP_RERANK_TIMEOUT_MS: '3000' }))
      .toEqual({ modo: 'ninguno', candidatos: 12, k: 5, timeoutMs: 3000 });
    expect(configReranking({ STEP_RERANKING: 'true' }).modo).toBe('llm-listwise');
    expect(configReranking({ STEP_RERANKING: 'TRUE', STEP_RERANKER_MODELO: 'llm-listwise' }).modo).toBe('llm-listwise');
  });
  it('un valor desconocido es un error de configuración, no un silencio', () => {
    expect(() => configReranking({ STEP_RERANKING: 'ninguno' })).toThrow(/STEP_RERANKING/);
    expect(() => configReranking({ STEP_RERANKING: 'true', STEP_RERANKER_MODELO: 'cohere' })).toThrow(/STEP_RERANKER_MODELO/);
    expect(() => configReranking({ STEP_RERANK_CANDIDATOS: '0' })).toThrow(/STEP_RERANK_CANDIDATOS/);
  });
  it('rerankerDesdeConfig arma la implementación pedida', () => {
    expect(rerankerDesdeConfig(configReranking({ STEP_RERANKING: 'false' })).nombre).toBe('ninguno');
    expect(rerankerDesdeConfig(configReranking({ STEP_RERANKING: 'true' }), {}).nombre).toBe('llm-listwise');
  });
});

/** Pool falso: responde a buscar_hibrido con N filas en orden RRF y anota el k pedido. */
function poolFalso(n = 20) {
  const ks: number[] = [];
  const pool = {
    async query(_sql: string, params: unknown[]) {
      const k = Number(params[2]);
      ks.push(k);
      const filas = Array.from({ length: Math.min(n, k) }, (_, i) => ({
        fragmento_id: 100 + i, titulo: `Política ${i}`, version: 'v1', desde: '2026-03-01', hasta: i === 0 ? null : '2027-02-28', origen: `p${i}.pdf`,
        texto: `texto del fragmento ${i}`, score: 1 / (60 + i + 1),
      }));
      return { rows: filas };
    },
  } as unknown as Pool;
  return { pool, ks };
}

/** Reranker falso que invierte el orden (para ver el efecto sin modelo). */
const inversor = {
  nombre: 'inversor',
  async rerank<T extends CandidatoRerank>(_c: string, cs: T[], k: number) {
    const o = [...cs].reverse().slice(0, k);
    return { ordenados: o, puntajes: o.map(() => 1), latenciaMs: 7, modelo: 'prueba/inversor', degradado: false, tokensEntrada: 10, tokensSalida: 2 };
  },
};

describe('R4 y R5 recuperador con reranking', () => {
  it('con ninguno pide solo k a buscar_hibrido y no avisa reordenamiento', async () => {
    const { pool, ks } = poolFalso();
    const avisos: unknown[] = [];
    const r = await recuperadorPostgres(pool, { reranking: { reranker: rerankerNinguno(), candidatos: 20 } })
      .buscar('mora', 4, { traceId: CTX_DOS_HIJOS.traceId, alReordenar: (x) => { avisos.push(x); } });
    expect(ks).toEqual([4]);
    expect(r.map((f) => f.fragmentoId)).toEqual([100, 101, 102, 103]);
    expect(avisos).toEqual([]);
  });

  it('con reranker pide los candidatos, reordena, corta en k y conserva título, versión y vigencia', async () => {
    const { pool, ks } = poolFalso();
    const avisos: Record<string, unknown>[] = [];
    const r = await recuperadorPostgres(pool, { reranking: { reranker: inversor, candidatos: 20, k: 5 } })
      .buscar('mora', 4, { traceId: CTX_DOS_HIJOS.traceId, alReordenar: (x) => { avisos.push(x as unknown as Record<string, unknown>); } });
    expect(ks).toEqual([20]);
    expect(r.map((f) => f.fragmentoId)).toEqual([119, 118, 117, 116, 115]);
    expect(r[0]).toMatchObject({ titulo: 'Política 19', version: 'v1', vigenteDesde: '2026-03-01', vigenteHasta: '2027-02-28', origen: 'p19.pdf' });
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({
      modelo: 'prueba/inversor', latenciaMs: 7, degradado: false, candidatos: 20, k: 5,
      antes: [100, 101, 102, 103, 104], despues: [119, 118, 117, 116, 115], tokensEntrada: 10, tokensSalida: 2,
    });
    // Ids, nunca texto: ni la consulta ni los fragmentos viajan al registro.
    expect(JSON.stringify(avisos[0])).not.toMatch(/texto del fragmento|mora/);
  });

  it('abre un span RERANKER en el turno abierto del trace_id, sin texto', async () => {
    const spans: { nombre: string; tipo: string; entrada: unknown; atributos?: Record<string, unknown>; fin?: Record<string, unknown> }[] = [];
    const turno: TurnoTraza = {
      span(nombre, tipo, entrada, atributos): SpanTraza {
        const s: (typeof spans)[number] = { nombre, tipo, entrada, atributos };
        spans.push(s);
        return { fin: (o) => { s.fin = o as Record<string, unknown>; } };
      },
      fin() {},
    };
    publicarTurno(CTX_DOS_HIJOS.traceId, turno);
    try {
      const { pool } = poolFalso();
      await recuperadorPostgres(pool, { reranking: { reranker: inversor, candidatos: 20, k: 3 } }).buscar('mora', 4, { traceId: CTX_DOS_HIJOS.traceId });
    } finally { retirarTurno(CTX_DOS_HIJOS.traceId); }
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({ nombre: 'rerank.inversor', tipo: 'RERANKER' });
    expect(spans[0]!.fin).toMatchObject({ atributos: { 'step.rerank.modelo': 'prueba/inversor', 'step.rerank.degradado': false } });
    expect(JSON.stringify(spans)).not.toMatch(/texto del fragmento|mora/);
  });
});

describe('R5 buscar_politicas registra el reranking en decision_log', () => {
  it('emite un evento reranking con el trace_id, el modelo, la latencia y los ids', async () => {
    const { pool } = poolFalso();
    const registro = new RegistroEnMemoria();
    const tools = crearHerramientas({
      ctx: CTX_DOS_HIJOS, lms: lmsDoble().lms, solicitudes: new SolicitudesEnMemoria(), registro,
      recuperador: recuperadorPostgres(pool, { reranking: { reranker: inversor, candidatos: 20, k: 4 } }),
    });
    const out = await tools.buscar_politicas.execute!({ consulta: '¿cuánto es la mora?' }, { toolCallId: 't1', messages: [], context: {} } as never) as { fragmentos: { titulo: string; version: string; vigencia: unknown }[] };
    expect(out.fragmentos).toHaveLength(4);
    expect(out.fragmentos[0]).toMatchObject({ titulo: 'Política 19', version: 'v1', vigencia: { desde: '2026-03-01', hasta: '2027-02-28' } });
    const ev = registro.eventos.find((e) => e.tipo === 'reranking');
    expect(ev).toMatchObject({ traceId: CTX_DOS_HIJOS.traceId, herramienta: 'buscar_politicas', modeloVersion: 'prueba/inversor', latenciaMs: 7 });
    expect(ev!.detalle).toMatchObject({ antes: [100, 101, 102, 103], despues: [119, 118, 117, 116], degradado: false });
  });

  it('eventoAFila lo guarda como tipo y capa herramienta (CHECK de 003) y estima el costo por tokens', () => {
    const f = eventoAFila({
      traceId: CTX_DOS_HIJOS.traceId, instante: '2026-11-27T12:00:00Z', tipo: 'reranking', apoderadoId: CTX_DOS_HIJOS.apoderadoId, sesionTipo: 'prueba',
      herramienta: 'buscar_politicas', latenciaMs: 1200, modeloVersion: 'deepseek/deepseek-flash',
      detalle: { antes: [1, 2], despues: [2, 1], degradado: false, tokensEntrada: 1_000_000, tokensSalida: 0 },
    }, 'sal');
    expect(f).toMatchObject({ tipo: 'herramienta', capa: 'herramienta', herramienta: 'buscar_politicas', latencia_ms: 1200, costo_usd: 0.14 });
    expect(f.decision).toMatchObject({ evento: 'reranking', antes: [1, 2], despues: [2, 1] });
  });
});

describe('R5 el trazador publica el turno abierto para que el recuperador cuelgue su span', () => {
  it('turnoAbierto devuelve el turno mientras dura y nada después de fin()', async () => {
    const trazador = crearTrazador({ exportador: new InMemorySpanExporter(), sal: 'sal' });
    const traceId = 'abcdefab-1234-4321-8888-abcdefabcdef';
    const t = trazador.iniciarTurno({ traceId, conversacionId: 'c1', apoderadoId: CTX_DOS_HIJOS.apoderadoId, sesionTipo: 'prueba', pregunta: 'x', datosProtegidos: [], promptVersion: 'v' });
    expect(turnoAbierto(traceId)).toBeDefined();
    t.fin();
    expect(turnoAbierto(traceId)).toBeUndefined();
    await trazador.apagar();
  });
});
