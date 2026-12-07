// Servidor del e2e: lms-mock sembrado (sin cuentas reales), base step_d_test migrada y provisionada, y `next dev` con la puerta de
// pruebas y el modelo simulado, enlazado a 127.0.0.1. Lo arranca Playwright (webServer) y lo apaga con SIGTERM.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crearClienteLms } from '@/modules/lms';
import { provisionarApoderados, SLUGS_PERSONAS } from '@/modules/auth';
import { admin, borrarBase, levantarLms, prepararBase, RAIZ } from '../apoyo/entorno';

// STEP_E2E_BASE permite correr el e2e en paralelo con las pruebas del portal (que crean y borran step_d_test); debe empezar con step_d_.
const BASE = process.env.STEP_E2E_BASE ?? 'step_d_test';
const PUERTO = Number(process.env.STEP_E2E_PUERTO ?? 3210);
const DIST = '.next-e2e';

async function main() {
  const lms = await levantarLms();
  await prepararBase(BASE);
  const a = await admin(BASE);
  try { await provisionarApoderados({ lms: crearClienteLms({ baseUrl: lms.url, serviceKey: lms.clave }), admin: a, cuentas: [], slugs: SLUGS_PERSONAS }); }
  finally { await a.end(); }

  // `next dev` reescribe next-env.d.ts con su carpeta de compilación; lo devuelvo como estaba al cerrar.
  const nextEnv = join(RAIZ, 'next-env.d.ts');
  const nextEnvOriginal = readFileSync(nextEnv, 'utf8');
  const next = spawn(join(RAIZ, 'node_modules/.bin/next'), ['dev', '--webpack', '-H', '127.0.0.1', '-p', String(PUERTO)], {
    cwd: RAIZ,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'development',
      STEP_TEST_AUTH: '1',
      STEP_MODELO_SIMULADO: '1',
      STEP_NEXT_DIST_DIR: DIST,
      AUTH_SECRET: randomBytes(32).toString('base64url'),
      AUTH_URL: `http://127.0.0.1:${PUERTO}`,
      AUTH_GOOGLE_ID: 'e2e-sin-google', AUTH_GOOGLE_SECRET: 'e2e-sin-google',
      LMS_BASE_URL: lms.url, LMS_SERVICE_KEY: lms.clave,
      DATABASE_URL: `postgres://step_app@127.0.0.1:${process.env.STEP_DB_PORT ?? 5433}/${BASE}`,
      // Sin Jev ni MLflow en el e2e: el recorrido tiene que ser determinista.
      JEV_API_KEY: '', MLFLOW_TRACKING_URI: '', DEEPSEEK_API_KEY: '', GROQ_API_KEY: '',
    },
  });
  let cerrando = false;
  const cerrar = async () => {
    if (cerrando) return;
    cerrando = true;
    // Espero a que Next termine de escribir antes de borrar su carpeta; cada paso de limpieza va por separado.
    const salio = next.exitCode !== null ? Promise.resolve() : new Promise<void>((ok) => { next.once('exit', () => ok()); next.kill('SIGTERM'); });
    await Promise.race([salio, new Promise((ok) => setTimeout(ok, 10_000))]);
    lms.detener();
    try { writeFileSync(nextEnv, nextEnvOriginal); } catch { /* sin bloquear el resto */ }
    try { rmSync(join(RAIZ, DIST), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* idem */ }
    await borrarBase(BASE).catch(() => {});
    process.exit(0);
  };
  process.on('SIGTERM', cerrar);
  process.on('SIGINT', cerrar);
  next.on('exit', () => void cerrar());
}

main().catch((e) => { console.error('[e2e] no arrancó:', (e as Error).message); process.exit(1); });
