// 019 · recorrido por el chat real (responderChat): el fetch global simula a DeepSeek; el stream lleva el aviso de cola y el registro el evento.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reiniciarLimitadores } from '@/modules/cola';
import { responderChat } from '@/modules/portal';
import type { EventoDecision } from '@/modules/agent';
import type { Pool } from '@/modules/db';
import { CTX_DOS_HIJOS, lmsDoble } from './dobles';

const respuestaDeepSeek = (texto: string) => new Response(JSON.stringify({
  id: 'x', object: 'chat.completion', created: 1, model: 'deepseek-flash',
  choices: [{ index: 0, message: { role: 'assistant', content: texto }, finish_reason: 'stop' }],
  usage: { prompt_tokens: 900, completion_tokens: 12, total_tokens: 912 },
}), { status: 200, headers: { 'content-type': 'application/json' } });

async function partesDelStream(r: Response) {
  const t = await r.text();
  return t.split('\n').filter((l) => l.startsWith('data: ') && l !== 'data: [DONE]').map((l) => JSON.parse(l.slice(6)) as { type: string; data?: unknown; errorText?: string });
}

const turno = (eventos: EventoDecision[], entorno: Record<string, string>) => responderChat({
  ctx: { ...CTX_DOS_HIJOS, traceId: crypto.randomUUID() },
  mensajes: [{ role: 'user', content: '¿qué dice el reglamento sobre las tardanzas?' }],
  deps: { lms: lmsDoble().lms, pool: {} as Pool, registro: { registrar: (e) => { eventos.push(e); } } },
  env: { DEEPSEEK_API_KEY: 'k-falsa', ...entorno },
});

describe('chat con cola', () => {
  afterEach(() => { vi.unstubAllGlobals(); reiniciarLimitadores(); });

  it('un 429 de 1,6 s: el padre ve «en cola» y luego la respuesta; decision_log recibe el evento cola con el trace_id', async () => {
    const llamadas: number[] = [];
    vi.stubGlobal('fetch', vi.fn(async () => {
      llamadas.push(Date.now());
      return llamadas.length === 1
        ? new Response('{}', { status: 429, headers: { 'retry-after-ms': '1600' } })
        : respuestaDeepSeek('Según el reglamento, tres tardanzas cuentan como una falta.');
    }));
    const eventos: EventoDecision[] = [];
    const partes = await partesDelStream(turno(eventos, {}));
    const avisos = partes.filter((p) => p.type === 'data-cola').map((p) => p.data);
    expect(avisos).toEqual([{ estado: 'en_cola' }, { estado: 'listo' }]);
    expect(partes.some((p) => p.type === 'text-delta')).toBe(true);
    expect(llamadas).toHaveLength(2);
    const cola = eventos.filter((e) => e.tipo === 'cola');
    expect(cola).toEqual([expect.objectContaining({ apoderadoId: CTX_DOS_HIJOS.apoderadoId, detalle: expect.objectContaining({ proveedor: 'deepseek', motivo: 'reintento_429', esperaMs: 1600 }) })]);
    expect(cola[0]!.traceId).toBe(eventos.find((e) => e.tipo === 'modelo')?.traceId);
  }, 15000);

  it('dos 429 seguidos sin respaldo: el stream termina en error y el aviso dice cuántos segundos esperar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 429, headers: { 'retry-after': '1' } })));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const eventos: EventoDecision[] = [];
    const partes = await partesDelStream(turno(eventos, {}));
    expect(partes.filter((p) => p.type === 'data-cola').at(-1)?.data).toEqual({ estado: 'saturado', segundos: 1 });
    expect(partes.some((p) => p.type === 'error')).toBe(true);
    expect(eventos.filter((e) => e.tipo === 'cola').map((e) => e.detalle.motivo)).toEqual(['reintento_429', 'demanda']);
  }, 15000);
});
