// Entorno propio de la evaluación (etapa I): un lms-mock en un puerto libre con base SQLite temporal y clave aleatoria,
// y la base Postgres step_i_test con las migraciones y el corpus de políticas ingestado de verdad (con embeddings bge-m3).
// D30: no toco el clúster compartido ni el LMS de otros procesos; todo lo que creo aquí lo borro al apagar.
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import pg from 'pg';
import { migrar } from '../../db/migrate';
import { crearPool, type Pool } from '../../src/modules/db';
import { crearClienteLms, type ClienteLms } from '../../src/modules/lms';

export const RAIZ = resolve(import.meta.dirname, '../..');
export const BASE_I = 'step_i_test';
const LMS = join(RAIZ, 'services/lms-mock');
const INGESTA = join(RAIZ, 'services/ingesta');
const PG_PUERTO = Number(process.env.STEP_DB_PORT ?? 5433);

const puertoLibre = () => new Promise<number>((ok, mal) => {
  const s = createServer();
  s.listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); });
  s.on('error', mal);
});

async function borrarBase() {
  const a = new pg.Client({ host: '127.0.0.1', port: PG_PUERTO, user: 'postgres', database: 'postgres' });
  await a.connect();
  try { await a.query(`drop database if exists ${BASE_I} with (force)`); } finally { await a.end(); }
}

export interface Entorno { lms: ClienteLms; lmsUrl: string; pool: Pool; fragmentos: number; apagar(): Promise<void> }

export async function levantarEntorno(op: { log?: (m: string) => void } = {}): Promise<Entorno> {
  const log = op.log ?? (() => {});
  const tmp = mkdtempSync(join(tmpdir(), 'step-i-'));
  let hijo: ChildProcess | undefined;
  let pool: Pool | undefined;
  const apagar = async () => {
    await pool?.end().catch(() => {});
    hijo?.kill('SIGTERM'); // solo el PID que arranqué yo
    rmSync(tmp, { recursive: true, force: true });
    await borrarBase().catch(() => {});
  };
  try {
    // lms-mock: mi propia copia compilada fuera de su carpeta, sembrada en una base temporal (la semilla es determinista).
    const dist = join(tmp, 'dist');
    const envLms = { ...process.env, DATABASE_URL: `file:${join(tmp, 'lms.db')}`, NODE_PATH: join(LMS, 'node_modules'), CUENTAS_PRUEBA_PATH: join(tmp, 'sin-cuentas.json') };
    execFileSync(join(LMS, 'node_modules/.bin/tsc'), ['-p', join(LMS, 'tsconfig.json'), '--outDir', dist], { cwd: LMS, stdio: 'pipe' });
    execFileSync(join(LMS, 'node_modules/.bin/prisma'), ['db', 'push', '--skip-generate', '--accept-data-loss'], { cwd: LMS, env: envLms, stdio: 'pipe' });
    execFileSync(process.execPath, [join(dist, 'services/lms-mock/prisma/seed-cli.js')], { cwd: LMS, env: envLms, stdio: 'pipe' });
    const puerto = await puertoLibre();
    const clave = randomBytes(24).toString('hex'); // aleatoria por corrida, nunca se imprime
    hijo = spawn(process.execPath, [join(dist, 'services/lms-mock/src/main.js')], {
      cwd: LMS, env: { ...envLms, PORT: String(puerto), LMS_SERVICE_KEY: clave }, stdio: ['ignore', 'ignore', 'pipe'],
    });
    let errores = '';
    hijo.stderr?.on('data', (d) => { errores += String(d); });
    const lmsUrl = `http://127.0.0.1:${puerto}`;
    const limite = Date.now() + 20000;
    for (;;) {
      try { if ((await fetch(`${lmsUrl}/v1/health`)).ok) break; } catch { /* arrancando */ }
      if (Date.now() > limite || hijo.exitCode !== null) throw new Error(`el lms-mock no arrancó: ${errores.slice(0, 500)}`);
      await new Promise((r) => setTimeout(r, 200));
    }
    log(`lms-mock propio en ${lmsUrl}`);

    // Postgres: base propia, migraciones y el corpus de políticas real (PDF -> fragmentos con embeddings).
    await borrarBase();
    await migrar(BASE_I);
    const salida = execFileSync('uv', ['run', '--no-sync', 'ingesta', 'cargar', 'corpus/'], {
      cwd: INGESTA, encoding: 'utf8', timeout: 240000,
      env: { ...process.env, STEP_DB_NAME: BASE_I, STEP_DB_PORT: String(PG_PUERTO) },
    });
    const fragmentos = Number(/(\d+) fragmentos\s*$/m.exec(salida)?.[1] ?? 0);
    log(`corpus ingestado en ${BASE_I}: ${fragmentos} fragmentos`);

    pool = crearPool({ config: { host: '127.0.0.1', port: PG_PUERTO, database: BASE_I, user: 'step_app', max: 4 } });
    return { lms: crearClienteLms({ baseUrl: lmsUrl, serviceKey: clave }), lmsUrl, pool, fragmentos, apagar };
  } catch (e) {
    await apagar();
    throw e;
  }
}
