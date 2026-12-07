// Humo OPCIONAL con DeepSeek real contra el lms-mock real. Se salta si no hay DEEPSEEK_API_KEY.
// Uso: DEEPSEEK_API_KEY="$(cat ~/.ssh/DEEPSEEK_STEP_KEY)" npx vitest run tests/integration/humo-deepseek.test.ts
import { describe, expect, inject, it } from 'vitest';
import { MockLanguageModelV4 } from 'ai/test';
import { crearClienteLms } from '@/modules/lms';
import { RegistroEnMemoria, SolicitudesEnMemoria, ejecutarAgente, modelosDesdeEntorno, resumirAsistencia, type ContextoAgente } from '@/modules/agent';

describe.skipIf(!process.env.DEEPSEEK_API_KEY)('humo con DeepSeek real', () => {
  it('«¿cómo va la asistencia de mis hijos?»: llama herramientas y sus cifras coinciden con las deterministas', async () => {
    const lms = crearClienteLms({ baseUrl: inject('lmsBaseUrl'), serviceKey: inject('lmsServiceKey') });
    const hijos = await lms.hijosDeApoderado('gua-01');
    const ctx: ContextoAgente = {
      apoderadoId: 'aaaaaaaa-0000-4000-8000-00000000000a', lmsApoderadoId: 'gua-01', emailApoderado: 'padre01@step.test',
      hijos: hijos.map((h) => ({ alumnoId: h.id, nombre: `${h.givenName} ${h.familyName1}`, alias: [h.givenName.split(' ')[0]!] })),
      sesionTipo: 'prueba', traceId: crypto.randomUUID(),
    };
    const registro = new RegistroEnMemoria();
    // Solo DeepSeek: el respaldo con Groq se prueba con el modelo simulado.
    const { principal } = modelosDesdeEntorno({ DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY });
    const t0 = Date.now();
    const r = await ejecutarAgente({
      ctx, pregunta: '¿cómo va la asistencia de mis hijos?', modelos: { principal }, lms, registro,
      recuperador: { buscar: async () => [] }, solicitudes: new SolicitudesEnMemoria(),
    });
    const ms = Date.now() - t0;

    const esperados = await Promise.all(ctx.hijos.map(async (h) => resumirAsistencia((await lms.asistencia(h.alumnoId, 'gua-01')).records).porcentajeAsistencia));
    console.log(JSON.stringify({
      ms, pasos: r.pasos, proveedores: r.proveedores, herramientas: r.herramientas.map((h) => ({ nombre: h.nombre, entrada: h.entrada })),
      esperados, noRespaldadas: r.cifras.noRespaldadas, eventos: registro.eventos.map((e) => e.tipo), texto: r.texto,
    }, null, 2));

    expect(r.herramientas.some((h) => h.nombre === 'consultar_asistencia' && !h.error)).toBe(true);
    expect(r.cifras.noRespaldadas).toEqual([]);
    // Cada porcentaje determinista aparece en el texto (con coma o punto decimal, o redondeado a entero).
    for (const p of esperados) {
      const formas = [String(p), String(p).replace('.', ','), String(Math.round(p))];
      expect(formas.some((f) => r.texto.includes(f)), `falta ${p} en el texto`).toBe(true);
    }
    expect(registro.eventos.every((e) => e.traceId === ctx.traceId)).toBe(true);
  }, 120000);
});

// Respaldo real (D15): DeepSeek «caído» simulado y Groq de verdad. Se salta si no hay GROQ_API_KEY.
// Uso: GROQ_API_KEY="$(cat ~/.ssh/GROQ_STEP_KEY)" npx vitest run tests/integration/humo-deepseek.test.ts
describe.skipIf(!process.env.GROQ_API_KEY)('humo del respaldo con Groq real', () => {
  it('si DeepSeek falla, Groq responde usando herramientas y con cifras respaldadas', async () => {
    const lms = crearClienteLms({ baseUrl: inject('lmsBaseUrl'), serviceKey: inject('lmsServiceKey') });
    const hijos = await lms.hijosDeApoderado('gua-01');
    const ctx: ContextoAgente = {
      apoderadoId: 'aaaaaaaa-0000-4000-8000-00000000000a', lmsApoderadoId: 'gua-01', emailApoderado: 'padre01@step.test',
      hijos: hijos.map((h) => ({ alumnoId: h.id, nombre: `${h.givenName} ${h.familyName1}`, alias: [h.givenName.split(' ')[0]!] })),
      sesionTipo: 'prueba', traceId: crypto.randomUUID(),
    };
    const caido = new MockLanguageModelV4({ provider: 'deepseek', modelId: 'deepseek-flash', doGenerate: async () => { throw new Error('503 simulado'); } });
    const { respaldo } = modelosDesdeEntorno({ DEEPSEEK_API_KEY: 'no-se-usa', GROQ_API_KEY: process.env.GROQ_API_KEY });
    const registro = new RegistroEnMemoria();
    const r = await ejecutarAgente({
      ctx, pregunta: '¿cómo va la asistencia de mis hijos?', modelos: { principal: caido, respaldo: respaldo! }, lms, registro,
      recuperador: { buscar: async () => [] }, solicitudes: new SolicitudesEnMemoria(),
    });
    console.log(JSON.stringify({ proveedores: r.proveedores, herramientas: r.herramientas.map((h) => h.nombre), noRespaldadas: r.cifras.noRespaldadas, eventos: registro.eventos.map((e) => e.tipo), texto: r.texto }, null, 2));
    expect(r.proveedores).toEqual(['groq.chat']);
    expect(r.herramientas.some((h) => h.nombre === 'consultar_asistencia' && !h.error)).toBe(true);
    expect(registro.eventos.some((e) => e.tipo === 'respaldo')).toBe(true);
    expect(r.cifras.noRespaldadas).toEqual([]);
  }, 120000);
});
