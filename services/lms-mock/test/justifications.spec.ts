import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { makeApp } from './helpers';
import { AbsenceJustification, JustificationListResponse } from '../../../contracts/lms';

let t: Awaited<ReturnType<typeof makeApp>>;
let sid: string; // alumno con varias faltas sin justificar y sin solicitudes pendientes ni rechazadas sembradas
let gid: string; // su apoderado
let faltas: string[];
let presente: string;
// Con rol apoderado x-guardian-id es obligatorio (H10); se completa en beforeAll con el apoderado de `sid`.
const APO: Record<string, string> = { 'x-role': 'apoderado' };
const SEC = { 'x-role': 'secretaria' };
const url = () => `/v1/students/${sid}/absence-justifications`;

beforeAll(async () => {
  t = await makeApp();
  const rows = await t.prisma.attendance.findMany({ where: { status: 'falta' }, orderBy: [{ studentId: 'asc' }, { date: 'asc' }] });
  const por = new Map<string, string[]>();
  for (const r of rows) por.set(r.studentId, [...(por.get(r.studentId) ?? []), r.date]);
  // La semilla ya trae pendientes y rechazadas sobre algunas faltas (D31): aquí uso solo faltas sin ninguna solicitud
  // y un alumno que no tenga pendientes sembradas, para contar únicamente las que crea este bloque.
  const conFila = new Set((await t.prisma.absenceJustification.findMany()).map((j) => `${j.studentId}|${j.date}`));
  const pendSembradas = new Set((await t.prisma.absenceJustification.findMany({ where: { status: 'pendiente' } })).map((j) => j.studentId));
  for (const [id, ds] of por) por.set(id, ds.filter((d) => !conFila.has(`${id}|${d}`)));
  sid = [...por.entries()].find(([id, d]) => d.length >= 5 && !pendSembradas.has(id))![0];
  faltas = por.get(sid)!;
  gid = (await t.prisma.student.findUniqueOrThrow({ where: { id: sid } })).guardianId;
  APO['x-guardian-id'] = gid;
  presente = (await t.prisma.attendance.findFirstOrThrow({ where: { studentId: sid, status: 'presente' } })).date;
});
afterAll(async () => { await t.close(); });

const estado = async (date: string) => (await t.prisma.attendance.findUniqueOrThrow({ where: { studentId_date: { studentId: sid, date } } })).status;

describe('R1-R3 crear la solicitud', () => {
  it('nace pendiente, no cambia la asistencia', async () => {
    const r = await t.post(url(), { date: faltas[0], reason: 'Cita médica con certificado' }, APO);
    expect(r.status).toBe(201);
    const j = AbsenceJustification.parse(r.body);
    expect(j.status).toBe('pendiente');
    expect(j.decidedAt).toBeNull();
    expect(j.requestedBy).toBe('apoderado');
    expect(await estado(faltas[0])).toBe('falta');
  });
  it('no se puede nacer aprobado: el cuerpo es estricto', async () => {
    const r = await t.post(url(), { date: faltas[1], reason: 'Viaje', status: 'aprobada' }, APO);
    expect(r.status).toBe(400);
    expect(await t.prisma.absenceJustification.count({ where: { studentId: sid, date: faltas[1] } })).toBe(0);
  });
  it('400 con cuerpo inválido', async () => {
    expect((await t.post(url(), { date: 'ayer', reason: 'x' }, APO)).status).toBe(400);
    expect((await t.post(url(), { date: faltas[1] }, APO)).status).toBe(400);
  });
  it('422 si ese día no fue falta; 409 si ya hay solicitud pendiente', async () => {
    expect((await t.post(url(), { date: presente, reason: 'Motivo cualquiera' }, APO)).status).toBe(422);
    expect((await t.post(url(), { date: '2026-03-07', reason: 'Fin de semana' }, APO)).status).toBe(422);
    expect((await t.post(url(), { date: faltas[0], reason: 'Otra vez' }, APO)).status).toBe(409);
  });
  it('409 si la falta ya está justificada', async () => {
    const j = await t.prisma.absenceJustification.findFirstOrThrow({ where: { status: 'aprobada' } });
    const dueno = (await t.prisma.student.findUniqueOrThrow({ where: { id: j.studentId } })).guardianId;
    const r = await t.post(`/v1/students/${j.studentId}/absence-justifications`, { date: j.date, reason: 'Repetida' }, { ...APO, 'x-guardian-id': dueno });
    expect(r.status).toBe(409);
  });
  it('la secretaria también puede registrarla; el docente no; sin rol tampoco', async () => {
    expect((await t.post(url(), { date: faltas[1], reason: 'Llamada de la familia' }, SEC)).status).toBe(201);
    expect((await t.post(url(), { date: faltas[2], reason: 'Motivo' }, { 'x-role': 'docente' })).status).toBe(403);
    expect((await t.post(url(), { date: faltas[2], reason: 'Motivo' })).status).toBe(403);
    expect((await t.post(url(), { date: faltas[2], reason: 'Motivo' }, { 'x-role': 'director' })).status).toBe(403);
  });
  it('404 con alumno inexistente y 403 con x-guardian-id ajeno', async () => {
    expect((await t.post('/v1/students/alu-99/absence-justifications', { date: faltas[2], reason: 'Motivo' }, APO)).status).toBe(404);
    const otro = gid === 'gua-01' ? 'gua-02' : 'gua-01';
    expect((await t.post(url(), { date: faltas[2], reason: 'Motivo' }, { ...APO, 'x-guardian-id': otro })).status).toBe(403);
    expect((await t.get(url(), { 'x-guardian-id': otro })).status).toBe(403);
  });
});

describe('R4 listado', () => {
  it('lista las solicitudes del alumno', async () => {
    const r = await t.get(url(), { 'x-guardian-id': gid });
    expect(r.status).toBe(200);
    const b = JustificationListResponse.parse(r.body);
    expect(b.justifications.filter((j) => j.status === 'pendiente').length).toBe(2);
    expect(b.justifications.every((j) => j.studentId === sid)).toBe(true);
  });
  it('incluye las aprobadas de la semilla', async () => {
    const j = await t.prisma.absenceJustification.findFirstOrThrow({ where: { status: 'aprobada' } });
    const b = JustificationListResponse.parse((await t.get(`/v1/students/${j.studentId}/absence-justifications`)).body);
    expect(b.justifications.some((x) => x.id === j.id && x.status === 'aprobada')).toBe(true);
  });
});

describe('R5-R6 decisión de secretaría', () => {
  let pend: { id: string; date: string }[];
  beforeAll(async () => {
    pend = (await t.prisma.absenceJustification.findMany({ where: { studentId: sid, status: 'pendiente' }, orderBy: { date: 'asc' } })).map((x) => ({ id: x.id, date: x.date }));
  });
  it('solo la secretaria decide: apoderado, docente y sin rol reciben 403 y nada cambia', async () => {
    for (const h of [APO, { 'x-role': 'docente' }, {}]) {
      const r = await t.patch(`/v1/absence-justifications/${pend[0].id}`, { status: 'aprobada', comment: 'Intento ajeno' }, h);
      expect(r.status).toBe(403);
    }
    expect((await t.prisma.absenceJustification.findUniqueOrThrow({ where: { id: pend[0].id } })).status).toBe('pendiente');
    expect(await estado(pend[0].date)).toBe('falta');
  });
  it('400 con cuerpo inválido; 404 con id inexistente', async () => {
    expect((await t.patch(`/v1/absence-justifications/${pend[0].id}`, { status: 'aprobada' }, SEC)).status).toBe(400);
    expect((await t.patch(`/v1/absence-justifications/${pend[0].id}`, { status: 'pendiente', comment: 'No vale' }, SEC)).status).toBe(400);
    expect((await t.patch('/v1/absence-justifications/jus-9999', { status: 'aprobada', comment: 'Sin registro' }, SEC)).status).toBe(404);
  });
  it('aprobar marca la asistencia como falta_justificada', async () => {
    const r = await t.patch(`/v1/absence-justifications/${pend[0].id}`, { status: 'aprobada', comment: 'Certificado revisado' }, SEC);
    expect(r.status).toBe(200);
    const j = AbsenceJustification.parse(r.body);
    expect(j.status).toBe('aprobada');
    expect(j.decisionComment).toBe('Certificado revisado');
    expect(j.decidedAt).not.toBeNull();
    expect(await estado(pend[0].date)).toBe('falta_justificada');
  });
  it('una solicitud resuelta no se decide de nuevo (409)', async () => {
    expect((await t.patch(`/v1/absence-justifications/${pend[0].id}`, { status: 'rechazada', comment: 'Cambio de opinión' }, SEC)).status).toBe(409);
  });
  it('rechazar deja la falta como está y permite solicitar otra vez', async () => {
    const r = await t.patch(`/v1/absence-justifications/${pend[1].id}`, { status: 'rechazada', comment: 'Sin sustento' }, SEC);
    expect(r.status).toBe(200);
    expect(AbsenceJustification.parse(r.body).status).toBe('rechazada');
    expect(await estado(pend[1].date)).toBe('falta');
    expect((await t.post(url(), { date: pend[1].date, reason: 'Adjunto el certificado' }, APO)).status).toBe(201);
  });
});
