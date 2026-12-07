// Entorno real para las pruebas del portal y el e2e: lms-mock compilado en un temporal con su base SQLite sembrada, en un puerto libre y
// con una clave aleatoria; y una base de Postgres propia migrada. No toca el clúster (nada de up.sh ni down.sh).
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import pg from 'pg';
import { migrar } from '../../db/migrate';

export const RAIZ = resolve(import.meta.dirname, '../..');
const LMS = join(RAIZ, 'services/lms-mock');

export function puertoLibre(): Promise<number> {
  return new Promise((ok, mal) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); });
    s.on('error', mal);
  });
}

export interface LmsLevantado { url: string; clave: string; detener: () => void }

/** Compila mi copia del lms-mock fuera de su carpeta, siembra una base temporal y lo arranca. `cuentas` es la ruta del mapeo local (o ninguna). */
export async function levantarLms(op: { cuentasPath?: string; puerto?: number } = {}): Promise<LmsLevantado> {
  const tmp = mkdtempSync(join(tmpdir(), 'step-d-'));
  const dist = join(tmp, 'dist');
  const envLms = {
    ...process.env, DATABASE_URL: `file:${join(tmp, 'lms.db')}`, NODE_PATH: join(LMS, 'node_modules'),
    CUENTAS_PRUEBA_PATH: op.cuentasPath ?? join(tmp, 'sin-cuentas.json'),
  };
  execFileSync(join(LMS, 'node_modules/.bin/tsc'), ['-p', join(LMS, 'tsconfig.json'), '--outDir', dist], { cwd: LMS, stdio: 'pipe' });
  execFileSync(join(LMS, 'node_modules/.bin/prisma'), ['db', 'push', '--skip-generate', '--accept-data-loss'], { cwd: LMS, env: envLms, stdio: 'pipe' });
  execFileSync(process.execPath, [join(dist, 'services/lms-mock/prisma/seed-cli.js')], { cwd: LMS, env: envLms, stdio: 'pipe' });

  const puerto = op.puerto ?? (await puertoLibre());
  const clave = randomBytes(24).toString('hex'); // aleatoria por corrida; nunca se imprime
  const hijo: ChildProcess = spawn(process.execPath, [join(dist, 'services/lms-mock/src/main.js')], {
    cwd: LMS, env: { ...envLms, PORT: String(puerto), LMS_SERVICE_KEY: clave }, stdio: ['ignore', 'ignore', 'pipe'],
  });
  let errores = '';
  hijo.stderr?.on('data', (d) => { errores += String(d); });
  const url = `http://127.0.0.1:${puerto}`;
  const limite = Date.now() + 30000;
  for (;;) {
    try { if ((await fetch(`${url}/v1/health`)).ok) break; } catch { /* arrancando */ }
    if (Date.now() > limite || hijo.exitCode !== null) throw new Error(`el lms-mock no arrancó: ${errores.slice(0, 500)}`);
    await new Promise((r) => setTimeout(r, 200));
  }
  return { url, clave, detener: () => { hijo.kill('SIGTERM'); rmSync(tmp, { recursive: true, force: true }); } };
}

const PUERTO_PG = () => Number(process.env.STEP_DB_PORT ?? 5433);

export async function admin(base: string) {
  const c = new pg.Client({ host: '127.0.0.1', port: PUERTO_PG(), user: process.env.STEP_DB_ADMIN_USER ?? 'postgres', database: base });
  await c.connect();
  return c;
}

export async function borrarBase(nombre: string) {
  if (!/^step_d_[a-z0-9_]+$/.test(nombre)) throw new Error('solo borro bases de la etapa D');
  const a = await admin('postgres');
  try { await a.query(`drop database if exists ${nombre} with (force)`); } finally { await a.end(); }
}

export async function prepararBase(nombre: string) {
  await borrarBase(nombre);
  await migrar(nombre);
}

export function poolApp(base: string) {
  return new pg.Pool({ host: '127.0.0.1', port: PUERTO_PG(), user: 'step_app', database: base, max: 5 });
}
