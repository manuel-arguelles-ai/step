import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { makeApp } from './helpers';
import { Message, MessageListResponse } from '../../../contracts/lms';

let t: Awaited<ReturnType<typeof makeApp>>;
const url = '/v1/students/alu-01/messages'; // alu-01 es hijo de gua-01
const APO = { 'x-role': 'apoderado', 'x-guardian-id': 'gua-01' }; // H10: con rol apoderado la cabecera es obligatoria
const DOC = (id = 'doc-1') => ({ 'x-role': 'docente', 'x-teacher-id': id });

beforeAll(async () => { t = await makeApp(); });
afterAll(async () => { await t.close(); });

describe('R1 crear mensaje', () => {
  it('visibilidad por defecto solo_hijo, estado enviado y autor = apoderado del alumno', async () => {
    const r = await t.post(url, { body: 'Estoy orgulloso de tu avance en Álgebra' }, APO);
    expect(r.status).toBe(201);
    const m = Message.parse(r.body);
    expect(m.visibility).toBe('solo_hijo');
    expect(m.status).toBe('enviado');
    expect(m.guardianId).toBe('gua-01');
  });
  it('el padre puede elegir hijo_y_docentes', async () => {
    const r = await t.post(url, { body: 'Mañana lo conversamos con el profesor de Geometría', visibility: 'hijo_y_docentes' }, APO);
    expect(r.status).toBe(201);
    expect(Message.parse(r.body).visibility).toBe('hijo_y_docentes');
  });
  it('400 con visibilidad inválida, cuerpo vacío o campos extra', async () => {
    expect((await t.post(url, { body: 'Hola', visibility: 'todos' }, APO)).status).toBe(400);
    expect((await t.post(url, { body: '' }, APO)).status).toBe(400);
    expect((await t.post(url, { body: 'Hola', status: 'leido' }, APO)).status).toBe(400);
  });
  it('403 si no es apoderado', async () => {
    expect((await t.post(url, { body: 'Hola' }, { 'x-role': 'secretaria' })).status).toBe(403);
    expect((await t.post(url, { body: 'Hola' }, DOC())).status).toBe(403);
    expect((await t.post(url, { body: 'Hola' })).status).toBe(403);
  });
});

describe('R2-R4 lectura según rol', () => {
  beforeAll(async () => {
    await t.post(url, { body: 'Mensaje privado 2', visibility: 'solo_hijo' }, APO);
  });
  it('el apoderado ve todos, el más reciente primero', async () => {
    const b = MessageListResponse.parse((await t.get(url, APO)).body);
    expect(b.messages).toHaveLength(3);
    expect(b.messages.filter((m) => m.visibility === 'solo_hijo')).toHaveLength(2);
    const fechas = b.messages.map((m) => m.createdAt);
    expect([...fechas].sort().reverse()).toEqual(fechas);
  });
  it('el docente ve solo hijo_y_docentes', async () => {
    const r = await t.get(url, DOC());
    expect(r.status).toBe(200);
    const b = MessageListResponse.parse(r.body);
    expect(b.messages).toHaveLength(1);
    expect(b.messages.every((m) => m.visibility === 'hijo_y_docentes')).toBe(true);
    expect(JSON.stringify(b)).not.toContain('Mensaje privado');
  });
  it('403 para docente sin x-teacher-id, desconocido o que no enseña al alumno', async () => {
    expect((await t.get(url, { 'x-role': 'docente' })).status).toBe(403);
    expect((await t.get(url, DOC('doc-9'))).status).toBe(403);
    // doc-1 deja de dictarle a alu-01: ya no es "su alumno"
    await t.prisma.enrollment.deleteMany({ where: { studentId: 'alu-01', courseId: 'cur-arit' } });
    expect((await t.get(url, DOC('doc-1'))).status).toBe(403);
    expect((await t.get(url, DOC('doc-2'))).status).toBe(200);
  });
  it('403 para secretaria y sin rol', async () => {
    expect((await t.get(url, { 'x-role': 'secretaria' })).status).toBe(403);
    expect((await t.get(url)).status).toBe(403);
  });
});

describe('R5 aislamiento', () => {
  it('403 con x-guardian-id ajeno y 404 con alumno inexistente', async () => {
    expect((await t.get(url, { ...APO, 'x-guardian-id': 'gua-02' })).status).toBe(403);
    expect((await t.post(url, { body: 'Hola' }, { ...APO, 'x-guardian-id': 'gua-02' })).status).toBe(403);
    expect((await t.get(url, { ...APO, 'x-guardian-id': 'gua-01' })).status).toBe(200);
    expect((await t.get('/v1/students/alu-99/messages', APO)).status).toBe(404);
  });
});
