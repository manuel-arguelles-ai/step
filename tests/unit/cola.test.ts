// 019 · cola de peticiones al modelo: limitador por proveedor, fetch envuelto (429/503 con un solo reintento) y su paso a decision_log.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateText } from 'ai';
import {
  ErrorCola, conTurnoCola, crearLimitador, entrarTurnoCola, envolverFetch, esperaIndicada, estimarTokens, limitesDesdeEntorno, reiniciarLimitadores,
  turnoColaActual, type AvisoCola, type EventoCola,
} from '@/modules/cola';
import { modelosDesdeEntorno, publicarTurno, retirarTurno, type EventoDecision, type TurnoTraza } from '@/modules/agent';
import { clienteJevDesdeEntorno } from '@/modules/intent-router';
import { eventoAFila } from '@/modules/trace';

const TRACE = '0f8fad5b-d9cb-469f-a165-70867728950e';
const APODERADO = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

/** Respuesta JSON al estilo OpenAI (DeepSeek y Groq). */
const ok = (usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number }) => new Response(JSON.stringify({
  id: 'x', object: 'chat.completion', created: 1, model: 'deepseek-flash',
  choices: [{ index: 0, message: { role: 'assistant', content: 'hola' }, finish_reason: 'stop' }],
  ...(usage ? { usage } : {}),
}), { status: 200, headers: { 'content-type': 'application/json' } });
const limite = (status: number, headers: Record<string, string> = {}) => new Response('{"error":{"message":"rate limit"}}', { status, headers: { 'content-type': 'application/json', ...headers } });

/** Fetch simulado: responde en orden lo que se le da y anota el instante de cada llamada. */
function fetchGuion(respuestas: (() => Response)[]) {
  const llamadas: number[] = [];
  const fn = vi.fn(async (_u: RequestInfo | URL, _i?: RequestInit) => {
    llamadas.push(Date.now());
    const r = respuestas.shift();
    if (!r) throw new Error('sin más respuestas en el guion');
    return r();
  });
  return { fn: fn as unknown as typeof fetch, llamadas, mock: fn };
}

const cuerpo = (chars = 300, maxTokens?: number) => JSON.stringify({ model: 'm', messages: [{ role: 'user', content: 'a'.repeat(chars) }], ...(maxTokens ? { max_tokens: maxTokens } : {}) });

describe('limitador: concurrencia, RPM y TPM con ventana deslizante', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }); vi.setSystemTime(new Date('2026-11-27T10:00:00Z')); });
  afterEach(() => { vi.useRealTimers(); });

  it('una ráfaga de N peticiones nunca pasa de la concurrencia y sale en orden FIFO', async () => {
    const l = crearLimitador({ concurrencia: 2, rpm: 100, tpm: 1e9, esperaMaxMs: 60000 });
    const orden: number[] = [];
    const permisos = Array.from({ length: 5 }, (_, i) => l.adquirir(10).then((p) => { orden.push(i); return p; }));
    await vi.advanceTimersByTimeAsync(0);
    expect(orden).toEqual([0, 1]);
    expect(l.estado()).toMatchObject({ enVuelo: 2, enCola: 3 });
    (await permisos[0]!).liberar();
    await vi.advanceTimersByTimeAsync(0);
    expect(orden).toEqual([0, 1, 2]);
    (await permisos[1]!).liberar(); (await permisos[2]!).liberar();
    await vi.advanceTimersByTimeAsync(0);
    expect(orden).toEqual([0, 1, 2, 3, 4]);
  });

  it('RPM: con 3 por ventana, la cuarta espera a que salga la primera de los 60 s', async () => {
    const l = crearLimitador({ concurrencia: 10, rpm: 3, tpm: 1e9, esperaMaxMs: 120000 });
    const admitidas: number[] = [];
    for (let i = 0; i < 5; i++) void l.adquirir(1).then((p) => { admitidas.push(Date.now()); p.liberar(); });
    await vi.advanceTimersByTimeAsync(0);
    expect(admitidas).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(59999);
    expect(admitidas).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(admitidas).toHaveLength(5);
    expect(admitidas[3]! - admitidas[0]!).toBe(60000);
  });

  it('TPM: una petición que no cabe espera; el usage real de la anterior libera espacio antes', async () => {
    const l = crearLimitador({ concurrencia: 10, rpm: 100, tpm: 1000, esperaMaxMs: 120000 });
    const p1 = await l.adquirir(600);
    let segunda = false;
    void l.adquirir(600).then(() => { segunda = true; });
    await vi.advanceTimersByTimeAsync(1000);
    expect(segunda).toBe(false);
    p1.liberar(300); // el proveedor dijo que gastó 300, no 600
    await vi.advanceTimersByTimeAsync(0);
    expect(segunda).toBe(true);
    expect(l.estado().tokensVentana).toBe(900);
  });

  it('TPM sin usage real: espera a que la ventana suelte los tokens', async () => {
    const l = crearLimitador({ concurrencia: 10, rpm: 100, tpm: 1000, esperaMaxMs: 120000 });
    (await l.adquirir(800)).liberar();
    let t = 0;
    void l.adquirir(500).then(() => { t = Date.now(); });
    const t0 = Date.now();
    await vi.advanceTimersByTimeAsync(60000);
    expect(t - t0).toBe(60000);
  });

  it('una petición más grande que todo el TPM pasa sola cuando la ventana está vacía (no se queda bloqueada para siempre)', async () => {
    const l = crearLimitador({ concurrencia: 10, rpm: 100, tpm: 1000, esperaMaxMs: 120000 });
    let pasa = false;
    void l.adquirir(5000).then(() => { pasa = true; });
    await vi.advanceTimersByTimeAsync(0);
    expect(pasa).toBe(true);
  });

  it('si la espera supera el máximo, sale de la cola con un error amable y con los segundos', async () => {
    const l = crearLimitador({ concurrencia: 1, rpm: 100, tpm: 1e9, esperaMaxMs: 5000 });
    await l.adquirir(1);
    const segunda = l.adquirir(1);
    const capturado = segunda.catch((e) => e);
    await vi.advanceTimersByTimeAsync(5000);
    const e = await capturado;
    expect(e).toBeInstanceOf(ErrorCola);
    expect(e.message).toMatch(/^Hay mucha demanda; vuelve a intentar en \d+ segundos\.$/);
    expect(e.segundos).toBeGreaterThan(0);
    expect(l.estado().enCola).toBe(0);
  });

  it('una señal abortada saca la petición de la cola y deja pasar a la siguiente', async () => {
    const l = crearLimitador({ concurrencia: 1, rpm: 100, tpm: 1e9, esperaMaxMs: 60000 });
    const p1 = await l.adquirir(1);
    const ctl = new AbortController();
    const abortada = l.adquirir(1, ctl.signal).catch((e) => e);
    let tercera = false;
    void l.adquirir(1).then(() => { tercera = true; });
    ctl.abort(new DOMException('cancelada', 'AbortError'));
    expect((await abortada).name).toBe('AbortError');
    p1.liberar();
    await vi.advanceTimersByTimeAsync(0);
    expect(tercera).toBe(true);
  });

  it('pausar (tras un 429) detiene las admisiones nuevas hasta que pase el tiempo', async () => {
    const l = crearLimitador({ concurrencia: 10, rpm: 100, tpm: 1e9, esperaMaxMs: 60000 });
    l.pausar(3000);
    let pasa = false;
    void l.adquirir(1).then(() => { pasa = true; });
    await vi.advanceTimersByTimeAsync(2999);
    expect(pasa).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(pasa).toBe(true);
  });
});

describe('cabeceras de espera del proveedor', () => {
  const h = (o: Record<string, string>) => new Headers(o);
  it('retry-after en segundos, en fecha HTTP y retry-after-ms', () => {
    expect(esperaIndicada(h({ 'retry-after': '2' }), 0)).toBe(2000);
    expect(esperaIndicada(h({ 'retry-after': new Date(Date.UTC(2026, 10, 27, 10, 0, 7)).toUTCString() }), Date.UTC(2026, 10, 27, 10, 0, 0))).toBe(7000);
    expect(esperaIndicada(h({ 'retry-after-ms': '350' }), 0)).toBe(350);
  });
  it('x-ratelimit-reset-* con el formato de Groq/OpenAI (1.5s, 6m0s, 120ms); toma el mayor', () => {
    expect(esperaIndicada(h({ 'x-ratelimit-reset-requests': '1.5s' }), 0)).toBe(1500);
    expect(esperaIndicada(h({ 'x-ratelimit-reset-tokens': '6m0s' }), 0)).toBe(360000);
    expect(esperaIndicada(h({ 'x-ratelimit-reset-requests': '120ms', 'x-ratelimit-reset-tokens': '2s' }), 0)).toBe(2000);
  });
  it('sin cabeceras útiles devuelve undefined', () => {
    expect(esperaIndicada(h({ 'retry-after': 'mañana' }), 0)).toBeUndefined();
    expect(esperaIndicada(h({}), 0)).toBeUndefined();
  });
  it('estima tokens del cuerpo (caracteres / 3) más la salida pedida', () => {
    expect(estimarTokens(cuerpo(3000, 200))).toBeGreaterThanOrEqual(1200);
    expect(estimarTokens(undefined)).toBeGreaterThan(0);
  });
});

describe('fetch envuelto: 429/503 con UN reintento, usage real y eventos del turno', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }); vi.setSystemTime(new Date('2026-11-27T10:00:00Z')); });
  afterEach(() => { vi.useRealTimers(); });
  const lim = () => crearLimitador({ concurrencia: 2, rpm: 100, tpm: 1e9, esperaMaxMs: 20000 });

  it('429 con retry-after: espera lo indicado, reintenta una vez y registra el reintento', async () => {
    const g = fetchGuion([() => limite(429, { 'retry-after': '2' }), () => ok()]);
    const eventos: EventoCola[] = [];
    const f = envolverFetch(g.fn, { proveedor: 'deepseek', limitador: lim(), turno: { traceId: TRACE, alEsperar: (e) => { eventos.push(e); } } });
    const r = f('https://api.x/v1/chat/completions', { method: 'POST', body: cuerpo() });
    await vi.advanceTimersByTimeAsync(2000);
    expect((await r).status).toBe(200);
    expect(g.llamadas).toHaveLength(2);
    expect(g.llamadas[1]! - g.llamadas[0]!).toBe(2000);
    expect(eventos).toEqual([expect.objectContaining({ proveedor: 'deepseek', motivo: 'reintento_429', esperaMs: 2000, reintento: true, status: 429 })]);
  });

  it('503 también se reintenta una vez (con 1 s por defecto si no trae cabecera)', async () => {
    const g = fetchGuion([() => limite(503), () => ok()]);
    const f = envolverFetch(g.fn, { proveedor: 'groq', limitador: lim() });
    const r = f('u', { method: 'POST', body: cuerpo() });
    await vi.advanceTimersByTimeAsync(1000);
    expect((await r).status).toBe(200);
    expect(g.llamadas).toHaveLength(2);
  });

  it('un segundo 429 no se reintenta: error amable, evento de demanda y aviso de saturación al chat', async () => {
    const g = fetchGuion([() => limite(429, { 'retry-after': '1' }), () => limite(429, { 'retry-after': '4' })]);
    const eventos: EventoCola[] = [];
    const avisos: AvisoCola[] = [];
    const f = envolverFetch(g.fn, { proveedor: 'deepseek', limitador: lim(), turno: { traceId: TRACE, alEsperar: (e) => { eventos.push(e); }, avisar: (a) => avisos.push(a) } });
    const r = f('u', { method: 'POST', body: cuerpo() }).catch((e) => e);
    await vi.advanceTimersByTimeAsync(1000);
    const e = await r;
    expect(e).toBeInstanceOf(ErrorCola);
    expect(e.message).toBe('Hay mucha demanda; vuelve a intentar en 4 segundos.');
    expect(g.llamadas).toHaveLength(2);
    expect(eventos.map((x) => x.motivo)).toEqual(['reintento_429', 'demanda']);
    expect(avisos.at(-1)).toEqual({ estado: 'saturado', segundos: 4 });
  });

  it('si el proveedor pide esperar más que el tope, no reintenta: error amable directo', async () => {
    const g = fetchGuion([() => limite(429, { 'retry-after': '90' })]);
    const f = envolverFetch(g.fn, { proveedor: 'groq', limitador: lim(), reintentoMaxMs: 10000 });
    const e = await f('u', { method: 'POST', body: cuerpo() }).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorCola);
    expect(e.segundos).toBe(90);
    expect(g.llamadas).toHaveLength(1);
  });

  it('el usage real de la respuesta corrige la ventana de tokens', async () => {
    const l = crearLimitador({ concurrencia: 2, rpm: 100, tpm: 1e9, esperaMaxMs: 20000 });
    const g = fetchGuion([() => ok({ prompt_tokens: 40, completion_tokens: 2, total_tokens: 42 })]);
    const f = envolverFetch(g.fn, { proveedor: 'deepseek', limitador: l });
    const r = await f('u', { method: 'POST', body: cuerpo(3000, 500) });
    expect(((await r.json()) as { usage: { total_tokens: number } }).usage.total_tokens).toBe(42); // el cuerpo sigue legible para el SDK
    expect(l.estado()).toMatchObject({ enVuelo: 0, tokensVentana: 42 });
  });

  it('timeout de cola: el turno recibe el error amable y el evento de demanda', async () => {
    const l = crearLimitador({ concurrencia: 1, rpm: 100, tpm: 1e9, esperaMaxMs: 3000 });
    await l.adquirir(1); // alguien ocupa el único lugar
    const g = fetchGuion([() => ok()]);
    const eventos: EventoCola[] = [];
    const f = envolverFetch(g.fn, { proveedor: 'deepseek', limitador: l, turno: { traceId: TRACE, alEsperar: (e) => { eventos.push(e); } } });
    const r = f('u', { method: 'POST', body: cuerpo() }).catch((e) => e);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await r).toBeInstanceOf(ErrorCola);
    expect(g.llamadas).toHaveLength(0);
    expect(eventos).toEqual([expect.objectContaining({ motivo: 'demanda', causa: 'espera_maxima', esperaMs: 3000 })]);
  });

  it('una espera larga en cola avisa al chat a los 1,5 s, registra la espera y luego avisa que siguió', async () => {
    const l = crearLimitador({ concurrencia: 1, rpm: 100, tpm: 1e9, esperaMaxMs: 20000 });
    const ocupado = await l.adquirir(1);
    const g = fetchGuion([() => ok()]);
    const avisos: AvisoCola[] = [];
    const eventos: EventoCola[] = [];
    const f = envolverFetch(g.fn, { proveedor: 'deepseek', limitador: l, turno: { traceId: TRACE, avisar: (a) => avisos.push(a), alEsperar: (e) => { eventos.push(e); } } });
    const r = f('u', { method: 'POST', body: cuerpo() });
    await vi.advanceTimersByTimeAsync(1499);
    expect(avisos).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(avisos).toEqual([{ estado: 'en_cola' }]);
    await vi.advanceTimersByTimeAsync(1000);
    ocupado.liberar();
    expect((await r).status).toBe(200);
    expect(avisos).toEqual([{ estado: 'en_cola' }, { estado: 'listo' }]);
    expect(eventos).toEqual([expect.objectContaining({ motivo: 'espera_cola', esperaMs: 2500, reintento: false })]);
  });

  it('una espera corta no avisa ni registra nada', async () => {
    const g = fetchGuion([() => ok()]);
    const alEsperar = vi.fn();
    const avisar = vi.fn();
    const f = envolverFetch(g.fn, { proveedor: 'deepseek', limitador: lim(), turno: { traceId: TRACE, alEsperar, avisar } });
    await f('u', { method: 'POST', body: cuerpo() });
    expect(alEsperar).not.toHaveBeenCalled();
    expect(avisar).not.toHaveBeenCalled();
  });
});

describe('contexto del turno (AsyncLocalStorage)', () => {
  it('conTurnoCola y entrarTurnoCola hacen visible el turno a las llamadas posteriores', async () => {
    expect(turnoColaActual()).toBeUndefined();
    await conTurnoCola({ traceId: TRACE }, async () => {
      await Promise.resolve();
      expect(turnoColaActual()?.traceId).toBe(TRACE);
    });
    await (async () => {
      entrarTurnoCola({ traceId: 'otro' });
      await new Promise((x) => setTimeout(x, 1));
      expect(turnoColaActual()?.traceId).toBe('otro');
    })();
  });
});

describe('configuración por entorno', () => {
  it('valores por defecto prudentes y sobreescribibles por proveedor', () => {
    const groq = limitesDesdeEntorno('groq', {});
    expect(groq.rpm).toBeLessThan(30); // el plan gratuito de Groq son 30 RPM
    expect(groq.tpm).toBeLessThan(8000); // y 8000 TPM para gpt-oss-120b
    expect(limitesDesdeEntorno('groq', { COLA_GROQ_RPM: '10', COLA_GROQ_TPM: 'x' })).toMatchObject({ rpm: 10, tpm: groq.tpm });
    expect(limitesDesdeEntorno('deepseek', { COLA_DEEPSEEK_CONCURRENCIA: '7' }).concurrencia).toBe(7);
    expect(limitesDesdeEntorno('jev', {}).esperaMaxMs).toBeLessThan(3000); // Jev tiene tope de 3 s (D27)
  });
});

describe('integración: proveedores del agente, Jev y decision_log', () => {
  afterEach(() => { reiniciarLimitadores(); });

  it('modelosDesdeEntorno con turno: el 429 de DeepSeek se absorbe y queda como evento cola con el trace_id', async () => {
    const g = fetchGuion([() => limite(429, { 'retry-after-ms': '50' }), () => ok({ prompt_tokens: 10, completion_tokens: 1, total_tokens: 11 })]);
    const eventos: EventoDecision[] = [];
    const { principal } = modelosDesdeEntorno({ DEEPSEEK_API_KEY: 'k-falsa' }, {
      ctx: { traceId: TRACE, apoderadoId: APODERADO, sesionTipo: 'prueba' }, registro: { registrar: (e) => { eventos.push(e); } }, fetchBase: g.fn,
    });
    const r = await generateText({ model: principal, prompt: 'hola', maxRetries: 0 });
    expect(r.text).toBe('hola');
    expect(g.llamadas).toHaveLength(2);
    expect(eventos).toEqual([expect.objectContaining({
      tipo: 'cola', traceId: TRACE, apoderadoId: APODERADO, sesionTipo: 'prueba', latenciaMs: 50,
      detalle: expect.objectContaining({ proveedor: 'deepseek', motivo: 'reintento_429', esperaMs: 50, reintento: true }),
    })]);
  });

  it('el reintento cuelga un span cola.<proveedor> con atributos step.cola.* en la traza abierta del turno', async () => {
    const spans: { nombre: string; tipo: string; atributos?: Record<string, unknown>; fin?: Record<string, unknown> }[] = [];
    const turnoTraza: TurnoTraza = {
      span: (nombre, tipo, _e, atributos) => { const s: (typeof spans)[number] = { nombre, tipo, atributos }; spans.push(s); return { fin: (x) => { s.fin = x?.atributos; } }; },
      fin: () => {},
    };
    publicarTurno(TRACE, turnoTraza);
    try {
      const g = fetchGuion([() => limite(429, { 'retry-after-ms': '20' }), () => ok()]);
      const { principal } = modelosDesdeEntorno({ DEEPSEEK_API_KEY: 'k-falsa' }, { ctx: { traceId: TRACE, apoderadoId: APODERADO, sesionTipo: 'prueba' }, fetchBase: g.fn });
      await generateText({ model: principal, prompt: 'hola', maxRetries: 0 });
    } finally { retirarTurno(TRACE); }
    expect(spans).toEqual([expect.objectContaining({
      nombre: 'cola.deepseek', tipo: 'CHAIN',
      fin: { 'step.cola.proveedor': 'deepseek', 'step.cola.motivo': 'reintento_429', 'step.cola.espera_ms': 20, 'step.cola.reintento': true, 'step.cola.status': 429 },
    })]);
  });

  it('el cliente de Jev desde el entorno pasa por la cola (un 429 corto se reintenta)', async () => {
    const respuesta = () => new Response(JSON.stringify({ answers: { intencion: { choice: 'notas', confidence: 0.9, probabilities: {} } } }), { status: 200 });
    const g = fetchGuion([() => limite(429, { 'retry-after-ms': '30' }), respuesta]);
    const jev = clienteJevDesdeEntorno({ JEV_API_KEY: 'k-falsa' }, { fetch: g.fn });
    expect((await jev.clasificar('¿notas?', { notas: 'notas' })).categoria).toBe('notas');
    expect(g.llamadas).toHaveLength(2);
  });

  it('el evento cola entra en decision_log con tipos que el CHECK de 003 admite (modelo, o ruteo/jev si es Jev)', () => {
    const base = { traceId: TRACE, instante: '2026-11-27T10:00:00.000Z', tipo: 'cola' as const, apoderadoId: APODERADO, sesionTipo: 'prueba' as const, latenciaMs: 2500 };
    const m = eventoAFila({ ...base, detalle: { proveedor: 'deepseek', motivo: 'espera_cola', esperaMs: 2500, reintento: false } }, 'sal');
    expect(m).toMatchObject({ tipo: 'modelo', capa: 'modelo', actor: 'agente', latencia_ms: 2500, decision: { evento: 'cola', proveedor: 'deepseek', motivo: 'espera_cola' } });
    const j = eventoAFila({ ...base, detalle: { proveedor: 'jev', motivo: 'reintento_429', esperaMs: 30, reintento: true } }, 'sal');
    expect(j).toMatchObject({ tipo: 'ruteo', capa: 'jev', actor: 'jev' });
  });
});
