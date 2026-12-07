import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PrismaClient } from '@prisma/client';
import { CuentasPrueba } from '../../../contracts/lms';
import { buildDataset } from './dataset';

// Ruta por defecto del archivo local opcional con cuentas de prueba (nunca lo creo yo; no se versiona).
export function cuentasPath(): string {
  return process.env.CUENTAS_PRUEBA_PATH ?? resolve(process.cwd(), '../../data/cuentas-prueba.local.json');
}

export function loadCuentas(path = cuentasPath()): CuentasPrueba {
  if (!existsSync(path)) return []; // sin archivo, se usan los correos ficticios de la semilla pública
  return CuentasPrueba.parse(JSON.parse(readFileSync(path, 'utf8')));
}

async function chunked<T>(rows: T[], fn: (c: T[]) => Promise<unknown>, size = 500) {
  for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
}

export async function seed(prisma: PrismaClient, opts: { cuentas?: CuentasPrueba } = {}) {
  const ds = buildDataset({ cuentas: opts.cuentas ?? loadCuentas() });
  // Vacío en orden de dependencias para que sembrar sea idempotente.
  await prisma.teacherComment.deleteMany();
  await prisma.conduct.deleteMany();
  await prisma.message.deleteMany();
  await prisma.absenceJustification.deleteMany();
  await prisma.attendance.deleteMany();
  await prisma.result.deleteMany();
  await prisma.lineItem.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.topic.deleteMany();
  await prisma.course.deleteMany();
  await prisma.teacher.deleteMany();
  await prisma.student.deleteMany();
  await prisma.guardian.deleteMany();

  await prisma.guardian.createMany({ data: ds.guardians });
  await prisma.student.createMany({ data: ds.students });
  await prisma.teacher.createMany({ data: ds.teachers });
  await prisma.course.createMany({ data: ds.courses });
  await prisma.topic.createMany({ data: ds.topics });
  await chunked(ds.enrollments, (c) => prisma.enrollment.createMany({ data: c }));
  await prisma.lineItem.createMany({ data: ds.lineItems });
  await chunked(ds.results, (c) => prisma.result.createMany({ data: c }));
  await chunked(ds.attendance, (c) => prisma.attendance.createMany({ data: c }));
  await prisma.absenceJustification.createMany({ data: ds.justifications });
  await prisma.conduct.createMany({ data: ds.conduct });
  await chunked(ds.teacherComments, (c) => prisma.teacherComment.createMany({ data: c }));
}

// Digest SHA-256 de todo el contenido, para comprobar el determinismo entre corridas.
export async function digestDb(prisma: PrismaClient): Promise<string> {
  const tablas = [
    await prisma.guardian.findMany({ orderBy: { id: 'asc' } }),
    await prisma.student.findMany({ orderBy: { id: 'asc' } }),
    await prisma.teacher.findMany({ orderBy: { id: 'asc' } }),
    await prisma.course.findMany({ orderBy: { id: 'asc' } }),
    await prisma.topic.findMany({ orderBy: { id: 'asc' } }),
    await prisma.enrollment.findMany({ orderBy: { id: 'asc' } }),
    await prisma.lineItem.findMany({ orderBy: { id: 'asc' } }),
    await prisma.result.findMany({ orderBy: { id: 'asc' } }),
    await prisma.attendance.findMany({ orderBy: { id: 'asc' } }),
    await prisma.absenceJustification.findMany({ orderBy: { id: 'asc' } }),
    await prisma.message.findMany({ orderBy: { id: 'asc' } }),
    await prisma.conduct.findMany({ orderBy: { id: 'asc' } }),
    await prisma.teacherComment.findMany({ orderBy: { id: 'asc' } }),
  ];
  return createHash('sha256').update(JSON.stringify(tablas)).digest('hex');
}
