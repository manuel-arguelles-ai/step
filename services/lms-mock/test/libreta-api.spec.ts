// Spec 015 (libreta): rutas de evaluaciones con o sin nota, conducta y comentarios del docente, con la autorización de siempre.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { makeApp } from './helpers';
import { AssessmentsResponse, ConductResponse, TeacherCommentsResponse } from '../../../contracts/lms';

let t: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => { t = await makeApp(); });
afterAll(async () => { await t.close(); });

const PROPIO = { 'x-role': 'apoderado', 'x-guardian-id': 'gua-01' };
const RUTAS = ['assessments', 'conduct', 'teacher-comments'];

describe('R4 evaluaciones con o sin nota', () => {
  it('todas las evaluaciones de sus cursos, con la nota o null si no la rindió, en orden de fecha', async () => {
    const r = await t.get('/v1/students/alu-01/assessments', PROPIO);
    expect(r.status).toBe(200);
    const b = AssessmentsResponse.parse(r.body);
    expect(b.studentId).toBe('alu-01');
    expect(b.assessments).toHaveLength(await t.prisma.lineItem.count());
    const notas = new Map((await t.prisma.result.findMany({ where: { studentId: 'alu-01' } })).map((x) => [x.lineItemId, x.score]));
    for (const a of b.assessments) expect(a.score).toBe(notas.get(a.lineItemId) ?? null);
    const fechas = b.assessments.map((a) => a.date);
    expect(fechas).toEqual([...fechas].sort());
    expect(b.assessments[0]).toMatchObject({ courseName: expect.any(String), kind: expect.stringMatching(/practica|examen/), title: expect.any(String), topic: expect.any(String) });
  });
  it('alguien de la muestra tiene evaluaciones sin nota', async () => {
    const sin = await t.prisma.$queryRawUnsafe<{ n: number }[]>(
      'select count(*) as n from LineItem l join Student s where not exists (select 1 from Result r where r.lineItemId = l.id and r.studentId = s.id)');
    expect(Number(sin[0].n)).toBeGreaterThan(0);
  });
  it('el promedio de su sección por curso es un agregado (sin datos de otros alumnos)', async () => {
    const b = AssessmentsResponse.parse((await t.get('/v1/students/alu-01/assessments', PROPIO)).body);
    expect(b.sectionAverages).toHaveLength(6);
    const alu = await t.prisma.student.findUnique({ where: { id: 'alu-01' } });
    const ids = (await t.prisma.student.findMany({ where: { section: alu!.section } })).map((s) => s.id);
    const rs = await t.prisma.result.findMany({ where: { studentId: { in: ids }, lineItem: { courseId: 'cur-arit' } } });
    const esperado = Math.round((rs.reduce((a, x) => a + x.score, 0) / rs.length) * 10) / 10;
    expect(b.sectionAverages.find((x) => x.courseId === 'cur-arit')).toEqual({ courseId: 'cur-arit', average: esperado, students: ids.length });
    expect(JSON.stringify(b)).not.toMatch(/alu-0[2-9]|alu-[1-4]\d/);
  });
});

describe('R4 conducta', () => {
  it('cuatro bimestres con la escala MINEDU, comentario y tutor', async () => {
    const r = await t.get('/v1/students/alu-01/conduct', PROPIO);
    expect(r.status).toBe(200);
    const b = ConductResponse.parse(r.body);
    expect(b.conduct.map((c) => c.bimester)).toEqual([1, 2, 3, 4]);
    for (const c of b.conduct) {
      expect(['AD', 'A', 'B', 'C']).toContain(c.grade);
      expect(c.comment.length).toBeGreaterThan(10);
      expect(c.tutor.givenName.length).toBeGreaterThan(1);
    }
  });
});

describe('R4 comentarios del docente', () => {
  it('uno por curso y bimestre, con el docente del curso; ?bimester filtra', async () => {
    const b = TeacherCommentsResponse.parse((await t.get('/v1/students/alu-01/teacher-comments', PROPIO)).body);
    expect(b.comments).toHaveLength(24);
    const cursos = await t.prisma.course.findMany({ include: { teacher: true } });
    for (const c of b.comments) expect(c.teacher.id).toBe(cursos.find((x) => x.id === c.courseId)!.teacherId);
    const b4 = TeacherCommentsResponse.parse((await t.get('/v1/students/alu-01/teacher-comments?bimester=4', PROPIO)).body);
    expect(b4.comments).toHaveLength(6);
    expect(b4.comments.every((c) => c.bimester === 4)).toBe(true);
  });
  it('consultas desconocidas o fuera de rango: 400', async () => {
    expect((await t.get('/v1/students/alu-01/teacher-comments?bimester=5', PROPIO)).status).toBe(400);
    expect((await t.get('/v1/students/alu-01/teacher-comments?otro=1', PROPIO)).status).toBe(400);
    expect((await t.get('/v1/students/alu-01/conduct?otro=1', PROPIO)).status).toBe(400);
    expect((await t.get('/v1/students/alu-01/assessments?otro=1', PROPIO)).status).toBe(400);
  });
});

describe('R4 autorización igual que las rutas existentes', () => {
  it.each(RUTAS)('%s: apoderado ajeno 403, sin x-guardian-id 400, sin clave 401, alumno inexistente 404', async (ruta) => {
    expect((await t.get(`/v1/students/alu-01/${ruta}`, { 'x-role': 'apoderado', 'x-guardian-id': 'gua-02' })).status).toBe(403);
    expect((await t.get(`/v1/students/alu-01/${ruta}`, { 'x-role': 'apoderado' })).status).toBe(400);
    expect((await t.get(`/v1/students/alu-01/${ruta}`, { 'x-role': 'apoderado', 'x-guardian-id': '' })).status).toBe(400);
    expect((await request(t.app.getHttpServer()).get(`/v1/students/alu-01/${ruta}`)).status).toBe(401);
    expect((await t.get(`/v1/students/no-existe/${ruta}`, PROPIO)).status).toBe(404);
  });
});
