// Setup del portal: lms-mock real (sin cuentas reales: correos @step.test) y Postgres step_d_test migrado y provisionado.
import type { TestProject } from 'vitest/node';
import { crearClienteLms } from '@/modules/lms';
import { provisionarApoderados, SLUGS_PERSONAS } from '@/modules/auth';
import { admin, borrarBase, levantarLms, prepararBase, type LmsLevantado } from '../apoyo/entorno';

export const BASE_D = 'step_d_test';

declare module 'vitest' {
  export interface ProvidedContext {
    lmsBaseUrl: string;
    lmsServiceKey: string;
    baseDatos: string;
  }
}

let lms: LmsLevantado | undefined;

export async function setup(project: TestProject) {
  lms = await levantarLms();
  await prepararBase(BASE_D);
  const a = await admin(BASE_D);
  try {
    await provisionarApoderados({ lms: crearClienteLms({ baseUrl: lms.url, serviceKey: lms.clave }), admin: a, cuentas: [], slugs: SLUGS_PERSONAS });
  } finally { await a.end(); }
  project.provide('lmsBaseUrl', lms.url);
  project.provide('lmsServiceKey', lms.clave);
  project.provide('baseDatos', BASE_D);
}

export async function teardown() {
  lms?.detener();
  await borrarBase(BASE_D);
}
