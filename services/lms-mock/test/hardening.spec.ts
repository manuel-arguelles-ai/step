import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { makeApp, KEY } from './helpers';
import { IsoDate } from '../../../contracts/lms';

let t: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => { t = await makeApp(); });
afterAll(async () => { await t.close(); });

const msg = { body: 'Hola' };

describe('H9 clave de servicio de la misma longitud', () => {
  it('una clave errónea con la misma longitud que la real da 401', async () => {
    const mala = KEY.slice(0, -1) + (KEY.endsWith('x') ? 'y' : 'x');
    expect(mala.length).toBe(KEY.length);
    expect(mala).not.toBe(KEY);
    expect((await t.http().get('/v1/students/alu-01').set('x-service-key', mala)).status).toBe(401);
  });
});

describe('H10 x-guardian-id vacío y rol apoderado', () => {
  it('x-guardian-id vacío cuenta como presente e inválido (no deja pasar)', async () => {
    for (const url of ['/v1/students/alu-01', '/v1/students/alu-01/courses', '/v1/guardians/gua-01/students']) {
      const r = await t.get(url, { 'x-guardian-id': '' });
      expect([400, 403], url).toContain(r.status);
    }
  });
  it('con x-role apoderado, sin x-guardian-id no se puede escribir un mensaje', async () => {
    const r = await t.post('/v1/students/alu-01/messages', msg, { 'x-role': 'apoderado' });
    expect([400, 403]).toContain(r.status);
    expect((await t.post('/v1/students/alu-01/messages', msg, { 'x-role': 'apoderado', 'x-guardian-id': '' })).status).toBeGreaterThanOrEqual(400);
  });
  it('con x-role apoderado, sin x-guardian-id tampoco se lee ni se justifica', async () => {
    expect([400, 403]).toContain((await t.get('/v1/students/alu-01/messages', { 'x-role': 'apoderado' })).status);
    expect([400, 403]).toContain((await t.get('/v1/students/alu-01', { 'x-role': 'apoderado' })).status);
    expect([400, 403]).toContain((await t.post('/v1/students/alu-01/absence-justifications', { date: '2026-03-02', reason: 'enfermo' }, { 'x-role': 'apoderado' })).status);
  });
  it('con x-role apoderado y el x-guardian-id correcto sigue funcionando', async () => {
    expect((await t.post('/v1/students/alu-01/messages', msg, { 'x-role': 'apoderado', 'x-guardian-id': 'gua-01' })).status).toBe(201);
  });
});

describe('H11 cuerpo demasiado grande', () => {
  it('10 MB devuelve 413 con cuerpo de error del contrato', async () => {
    const r = await t.post('/v1/students/alu-01/messages', { body: 'a'.repeat(10 * 1024 * 1024) }, { 'x-role': 'apoderado', 'x-guardian-id': 'gua-01' });
    expect(r.status).toBe(413);
    expect(r.body.error.code).toBeTypeOf('string');
  });
  it('JSON mal formado devuelve 400 y no 500', async () => {
    const r = await t.http().post('/v1/students/alu-01/messages').set({ 'x-service-key': KEY, 'x-role': 'apoderado', 'x-guardian-id': 'gua-01', 'content-type': 'application/json' }).send('{"body":');
    expect(r.status).toBe(400);
  });
});

describe('H12 consultas estrictas', () => {
  it('courseId[]=x se rechaza con 400', async () => {
    expect((await t.get('/v1/students/alu-01/grades?courseId[]=x')).status).toBe(400);
  });
  it('bimester solo acepta enteros decimales 1 a 4', async () => {
    for (const b of ['0x1', '1e0', '1.0', '+1', '%201', '01']) expect((await t.get(`/v1/students/alu-01/grades?bimester=${b}`)).status, b).toBe(400);
    expect((await t.get('/v1/students/alu-01/grades?bimester=2')).status).toBe(200);
  });
  it('parámetros desconocidos se rechazan con 400 en las tres consultas', async () => {
    expect((await t.get('/v1/students/alu-01/grades?foo=1')).status).toBe(400);
    expect((await t.get('/v1/students/alu-01/attendance?foo=1')).status).toBe(400);
    expect((await t.get('/v1/guardians?email=padre01@step.test&foo=1')).status).toBe(400);
  });
  it('email repetido (arreglo) se rechaza', async () => {
    expect((await t.get('/v1/guardians?email=a@step.test&email=b@step.test')).status).toBe(400);
  });
  it('fechas inexistentes del calendario se rechazan', async () => {
    for (const d of ['2026-02-30', '2026-13-01', '2026-04-31', '2026-00-10', '2025-02-29']) {
      expect((await t.get(`/v1/students/alu-01/attendance?from=${d}`)).status, d).toBe(400);
      expect(IsoDate.safeParse(d).success, d).toBe(false);
    }
    expect(IsoDate.safeParse('2028-02-29').success).toBe(true);
    expect((await t.get('/v1/students/alu-01/attendance?from=2026-03-01&to=2026-03-31')).status).toBe(200);
  });
  it('el 404 no refleja el id recibido', async () => {
    const id = 'zzz-<b>raro</b>';
    for (const url of [`/v1/students/${encodeURIComponent(id)}`, `/v1/guardians/${encodeURIComponent(id)}/students`, `/v1/students/alu-01/grades?courseId=${encodeURIComponent(id)}`]) {
      const r = await t.get(url);
      expect(r.status, url).toBe(404);
      expect(JSON.stringify(r.body), url).not.toContain('raro');
    }
    const p = await t.patch(`/v1/absence-justifications/${encodeURIComponent(id)}`, { status: 'aprobada', comment: 'ok ok' }, { 'x-role': 'secretaria' });
    expect(p.status).toBe(404);
    expect(JSON.stringify(p.body)).not.toContain('raro');
  });
  it('HEAD /v1/health es libre como GET', async () => {
    expect((await t.http().head('/v1/health')).status).toBe(200);
    expect((await t.http().head('/v1/students/alu-01')).status).toBe(401);
  });
});
