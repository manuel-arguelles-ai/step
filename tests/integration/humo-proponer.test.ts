// Humo OPCIONAL: modo proponer con DeepSeek real. Se salta sin DEEPSEEK_API_KEY.
// Uso: DEEPSEEK_API_KEY="$(cat ~/.ssh/DEEPSEEK_STEP_KEY)" npx vitest run tests/integration/humo-proponer.test.ts --silent=false
import { describe, expect, inject, it } from 'vitest';
import { crearClienteLms } from '@/modules/lms';
import { RegistroEnMemoria, SolicitudesEnMemoria, ejecutarAgente, modelosDesdeEntorno, type ContextoAgente } from '@/modules/agent';

describe.skipIf(!process.env.DEEPSEEK_API_KEY)('proponer con DeepSeek real', () => {
  it('con hijo, fecha y motivo completos deja la propuesta en la primera respuesta', async () => {
    const lms = crearClienteLms({ baseUrl: inject('lmsBaseUrl'), serviceKey: inject('lmsServiceKey') });
    const hijos = await lms.hijosDeApoderado('gua-01');
    const ctx: ContextoAgente = {
      apoderadoId: 'aaaaaaaa-0000-4000-8000-00000000000a', lmsApoderadoId: 'gua-01', emailApoderado: 'padre01@step.test',
      hijos: hijos.map((h) => ({ alumnoId: h.id, nombre: `${h.givenName} ${h.familyName1}`, alias: [h.givenName.split(' ')[0]!] })),
      sesionTipo: 'prueba', traceId: crypto.randomUUID(),
    };
    let hijo: (typeof ctx.hijos)[number] | undefined; let fecha = '';
    for (const h of ctx.hijos) {
      const f = (await lms.asistencia(h.alumnoId, 'gua-01')).records.find((x) => x.status === 'falta');
      if (f) { hijo = h; fecha = f.date; break; }
    }
    expect(hijo).toBeTruthy();
    const { principal } = modelosDesdeEntorno({ DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY });
    const r = await ejecutarAgente({
      ctx, pregunta: `Quiero justificar la falta de ${hijo!.alias![0]} del ${fecha}: estuvo con fiebre.`, modelos: { principal }, lms,
      registro: new RegistroEnMemoria(), recuperador: { buscar: async () => [] }, solicitudes: new SolicitudesEnMemoria(), justificacion: 'proponer',
    });
    console.log(JSON.stringify({ pasos: r.pasos, herramientas: r.herramientas.map((h) => h.nombre), texto: r.texto }));
    expect(r.herramientas.some((h) => h.nombre === 'solicitar_justificacion' && !h.error)).toBe(true);
  }, 60_000);
});
