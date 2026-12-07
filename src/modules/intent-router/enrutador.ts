import { INTENCIONES, TIEMPO_JEV_MS, UMBRAL_POR_DEFECTO, esIntencion, type Intencion } from './categorias';
import { ErrorJev, type ClienteJev } from './jev';

export type MotivoRuta = 'umbral_alcanzado' | 'bajo_umbral' | 'caida_jev' | 'categoria_desconocida';

/** Decisión del enrutador. Va completa al registro (ruteo); no lleva el texto del padre. */
export interface DecisionRuta {
  /** Quién decide el turno: 'jev' = hay pista de Jev; 'modelo' = decide el LLM con todas las herramientas. */
  modo: 'jev' | 'modelo';
  motivo: MotivoRuta;
  /** Solo con modo 'jev'. */
  intencion?: Intencion;
  /** Lo que Jev propuso aunque no alcanzara el umbral (para calibrar). */
  candidata?: Intencion;
  probabilidad?: number;
  umbral: number;
  latenciaMs: number;
  jevModelo?: string;
  /** Tipo de la caída (red, tiempo, http, contrato). Nunca un mensaje ni un stack. */
  error?: string;
}

export interface Enrutador {
  enrutar(pregunta: string, op?: { abortSignal?: AbortSignal }): Promise<DecisionRuta>;
}

export interface OpcionesEnrutador {
  jev: ClienteJev;
  umbral?: number;
  timeoutMs?: number;
}

/**
 * D26 y D27: Jev elige la intención; si la probabilidad llega al umbral, el agente la recibe como pista; si no, o si Jev
 * falla o tarda, decide el LLM. Jev nunca decide el alumno ni escribe: aquí solo sale una intención y una probabilidad.
 * El tiempo lo corto yo con una carrera y no solo con el cliente: un cliente que ignore la cancelación no debe retener al padre.
 */
export function crearEnrutador(op: OpcionesEnrutador): Enrutador {
  const umbral = op.umbral ?? UMBRAL_POR_DEFECTO;
  const ms = op.timeoutMs ?? TIEMPO_JEV_MS;
  return {
    async enrutar(pregunta, o = {}) {
      const t0 = Date.now();
      const ctl = new AbortController();
      let reloj: ReturnType<typeof setTimeout> | undefined;
      const limite = new Promise<never>((_, mal) => { reloj = setTimeout(() => { ctl.abort(); mal(new ErrorJev('tiempo', `Jev superó ${ms} ms`)); }, ms); });
      try {
        const signal = o.abortSignal ? AbortSignal.any([o.abortSignal, ctl.signal]) : ctl.signal;
        const r = await Promise.race([op.jev.clasificar(pregunta, INTENCIONES, { abortSignal: signal }), limite]);
        const base = { umbral, latenciaMs: Date.now() - t0, probabilidad: r.probabilidad, jevModelo: r.modelo };
        if (!esIntencion(r.categoria)) return { ...base, modo: 'modelo', motivo: 'categoria_desconocida' };
        if (r.probabilidad >= umbral) return { ...base, modo: 'jev', motivo: 'umbral_alcanzado', intencion: r.categoria };
        return { ...base, modo: 'modelo', motivo: 'bajo_umbral', candidata: r.categoria };
      } catch (e) {
        return { modo: 'modelo', motivo: 'caida_jev', umbral, latenciaMs: Date.now() - t0, error: e instanceof ErrorJev ? (e.status ? `${e.tipo}:${e.status}` : e.tipo) : 'desconocido' };
      } finally {
        clearTimeout(reloj);
      }
    },
  };
}
