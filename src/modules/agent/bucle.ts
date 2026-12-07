import { generateText, isStepCount, type ModelMessage } from 'ai';
import type { LanguageModelV4 } from '@ai-sdk/provider';
import type { ClienteLms } from '@/modules/lms';
import type { DecisionRuta, Enrutador } from '@/modules/intent-router';
import { estimarCostoUsd, hashEntrada, redactar, salDeHash } from '@/modules/trace';
import { decimalesConComa, fechasLegibles } from '@/modules/formato';
import { MENSAJE_DE_ABSTENCION, areaDeAbstencion } from './abstencion';
import { cifrasDe, textosDe, verificarCifras } from './calculos';
import { concordarGenero } from './hijos';
import { ocultarSecretos } from './redaccion';
import { verificarDerivacion } from './derivacion';
import { crearHerramientas } from './herramientas';
import { herramientasParaIntencion } from './intenciones';
import { renderizarPromptSistema } from './prompt/sistema';
import { crearModeloConRespaldo } from './proveedores';
import type { ContextoAgente, RegistroDecisiones, Recuperador, RepositorioSolicitudes, SpanTraza, Trazador } from './tipos';

export interface OpcionesAgente {
  ctx: ContextoAgente;
  /** Pregunta suelta o historial completo (el último mensaje es del padre). */
  pregunta?: string;
  mensajes?: ModelMessage[];
  modelos: { principal: LanguageModelV4; respaldo?: LanguageModelV4; timeoutPrincipalMs?: number };
  lms: ClienteLms;
  recuperador: Recuperador;
  solicitudes: RepositorioSolicitudes;
  registro: RegistroDecisiones;
  maxPasos?: number;
  /** Fecha de hoy en Lima (AAAA-MM-DD); inyectable para pruebas. */
  hoy?: string;
  abortSignal?: AbortSignal;
  /** D26: enrutador de intenciones (Jev). Sin él, decide siempre el modelo con todas las herramientas. */
  enrutador?: Enrutador;
  /** D29: trazas hacia MLflow. Sin él, no hay trazas y el agente funciona igual. */
  trazador?: Trazador;
  /** Conversación del portal (session.id de la traza). Por defecto, el traceId del turno. */
  conversacionId?: string;
  /** H1: nombre del apoderado; se protege igual que el de los hijos (la sesión del portal lo conoce). */
  nombreApoderado?: string;
  /** Sal del HMAC de la entrada; por defecto STEP_HASH_SAL. */
  salHash?: string;
  /** D31: el portal pasa 'proponer' (la justificación la crea el clic del padre); por defecto 'crear'. */
  justificacion?: 'crear' | 'proponer';
}

export interface LlamadaHerramienta { nombre: string; entrada: unknown; salida?: unknown; error?: boolean }

export interface ResultadoAgente {
  texto: string;
  pasos: number;
  herramientas: LlamadaHerramienta[];
  borradores: { hijo: string; texto: string; visibilidad: 'solo_hijo' | 'hijo_y_docentes' }[];
  solicitudesCreadas: { id: string; estado: 'pendiente'; hijo: string; fecha: string }[];
  cifras: { ok: boolean; noRespaldadas: string[] };
  proveedores: string[];
  promptVersion: string;
  /** Decisión del enrutador, si lo hubo. */
  ruta?: DecisionRuta;
}

export const hoyEnLima = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());

const textoDe = (m: ModelMessage): string =>
  typeof m.content === 'string' ? m.content : m.content.map((p) => ('text' in p && typeof p.text === 'string' ? p.text : '')).join(' ');
const ultimaPreguntaDelPadre = (ms: ModelMessage[]): string => textoDe([...ms].reverse().find((m) => m.role === 'user') ?? ms[ms.length - 1]!);

/** D36: lo que no puede salir hacia Jev ni a una traza: el correo, el nombre completo de cada hijo, sus partes y sus alias. */
const partes = (nombre: string) => [nombre, ...nombre.split(/\s+/).filter((t) => t.length >= 3)];
const datosProtegidos = (ctx: ContextoAgente, nombreApoderado?: string): string[] => [
  ctx.emailApoderado,
  ...(nombreApoderado ? partes(nombreApoderado) : []),
  ...ctx.hijos.flatMap((h) => [h.nombre, ...h.nombre.split(/\s+/).filter((t) => t.length >= 3), ...(h.alias ?? [])]),
];

/** H3: del error del proveedor solo la clase y el código (Error:503), redactado por si acaso; el mensaje crudo puede traer correos o nombres. */
const claseDeError = (e: unknown, protegidos: readonly string[]): string => {
  const x = e as { name?: string; statusCode?: number; status?: number; code?: string | number; message?: string } | undefined;
  const codigo = x?.statusCode ?? x?.status ?? x?.code ?? /\b([45]\d\d)\b/.exec(String(x?.message ?? e))?.[1];
  return redactar(`${x?.name ?? 'Error'}${codigo ? `:${codigo}` : ''}`, protegidos).slice(0, 60);
};

/**
 * D17: el bucle lo hace el AI SDK (generateText con tools y stopWhen); las reglas de seguridad viven en mi código:
 * resolución del hijo en el servidor, esquemas estrictos, cifras calculadas, escrituras como solicitudes y verificación de cifras.
 * D26 y D28: antes del modelo corre el enrutador; su decisión, cada llamada al modelo y cada herramienta quedan en el registro con el traceId.
 */
export async function ejecutarAgente(op: OpcionesAgente): Promise<ResultadoAgente> {
  const { ctx } = op;
  if (!op.pregunta && !op.mensajes?.length) throw new Error('falta la pregunta o el historial');
  const preguntaPadre = op.pregunta ?? ultimaPreguntaDelPadre(op.mensajes!);
  const protegidos = datosProtegidos(ctx, op.nombreApoderado);
  const entradaHash = hashEntrada(preguntaPadre, op.salHash ?? salDeHash());
  const hoy = op.hoy ?? hoyEnLima();
  // D28 (016): renderizo una vez por turno; el id `versión/variante#hash` es lo que queda en decision_log, en la traza y en el resultado,
  // así cada respuesta se reconstruye con el texto exacto (los dos modos de justificación ya no comparten identificador).
  const prompt = renderizarPromptSistema(ctx, hoy, op.justificacion ?? 'crear');

  // D28: el modo (quién decidió el turno) y el hash de la entrada se estampan aquí, en un solo sitio, para todos los eventos del turno.
  let modo: 'jev' | 'modelo' = 'modelo';
  const registro: RegistroDecisiones = { registrar: (e) => op.registro.registrar({ modo, entradaHash, ...e }) };
  const base0 = () => ({ traceId: ctx.traceId, instante: new Date().toISOString(), apoderadoId: ctx.apoderadoId, sesionTipo: ctx.sesionTipo });

  const turno = op.trazador?.iniciarTurno({
    traceId: ctx.traceId, conversacionId: op.conversacionId ?? ctx.traceId, apoderadoId: ctx.apoderadoId, sesionTipo: ctx.sesionTipo,
    pregunta: preguntaPadre, datosProtegidos: protegidos, promptVersion: prompt.id,
  });
  const vaciar = async () => { await op.trazador?.vaciar(); };

  try {
    // ---- D26: enrutador. Jev ve la pregunta sin correo ni nombres de los hijos (D36) y nunca decide el alumno.
    let ruta: DecisionRuta | undefined;
    if (op.enrutador) {
      const span = turno?.span('router.intent', 'CHAIN', preguntaPadre);
      ruta = await op.enrutador.enrutar(redactar(preguntaPadre, protegidos), { abortSignal: op.abortSignal });
      modo = ruta.modo;
      const { latenciaMs, ...resto } = ruta;
      span?.fin({ salida: resto, atributos: { 'step.modo': ruta.modo, 'step.motivo_ruta': ruta.motivo } });
      await registro.registrar({ ...base0(), tipo: 'ruteo', latenciaMs, detalle: { ...resto } });
    }

    // R2: fuera de alcance con Jev seguro. Sin modelo, sin herramientas: es la abstención más barata y la más difícil de inyectar.
    // H4: Jev solo ve el último mensaje; en una conversación con más de un mensaje del padre una continuación («ayer») puede parecer ajena,
    // así que ahí no abstengo directo: decide el LLM con herramientas.
    const variosTurnos = (op.mensajes?.filter((m) => m.role === 'user').length ?? 0) > 1;
    if (ruta?.modo === 'jev' && ruta.intencion === 'fuera_de_alcance' && !variosTurnos) {
      // D17: solo derivo a secretaría si es un trámite de la academia; datos de otro alumno y temas ajenos no se derivan a nadie.
      const area = areaDeAbstencion(preguntaPadre);
      const mensaje = MENSAJE_DE_ABSTENCION[area];
      await registro.registrar({ ...base0(), tipo: 'abstencion', detalle: { area, origen: 'jev' } });
      turno?.fin({ salida: mensaje, atributos: { 'step.modo': 'jev', 'step.abstencion': true } });
      return {
        texto: mensaje, pasos: 0, herramientas: [], borradores: [], solicitudesCreadas: [], cifras: { ok: true, noRespaldadas: [] },
        proveedores: [], promptVersion: prompt.id, ruta,
      };
    }

    const proveedores: string[] = [];
    let respondio: { proveedor: string; modeloId: string } | undefined;
    const modelo = crearModeloConRespaldo({
      principal: op.modelos.principal,
      respaldo: op.modelos.respaldo,
      timeoutPrincipalMs: op.modelos.timeoutPrincipalMs,
      alUsarRespaldo: (e) => registro.registrar({
        ...base0(), tipo: 'respaldo',
        detalle: { principal: op.modelos.principal.provider, respaldo: op.modelos.respaldo?.provider, error: claseDeError(e, protegidos) },
      }),
      alResponder: (proveedor, modeloId) => { respondio = { proveedor, modeloId }; if (!proveedores.includes(proveedor)) proveedores.push(proveedor); },
    });

    const tools = crearHerramientas({ ctx, lms: op.lms, recuperador: op.recuperador, solicitudes: op.solicitudes, registro, justificacion: op.justificacion });

    // D28: junto lo que pasa en cada llamada al modelo y lo registro al final; los callbacks del SDK no deben tragarse un fallo de inserción.
    const llamadasModelo: { instante: string; paso: number; modeloVersion: string; latenciaMs: number; tokensEntrada: number; tokensSalida: number; finishReason: string }[] = [];
    let spanLlm: SpanTraza | undefined;
    let t0Llm = 0;
    const spansHerramienta = new Map<string, SpanTraza>();

    const base = {
      model: modelo,
      system: prompt.texto,
      tools,
      // D26: con pista segura el modelo ve solo las herramientas de esa intención (más las de escape); sin pista ve todas.
      ...(ruta?.modo === 'jev' && ruta.intencion && ruta.intencion !== 'fuera_de_alcance' ? { activeTools: herramientasParaIntencion(ruta.intencion) } : {}),
      stopWhen: isStepCount(op.maxPasos ?? 8),
      // El respaldo ya lo hace el modelo envuelto; no quiero reintentos ocultos que dupliquen la espera.
      maxRetries: 0,
      abortSignal: op.abortSignal,
      onLanguageModelCallStart: () => {
        t0Llm = Date.now();
        spanLlm = turno?.span(`llm.${llamadasModelo.length + 1}`, 'CHAT_MODEL');
      },
      onLanguageModelCallEnd: (ev: { provider: string; modelId: string; finishReason: string; usage: { inputTokens?: number; outputTokens?: number } }) => {
        const modeloVersion = `${respondio?.proveedor ?? ev.provider}/${respondio?.modeloId ?? ev.modelId}`;
        const l = {
          instante: new Date().toISOString(), paso: llamadasModelo.length + 1, modeloVersion, latenciaMs: Date.now() - t0Llm,
          tokensEntrada: ev.usage.inputTokens ?? 0, tokensSalida: ev.usage.outputTokens ?? 0, finishReason: String(ev.finishReason),
        };
        llamadasModelo.push(l);
        spanLlm?.fin({ atributos: {
          'llm.modelo': modeloVersion, 'llm.finish_reason': l.finishReason, 'llm.tokens_entrada': l.tokensEntrada, 'llm.tokens_salida': l.tokensSalida,
          'mlflow.chat.tokenUsage': JSON.stringify({ input_tokens: l.tokensEntrada, output_tokens: l.tokensSalida, total_tokens: l.tokensEntrada + l.tokensSalida }),
        } });
        spanLlm = undefined;
      },
      onToolExecutionStart: (ev: { toolCall: { toolCallId: string; toolName: string; input: unknown } }) => {
        const s = turno?.span(`tool.${ev.toolCall.toolName}`, 'TOOL', ev.toolCall.input);
        if (s) spansHerramienta.set(ev.toolCall.toolCallId, s);
      },
      onToolExecutionEnd: (ev: { toolCall: { toolCallId: string }; toolOutput: { type: string; output?: unknown; error?: unknown } }) => {
        const s = spansHerramienta.get(ev.toolCall.toolCallId);
        if (!s) return;
        if (ev.toolOutput.type === 'tool-error') s.fin({ error: ev.toolOutput.error });
        else s.fin({ salida: ev.toolOutput.output });
        spansHerramienta.delete(ev.toolCall.toolCallId);
      },
    };

    const registrarLlamadasModelo = async () => {
      for (const l of llamadasModelo) {
        await registro.registrar({
          ...base0(), instante: l.instante, tipo: 'modelo', latenciaMs: l.latenciaMs, modeloVersion: l.modeloVersion, promptsVersion: prompt.id,
          costoUsd: estimarCostoUsd(l.modeloVersion, l.tokensEntrada, l.tokensSalida),
          detalle: { paso: l.paso, finishReason: l.finishReason, tokensEntrada: l.tokensEntrada, tokensSalida: l.tokensSalida },
        });
      }
    };

    let r;
    try {
      r = op.mensajes?.length
        ? await generateText({ ...base, messages: op.mensajes })
        : await generateText({ ...base, prompt: op.pregunta! });
    } catch (e) {
      spanLlm?.fin({ error: e });
      await registrarLlamadasModelo();
      throw e;
    }
    await registrarLlamadasModelo();

    const herramientas: LlamadaHerramienta[] = [];
    for (const paso of r.steps) {
      const porId = new Map<string, LlamadaHerramienta>();
      for (const parte of paso.content) {
        if (parte.type === 'tool-call') {
          const h: LlamadaHerramienta = { nombre: parte.toolName, entrada: parte.input };
          porId.set(parte.toolCallId, h);
          herramientas.push(h);
        } else if (parte.type === 'tool-result') {
          const h = porId.get(parte.toolCallId);
          if (h) h.salida = parte.output;
        } else if (parte.type === 'tool-error') {
          const h = porId.get(parte.toolCallId);
          if (h) { h.error = true; h.salida = { error: ocultarSecretos(String((parte.error as Error)?.message ?? parte.error), protegidos).slice(0, 300) }; }
        }
      }
    }

    const exitosas = herramientas.filter((h) => !h.error);
    const borradores = exitosas.filter((h) => h.nombre === 'preparar_mensaje_al_hijo')
      .flatMap((h) => (h.salida as { borradores?: ResultadoAgente['borradores'] })?.borradores ?? []);
    const solicitudesCreadas = exitosas.filter((h) => h.nombre === 'solicitar_justificacion')
      .flatMap((h) => { const s = (h.salida as { solicitud?: ResultadoAgente['solicitudesCreadas'][number] })?.solicitud; return s ? [s] : []; });

    const cifras = verificarCifras(r.text, cifrasDe(exitosas.map((h) => h.salida)), { textos: textosDe(exitosas.map((h) => h.salida)) });
    if (!cifras.ok) {
      await registro.registrar({ ...base0(), tipo: 'cifras_no_respaldadas', detalle: { cifras: cifras.noRespaldadas } });
    }

    // Corrección 27-nov (p08): una derivación afirmada sin escalar_a_persona exitosa se corrige en el texto y queda en decision_log
    // (solo el conteo de frases: D36, nada del texto del padre ni del modelo).
    const derivacion = verificarDerivacion(r.text, herramientas);
    if (derivacion.corregida) {
      await registro.registrar({ ...base0(), tipo: 'derivacion_no_respaldada', promptsVersion: prompt.id, detalle: { accion: 'texto_corregido', frases: derivacion.frases } });
    }

    // R16 (fechas), R22 (género) y R23 (coma decimal) se aplican al texto que ve el padre. Las cifras ya se verificaron sobre el texto original,
    // y verificarCifras acepta punto y coma, así que el cambio de forma no altera la verificación.
    const textoFinal = concordarGenero(decimalesConComa(fechasLegibles(derivacion.texto, hoy)), ctx.hijos);
    turno?.fin({
      salida: textoFinal,
      atributos: { 'step.modo': modo, 'step.pasos': r.steps.length, 'step.herramientas': herramientas.map((h) => h.nombre).join(','), 'step.cifras_ok': cifras.ok, 'step.proveedores': proveedores.join(',') },
    });
    return { texto: textoFinal, pasos: r.steps.length, herramientas, borradores, solicitudesCreadas, cifras, proveedores, promptVersion: prompt.id, ruta };
  } catch (e) {
    turno?.fin({ error: e, atributos: { 'step.modo': modo } });
    throw e;
  } finally {
    await vaciar();
  }
}
