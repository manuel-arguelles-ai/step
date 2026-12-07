// Rutas de API del portal como fábricas: la ruta de Next solo inyecta la sesión de Auth.js y los servicios. Así se prueban sin Next.
import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { SesionApoderado, SesionStep } from '@/modules/auth';
import { CuerpoChat, historialAModelo, responderChat, type DepsChat } from './chat';
import { contextoDesdeSesion } from './contexto';
import { ErrorPortal, json, respuestaDeError } from './errores';
import { Idempotencia } from './idempotencia';
import { LimiteTasa } from './limite-tasa';
import { colaSecretaria, confirmarJustificacion, confirmarMensaje, decidirJustificacion, solicitudesDeApoderado } from './solicitudes';

type Env = Record<string, string | undefined>;
export interface DepsRutas extends DepsChat { sesion: () => Promise<SesionStep | null>; env: Env; idempotencia?: Idempotencia; limiteChat?: LimiteTasa }

const Fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Clave = z.string().min(4).max(100).regex(/^[A-Za-z0-9_-]+$/);
// Hallazgo 9 de QA D: el navegador aún puede mandar un traceId (la interfaz lo hacía), pero el servidor lo ignora y registra con uno propio:
// validarlo como «uuid y de este apoderado» pedía guardar los de cada turno; ignorarlo es lo más simple y no deja forjar el rastro.
const TraceId = z.string().max(200).optional();
// D31 y D33: `confirmado: true` literal. Sin él la ruta no escribe: la confirmación es un acto del padre, no un valor por defecto.
const CuerpoJustificacion = z.object({
  hijo: z.string().trim().min(1).max(120), fecha: Fecha, motivo: z.string().trim().min(3).max(500),
  confirmado: z.literal(true), claveIdempotencia: Clave, traceId: TraceId,
}).strict();
const CuerpoMensaje = z.object({
  hijo: z.string().trim().min(1).max(120), texto: z.string().trim().min(1).max(1000),
  visibilidad: z.enum(['solo_hijo', 'hijo_y_docentes']).optional(), confirmado: z.literal(true), claveIdempotencia: Clave, traceId: TraceId,
}).strict();
const CuerpoDecision = z.object({ decision: z.enum(['aprobada', 'rechazada']), comentario: z.string().trim().min(3).max(500) }).strict();

// Una por proceso: compartida entre peticiones para que el doble clic vea la primera escritura.
const IDEMPOTENCIA_GLOBAL = new Idempotencia();
// Hallazgo 8: 20 turnos de chat por minuto y apoderado (cada turno es una llamada a un modelo de pago).
const LIMITE_CHAT_GLOBAL = new LimiteTasa(20, 60_000);

/** Huella del cuerpo confirmado: la clave de idempotencia solo vale para ESTE contenido (hallazgo 7). */
const huella = (...partes: unknown[]) => createHash('sha256').update(JSON.stringify(partes)).digest('hex');

/** Barrera CSRF y de tipo de contenido para las peticiones que escriben (hallazgo 5 de QA D). */
function exigirPeticionPropia(req: Request) {
  // Comparo con la cabecera Host: Next reescribe el host de req.url (127.0.0.1 → localhost) en desarrollo.
  const host = req.headers.get('host') ?? new URL(req.url).host;
  const origen = req.headers.get('origin');
  const rechazo = () => new ErrorPortal(403, 'origen_no_permitido', 'Petición no permitida.');
  if (origen !== null) {
    // «Origin: null» (iframes con sandbox, redirecciones entre sitios) o un valor que no es URL no son de este sitio: 403, no 500.
    let h: string;
    try { h = new URL(origen).host; } catch { throw rechazo(); }
    if (h !== host) throw rechazo();
  } else if (!['same-origin', 'none'].includes(req.headers.get('sec-fetch-site') ?? '')) {
    // Sin Origin, solo un navegador que declara que la petición es del mismo sitio (o escrita por el usuario). Antes pasaba cualquier cosa sin Origin.
    throw rechazo();
  }
  // Solo JSON: un formulario cruzado (text/plain, urlencoded) ni siquiera se lee.
  if (!/^application\/json\s*(;|$)/i.test((req.headers.get('content-type') ?? '').trim())) {
    throw new ErrorPortal(415, 'tipo_no_permitido', 'La petición debe enviarse como JSON.');
  }
}

export function crearRutasPortal(deps: DepsRutas) {
  const idem = deps.idempotencia ?? IDEMPOTENCIA_GLOBAL;
  const limiteChat = deps.limiteChat ?? LIMITE_CHAT_GLOBAL;

  /** Toda ruta valida la sesión en el servidor, y las que escriben comprueban que la petición venga de este mismo sitio (CSRF). */
  function manejar(rol: SesionStep['rol'], fn: (s: SesionStep, req: Request) => Promise<Response>) {
    return async (req: Request): Promise<Response> => {
      try {
        if (req.method !== 'GET') exigirPeticionPropia(req);
        const s = await deps.sesion();
        if (!s) throw new ErrorPortal(401, 'sin_sesion', 'Inicia sesión para continuar.');
        if (s.rol !== rol) throw new ErrorPortal(403, 'rol_no_permitido', 'No tienes acceso a esta sección.');
        return await fn(s, req);
      } catch (e) {
        if (e instanceof ErrorPortal) return respuestaDeError(e);
        console.error('[portal] error no controlado', (e as Error)?.name, String((e as Error)?.message ?? e).slice(0, 200));
        return json(500, { error: 'interno', mensaje: 'Algo falló de nuestro lado. Intenta de nuevo.' });
      }
    };
  }

  async function cuerpo<T>(req: Request, esquema: z.ZodType<T>): Promise<T> {
    let datos: unknown;
    try { datos = await req.json(); } catch { throw new ErrorPortal(400, 'cuerpo_invalido', 'La petición no es válida.'); }
    const r = esquema.safeParse(datos);
    if (!r.success) {
      const sinConfirmar = r.error.issues.some((i) => i.path[0] === 'confirmado');
      throw new ErrorPortal(400, sinConfirmar ? 'requiere_confirmacion' : 'cuerpo_invalido',
        sinConfirmar ? 'Esta acción necesita tu confirmación explícita.' : 'Revisa los datos enviados.');
    }
    return r.data;
  }

  const ctxDe = (s: SesionStep) => contextoDesdeSesion(s as SesionApoderado, deps);

  return {
    chat: manejar('apoderado', async (s, req) => {
      if (!limiteChat.permitir(s.rol === 'apoderado' ? s.apoderadoId : 'secretaria')) {
        throw new ErrorPortal(429, 'demasiados_turnos', 'Estás escribiendo muy rápido. Espera un momento y vuelve a intentar.');
      }
      const c = await cuerpo(req, CuerpoChat);
      const mensajes = historialAModelo(c.messages);
      const ctx = await ctxDe(s);
      return responderChat({ ctx, mensajes, deps, env: deps.env, abortSignal: req.signal, nombreApoderado: s.nombre, conversacionId: c.id });
    }),

    confirmarJustificacion: manejar('apoderado', async (s, req) => {
      const c = await cuerpo(req, CuerpoJustificacion);
      const ctx = await ctxDe(s);
      const r = await idem.ejecutar(`${ctx.apoderadoId}:justificacion:${c.claveIdempotencia}`, () =>
        confirmarJustificacion(ctx, { hijo: c.hijo, fecha: c.fecha, motivo: c.motivo }, deps), huella(c.hijo, c.fecha, c.motivo));
      return json(r.primera ? 201 : 200, { solicitud: r.valor });
    }),

    enviarMensaje: manejar('apoderado', async (s, req) => {
      const c = await cuerpo(req, CuerpoMensaje);
      const ctx = await ctxDe(s);
      const r = await idem.ejecutar(`${ctx.apoderadoId}:mensaje:${c.claveIdempotencia}`, () =>
        confirmarMensaje(ctx, { hijo: c.hijo, texto: c.texto, visibilidad: c.visibilidad }, deps), huella(c.hijo, c.texto, c.visibilidad ?? 'solo_hijo'));
      return json(r.primera ? 201 : 200, { mensaje: r.valor });
    }),

    listarSolicitudes: manejar('apoderado', async (s) => json(200, { solicitudes: await solicitudesDeApoderado(await ctxDe(s), deps) })),

    pendientesSecretaria: manejar('secretaria', async () => json(200, await colaSecretaria(deps))),

    decidirJustificacion: (req: Request, id: string) => manejar('secretaria', async (s, r) => {
      const c = await cuerpo(r, CuerpoDecision);
      return json(200, { solicitud: await decidirJustificacion(id, c, deps, s) });
    })(req),
  };
}
