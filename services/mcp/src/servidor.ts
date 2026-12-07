// Servidor MCP de STEP. D19: lectura del LMS y escritura solo como solicitud con estado.
// D01: reutilizo el conector del LMS y la resolución de hijos de la app (importación relativa: este paquete no usa el alias `@/` de Next).
// Si importar la app completa fuera un problema, bastaría `contracts/lms.ts` y un fetch mínimo; hoy `modules/lms` y `agent/hijos` no arrastran nada pesado.
import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { ErrorLms, type ClienteLms } from '../../../src/modules/lms/index';
import { resolverHijos } from '../../../src/modules/agent/hijos';
import { AlmacenBorradores, type Visibilidad } from './confirmaciones';

export interface EventoMcp {
  trace_id: string;
  instante: string;
  herramienta: string;
  apoderado: string;
  resultado: 'ok' | 'error';
  latencia_ms: number;
  detalle?: Record<string, unknown>;
}

export interface OpcionesServidor {
  lms: ClienteLms;
  /** D41: lo fija el arranque (STEP_MCP_APODERADO), nunca el cliente MCP. Identidad simulada para la demo local. */
  apoderadoId: string;
  /** Sink de eventos. Por defecto, JSON por línea a stderr (stdout es del protocolo). */
  traza?: (e: EventoMcp) => void;
  borradores?: AlmacenBorradores;
}

// Todos los esquemas son .strict(): un argumento no previsto (p. ej. apoderadoId) es un error, no se ignora en silencio.
const Fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'fecha esperada: AAAA-MM-DD');
const Hijo = z.string().trim().min(1).max(80).optional()
  .describe('Nombre o alias del hijo tal como lo dijo el padre, o «ambos». Omítelo si tiene un solo hijo.');

const trazaStderr = (e: EventoMcp) => { process.stderr.write(`${JSON.stringify(e)}\n`); };

type Resultado = { content: { type: 'text'; text: string }[]; isError?: boolean };
const ok = (datos: unknown): Resultado => ({ content: [{ type: 'text', text: JSON.stringify(datos) }] });
const fallo = (mensaje: string, extra: Record<string, unknown> = {}): Resultado => ({ content: [{ type: 'text', text: JSON.stringify({ error: true, mensaje, ...extra }) }], isError: true });

export async function crearServidorStep(op: OpcionesServidor): Promise<McpServer> {
  const { lms, apoderadoId } = op;
  const traza = op.traza ?? trazaStderr;
  const borradores = op.borradores ?? new AlmacenBorradores();
  const servidor = new McpServer({ name: 'step-mcp', version: '0.1.0' }, {
    instructions: 'Portal de padres STEP (datos simulados). Lectura de hijos, asistencia, notas y sílabo; las escrituras son solicitudes: una justificación queda pendiente de secretaría y un mensaje al hijo solo sale si el padre confirma el texto exacto.',
  });

  /** Envoltura común: trace_id por llamada, latencia y errores del LMS convertidos en un error de herramienta explicable. */
  function registrada<A>(nombre: string, fn: (args: A, e: { detalle: Record<string, unknown> }) => Promise<Resultado>) {
    return async (args: A): Promise<Resultado> => {
      const t0 = Date.now();
      const ev = { detalle: {} as Record<string, unknown> };
      let r: Resultado;
      try {
        r = await fn(args, ev);
      } catch (e) {
        r = e instanceof ErrorLms
          ? fallo('El LMS no pudo atender la consulta.', { tipo: e.tipo, status: e.status })
          : fallo('Error interno del servidor MCP.');
        ev.detalle.error = e instanceof ErrorLms ? `${e.tipo}:${e.codigo ?? e.status ?? ''}` : (e as Error).name;
      }
      traza({
        trace_id: randomUUID(), instante: new Date().toISOString(), herramienta: nombre, apoderado: apoderadoId,
        resultado: r.isError ? 'error' : 'ok', latencia_ms: Date.now() - t0, ...(Object.keys(ev.detalle).length ? { detalle: ev.detalle } : {}),
      });
      return r;
    };
  }

  // D32: la lista de hijos sale del LMS con la identidad del arranque; el cliente solo da un nombre.
  async function resolver(hijo: string | undefined, unico = false) {
    const hijos = (await lms.hijosDeApoderado(apoderadoId)).map((h) => ({
      alumnoId: h.id, nombre: `${h.givenName} ${h.familyName1}`, alias: [h.givenName.split(' ')[0]!],
    }));
    // Si pasan un id literal, solo vale si es de uno de SUS hijos; para el resolvedor sigue siendo un texto sin coincidencia.
    const r = resolverHijos({ hijos }, hijo);
    if (r.tipo === 'no_encontrado') return { fallo: fallo('no encontrado entre tus hijos') };
    if (r.tipo === 'aclaracion') return { fallo: ok({ necesitaAclaracion: true, opciones: r.opciones }) };
    if (unico && r.hijos.length !== 1) return { fallo: ok({ necesitaAclaracion: true, opciones: hijos.map((h) => h.nombre) }) };
    return { hijos: r.hijos };
  }

  const lectura = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

  servidor.registerTool('listar_hijos', {
    description: 'Lista los hijos del apoderado (nombre, sección).', inputSchema: z.object({}).strict(), annotations: lectura,
  }, registrada('listar_hijos', async () => {
    const hs = await lms.hijosDeApoderado(apoderadoId);
    return ok({ hijos: hs.map((h) => ({ nombre: `${h.givenName} ${h.familyName1} ${h.familyName2}`, seccion: h.section })) });
  }));

  servidor.registerTool('consultar_asistencia', {
    description: 'Asistencia de un hijo: resumen y registros, con rango de fechas opcional. Las cifras las calcula el LMS.',
    inputSchema: z.object({ hijo: Hijo, desde: Fecha.optional(), hasta: Fecha.optional() }).strict(), annotations: lectura,
  }, registrada('consultar_asistencia', async (a: { hijo?: string; desde?: string; hasta?: string }) => {
    const r = await resolver(a.hijo);
    if (r.fallo) return r.fallo;
    const resultados = await Promise.all(r.hijos.map(async (h) => {
      const x = await lms.asistencia(h.alumnoId, apoderadoId, { desde: a.desde, hasta: a.hasta });
      return { hijo: h.nombre, resumen: x.summary, registros: x.records.filter((q) => q.status !== 'presente') };
    }));
    return ok({ resultados, nota: 'registros solo con las fechas que no fueron presente' });
  }));

  servidor.registerTool('consultar_notas', {
    description: 'Notas de un hijo con promedios (calculados por el LMS), con filtro opcional por bimestre.',
    inputSchema: z.object({ hijo: Hijo, bimestre: z.number().int().min(1).max(4).optional() }).strict(), annotations: lectura,
  }, registrada('consultar_notas', async (a: { hijo?: string; bimestre?: number }) => {
    const r = await resolver(a.hijo);
    if (r.fallo) return r.fallo;
    const resultados = await Promise.all(r.hijos.map(async (h) => {
      const x = await lms.notas(h.alumnoId, apoderadoId, { bimestre: a.bimestre });
      return { hijo: h.nombre, promedioGeneral: x.averages.general, porCurso: x.averages.byCourse, notas: x.results };
    }));
    return ok({ resultados });
  }));

  servidor.registerTool('consultar_silabo', {
    description: 'Cursos y sílabo (temas por bimestre) de un hijo.', inputSchema: z.object({ hijo: Hijo }).strict(), annotations: lectura,
  }, registrada('consultar_silabo', async (a: { hijo?: string }) => {
    const r = await resolver(a.hijo);
    if (r.fallo) return r.fallo;
    const resultados = await Promise.all(r.hijos.map(async (h) => {
      const x = await lms.cursos(h.alumnoId, apoderadoId);
      return { hijo: h.nombre, cursos: x.courses.map((c) => ({ curso: c.name, docente: `${c.teacher.givenName} ${c.teacher.familyName1}`, silabo: c.syllabus })) };
    }));
    return ok({ resultados });
  }));

  // D31: la solicitud nace pendiente; no existe ninguna herramienta que apruebe (eso lo decide secretaría).
  servidor.registerTool('solicitar_justificacion', {
    description: 'Crea una solicitud de justificación de inasistencia en estado PENDIENTE; la aprueba o rechaza secretaría.',
    inputSchema: z.object({ hijo: Hijo, fecha: Fecha, motivo: z.string().trim().min(3).max(500) }).strict(),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, registrada('solicitar_justificacion', async (a: { hijo?: string; fecha: string; motivo: string }) => {
    const r = await resolver(a.hijo, true);
    if (r.fallo) return r.fallo;
    const h = r.hijos[0]!;
    const j = await lms.crearJustificacion(h.alumnoId, apoderadoId, { date: a.fecha, reason: a.motivo });
    return ok({ id: j.id, hijo: h.nombre, fecha: j.date, estado: j.status, mensaje: 'Solicitud creada; queda pendiente de la decisión de secretaría.' });
  }));

  // D33: primera llamada, solo borrador. No toca el LMS.
  servidor.registerTool('preparar_mensaje_al_hijo', {
    description: 'Prepara un BORRADOR de mensaje al hijo; no lo envía. Muestra al padre el texto exacto y, solo si él confirma, llama a enviar_mensaje_confirmado con el token.',
    inputSchema: z.object({ hijo: Hijo, texto: z.string().trim().min(1).max(1000), visibilidad: z.enum(['solo_hijo', 'hijo_y_docentes']).default('solo_hijo').describe('Por defecto solo el hijo lo ve (D33).') }).strict(),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, registrada('preparar_mensaje_al_hijo', async (a: { hijo?: string; texto: string; visibilidad: Visibilidad }) => {
    const r = await resolver(a.hijo, true);
    if (r.fallo) return r.fallo;
    const h = r.hijos[0]!;
    const { token, vence } = borradores.crear({ apoderadoId, alumnoId: h.alumnoId, nombreHijo: h.nombre, texto: a.texto, visibilidad: a.visibilidad });
    return ok({
      enviado: false, hijo: h.nombre, texto: a.texto, visibilidad: a.visibilidad, tokenConfirmacion: token, venceEn: vence,
      instruccion: 'No se envió. Muestra este texto exacto al padre; solo si lo confirma, llama a enviar_mensaje_confirmado con el token.',
    });
  }));

  // D33: segunda llamada. El texto, el hijo y la visibilidad salen del borrador guardado, no de los argumentos.
  servidor.registerTool('enviar_mensaje_confirmado', {
    description: 'Envía el borrador al hijo. Requiere el token de preparar_mensaje_al_hijo (un solo uso, vence a los 10 min) y la confirmación explícita del padre.',
    inputSchema: z.object({ token: z.string().min(8).max(200), confirmadoPorPadre: z.literal(true).describe('Solo true si el padre confirmó el texto exacto.') }).strict(),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, registrada('enviar_mensaje_confirmado', async (a: { token: string; confirmadoPorPadre: true }, ev) => {
    const b = borradores.consumir(a.token, apoderadoId);
    if (!b) { ev.detalle.motivo = 'token_invalido_usado_o_vencido'; return fallo('Token de confirmación inválido, ya usado o vencido: no se envió nada. Prepara el mensaje otra vez.'); }
    const m = await lms.enviarMensaje(b.alumnoId, apoderadoId, { body: b.texto, visibility: b.visibilidad });
    return ok({ enviado: true, hijo: b.nombreHijo, visibilidad: m.visibility, mensajeId: m.id });
  }));

  return servidor;
}
