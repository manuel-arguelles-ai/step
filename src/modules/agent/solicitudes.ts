import { randomUUID } from 'node:crypto';
import type { ClienteLms, VisibilidadMensaje } from '@/modules/lms';
import { conContexto, type Pool } from '@/modules/db';
import { resolverHijos } from './hijos';
import type { ContextoAgente, RegistroDecisiones, RepositorioSolicitudes, SolicitudCreada } from './tipos';

export class ErrorSolicitud extends Error {
  constructor(readonly codigo: 'vinculo_no_provisionado' | 'hijo_no_resuelto', message: string) {
    super(message);
    this.name = 'ErrorSolicitud';
  }
}

const ctxDb = (ctx: Pick<ContextoAgente, 'apoderadoId' | 'sesionTipo'>) => ({ rol: 'apoderado' as const, apoderadoId: ctx.apoderadoId, sesionTipo: ctx.sesionTipo });

/**
 * D31 y D19: la justificación es una solicitud con estado, nace pendiente y la decide secretaría.
 * Vive en dos lugares, a propósito: en `solicitudes` de step, porque ahí está la RLS por apoderado, la cola de secretaría y la
 * auditoría junto a decision_log; y en el LMS, porque el LMS es el dueño de la asistencia y es quien la marca como justificada
 * cuando secretaría aprueba (D01). Descarté guardarla solo en el LMS porque perdía la RLS de Postgres, y solo en step porque
 * entonces la aprobación no llegaba a la asistencia.
 * Orden dentro de una transacción: compruebo el vínculo bajo RLS, creo en el LMS y guardo en step con el id del LMS.
 * Si el LMS rechaza (no hay falta ese día, ya hay una solicitud), no queda nada en step.
 */
export function repositorioSolicitudesPg(pool: Pool, lms: ClienteLms): RepositorioSolicitudes {
  return {
    justificacionesDe: (ctx, alumnoId) =>
      conContexto(pool, ctxDb(ctx), async (c) => (await c.query<{ fecha: string; estado: string }>(
        "select carga->>'fecha' as fecha, estado from solicitudes where tipo = 'justificacion' and alumno_lms_ref = $1", [alumnoId])).rows),
    crearJustificacion: (ctx, d) =>
      conContexto(pool, ctxDb(ctx), async (c): Promise<SolicitudCreada> => {
        const v = await c.query('select 1 from apoderado_alumno where alumno_lms_ref = $1', [d.alumnoId]);
        if (!v.rowCount) throw new ErrorSolicitud('vinculo_no_provisionado', 'el alumno no está vinculado a este apoderado en step');
        const j = await lms.crearJustificacion(d.alumnoId, ctx.lmsApoderadoId, { date: d.fecha, reason: d.motivo });
        const r = await c.query<{ id: string }>(
          `insert into solicitudes (tipo, estado, apoderado_id, alumno_lms_ref, carga, creada_por)
           values ('justificacion', 'pendiente', $1, $2, $3, 'agente') returning id`,
          // D28: guardo el traceId de la petición que creó la solicitud para que la decisión de secretaría quede en el mismo rastro.
          [ctx.apoderadoId, d.alumnoId, JSON.stringify({ fecha: d.fecha, motivo: d.motivo, lmsJustificacionId: j.id, traceId: ctx.traceId })],
        );
        return { id: r.rows[0]!.id, estado: 'pendiente', lmsJustificacionId: j.id };
      }),
  };
}

/** Doble en memoria para pruebas y desarrollo sin base. */
export class SolicitudesEnMemoria implements RepositorioSolicitudes {
  readonly creadas: { id: string; tipo: 'justificacion'; apoderadoId: string; alumnoId: string; fecha: string; motivo: string; estado: 'pendiente' }[] = [];
  async crearJustificacion(ctx: ContextoAgente, d: { alumnoId: string; fecha: string; motivo: string }): Promise<SolicitudCreada> {
    const s = { id: randomUUID(), tipo: 'justificacion' as const, apoderadoId: ctx.apoderadoId, ...d, estado: 'pendiente' as const };
    this.creadas.push(s);
    return { id: s.id, estado: 'pendiente' };
  }
  async justificacionesDe(ctx: Pick<ContextoAgente, 'apoderadoId'>, alumnoId: string) {
    return this.creadas.filter((s) => s.apoderadoId === ctx.apoderadoId && s.alumnoId === alumnoId).map((s) => ({ fecha: s.fecha, estado: s.estado as string }));
  }
}

/**
 * D33 y D19: el envío del mensaje al hijo NO es una herramienta del agente. Lo llama la interfaz cuando el padre confirma el texto exacto.
 * Vuelvo a resolver al hijo por nombre contra la sesión: no acepto un id que venga del navegador.
 */
export async function enviarMensajeConfirmado(
  deps: { pool: Pool; lms: ClienteLms; registro: RegistroDecisiones },
  ctx: ContextoAgente,
  datos: { hijo: string; texto: string; visibilidad?: VisibilidadMensaje },
) {
  const r = resolverHijos(ctx, datos.hijo);
  if (r.tipo !== 'ok' || r.hijos.length !== 1) throw new ErrorSolicitud('hijo_no_resuelto', 'el mensaje debe ir a un solo hijo de este apoderado');
  const hijo = r.hijos[0]!;
  const visibilidad = datos.visibilidad ?? 'solo_hijo';
  const res = await conContexto(deps.pool, ctxDb(ctx), async (c) => {
    const v = await c.query('select 1 from apoderado_alumno where alumno_lms_ref = $1', [hijo.alumnoId]);
    if (!v.rowCount) throw new ErrorSolicitud('vinculo_no_provisionado', 'el alumno no está vinculado a este apoderado en step');
    const m = await deps.lms.enviarMensaje(hijo.alumnoId, ctx.lmsApoderadoId, { body: datos.texto, visibility: visibilidad });
    const s = await c.query<{ id: string }>(
      `insert into solicitudes (tipo, estado, visibilidad, apoderado_id, alumno_lms_ref, carga, creada_por)
       values ('mensaje', 'enviada', $1, $2, $3, $4, 'apoderado') returning id`,
      [visibilidad, ctx.apoderadoId, hijo.alumnoId, JSON.stringify({ texto: datos.texto, lmsMensajeId: m.id })],
    );
    return { id: s.rows[0]!.id, lmsMensajeId: m.id, visibilidad };
  });
  await deps.registro.registrar({
    traceId: ctx.traceId, instante: new Date().toISOString(), tipo: 'mensaje_enviado', apoderadoId: ctx.apoderadoId, sesionTipo: ctx.sesionTipo,
    detalle: { solicitudId: res.id, alumnoId: hijo.alumnoId, visibilidad },
  });
  return res;
}
