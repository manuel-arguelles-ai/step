import type { LanguageModelV4, LanguageModelV4CallOptions } from '@ai-sdk/provider';
import { createDeepSeek } from '@ai-sdk/deepseek';
import { createGroq } from '@ai-sdk/groq';
import { entrarTurnoCola, fetchConCola, type AvisoCola, type EventoCola, type TurnoCola } from '@/modules/cola';
import type { ContextoAgente, RegistroDecisiones } from './tipos';
import { turnoAbierto } from './turnos';

export interface OpcionesRespaldo {
  principal: LanguageModelV4;
  respaldo?: LanguageModelV4;
  /** Tiempo máximo del principal antes de pasar al respaldo (por defecto 30 s). */
  timeoutPrincipalMs?: number;
  alUsarRespaldo?: (error: unknown) => void | Promise<void>;
  alResponder?: (proveedor: string, modeloId: string) => void;
}

async function conTiempo<T>(fn: (o: LanguageModelV4CallOptions) => PromiseLike<T>, o: LanguageModelV4CallOptions, ms: number): Promise<T> {
  const ctl = new AbortController();
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const vencido = new Promise<never>((_, rechazar) => {
    reloj = setTimeout(() => { const e = new Error(`el modelo principal superó ${ms} ms`); ctl.abort(e); rechazar(e); }, ms);
  });
  const signal = o.abortSignal ? AbortSignal.any([o.abortSignal, ctl.signal]) : ctl.signal;
  try {
    return await Promise.race([Promise.resolve(fn({ ...o, abortSignal: signal })), vencido]);
  } finally {
    clearTimeout(reloj);
  }
}

/**
 * D15 y D16: DeepSeek principal y Groq de respaldo detrás de una sola interfaz de modelo.
 * Hago el respaldo por llamada al modelo y no por conversación: si DeepSeek cae a mitad del bucle, no repito herramientas
 * que ya escribieron (una solicitud no se crea dos veces). Descarté reintentar la conversación entera por eso mismo.
 */
export function crearModeloConRespaldo(op: OpcionesRespaldo): LanguageModelV4 {
  const { principal, respaldo } = op;
  const ms = op.timeoutPrincipalMs ?? 30000;
  async function intentar<T>(llamar: (m: LanguageModelV4, o: LanguageModelV4CallOptions) => PromiseLike<T>, o: LanguageModelV4CallOptions): Promise<T> {
    try {
      const r = await conTiempo((x) => llamar(principal, x), o, ms);
      op.alResponder?.(principal.provider, principal.modelId);
      return r;
    } catch (e) {
      // Si quien llama canceló, no es una caída del proveedor: no paso al respaldo.
      if (!respaldo || o.abortSignal?.aborted) throw e;
      await op.alUsarRespaldo?.(e);
      const r = await llamar(respaldo, o);
      op.alResponder?.(respaldo.provider, respaldo.modelId);
      return r;
    }
  }
  return {
    specificationVersion: 'v4',
    provider: principal.provider,
    modelId: principal.modelId,
    supportedUrls: principal.supportedUrls,
    doGenerate: (o) => intentar((m, x) => m.doGenerate(x), o),
    // En streaming el respaldo cubre el arranque del flujo; un corte a mitad del flujo no se reintenta.
    doStream: (o) => intentar((m, x) => m.doStream(x), o),
  };
}

export const MODELO_DEEPSEEK = 'deepseek-flash';
export const MODELO_GROQ = 'openai/gpt-oss-120b';

/** El turno que arma el chat: a quién atribuir las esperas en cola (decision_log y traza) y cómo avisar al padre. */
export interface TurnoModelos {
  ctx: Pick<ContextoAgente, 'traceId' | 'apoderadoId' | 'sesionTipo'>;
  registro?: RegistroDecisiones;
  avisar?: (a: AvisoCola) => void;
  /** fetch de base (pruebas); por defecto el global. */
  fetchBase?: typeof fetch;
}

/**
 * D28 (019): una espera notable o un reintento por 429 queda en decision_log con el trace_id del turno y como span `cola.<proveedor>`
 * en la traza abierta. Los atributos son solo metadatos (proveedor, espera, motivo): nada del padre.
 */
function turnoDeCola(t: TurnoModelos): TurnoCola {
  const { traceId, apoderadoId, sesionTipo } = t.ctx;
  return {
    traceId,
    avisar: t.avisar,
    async alEsperar(e: EventoCola) {
      const atributos: Record<string, string | number | boolean> = {
        'step.cola.proveedor': e.proveedor, 'step.cola.motivo': e.motivo, 'step.cola.espera_ms': e.esperaMs, 'step.cola.reintento': e.reintento,
        ...(e.status ? { 'step.cola.status': e.status } : {}), ...(e.causa ? { 'step.cola.causa': e.causa } : {}),
      };
      turnoAbierto(traceId)?.span(`cola.${e.proveedor}`, 'CHAIN', undefined, atributos).fin({ atributos });
      await t.registro?.registrar({ traceId, instante: new Date().toISOString(), tipo: 'cola', apoderadoId, sesionTipo, latenciaMs: e.esperaMs, detalle: { ...e } });
    },
  };
}

/**
 * Modelos desde el entorno: DEEPSEEK_API_KEY (obligatoria) y GROQ_API_KEY (opcional, respaldo). Nunca imprimo las claves.
 * D16 (019): los dos proveedores reciben un fetch con cola (createDeepSeek y createGroq lo aceptan), así cualquier llamada que use estos
 * modelos respeta el ritmo sin tocar el bucle. Con `turno`, además fijo el turno en el contexto asíncrono para que Jev (creado una vez por
 * proceso) atribuya sus esperas al mismo trace_id; descarté pasar el turno por la firma del enrutador porque obligaba a tocar el bucle.
 */
export function modelosDesdeEntorno(
  env: Record<string, string | undefined> = process.env, turno?: TurnoModelos,
): { principal: LanguageModelV4; respaldo?: LanguageModelV4 } {
  if (!env.DEEPSEEK_API_KEY) throw new Error('falta la variable de entorno DEEPSEEK_API_KEY');
  const tc = turno ? turnoDeCola(turno) : undefined;
  if (tc) entrarTurnoCola(tc);
  const principal = createDeepSeek({ apiKey: env.DEEPSEEK_API_KEY, fetch: fetchConCola('deepseek', turno?.fetchBase, env, tc) })(env.DEEPSEEK_MODEL ?? MODELO_DEEPSEEK);
  const respaldo = env.GROQ_API_KEY
    ? createGroq({ apiKey: env.GROQ_API_KEY, fetch: fetchConCola('groq', turno?.fetchBase, env, tc) })(env.GROQ_MODEL ?? MODELO_GROQ)
    : undefined;
  return { principal, respaldo };
}
