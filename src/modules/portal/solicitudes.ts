// Solicitudes del portal: lo que escribe el padre al confirmar y lo que decide secretaría. Toda escritura es una solicitud con estado (D19).
import { randomUUID } from 'node:crypto';
import type { SesionTipo } from '@/modules/auth';
import {
  enviarMensajeConfirmado, ErrorSolicitud, repositorioSolicitudesPg, resolverHijos, type ContextoAgente, type RegistroDecisiones,
} from '@/modules/agent';
import { conContexto, type Pool } from '@/modules/db';
import { ErrorLms, type ClienteLms, type JustificacionLms, type VisibilidadMensaje } from '@/modules/lms';
import { nombreCompleto } from './contexto';
import { ErrorPortal } from './errores';

export interface DepsSolicitudes { lms: ClienteLms; pool: Pool; registro?: RegistroDecisiones }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ctxApoderado = (ctx: ContextoAgente) => ({ rol: 'apoderado' as const, apoderadoId: ctx.apoderadoId, sesionTipo: ctx.sesionTipo });

/** D32: el hijo llega como nombre y lo resuelve el servidor contra la sesión; un nombre ajeno es 404, uno ambiguo pide precisar. */
function unHijo(ctx: ContextoAgente, nombre: string) {
  const r = resolverHijos(ctx, nombre);
  if (r.tipo === 'no_encontrado') throw new ErrorPortal(404, 'hijo_no_encontrado', 'No encontramos a ese alumno entre tus hijos.');
  if (r.tipo !== 'ok' || r.hijos.length !== 1) throw new ErrorPortal(400, 'hijo_ambiguo', 'Indica a cuál de tus hijos se refiere la solicitud.');
  return r.hijos[0]!;
}

function errorLmsAPortal(e: unknown): never {
  if (e instanceof ErrorLms && e.tipo === 'http') {
    const conocidos: Record<string, [number, string]> = {
      no_hay_falta: [422, 'Ese día no figura como falta; revisa la fecha.'],
      ya_justificada: [409, 'Esa falta ya está justificada.'],
      solicitud_existente: [409, 'Ya hay una solicitud pendiente o aprobada para ese día.'],
      ya_resuelta: [409, 'La solicitud ya fue resuelta.'],
    };
    const c = e.codigo && conocidos[e.codigo];
    if (c) throw new ErrorPortal(c[0], e.codigo!, c[1]);
  }
  if (e instanceof ErrorSolicitud) {
    throw new ErrorPortal(e.codigo === 'hijo_no_resuelto' ? 404 : 409, e.codigo, 'No pudimos registrar la solicitud; avisa a secretaría.');
  }
  throw e;
}

export interface DatosJustificacion { hijo: string; fecha: string; motivo: string }

/** D31: el clic del padre crea la justificación PENDIENTE (en step bajo RLS y en el LMS). La decide secretaría. */
export async function confirmarJustificacion(ctx: ContextoAgente, d: DatosJustificacion, deps: DepsSolicitudes) {
  const hijo = unHijo(ctx, d.hijo);
  const s = await repositorioSolicitudesPg(deps.pool, deps.lms).crearJustificacion(ctx, { alumnoId: hijo.alumnoId, fecha: d.fecha, motivo: d.motivo })
    .catch(errorLmsAPortal);
  // D28: la escritura confirmada queda en el registro con el traceId de ESTA petición, armado por el servidor. Hallazgo 9 de QA D: el que
  // mandaba el navegador (el del turno del chat) se aceptaba y permitía escribir en decision_log bajo el rastro que el cliente eligiera.
  await deps.registro?.registrar({
    traceId: ctx.traceId, instante: new Date().toISOString(), tipo: 'solicitud_creada',
    apoderadoId: ctx.apoderadoId, sesionTipo: ctx.sesionTipo, herramienta: 'confirmacion_del_padre',
    detalle: { solicitudId: s.id, alumnoId: hijo.alumnoId, fecha: d.fecha, estado: s.estado, confirmadaPor: 'apoderado' },
  });
  return { id: s.id, estado: s.estado, hijo: hijo.nombre, fecha: d.fecha };
}

export interface DatosMensaje { hijo: string; texto: string; visibilidad?: VisibilidadMensaje }

/** D33: el padre envía el texto que dejó en la tarjeta con la visibilidad que eligió; solo_hijo si no eligió. */
export async function confirmarMensaje(ctx: ContextoAgente, d: DatosMensaje, deps: DepsSolicitudes) {
  const hijo = unHijo(ctx, d.hijo);
  const registro = deps.registro ?? { registrar: () => undefined };
  const r = await enviarMensajeConfirmado({ pool: deps.pool, lms: deps.lms, registro }, ctx, { hijo: hijo.nombre, texto: d.texto, visibilidad: d.visibilidad })
    .catch(errorLmsAPortal);
  return { id: r.id, visibilidad: r.visibilidad, hijo: hijo.nombre, estado: 'enviada' as const };
}

export interface SolicitudVista {
  id: string;
  tipo: 'justificacion' | 'mensaje' | 'feedback';
  estado: 'pendiente' | 'aprobada' | 'rechazada' | 'enviada';
  hijo: string;
  fecha?: string;
  motivo?: string;
  texto?: string;
  visibilidad?: VisibilidadMensaje | null;
  comentario?: string | null;
  creadaEn: string;
  decididaEn?: string | null;
  /** `lms`: justificación pendiente que existe solo en el sistema académico (la registró secretaría); la interfaz dice «registrada en secretaría». */
  origen: 'step' | 'lms';
}

/** «Mis solicitudes»: solo las del apoderado de la sesión (RLS). El comentario de secretaría lo guarda el LMS, dueño de la decisión. */
export async function solicitudesDeApoderado(ctx: ContextoAgente, deps: DepsSolicitudes): Promise<SolicitudVista[]> {
  const filas = await conContexto(deps.pool, ctxApoderado(ctx), async (c) => (await c.query<{
    id: string; tipo: SolicitudVista['tipo']; estado: SolicitudVista['estado']; visibilidad: VisibilidadMensaje | null; alumno_lms_ref: string;
    carga: Record<string, string>; creada_en: Date; decidida_en: Date | null;
  }>(`select id, tipo, estado, visibilidad, alumno_lms_ref, carga, creada_en, decidida_en from solicitudes order by creada_en desc limit 100`)).rows);
  const nombres = new Map(ctx.hijos.map((h) => [h.alumnoId, h.nombre]));
  // Una sola lectura al LMS por hijo: sirve para el comentario de secretaría y para las pendientes que step no conoce.
  const delLms = new Map<string, JustificacionLms[]>();
  await Promise.all(ctx.hijos.map(async (h) => {
    try { delLms.set(h.alumnoId, await deps.lms.justificaciones(h.alumnoId, ctx.lmsApoderadoId)); } catch { /* sin LMS, la lista sale igual, sin comentarios */ }
  }));
  const comentarios = new Map<string, string | null>();
  for (const js of delLms.values()) for (const j of js) comentarios.set(j.id, j.decisionComment ?? null);
  const vistas = filas.map((f): SolicitudVista => ({
    id: f.id, tipo: f.tipo, estado: f.estado, hijo: nombres.get(f.alumno_lms_ref) ?? 'Alumno', visibilidad: f.visibilidad,
    fecha: f.carga.fecha, motivo: f.carga.motivo, texto: f.carga.texto,
    comentario: f.tipo === 'justificacion' && f.estado !== 'pendiente' && f.carga.lmsJustificacionId ? comentarios.get(f.carga.lmsJustificacionId) ?? null : null,
    creadaEn: f.creada_en.toISOString(), decididaEn: f.decidida_en?.toISOString() ?? null, origen: 'step',
  }));
  // Hallazgo 3: las justificaciones pendientes que viven solo en el LMS también están «en revisión»; las muestro para que lo que dice la
  // tarjeta del inicio se pueda ver aquí. Las que step ya tiene (mismo id del LMS) no se duplican.
  const conocidas = new Set(filas.map((f) => f.carga.lmsJustificacionId).filter(Boolean));
  const soloLms = [...delLms].flatMap(([alumnoId, js]) => js
    .filter((j) => j.status === 'pendiente' && !conocidas.has(j.id))
    .map((j): SolicitudVista => ({
      id: `lms-${j.id}`, tipo: 'justificacion', estado: 'pendiente', hijo: nombres.get(alumnoId) ?? 'Alumno', fecha: j.date, motivo: j.reason,
      comentario: null, creadaEn: j.createdAt, decididaEn: null, origen: 'lms',
    })));
  return [...vistas, ...soloLms].sort((a, b) => b.creadaEn.localeCompare(a.creadaEn));
}

export interface PendienteSecretaria {
  id: string; tipo: 'justificacion'; estado: string; alumno: string; seccion?: string; apoderado: string; fecha: string; motivo: string;
  creadaEn: string; decididaEn: string | null;
}

/**
 * D31 y D38: secretaría ve solo justificaciones (la RLS no le muestra mensajes ni feedback). El nombre del alumno lo pido al LMS con el
 * rol secretaría: en step solo guardo la referencia (ADR 0001).
 */
export async function colaSecretaria(deps: DepsSolicitudes): Promise<{ pendientes: PendienteSecretaria[]; recientes: PendienteSecretaria[] }> {
  const filas = await conContexto(deps.pool, { rol: 'secretaria', sesionTipo: 'prueba' }, async (c) => (await c.query<{
    id: string; tipo: 'justificacion'; estado: string; alumno_lms_ref: string; carga: Record<string, string>; creada_en: Date; decidida_en: Date | null; apoderado: string;
  }>(`select s.id, s.tipo, s.estado, s.alumno_lms_ref, s.carga, s.creada_en, s.decidida_en, a.nombre as apoderado
        from solicitudes s join apoderados a on a.id = s.apoderado_id
       where s.tipo = 'justificacion'
       order by (s.estado = 'pendiente') desc, coalesce(s.decidida_en, s.creada_en) desc limit 60`)).rows);
  const alumnos = new Map<string, { nombre: string; seccion?: string }>();
  await Promise.all([...new Set(filas.map((f) => f.alumno_lms_ref))].map(async (id) => {
    try { const a = await deps.lms.alumnoParaSecretaria(id); alumnos.set(id, { nombre: nombreCompleto(a), seccion: a.section }); }
    catch { alumnos.set(id, { nombre: 'Alumno (sin datos del LMS)' }); }
  }));
  const vista = filas.map((f) => ({
    id: f.id, tipo: f.tipo, estado: f.estado, alumno: alumnos.get(f.alumno_lms_ref)!.nombre, seccion: alumnos.get(f.alumno_lms_ref)!.seccion,
    apoderado: f.apoderado, fecha: f.carga.fecha ?? '', motivo: f.carga.motivo ?? '', creadaEn: f.creada_en.toISOString(), decididaEn: f.decidida_en?.toISOString() ?? null,
  }));
  return { pendientes: vista.filter((v) => v.estado === 'pendiente'), recientes: vista.filter((v) => v.estado !== 'pendiente').slice(0, 10) };
}

/**
 * D31: secretaría decide una vez, con comentario. Cambio el estado en step (la máquina de estados de 005 lo vigila) y en la misma
 * transacción se lo comunico al LMS, que es quien marca la falta como justificada. Si el LMS rechaza, no queda nada a medias en step.
 */
export async function decidirJustificacion(
  id: string, d: { decision: 'aprobada' | 'rechazada'; comentario: string }, deps: DepsSolicitudes, sesion: { sesionTipo: SesionTipo },
) {
  if (!UUID.test(id)) throw new ErrorPortal(404, 'no_encontrada', 'No existe esa solicitud.');
  const fila = await conContexto(deps.pool, { rol: 'secretaria', sesionTipo: sesion.sesionTipo }, async (c) => {
    const r = await c.query<{ estado: string; carga: Record<string, string>; apoderado_id: string; alumno_lms_ref: string }>(
      "select estado, carga, apoderado_id, alumno_lms_ref from solicitudes where id = $1 and tipo = 'justificacion' for update", [id]);
    const f = r.rows[0];
    if (!f) throw new ErrorPortal(404, 'no_encontrada', 'No existe esa solicitud.');
    if (f.estado !== 'pendiente') throw new ErrorPortal(409, 'ya_resuelta', 'Esta solicitud ya fue resuelta.');
    await c.query('update solicitudes set estado = $1 where id = $2', [d.decision, id]);
    if (!f.carga.lmsJustificacionId) throw new ErrorPortal(409, 'sin_referencia_lms', 'La solicitud no tiene su par en el sistema académico.');
    await deps.lms.decidirJustificacion(f.carga.lmsJustificacionId, { status: d.decision, comment: d.comentario }).catch(errorLmsAPortal);
    return f;
  });
  // D28: la decisión de una persona queda en decision_log como las del agente, con la sesión real de secretaría y el trace_id de la
  // solicitud (las anteriores a este cambio no lo guardaban: para esas abro uno nuevo). Registro después del commit: si el registro falla,
  // el error sube y se nota, pero la decisión ya está tomada en step y en el LMS. El comentario es texto libre: en el registro va solo que lo hubo (D36).
  await deps.registro?.registrar({
    traceId: UUID.test(fila.carga.traceId ?? '') ? fila.carga.traceId! : randomUUID(), instante: new Date().toISOString(), tipo: 'decision_secretaria',
    apoderadoId: fila.apoderado_id, sesionTipo: sesion.sesionTipo, herramienta: 'decision_de_secretaria',
    detalle: { solicitudId: id, alumnoId: fila.alumno_lms_ref, decision: d.decision, lmsJustificacionId: fila.carga.lmsJustificacionId, conComentario: true },
  });
  return { id, estado: d.decision };
}
