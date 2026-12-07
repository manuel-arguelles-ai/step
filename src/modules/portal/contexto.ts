// Contexto del agente armado SOLO desde la sesión del servidor (D32, D38). El navegador no aporta ningún id.
import { randomUUID } from 'node:crypto';
import type { ContextoAgente, HijoContexto } from '@/modules/agent';
import { leerApoderadoStep, type SesionApoderado } from '@/modules/auth';
import { conContexto, type Pool } from '@/modules/db';
import type { AlumnoLms, ClienteLms } from '@/modules/lms';
import { ErrorPortal } from './errores';

export interface DepsContexto { lms: ClienteLms; pool: Pool }

/**
 * Hijos de la sesión: los que el LMS dice que son del apoderado Y que step tiene vinculados bajo RLS. Si una de las dos fuentes no lo
 * reconoce, ese alumno no entra. También compruebo que la fila de step del apoderado apunte al mismo apoderado del LMS que la sesión.
 */
export async function hijosDeSesion(s: SesionApoderado, deps: DepsContexto): Promise<{ hijos: AlumnoLms[]; email: string }> {
  const fila = await leerApoderadoStep(deps.pool, s.apoderadoId, s.sesionTipo);
  // D38: si la sesión mezcla un apoderado de step con otro del LMS, no sigo: prefiero cortar a servir datos de otra familia.
  if (!fila || fila.lms_apoderado_ref !== s.lmsApoderadoId) {
    throw new ErrorPortal(403, 'sesion_inconsistente', 'Tu sesión no coincide con tu ficha. Vuelve a iniciar sesión.');
  }
  const vinculos = await conContexto(deps.pool, { rol: 'apoderado', apoderadoId: s.apoderadoId, sesionTipo: s.sesionTipo }, async (c) =>
    new Set((await c.query<{ alumno_lms_ref: string }>('select alumno_lms_ref from apoderado_alumno')).rows.map((r) => r.alumno_lms_ref)));
  const delLms = await deps.lms.hijosDeApoderado(s.lmsApoderadoId);
  const hijos = delLms.filter((h) => vinculos.has(h.id)).sort((a, b) => a.id.localeCompare(b.id));
  return { hijos, email: fila.email };
}

export const nombreCompleto = (a: AlumnoLms) => `${a.givenName} ${a.familyName1} ${a.familyName2}`.trim();

function aliasDe(a: AlumnoLms): string[] {
  const primero = a.givenName.split(/\s+/)[0]!;
  return [...new Set([a.givenName, primero])];
}

// D32: paso la fecha de nacimiento y el sexo del contrato del LMS para que el servidor resuelva «el mayor» o «mi hija» sin preguntar.
export const hijoContexto = (a: AlumnoLms): HijoContexto => ({
  alumnoId: a.id, nombre: nombreCompleto(a), alias: aliasDe(a), nacimiento: a.birthDate, sexo: a.sex,
});

/** D28: un traceId nuevo por turno; enlaza decision_log, la traza en MLflow y lo que ve el padre en la interfaz. */
export async function contextoDesdeSesion(s: SesionApoderado, deps: DepsContexto): Promise<ContextoAgente> {
  const { hijos, email } = await hijosDeSesion(s, deps);
  return {
    apoderadoId: s.apoderadoId,
    lmsApoderadoId: s.lmsApoderadoId,
    emailApoderado: email,
    hijos: hijos.map(hijoContexto),
    sesionTipo: s.sesionTipo,
    traceId: randomUUID(),
  };
}
