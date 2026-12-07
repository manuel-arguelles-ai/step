// Lecturas de Postgres con el rol step_app y el contexto de secretaría (D38): las filas que ve el panel de secretaría, no más.
import { conContexto, type Pool } from '@/modules/db';
import type { FuenteSolicitudes } from './avisos';
import type { ApoderadoDestino, SolicitudPendiente } from './tipos';

type Sesion = 'google' | 'prueba';

/** La automatización no es una persona con sesión: en la demo corre como sesión de «prueba» y el contexto se declara a propósito. */
export function solicitudesPendientesPg(pool: Pool, op: { sesionTipo?: Sesion; nombreAlumno?: (alumnoRef: string) => Promise<string | undefined> } = {}): FuenteSolicitudes {
  return {
    async pendientes() {
      const filas = await conContexto(pool, { rol: 'secretaria', sesionTipo: op.sesionTipo ?? 'prueba' }, async (c) =>
        (await c.query<{ id: string; alumno_lms_ref: string; carga: { fecha?: string; motivo?: string }; creada_en: Date; nombre: string }>(
          `select s.id, s.alumno_lms_ref, s.carga, s.creada_en, a.nombre
             from solicitudes s join apoderados a on a.id = s.apoderado_id
            where s.tipo = 'justificacion' and s.estado = 'pendiente' order by s.creada_en, s.id`)).rows);
      return Promise.all(filas.map(async (f): Promise<SolicitudPendiente> => ({
        id: f.id, alumnoRef: f.alumno_lms_ref, alumnoNombre: await op.nombreAlumno?.(f.alumno_lms_ref).catch(() => undefined),
        apoderadoNombre: f.nombre, fecha: f.carga.fecha ?? '', motivo: f.carga.motivo ?? '', creadaEn: f.creada_en.toISOString(),
      })));
    },
  };
}

export function apoderadosPg(pool: Pool, op: { sesionTipo?: Sesion } = {}): { listar(): Promise<ApoderadoDestino[]> } {
  return {
    async listar() {
      const filas = await conContexto(pool, { rol: 'secretaria', sesionTipo: op.sesionTipo ?? 'prueba' }, async (c) =>
        (await c.query<{ id: string; nombre: string; email: string; lms_apoderado_ref: string }>(
          'select id, nombre, email, lms_apoderado_ref from apoderados order by nombre, id')).rows);
      return filas.map((f) => ({ apoderadoId: f.id, nombre: f.nombre, email: f.email, lmsRef: f.lms_apoderado_ref }));
    },
  };
}
