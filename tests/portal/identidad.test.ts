// R1, R4, R9: provisión idempotente, identidad por Google y por la puerta, y contexto del agente armado desde la sesión.
import { afterAll, describe, expect, inject, it } from 'vitest';
import { crearClienteLms } from '@/modules/lms';
import {
  apoderadoIdDesdeLms, provisionarApoderados, resolverApoderadoPorEmail, resolverPersonaPrueba, SLUGS_PERSONAS, type SesionStep,
} from '@/modules/auth';
import { contextoDesdeSesion, ErrorPortal } from '@/modules/portal';
import { admin, poolApp } from '../apoyo/entorno';

const lms = crearClienteLms({ baseUrl: inject('lmsBaseUrl'), serviceKey: inject('lmsServiceKey') });
const base = inject('baseDatos');
const pool = poolApp(base);
const deps = { lms, pool };
afterAll(() => pool.end());

describe('provisión (R9, D38)', () => {
  it('es idempotente: dos corridas dejan los mismos apoderados y vínculos', async () => {
    const a = await admin(base);
    try {
      const cuenta = async () => (await a.query<{ n: string; v: string }>(
        'select (select count(*) from apoderados) as n, (select count(*) from apoderado_alumno) as v')).rows[0]!;
      const antes = await cuenta();
      const r = await provisionarApoderados({ lms, admin: a, cuentas: [], slugs: SLUGS_PERSONAS });
      const despues = await cuenta();
      expect(despues).toEqual(antes);
      expect(r.apoderados).toBe(SLUGS_PERSONAS.length);
      expect(r.noEncontrados).toEqual([]);
      // apoderado-01 tiene dos hijos en el LMS y dos vínculos en step
      const v = await a.query('select alumno_lms_ref from apoderado_alumno where apoderado_id = $1 order by 1', [apoderadoIdDesdeLms('gua-01')]);
      expect(v.rows.map((x) => x.alumno_lms_ref)).toEqual(['alu-01', 'alu-02']);
    } finally { await a.end(); }
  });

  it('el id de step se deriva del LMS de forma estable (uuid v5)', () => {
    expect(apoderadoIdDesdeLms('gua-01')).toBe(apoderadoIdDesdeLms('gua-01'));
    expect(apoderadoIdDesdeLms('gua-01')).not.toBe(apoderadoIdDesdeLms('gua-02'));
    expect(apoderadoIdDesdeLms('gua-01')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('identidad (R1)', () => {
  it('un correo del LMS provisionado en step abre sesión google sin ids de alumno', async () => {
    const s = await resolverApoderadoPorEmail('Padre01@step.test', deps);
    expect(s).toMatchObject({ rol: 'apoderado', lmsApoderadoId: 'gua-01', apoderadoId: apoderadoIdDesdeLms('gua-01'), sesionTipo: 'google' });
    expect(JSON.stringify(s)).not.toMatch(/alu-/);
  });

  it('un correo desconocido, o del LMS pero sin provisionar en step, no abre sesión', async () => {
    expect(await resolverApoderadoPorEmail('nadie@ejemplo.test', deps)).toBeNull();
    expect(await resolverApoderadoPorEmail('padre07@step.test', deps)).toBeNull();
  });

  it('la puerta resuelve personas simuladas y secretaría, siempre como sesión de prueba', async () => {
    expect(await resolverPersonaPrueba('apoderado-01', deps)).toMatchObject({ rol: 'apoderado', lmsApoderadoId: 'gua-01', sesionTipo: 'prueba' });
    expect(await resolverPersonaPrueba('secretaria', deps)).toMatchObject({ rol: 'secretaria', sesionTipo: 'prueba' });
    expect(await resolverPersonaPrueba('apoderado-07', deps)).toBeNull();
  });
});

describe('contexto del agente desde la sesión (R4)', () => {
  it('trae los hijos del LMS cruzados con los vínculos de step y un traceId nuevo por turno', async () => {
    const s = (await resolverPersonaPrueba('apoderado-01', deps)) as Extract<SesionStep, { rol: 'apoderado' }>;
    const c1 = await contextoDesdeSesion(s, deps);
    const c2 = await contextoDesdeSesion(s, deps);
    expect(c1.hijos.map((h) => h.alumnoId)).toEqual(['alu-01', 'alu-02']);
    expect(c1.hijos[0]!.alias?.length).toBeGreaterThan(0);
    expect(c1).toMatchObject({ apoderadoId: s.apoderadoId, lmsApoderadoId: 'gua-01', sesionTipo: 'prueba' });
    expect(c1.traceId).not.toBe(c2.traceId);
  });

  it('rechaza una sesión cuyo apoderado de step no corresponde al apoderado del LMS', async () => {
    const s = (await resolverPersonaPrueba('apoderado-01', deps)) as Extract<SesionStep, { rol: 'apoderado' }>;
    await expect(contextoDesdeSesion({ ...s, lmsApoderadoId: 'gua-02' }, deps)).rejects.toBeInstanceOf(ErrorPortal);
  });
});

// Hallazgo 4 (QA D): el cruce hijos del LMS × vínculos de step no tenía prueba y la mutación que lo quitaba sobrevivía.
describe('vínculo apoderado-alumno en step (hallazgo 4, D38)', () => {
  it('si el administrador borra el vínculo de un hijo en step, ese hijo desaparece del contexto aunque el LMS siga diciendo que es suyo', async () => {
    const s = (await resolverPersonaPrueba('apoderado-01', deps)) as Extract<SesionStep, { rol: 'apoderado' }>;
    expect((await lms.hijosDeApoderado('gua-01')).map((h) => h.id)).toEqual(['alu-01', 'alu-02']); // el LMS no cambia
    expect((await contextoDesdeSesion(s, deps)).hijos.map((h) => h.alumnoId)).toEqual(['alu-01', 'alu-02']);
    const a = await admin(base);
    try {
      const fila = (await a.query('select id, parentesco, permisos from apoderado_alumno where apoderado_id = $1 and alumno_lms_ref = $2', [s.apoderadoId, 'alu-02'])).rows[0]!;
      await a.query('delete from apoderado_alumno where id = $1', [fila.id]);
      try {
        const sin = await contextoDesdeSesion(s, deps);
        expect(sin.hijos.map((h) => h.alumnoId)).toEqual(['alu-01']);
        // y no se les puede leer nada: el contexto es lo único que el servidor usa para resolver al hijo
        expect(JSON.stringify(sin)).not.toContain('alu-02');
      } finally {
        await a.query('insert into apoderado_alumno (id, apoderado_id, alumno_lms_ref, parentesco, permisos) values ($1, $2, $3, $4, $5)',
          [fila.id, s.apoderadoId, 'alu-02', fila.parentesco, fila.permisos]);
      }
    } finally { await a.end(); }
    expect((await contextoDesdeSesion(s, deps)).hijos.map((h) => h.alumnoId)).toEqual(['alu-01', 'alu-02']);
  });

  it('un vínculo que existe en step pero el LMS no lo reconoce tampoco entra', async () => {
    const s = (await resolverPersonaPrueba('apoderado-01', deps)) as Extract<SesionStep, { rol: 'apoderado' }>;
    const a = await admin(base);
    try {
      await a.query("insert into apoderado_alumno (apoderado_id, alumno_lms_ref, parentesco) values ($1, $2, 'otro')", [s.apoderadoId, 'alu-99']);
      try { expect((await contextoDesdeSesion(s, deps)).hijos.map((h) => h.alumnoId)).toEqual(['alu-01', 'alu-02']); }
      finally { await a.query('delete from apoderado_alumno where apoderado_id = $1 and alumno_lms_ref = $2', [s.apoderadoId, 'alu-99']); }
    } finally { await a.end(); }
  });
});
