// Provisión idempotente de apoderados y vínculos apoderado-alumno en la base de step, desde el LMS sembrado (D38).
// Uso: LMS_BASE_URL=... LMS_SERVICE_KEY=... npx tsx scripts/provisionar.ts   (STEP_DB_NAME, por defecto `step`)
// Corre con el usuario administrativo del clúster (STEP_DB_ADMIN_USER, por defecto postgres): step_app no puede crear vínculos.
// Lee data/cuentas-prueba.local.json si existe (correos reales, no versionado) y siempre incluye a las personas de la puerta de pruebas.
// Nunca imprime correos: solo conteos y slugs.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import pg from 'pg';
import { CuentasPrueba } from '../contracts/lms';
import { provisionarApoderados, SLUGS_PERSONAS } from '@/modules/auth';
import { clienteLmsDesdeEntorno } from '@/modules/lms';

const RAIZ = resolve(import.meta.dirname, '..');

async function main() {
  const ruta = process.env.CUENTAS_PRUEBA_PATH ?? join(RAIZ, 'data/cuentas-prueba.local.json');
  const cuentas = existsSync(ruta) ? CuentasPrueba.parse(JSON.parse(readFileSync(ruta, 'utf8'))) : [];
  const base = process.env.STEP_DB_NAME ?? 'step';
  const admin = new pg.Client({
    host: process.env.STEP_DB_HOST ?? '127.0.0.1', port: Number(process.env.STEP_DB_PORT ?? 5433),
    user: process.env.STEP_DB_ADMIN_USER ?? 'postgres', password: process.env.STEP_DB_PASSWORD, database: base,
  });
  await admin.connect();
  try {
    const r = await provisionarApoderados({ lms: clienteLmsDesdeEntorno(), admin, cuentas, slugs: SLUGS_PERSONAS });
    console.log(JSON.stringify({
      base, cuentasLocales: cuentas.length, slugs: [...new Set([...cuentas.map((c) => c.guardianSlug), ...SLUGS_PERSONAS])].sort(),
      apoderados: r.apoderados, vinculosNuevos: r.vinculos, vinculosRetirados: r.vinculosRetirados, noEncontrados: r.noEncontrados,
    }));
    if (r.noEncontrados.length) process.exitCode = 2;
  } finally { await admin.end(); }
}

main().catch((e) => { console.error('provisión fallida:', (e as Error).name, String((e as Error).message).slice(0, 200)); process.exit(1); });
