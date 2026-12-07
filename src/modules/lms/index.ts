// Conector del LMS: el ÚNICO lugar de step que conoce LMS_BASE_URL, LMS_SERVICE_KEY y el esquema del LMS.
// D01: el agente solo conoce este contrato HTTP; si mañana el LMS es el real de la institución, cambio este módulo y nada más.
import type { ZodType } from 'zod';
import {
  AbsenceJustification, AssessmentsResponse, AttendanceResponse, ConductResponse, TeacherCommentsResponse, CreateJustificationBody, CreateMessageBody, DecideJustificationBody, ErrorBody, Guardian, GradesResponse, GuardianStudentsResponse,
  IsoDate, JustificationListResponse, Message, Student, StudentCoursesResponse,
} from '../../../contracts/lms';
import type {
  Assessment as TEvaluacion, AssessmentsResponse as TEvaluaciones, ConductResponse as TConducta, TeacherCommentsResponse as TComentarios,
  AbsenceJustification as TJustificacion, AttendanceResponse as TAsistencia, GradesResponse as TNotas, Guardian as TApoderado, Message as TMensaje,
  MessageVisibility, Student as TAlumno, StudentCoursesResponse as TCursos,
} from '../../../contracts/lms';

export type { TAlumno as AlumnoLms, TApoderado as ApoderadoLms, TAsistencia as AsistenciaLms, TNotas as NotasLms, TCursos as CursosLms };
export type { TEvaluacion as EvaluacionLms, TEvaluaciones as EvaluacionesLms, TConducta as ConductaLms, TComentarios as ComentariosLms };
export type ConductaBimestreLms = TConducta['conduct'][number];
export type ComentarioDocenteLms = TComentarios['comments'][number];
export type { TJustificacion as JustificacionLms, TMensaje as MensajeLms, MessageVisibility as VisibilidadMensaje };

export type TipoErrorLms = 'red' | 'tiempo' | 'http' | 'contrato' | 'entrada' | 'configuracion';

/** Error tipado del conector. Nunca lleva la clave de servicio en el mensaje. */
export class ErrorLms extends Error {
  constructor(
    readonly tipo: TipoErrorLms,
    message: string,
    readonly detalle: { status?: number; codigo?: string; ruta?: string } = {},
  ) {
    super(message);
    this.name = 'ErrorLms';
  }
  get status() { return this.detalle.status; }
  get codigo() { return this.detalle.codigo; }
}

export interface ClienteLms {
  /** Arranque de sesión: busca al apoderado por su correo verificado (todavía no hay apoderado en contexto). */
  apoderadoPorEmail(email: string): Promise<TApoderado>;
  hijosDeApoderado(lmsApoderadoId: string): Promise<TAlumno[]>;
  cursos(alumnoId: string, lmsApoderadoId: string): Promise<TCursos>;
  asistencia(alumnoId: string, lmsApoderadoId: string, rango?: { desde?: string; hasta?: string }): Promise<TAsistencia>;
  notas(alumnoId: string, lmsApoderadoId: string, filtro?: { cursoId?: string; bimestre?: number }): Promise<TNotas>;
  crearJustificacion(alumnoId: string, lmsApoderadoId: string, datos: { date: string; reason: string }): Promise<TJustificacion>;
  justificaciones(alumnoId: string, lmsApoderadoId: string): Promise<TJustificacion[]>;
  enviarMensaje(alumnoId: string, lmsApoderadoId: string, datos: { body: string; visibility?: MessageVisibility }): Promise<TMensaje>;
  /** Spec 015: todas las evaluaciones de sus cursos con la nota o null si no la rindió, y el promedio agregado de su sección por curso. */
  evaluaciones(alumnoId: string, lmsApoderadoId: string): Promise<TEvaluaciones>;
  /** Spec 015: conducta por bimestre (escala MINEDU) con el comentario del tutor. */
  conducta(alumnoId: string, lmsApoderadoId: string): Promise<TConducta>;
  /** Spec 015: comentario del docente por curso y bimestre. */
  comentariosDocentes(alumnoId: string, lmsApoderadoId: string, filtro?: { bimestre?: number }): Promise<TComentarios>;
  /** Solo para el panel de secretaría (rol secretaria, sin apoderado): datos del alumno de una justificación. */
  alumnoParaSecretaria(alumnoId: string): Promise<TAlumno>;
  /** D31: secretaría aprueba o rechaza con comentario; el LMS marca la falta como justificada al aprobar. */
  decidirJustificacion(justificacionId: string, datos: { status: 'aprobada' | 'rechazada'; comment: string }): Promise<TJustificacion>;
}

export interface OpcionesClienteLms {
  baseUrl: string;
  serviceKey: string;
  /** Tiempo máximo por llamada. Por defecto 8 s: el chat no puede quedarse colgado esperando al LMS. */
  timeoutMs?: number;
  fetch?: typeof fetch;
}

const seg = (s: string) => encodeURIComponent(s);

export function crearClienteLms(op: OpcionesClienteLms): ClienteLms {
  const base = op.baseUrl.replace(/\/+$/, '');
  const f = op.fetch ?? fetch;
  const timeoutMs = op.timeoutMs ?? 8000;

  function validarEntrada<T>(esquema: ZodType<T>, datos: unknown, ruta: string): T {
    const r = esquema.safeParse(datos);
    if (!r.success) throw new ErrorLms('entrada', `entrada inválida para ${ruta}: ${r.error.issues.map((i) => i.message).join('; ')}`, { ruta });
    return r.data;
  }

  async function llamar<T>(metodo: 'GET' | 'POST' | 'PATCH', ruta: string, esquema: ZodType<T>, opciones: { apoderado?: string; cuerpo?: unknown; query?: Record<string, string | number | undefined>; rol?: 'apoderado' | 'secretaria' } = {}): Promise<T> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(opciones.query ?? {})) if (v !== undefined && v !== '') qs.set(k, String(v));
    const url = `${base}${ruta}${qs.size ? `?${qs}` : ''}`;
    // Las cabeceras de identidad salen solo de los argumentos que pone el servidor (contexto de sesión), nunca del modelo ni del navegador.
    // El lms-mock confía en x-role y x-guardian-id: por eso en toda llamada de apoderado mando siempre x-guardian-id.
    const headers: Record<string, string> = { 'x-service-key': op.serviceKey, 'x-role': opciones.rol ?? 'apoderado', accept: 'application/json' };
    if (opciones.apoderado !== undefined) headers['x-guardian-id'] = opciones.apoderado;
    if (opciones.cuerpo !== undefined) headers['content-type'] = 'application/json';

    const ctl = new AbortController();
    const reloj = setTimeout(() => ctl.abort(new ErrorLms('tiempo', `el LMS no respondió en ${timeoutMs} ms (${ruta})`, { ruta })), timeoutMs);
    let res: Response;
    try {
      res = await f(url, { method: metodo, headers, body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo), signal: ctl.signal });
    } catch (e) {
      if (ctl.signal.aborted) throw new ErrorLms('tiempo', `el LMS no respondió en ${timeoutMs} ms (${ruta})`, { ruta });
      throw new ErrorLms('red', `no se pudo conectar con el LMS (${ruta}): ${(e as Error).message}`, { ruta });
    } finally {
      clearTimeout(reloj);
    }

    let cuerpo: unknown;
    try { cuerpo = await res.json(); } catch { cuerpo = undefined; }
    if (!res.ok) {
      const err = ErrorBody.safeParse(cuerpo);
      const codigo = err.success ? err.data.error.code : undefined;
      const msj = err.success ? err.data.error.message : `HTTP ${res.status}`;
      throw new ErrorLms('http', `el LMS respondió ${res.status} en ${ruta}: ${msj}`, { status: res.status, codigo, ruta });
    }
    // D16: valido también la salida; si el LMS manda algo fuera de contrato, fallo rápido y no llega al agente ni a la base.
    const r = esquema.safeParse(cuerpo);
    if (!r.success) {
      throw new ErrorLms('contrato', `respuesta del LMS fuera de contrato en ${ruta}: ${r.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`, { ruta, status: res.status });
    }
    return r.data;
  }

  return {
    apoderadoPorEmail: (email) => llamar('GET', '/v1/guardians', Guardian, { query: { email } }),
    hijosDeApoderado: async (id) => (await llamar('GET', `/v1/guardians/${seg(id)}/students`, GuardianStudentsResponse, { apoderado: id })).students,
    cursos: (alumnoId, apoderado) => llamar('GET', `/v1/students/${seg(alumnoId)}/courses`, StudentCoursesResponse, { apoderado }),
    asistencia: async (alumnoId, apoderado, rango) => {
      if (rango?.desde) validarEntrada(IsoDate, rango.desde, 'asistencia');
      if (rango?.hasta) validarEntrada(IsoDate, rango.hasta, 'asistencia');
      return llamar('GET', `/v1/students/${seg(alumnoId)}/attendance`, AttendanceResponse, { apoderado, query: { from: rango?.desde, to: rango?.hasta } });
    },
    notas: (alumnoId, apoderado, filtro) =>
      llamar('GET', `/v1/students/${seg(alumnoId)}/grades`, GradesResponse, { apoderado, query: { courseId: filtro?.cursoId, bimester: filtro?.bimestre } }),
    crearJustificacion: async (alumnoId, apoderado, datos) => {
      const cuerpo = validarEntrada(CreateJustificationBody, datos, 'crearJustificacion');
      return llamar('POST', `/v1/students/${seg(alumnoId)}/absence-justifications`, AbsenceJustification, { apoderado, cuerpo });
    },
    justificaciones: async (alumnoId, apoderado) =>
      (await llamar('GET', `/v1/students/${seg(alumnoId)}/absence-justifications`, JustificationListResponse, { apoderado })).justifications,
    enviarMensaje: async (alumnoId, apoderado, datos) => {
      const cuerpo = validarEntrada(CreateMessageBody, datos, 'enviarMensaje');
      return llamar('POST', `/v1/students/${seg(alumnoId)}/messages`, Message, { apoderado, cuerpo });
    },
    evaluaciones: (alumnoId, apoderado) => llamar('GET', `/v1/students/${seg(alumnoId)}/assessments`, AssessmentsResponse, { apoderado }),
    conducta: (alumnoId, apoderado) => llamar('GET', `/v1/students/${seg(alumnoId)}/conduct`, ConductResponse, { apoderado }),
    comentariosDocentes: (alumnoId, apoderado, filtro) =>
      llamar('GET', `/v1/students/${seg(alumnoId)}/teacher-comments`, TeacherCommentsResponse, { apoderado, query: { bimester: filtro?.bimestre } }),
    alumnoParaSecretaria: (alumnoId) => llamar('GET', `/v1/students/${seg(alumnoId)}`, Student, { rol: 'secretaria' }),
    decidirJustificacion: async (justificacionId, datos) => {
      const cuerpo = validarEntrada(DecideJustificationBody, datos, 'decidirJustificacion');
      return llamar('PATCH', `/v1/absence-justifications/${seg(justificacionId)}`, AbsenceJustification, { cuerpo, rol: 'secretaria' });
    },
  };
}

/** Cliente con la configuración del entorno: LMS_BASE_URL, LMS_SERVICE_KEY y, opcional, LMS_TIMEOUT_MS. */
export function clienteLmsDesdeEntorno(env: Record<string, string | undefined> = process.env): ClienteLms {
  const faltan = ['LMS_BASE_URL', 'LMS_SERVICE_KEY'].filter((k) => !env[k]);
  if (faltan.length) throw new ErrorLms('configuracion', `faltan variables de entorno: ${faltan.join(', ')}`);
  return crearClienteLms({
    baseUrl: env.LMS_BASE_URL!,
    serviceKey: env.LMS_SERVICE_KEY!,
    timeoutMs: env.LMS_TIMEOUT_MS ? Number(env.LMS_TIMEOUT_MS) : undefined,
  });
}
