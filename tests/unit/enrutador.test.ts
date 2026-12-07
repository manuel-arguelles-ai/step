// 009 · R1 y R3: cliente de Jev y enrutador con umbral. Todo con dobles: aquí no se llama a Jev de verdad.
import { describe, expect, it } from 'vitest';
import {
  ErrorJev, INTENCIONES, UMBRAL_POR_DEFECTO, clienteJevDesdeEntorno, crearClienteJev, crearEnrutador, type ClienteJev,
} from '@/modules/intent-router';

const CLAVE = 'clave-de-prueba-que-nunca-debe-salir-en-un-error';
const respuesta = (choice: string, confidence: number) => ({
  model: 'jev-1.14.0',
  answers: { intencion: { type: 'choice', choice, confidence, probabilidades_ignoradas: 1, probabilities: { [choice]: confidence } } },
  usage: { input_tokens: 10, output_tokens: 5 },
});

function fetchFalso(cuerpo: unknown, estado = 200) {
  const llamadas: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    llamadas.push({ url: String(url), init: init ?? {} });
    return new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), { status: estado, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { fn, llamadas };
}

function jevFijo(categoria: string, probabilidad: number): ClienteJev & { recibidos: { texto: string; categorias: Record<string, string> }[] } {
  const recibidos: { texto: string; categorias: Record<string, string> }[] = [];
  return {
    recibidos,
    async clasificar(texto, categorias) { recibidos.push({ texto, categorias }); return { categoria, probabilidad, probabilidades: { [categoria]: probabilidad }, modelo: 'jev-1.14.0' }; },
  };
}

describe('R1 cliente de Jev', () => {
  it('manda la definición de CADA categoría en los criterios, la clave solo en la cabecera y el modelo jev-latest', async () => {
    const f = fetchFalso(respuesta('notas', 0.93));
    const jev = crearClienteJev({ apiKey: CLAVE, fetch: f.fn });
    const r = await jev.clasificar('¿cómo van sus notas?', INTENCIONES);
    expect(r).toMatchObject({ categoria: 'notas', probabilidad: 0.93 });
    const { url, init } = f.llamadas[0]!;
    expect(url).toBe('https://api.typesafe.ai/v1/systemone');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${CLAVE}`);
    const cuerpo = JSON.parse(String(init.body));
    expect(cuerpo.model).toBe('jev-latest');
    expect(cuerpo.state).toBe('¿cómo van sus notas?');
    expect(cuerpo.questions.intencion.type).toBe('choice');
    expect(cuerpo.questions.intencion.criteria).toEqual(INTENCIONES);
    expect(Object.keys(cuerpo.questions.intencion.criteria)).toEqual(expect.arrayContaining(['asistencia', 'notas', 'silabo', 'fortalezas', 'politicas', 'justificacion', 'mensaje_hijo', 'saludo', 'fuera_de_alcance']));
    expect(JSON.stringify(cuerpo)).not.toContain(CLAVE);
  });

  it('una respuesta que no cumple el contrato es ErrorJev de tipo contrato', async () => {
    const jev = crearClienteJev({ apiKey: CLAVE, fetch: fetchFalso({ answers: { intencion: { choice: 'notas', confidence: 7 } } }).fn });
    await expect(jev.clasificar('hola', INTENCIONES)).rejects.toMatchObject({ name: 'ErrorJev', tipo: 'contrato' });
  });

  it('HTTP 500 es tipo http con el estado; el mensaje del error no contiene la clave', async () => {
    const jev = crearClienteJev({ apiKey: CLAVE, fetch: fetchFalso({ error: `fallo con ${CLAVE}` }, 500).fn });
    const e = await jev.clasificar('hola', INTENCIONES).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorJev);
    expect(e).toMatchObject({ tipo: 'http', status: 500 });
    expect(String(e.message)).not.toContain(CLAVE);
  });

  it('un corte de red es tipo red y una espera larga es tipo tiempo', async () => {
    const caido = crearClienteJev({ apiKey: CLAVE, fetch: (async () => { throw new TypeError('fetch failed'); }) as typeof fetch });
    await expect(caido.clasificar('hola', INTENCIONES)).rejects.toMatchObject({ tipo: 'red' });
    const colgado = crearClienteJev({
      apiKey: CLAVE, timeoutMs: 40,
      fetch: ((_u: unknown, init?: RequestInit) => new Promise((_ok, mal) => { init?.signal?.addEventListener('abort', () => mal(init.signal!.reason)); })) as typeof fetch,
    });
    await expect(colgado.clasificar('hola', INTENCIONES)).rejects.toMatchObject({ tipo: 'tiempo' });
  });

  it('sin JEV_API_KEY: error de configuración tipado', () => {
    expect(() => clienteJevDesdeEntorno({})).toThrowError(ErrorJev);
    expect(() => clienteJevDesdeEntorno({ JEV_API_KEY: CLAVE })).not.toThrow();
  });
});

describe('R1 y R3 enrutador: umbral y caídas', () => {
  it('el umbral por defecto es 0,8 (D27)', () => { expect(UMBRAL_POR_DEFECTO).toBe(0.8); });

  it('0,79 decide el LLM y 0,8 va con pista', async () => {
    const bajo = await crearEnrutador({ jev: jevFijo('notas', 0.79) }).enrutar('¿cómo va?');
    expect(bajo).toMatchObject({ modo: 'modelo', motivo: 'bajo_umbral', candidata: 'notas', probabilidad: 0.79, umbral: 0.8 });
    expect(bajo.intencion).toBeUndefined();
    const justo = await crearEnrutador({ jev: jevFijo('notas', 0.8) }).enrutar('¿cómo van sus notas?');
    expect(justo).toMatchObject({ modo: 'jev', motivo: 'umbral_alcanzado', intencion: 'notas', probabilidad: 0.8 });
  });

  it('el umbral es configurable', async () => {
    const r = await crearEnrutador({ jev: jevFijo('notas', 0.85), umbral: 0.9 }).enrutar('¿notas?');
    expect(r).toMatchObject({ modo: 'modelo', umbral: 0.9 });
  });

  it('pasa siempre el catálogo completo de definiciones', async () => {
    const jev = jevFijo('asistencia', 0.95);
    await crearEnrutador({ jev }).enrutar('¿faltó mi hijo?');
    expect(jev.recibidos[0]!.categorias).toEqual(INTENCIONES);
  });

  it('si Jev falla, decide el LLM y la caída queda descrita (sin stack ni clave)', async () => {
    const jev: ClienteJev = { async clasificar() { throw new ErrorJev('http', 'Jev respondió 503', 503); } };
    const r = await crearEnrutador({ jev }).enrutar('hola');
    expect(r).toMatchObject({ modo: 'modelo', motivo: 'caida_jev', error: 'http:503' });
  });

  it('si Jev tarda más de 3 s (aquí 40 ms), decide el LLM aunque el cliente ignore la cancelación', async () => {
    const jev: ClienteJev = { clasificar: () => new Promise(() => {}) };
    const t0 = Date.now();
    const r = await crearEnrutador({ jev, timeoutMs: 40 }).enrutar('hola');
    expect(r).toMatchObject({ modo: 'modelo', motivo: 'caida_jev', error: 'tiempo' });
    expect(Date.now() - t0).toBeLessThan(1000);
  });

  it('el tiempo máximo por defecto es 3 s', async () => {
    const { TIEMPO_JEV_MS } = await import('@/modules/intent-router');
    expect(TIEMPO_JEV_MS).toBe(3000);
  });

  it('una categoría fuera del catálogo se trata como categoria_desconocida (no como caída)', async () => {
    const r = await crearEnrutador({ jev: jevFijo('astrologia', 0.99) }).enrutar('hola');
    expect(r).toMatchObject({ modo: 'modelo', motivo: 'categoria_desconocida' });
  });
});
