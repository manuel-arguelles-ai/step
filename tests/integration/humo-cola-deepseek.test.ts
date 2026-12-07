// 019 · humo real (opcional, cuesta centavos): 7 preguntas a DeepSeek a la vez con concurrencia 2. Se salta sin DEEPSEEK_API_KEY.
// Muestra que las que esperan en cola quedan como evento `cola` (con la fila que iría a decision_log). Nunca imprimo la clave.
import { describe, expect, it } from 'vitest';
import { generateText } from 'ai';
import { modelosDesdeEntorno, type EventoDecision } from '@/modules/agent';
import { reiniciarLimitadores } from '@/modules/cola';
import { eventoAFila } from '@/modules/trace';

const N = 7;

describe.skipIf(!process.env.DEEPSEEK_API_KEY)('humo cola · DeepSeek real', () => {
  it(`${N} peticiones concurrentes con COLA_DEEPSEEK_CONCURRENCIA=2: todas responden y las que esperan quedan registradas`, async () => {
    reiniciarLimitadores();
    const eventos: EventoDecision[] = [];
    const t0 = Date.now();
    const resultados = await Promise.all(Array.from({ length: N }, async (_, i) => {
      const traceId = crypto.randomUUID();
      const { principal } = modelosDesdeEntorno(
        { DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY, COLA_DEEPSEEK_CONCURRENCIA: '2' },
        { ctx: { traceId, apoderadoId: '7c9e6679-7425-40de-944b-e07fc1f90ae7', sesionTipo: 'prueba' }, registro: { registrar: (e) => { eventos.push(e); } } },
      );
      const ti = Date.now();
      const r = await generateText({ model: principal, prompt: `Responde solo con el número ${i + 1}.`, maxOutputTokens: 300, maxRetries: 0 });
      return { i, ok: r.text.length > 0, ms: Date.now() - ti, tokens: r.usage.totalTokens, fin: r.finishReason };
    }));
    console.log(`[humo-cola] ${N} peticiones en ${Date.now() - t0} ms; por petición (ms, con la espera): ${resultados.map((r) => r.ms).join(', ')}`);
    for (const e of eventos) {
      const f = eventoAFila(e, 'sal');
      console.log(`[humo-cola] decision_log ← tipo=${f.tipo} capa=${f.capa} trace_id=${f.trace_id.slice(0, 8)}… latencia_ms=${f.latencia_ms} decision=${JSON.stringify(f.decision)}`);
    }
    expect(resultados.every((r) => r.ok)).toBe(true);
    expect(eventos.filter((e) => e.tipo === 'cola' && e.detalle.motivo === 'espera_cola').length).toBeGreaterThan(0);
    reiniciarLimitadores();
  }, 120000);
});
