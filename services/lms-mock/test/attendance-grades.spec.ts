import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { makeApp } from './helpers';
import { AttendanceResponse, GradesResponse } from '../../../contracts/lms';

let t: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => { t = await makeApp(); });
afterAll(async () => { await t.close(); });

const media = (xs: number[]) => Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100;

describe('R1 asistencia', () => {
  it('sin rango devuelve todo el año con resumen consistente', async () => {
    const r = await t.get('/v1/students/alu-01/attendance');
    expect(r.status).toBe(200);
    const b = AttendanceResponse.parse(r.body);
    const real = await t.prisma.attendance.findMany({ where: { studentId: 'alu-01' } });
    expect(b.records).toHaveLength(real.length);
    expect(b.summary.total).toBe(real.length);
    const c = (s: string) => real.filter((x) => x.status === s).length;
    expect(b.summary.presente).toBe(c('presente'));
    expect(b.summary.tardanza).toBe(c('tardanza'));
    expect(b.summary.falta).toBe(c('falta'));
    expect(b.summary.falta_justificada).toBe(c('falta_justificada'));
    expect(b.summary.inasistencias).toBe(c('falta') + c('falta_justificada'));
    expect(b.summary.porcentajeAsistencia).toBe(Math.round(((c('presente') + c('tardanza')) / real.length) * 1000) / 10);
  });
  it('el rango es inclusivo y filtra', async () => {
    const r = await t.get('/v1/students/alu-01/attendance?from=2026-03-02&to=2026-03-06');
    const b = AttendanceResponse.parse(r.body);
    expect(b.records.map((x) => x.date)).toEqual(['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06']);
    expect(b.summary.total).toBe(5);
    expect(b.from).toBe('2026-03-02');
    expect(b.to).toBe('2026-03-06');
  });
  it('un feriado no aparece en los registros', async () => {
    const r = await t.get('/v1/students/alu-01/attendance?from=2026-04-01&to=2026-04-06');
    expect(AttendanceResponse.parse(r.body).records.map((x) => x.date)).toEqual(['2026-04-01', '2026-04-06']);
  });
});

describe('R2 validación de fechas', () => {
  it('400 si la fecha está mal o el rango es inverso', async () => {
    expect((await t.get('/v1/students/alu-01/attendance?from=ayer')).status).toBe(400);
    expect((await t.get('/v1/students/alu-01/attendance?from=2026-05-01&to=2026-04-01')).status).toBe(400);
  });
});

describe('R3-R5 notas y promedios', () => {
  it('sin filtros devuelve todas las notas y 24 promedios curso-bimestre', async () => {
    const r = await t.get('/v1/students/alu-02/grades');
    expect(r.status).toBe(200);
    const b = GradesResponse.parse(r.body);
    const real = await t.prisma.result.findMany({ where: { studentId: 'alu-02' } });
    expect(b.results).toHaveLength(real.length);
    expect(b.averages.byCourseBimester).toHaveLength(24);
    expect(b.averages.byCourse).toHaveLength(6);
    expect(b.averages.general).toBe(media(real.map((x) => x.score)));
  });
  it('filtra por curso y bimestre y calcula el promedio en el servidor', async () => {
    const r = await t.get('/v1/students/alu-02/grades?courseId=cur-alge&bimester=2');
    const b = GradesResponse.parse(r.body);
    const real = await t.prisma.result.findMany({ where: { studentId: 'alu-02', lineItem: { courseId: 'cur-alge', bimester: 2 } } });
    expect(real.length).toBeGreaterThanOrEqual(5);
    expect(b.results).toHaveLength(real.length);
    for (const x of b.results) {
      expect(x.courseId).toBe('cur-alge');
      expect(x.bimester).toBe(2);
      expect(x.topic.length).toBeGreaterThan(2);
    }
    expect(b.averages.byCourseBimester).toEqual([{ courseId: 'cur-alge', courseName: 'Álgebra', bimester: 2, average: media(real.map((x) => x.score)), count: real.length }]);
    expect(b.averages.general).toBe(media(real.map((x) => x.score)));
  });
  it('promedios por tema permiten ver fuertes y débiles', async () => {
    const b = GradesResponse.parse((await t.get('/v1/students/alu-02/grades?courseId=cur-geom')).body);
    expect(b.averages.byTopic.length).toBeGreaterThanOrEqual(8);
    const real = await t.prisma.result.findMany({ where: { studentId: 'alu-02', lineItem: { topicId: b.averages.byTopic[0].topicId } } });
    expect(b.averages.byTopic[0].average).toBe(media(real.map((x) => x.score)));
  });
  it('400 con bimestre fuera de rango y 404 con curso inexistente', async () => {
    expect((await t.get('/v1/students/alu-02/grades?bimester=5')).status).toBe(400);
    expect((await t.get('/v1/students/alu-02/grades?bimester=0')).status).toBe(400);
    expect((await t.get('/v1/students/alu-02/grades?courseId=cur-xyz')).status).toBe(404);
  });
});

describe('R6 aislamiento por x-guardian-id', () => {
  it('403 si el alumno no es hijo del apoderado indicado', async () => {
    const h = { 'x-guardian-id': 'gua-01' }; // alu-03 es de gua-02
    expect((await t.get('/v1/students/alu-03/attendance', h)).status).toBe(403);
    expect((await t.get('/v1/students/alu-03/grades', h)).status).toBe(403);
    expect((await t.get('/v1/students/alu-03/grades', { 'x-guardian-id': 'gua-02' })).status).toBe(200);
  });
});
