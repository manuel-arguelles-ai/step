// Identidad del apoderado: Google (D07) y puerta de pruebas (D41). El servidor decide quién es; el navegador solo trae el correo verificado
// (Google) o la clave de una persona simulada (puerta).
import { createHash } from 'node:crypto';
import { conContexto, type Pool } from '@/modules/db';
import { ErrorLms, type ClienteLms } from '@/modules/lms';
import { NOMBRE_SECRETARIA, PERSONAS_PRUEBA } from './personas';
import type { SesionApoderado, SesionStep, SesionTipo } from './tipos';

export interface DepsIdentidad { lms: ClienteLms; pool: Pool }

// Espacio de nombres propio para los ids de apoderado de step (uuid fijo, generado una vez).
const ESPACIO_APODERADOS = '6f1d3c2a-8b4e-4f7a-9c1d-2e5b7a9c0d13';

/**
 * D38: step_app solo ve la fila de apoderados cuyo id es el del contexto, así que no puede buscar por correo. Derivo el id de step del id
 * del LMS con uuid v5: el servidor lo calcula, lo fija como contexto y lee esa fila bajo RLS. La provisión usa la misma función.
 * Descarté una función SECURITY DEFINER que buscara por correo: abría una lectura cruzada que la RLS justamente cierra.
 */
export function apoderadoIdDesdeLms(lmsApoderadoRef: string): string {
  const ns = Buffer.from(ESPACIO_APODERADOS.replace(/-/g, ''), 'hex');
  const h = createHash('sha1').update(ns).update(lmsApoderadoRef, 'utf8').digest();
  h[6] = (h[6]! & 0x0f) | 0x50;
  h[8] = (h[8]! & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

export interface FilaApoderado { email: string; nombre: string; lms_apoderado_ref: string }

/** Lee el apoderado de step bajo su propia RLS. null si no está provisionado. */
export async function leerApoderadoStep(pool: Pool, apoderadoId: string, sesionTipo: SesionTipo): Promise<FilaApoderado | null> {
  return conContexto(pool, { rol: 'apoderado', apoderadoId, sesionTipo }, async (c) => {
    const r = await c.query<FilaApoderado>('select email, nombre, lms_apoderado_ref from apoderados where id = $1', [apoderadoId]);
    return r.rows[0] ?? null;
  });
}

/**
 * D07: el correo verificado por Google tiene que existir en el LMS y en step, y las dos fichas tienen que ser la misma persona
 * (mismo correo y misma referencia del LMS). Si no, no hay sesión: prefiero un «acceso denegado» a adivinar.
 */
export async function resolverApoderadoPorEmail(email: string, deps: DepsIdentidad): Promise<SesionApoderado | null> {
  const correo = email.trim().toLowerCase();
  let g;
  try {
    g = await deps.lms.apoderadoPorEmail(correo);
  } catch (e) {
    if (e instanceof ErrorLms && (e.status === 404 || e.status === 400)) return null;
    throw e;
  }
  const apoderadoId = apoderadoIdDesdeLms(g.id);
  const fila = await leerApoderadoStep(deps.pool, apoderadoId, 'google');
  if (!fila || fila.email.toLowerCase() !== correo || fila.lms_apoderado_ref !== g.id) return null;
  return { rol: 'apoderado', apoderadoId, lmsApoderadoId: g.id, nombre: fila.nombre, sesionTipo: 'google' };
}

/** D41: persona simulada de la puerta. Siempre sesión de prueba. */
export async function resolverPersonaPrueba(clave: string, deps: DepsIdentidad): Promise<SesionStep | null> {
  const p = PERSONAS_PRUEBA.find((x) => x.clave === clave);
  if (!p) return null;
  if (p.rol === 'secretaria') return { rol: 'secretaria', nombre: NOMBRE_SECRETARIA, sesionTipo: 'prueba' };
  const apoderadoId = apoderadoIdDesdeLms(p.lmsApoderadoRef!);
  const fila = await leerApoderadoStep(deps.pool, apoderadoId, 'prueba');
  if (!fila || fila.lms_apoderado_ref !== p.lmsApoderadoRef) return null;
  return { rol: 'apoderado', apoderadoId, lmsApoderadoId: p.lmsApoderadoRef!, nombre: fila.nombre, sesionTipo: 'prueba' };
}
