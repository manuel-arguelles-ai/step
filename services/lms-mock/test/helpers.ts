import { copyFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

// Cada archivo de prueba recibe su propia copia de la base vacía para no pisarse con los demás.
export function newDbUrl(): string {
  const dest = resolve(__dirname, `../.test/${randomUUID()}.db`);
  copyFileSync(resolve(__dirname, '../.test/empty.db'), dest);
  return `file:${dest}`;
}

export function newPrisma(url = newDbUrl()): PrismaClient {
  return new PrismaClient({ datasources: { db: { url } } });
}

import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { seed } from '../prisma/seed';
import { createApp } from '../src/app';

export const KEY = process.env.LMS_SERVICE_KEY as string;

// App con base temporal sembrada (sin cuentas locales, para que los correos sean los ficticios de la semilla pública).
export async function makeApp() {
  const prisma = newPrisma();
  await seed(prisma, { cuentas: [] });
  const app: INestApplication = await createApp({ prisma, serviceKey: KEY });
  await app.init();
  const http = () => request(app.getHttpServer());
  // Atajos con la clave de servicio ya puesta
  const get = (url: string, h: Record<string, string> = {}) => http().get(url).set({ 'x-service-key': KEY, ...h });
  const post = (url: string, body: unknown, h: Record<string, string> = {}) => http().post(url).set({ 'x-service-key': KEY, ...h }).send(body as object);
  const patch = (url: string, body: unknown, h: Record<string, string> = {}) => http().patch(url).set({ 'x-service-key': KEY, ...h }).send(body as object);
  return { app, prisma, http, get, post, patch, close: async () => { await app.close(); await prisma.$disconnect(); } };
}
