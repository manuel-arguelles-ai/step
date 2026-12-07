import { describe, it, expect, afterAll } from 'vitest';
import { newPrisma } from './helpers';
import { seed, digestDb, loadCuentas } from '../prisma/seed';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const DIGEST_SEMILLA = '42b9eb82acb8abe6b23f3f10de33ae809577506cb1106708ca1ed7026eb06bb4';

const a = newPrisma();
const b = newPrisma();
afterAll(async () => {
  await a.$disconnect();
  await b.$disconnect();
});

describe('R9 siembra en SQLite', () => {
  it('escribe los conteos esperados', async () => {
    await seed(a, { cuentas: [] });
    expect(await a.student.count()).toBe(40);
    expect(await a.guardian.count()).toBe(34);
    expect(await a.guardian.count({ where: { relationship: 'madre' } })).toBe(17);
    expect(await a.course.count()).toBe(6);
    expect(await a.teacher.count()).toBe(6);
    expect(await a.enrollment.count()).toBe(240);
    expect(await a.attendance.count()).toBeGreaterThan(7000);
    for (const status of ['aprobada', 'pendiente', 'rechazada']) expect(await a.absenceJustification.count({ where: { status } })).toBeGreaterThan(4);
    // Spec 015: conducta por bimestre, comentario del docente por curso y bimestre, y evaluaciones no rendidas sin nota.
    expect(await a.conduct.count()).toBe(40 * 4);
    expect(await a.teacherComment.count()).toBe(40 * 6 * 4);
    expect(await a.result.count()).toBeLessThan((await a.lineItem.count()) * 40);
  });
  // Spec 015: el digest cambió porque ahora faltan las notas de los días de falta y hay dos tablas nuevas (conducta y comentarios).
  // Corrección 27-nov: cambió otra vez por el grado del alumno, la falta de examen garantizada de los hijos de apoderado-01 y las plantillas nuevas
  // de tutor y docentes (ver docs/evidencia/lms-mock.md). Anteriores: 77dfe60b8bf6e3ec44e6107d0d10a2e6cf4db12526f0bf9aead498768437e07f y ac63e1960d4811958d13067c5d2776f0673b19feb888e9fd4d4c7e36a917a7a4. Si este valor cambia, el dataset cambió: explícalo en la evidencia.
  it('el digest de la semilla pública es el fijado', async () => {
    expect(await digestDb(a)).toBe(DIGEST_SEMILLA);
  });
  it('dos siembras en bases distintas dan el mismo digest', async () => {
    await seed(b, { cuentas: [] });
    expect(await digestDb(a)).toBe(await digestDb(b));
  });
  it('sembrar dos veces en la misma base es idempotente (vacía y vuelve a escribir)', async () => {
    const antes = await digestDb(a);
    await seed(a, { cuentas: [] });
    expect(await digestDb(a)).toBe(antes);
  });
});

describe('R8 cuentas de prueba locales opcionales', () => {
  it('si el archivo no existe se ignora', () => {
    expect(loadCuentas(resolve(__dirname, '../.test/no-existe.json'))).toEqual([]);
  });
  it('si existe devuelve la lista de { guardianSlug, email }', () => {
    const p = resolve(__dirname, '../.test/cuentas.json');
    writeFileSync(p, JSON.stringify([{ guardianSlug: 'apoderado-01', email: 'x@ejemplo.test' }]));
    expect(loadCuentas(p)).toEqual([{ guardianSlug: 'apoderado-01', email: 'x@ejemplo.test' }]);
  });
});
