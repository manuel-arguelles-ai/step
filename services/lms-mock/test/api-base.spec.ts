import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { makeApp, KEY } from './helpers';
import { createApp } from '../src/app';
import { newPrisma } from './helpers';
import { Guardian, Student, GuardianStudentsResponse, StudentCoursesResponse, ErrorBody } from '../../../contracts/lms';

let t: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => { t = await makeApp(); });
afterAll(async () => { await t.close(); });

describe('R1 health', () => {
  it('responde 200 sin clave y sin datos', async () => {
    const r = await t.http().get('/v1/health');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ status: 'ok' });
  });
});

describe('R2 clave de servicio', () => {
  it('sin clave: 401 con cuerpo de error del contrato', async () => {
    const r = await t.http().get('/v1/guardians?email=padre01@step.test');
    expect(r.status).toBe(401);
    expect(ErrorBody.safeParse(r.body).success).toBe(true);
  });
  it('clave errónea: 401', async () => {
    const r = await t.http().get('/v1/students/alu-01').set('x-service-key', 'otra-clave');
    expect(r.status).toBe(401);
  });
  it('clave correcta: 200', async () => {
    expect((await t.get('/v1/students/alu-01')).status).toBe(200);
  });
  it('sin LMS_SERVICE_KEY el servicio no arranca', async () => {
    const prisma = newPrisma();
    await expect(createApp({ prisma, serviceKey: '' })).rejects.toThrow(/LMS_SERVICE_KEY/);
    await prisma.$disconnect();
  });
  it('401 también en rutas de escritura y de otros recursos', async () => {
    expect((await t.http().post('/v1/students/alu-01/absence-justifications').send({})).status).toBe(401);
    expect((await t.http().patch('/v1/absence-justifications/x').send({})).status).toBe(401);
    expect((await t.http().get('/v1/students/alu-01/messages')).status).toBe(401);
  });
});

describe('R3 apoderado por correo', () => {
  it('lo encuentra, sin distinguir mayúsculas', async () => {
    const r = await t.get('/v1/guardians?email=PADRE01@step.test');
    expect(r.status).toBe(200);
    const g = Guardian.parse(r.body);
    expect(g.id).toBe('gua-01');
    expect(g.relationship).toBe('padre');
  });
  it('404 si no existe y 400 si falta el correo', async () => {
    expect((await t.get('/v1/guardians?email=nadie@step.test')).status).toBe(404);
    expect((await t.get('/v1/guardians')).status).toBe(400);
  });
});

describe('R4 hijos del apoderado', () => {
  it('devuelve los dos hijos del apoderado 01', async () => {
    const r = await t.get('/v1/guardians/gua-01/students');
    expect(r.status).toBe(200);
    const body = GuardianStudentsResponse.parse(r.body);
    expect(body.students.map((s) => s.id)).toEqual(['alu-01', 'alu-02']);
  });
  it('403 si x-guardian-id es otro; 200 si coincide; 404 si no existe', async () => {
    expect((await t.get('/v1/guardians/gua-01/students', { 'x-guardian-id': 'gua-02' })).status).toBe(403);
    expect((await t.get('/v1/guardians/gua-01/students', { 'x-guardian-id': 'gua-01' })).status).toBe(200);
    expect((await t.get('/v1/guardians/gua-99/students')).status).toBe(404);
  });
});

describe('R5 alumno y cursos', () => {
  it('GET /students/:id valida contra el contrato', async () => {
    const r = await t.get('/v1/students/alu-03');
    expect(r.status).toBe(200);
    expect(Student.parse(r.body).id).toBe('alu-03');
  });
  it('403 cuando el alumno no es hijo del apoderado de la cabecera (todas las rutas de alumno)', async () => {
    // alu-03 es hijo de gua-02; gua-01 no puede verlo
    const h = { 'x-guardian-id': 'gua-01' };
    expect((await t.get('/v1/students/alu-03', h)).status).toBe(403);
    expect((await t.get('/v1/students/alu-03/courses', h)).status).toBe(403);
    expect((await t.get('/v1/students/alu-03', { 'x-guardian-id': 'gua-02' })).status).toBe(200);
  });
  it('cursos con docente, matrícula y sílabo de 8 a 10 temas en orden', async () => {
    const r = await t.get('/v1/students/alu-01/courses');
    expect(r.status).toBe(200);
    const { courses } = StudentCoursesResponse.parse(r.body);
    expect(courses).toHaveLength(6);
    for (const c of courses) {
      expect(c.syllabus.length).toBeGreaterThanOrEqual(8);
      expect(c.syllabus.length).toBeLessThanOrEqual(10);
      expect(c.syllabus.map((x) => x.position)).toEqual(c.syllabus.map((_, i) => i + 1));
      expect(c.teacher.id).toBeTruthy();
      expect(c.enrollment.section).toBe('A');
    }
  });
  it('404 con forma de error para alumno inexistente', async () => {
    const r = await t.get('/v1/students/alu-99');
    expect(r.status).toBe(404);
    expect(ErrorBody.safeParse(r.body).success).toBe(true);
  });
});
