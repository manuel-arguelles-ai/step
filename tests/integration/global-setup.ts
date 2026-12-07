// Setup de integración: lms-mock real en un puerto libre con base SQLite temporal y clave aleatoria, y Postgres en step_c_test.
// No toca el clúster: el Postgres de 5433 ya está arriba y lo comparten otros procesos (nada de up.sh ni down.sh aquí).
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { migrar } from '../../db/migrate';

export const BASE_C = 'step_c_test';

declare module 'vitest' {
  export interface ProvidedContext {
    lmsBaseUrl: string;
    lmsServiceKey: string;
    baseDatos: string;
  }
}

const RAIZ = resolve(import.meta.dirname, '../..');
const LMS = join(RAIZ, 'services/lms-mock');

function puertoLibre(): Promise<number> {
  return new Promise((ok, mal) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); });
    s.on('error', mal);
  });
}

async function admin(base: string) {
  const c = new pg.Client({ host: '127.0.0.1', port: Number(process.env.STEP_DB_PORT ?? 5433), user: 'postgres', database: base });
  await c.connect();
  return c;
}

async function borrarBase() {
  const a = await admin('postgres');
  try { await a.query(`drop database if exists ${BASE_C} with (force)`); } finally { await a.end(); }
}

let hijo: ChildProcess | undefined;
let tmp: string | undefined;

export async function setup(project: TestProject) {
  tmp = mkdtempSync(join(tmpdir(), 'step-c-'));
  const dist = join(tmp, 'dist');
  const db = `file:${join(tmp, 'lms.db')}`;
  // Compilo mi propia copia del lms-mock fuera de su carpeta: su dist/ lo regenera otro proceso y no quiero depender de él.
  const envLms = { ...process.env, DATABASE_URL: db, NODE_PATH: join(LMS, 'node_modules'), CUENTAS_PRUEBA_PATH: join(tmp, 'sin-cuentas.json') };
  execFileSync(join(LMS, 'node_modules/.bin/tsc'), ['-p', join(LMS, 'tsconfig.json'), '--outDir', dist], { cwd: LMS, stdio: 'pipe' });
  execFileSync(join(LMS, 'node_modules/.bin/prisma'), ['db', 'push', '--skip-generate', '--accept-data-loss'], { cwd: LMS, env: envLms, stdio: 'pipe' });
  execFileSync(process.execPath, [join(dist, 'services/lms-mock/prisma/seed-cli.js')], { cwd: LMS, env: envLms, stdio: 'pipe' });

  const puerto = await puertoLibre();
  const clave = randomBytes(24).toString('hex'); // aleatoria por corrida; nunca se imprime
  hijo = spawn(process.execPath, [join(dist, 'services/lms-mock/src/main.js')], {
    cwd: LMS, env: { ...envLms, PORT: String(puerto), LMS_SERVICE_KEY: clave }, stdio: ['ignore', 'ignore', 'pipe'],
  });
  let errores = '';
  hijo.stderr?.on('data', (d) => { errores += String(d); });
  const url = `http://127.0.0.1:${puerto}`;
  const limite = Date.now() + 20000;
  for (;;) {
    try { if ((await fetch(`${url}/v1/health`)).ok) break; } catch { /* todavía arrancando */ }
    if (Date.now() > limite || hijo.exitCode !== null) throw new Error(`el lms-mock no arrancó: ${errores.slice(0, 500)}`);
    await new Promise((r) => setTimeout(r, 200));
  }

  await borrarBase();
  await migrar(BASE_C);

  project.provide('lmsBaseUrl', url);
  project.provide('lmsServiceKey', clave);
  project.provide('baseDatos', BASE_C);
}

export async function teardown() {
  hijo?.kill('SIGTERM');
  if (tmp) rmSync(tmp, { recursive: true, force: true });
  await borrarBase();
}
