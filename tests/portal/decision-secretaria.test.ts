// 008 R16 (corrección tras K): la aprobación o el rechazo de secretaría deja su fila en decision_log, con la sesión real y el trace_id de la solicitud.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { crearClienteLms } from '@/modules/lms';
import { resolverPersonaPrueba, type SesionStep } from '@/modules/auth';
import { crearRutasPortal } from '@/modules/portal';
import { registroDecisionesPg } from '@/modules/trace';
import { admin, poolApp } from '../apoyo/entorno';

const lms = crearClienteLms({ baseUrl: inject('lmsBaseUrl'), serviceKey: inject('lmsServiceKey') });
const base = inject('baseDatos');
const pool = poolApp(base);
const ENV = { STEP_TEST_AUTH: '1', NODE_ENV: 'development', STEP_MODELO_SIMULADO: '1' };
afterAll(() => pool.end());

const registro = registroDecisionesPg(pool, { sal: 'sal-de-prueba' });
const rutas = (s: SesionStep) => crearRutasPortal({ sesion: async () => s, lms, pool, env: ENV, registro });
const post = (cuerpo: unknown) =>
  new Request('http://localhost:3000/api/x', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', host: 'localhost:3000' }, body: JSON.stringify(cuerpo) });
async function filas(sql: string, params: unknown[] = []) {
  const a = await admin(base);
  try { return (await a.query(sql, params)).rows; } finally { await a.end(); }
}
async function faltaLibre(alumnoId: string, lmsApo: string) {
  const a = await lms.asistencia(alumnoId, lmsApo);
  const ocupadas = new Set((await lms.justificaciones(alumnoId, lmsApo)).filter((j) => j.status !== 'rechazada').map((j) => j.date));
  const f = a.records.find((r) => r.status === 'falta' && !ocupadas.has(r.date));
  if (!f) throw new Error('la semilla no dejó faltas libres');
  return f.date;
}

let apo02: SesionStep, secretaria: SesionStep;
beforeAll(async () => {
  apo02 = (await resolverPersonaPrueba('apoderado-02', { lms, pool }))!;
  secretaria = (await resolverPersonaPrueba('secretaria', { lms, pool }))!;
});

async function solicitudPendiente(clave: string) {
  const [h] = await lms.hijosDeApoderado('gua-02');
  const fecha = await faltaLibre(h!.id, 'gua-02');
  const c = await rutas(apo02).confirmarJustificacion(post({ hijo: h!.givenName, fecha, motivo: 'Cita médica', confirmado: true, claveIdempotencia: clave }));
  expect(c.status).toBe(201);
  return (await c.json()).solicitud as { id: string };
}

describe('R16 decisión de secretaría en decision_log', () => {
  it('aprobar deja una fila de escritura con actor secretaría y el trace_id de la confirmación del padre', async () => {
    const s = await solicitudPendiente('k-ds-1');
    const [conf] = await filas("select trace_id::text as t from decision_log where decision->>'solicitudId' = $1 and actor = 'agente'", [s.id]);
    expect(conf).toBeDefined();
    const d = await rutas(secretaria).decidirJustificacion(post({ decision: 'aprobada', comentario: 'Constancia médica recibida' }), s.id);
    expect(d.status).toBe(200);
    const r = await filas("select trace_id::text as t, actor, sesion_tipo, capa, tipo, herramienta, decision, evidencia from decision_log where decision->>'solicitudId' = $1 and actor = 'secretaria'", [s.id]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ t: conf!.t, actor: 'secretaria', sesion_tipo: 'prueba', capa: 'escritura', tipo: 'escritura', herramienta: 'decision_de_secretaria' });
    expect(r[0].decision).toMatchObject({ evento: 'decision_secretaria', decision: 'aprobada' });
    // D36: el comentario es texto libre de una persona; en el registro va solo que lo hubo.
    expect(JSON.stringify(r[0])).not.toContain('Constancia');
  });

  it('el sesion_tipo es el de la sesión de secretaría, no un valor fijo (rechazo con sesión google)', async () => {
    const s = await solicitudPendiente('k-ds-2');
    const google = { ...secretaria, sesionTipo: 'google' } as unknown as SesionStep;
    const d = await rutas(google).decidirJustificacion(post({ decision: 'rechazada', comentario: 'No adjuntó constancia' }), s.id);
    expect(d.status).toBe(200);
    const r = await filas("select sesion_tipo, decision->>'decision' as dec from decision_log where decision->>'solicitudId' = $1 and actor = 'secretaria'", [s.id]);
    expect(r).toEqual([{ sesion_tipo: 'google', dec: 'rechazada' }]);
  });
});
