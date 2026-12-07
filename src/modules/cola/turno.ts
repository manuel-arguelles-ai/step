// Contexto del turno para la cola: quién espera (trace_id) y a quién avisar. Vive en AsyncLocalStorage para que un cliente creado una vez
// por proceso (Jev) sepa en qué turno está sin cambiar su firma.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { CausaDemanda } from './errores';

export type MotivoCola = 'espera_cola' | 'reintento_429' | 'reintento_503' | 'demanda';

/** Lo que la cola cuenta de una petición que esperó o se reintentó. Sin cuerpo ni cabeceras: solo metadatos. */
export interface EventoCola {
  proveedor: string;
  motivo: MotivoCola;
  esperaMs: number;
  reintento: boolean;
  status?: number;
  causa?: CausaDemanda;
}

/** Aviso para el chat: en cola (espera visible), listo (siguió) o saturado (se rindió; N segundos para reintentar). */
export type AvisoCola = { estado: 'en_cola' } | { estado: 'listo' } | { estado: 'saturado'; segundos: number };

export interface TurnoCola {
  traceId?: string;
  /** Lo lleva el agente a decision_log y a la traza. Un fallo aquí no rompe la petición del padre. */
  alEsperar?(e: EventoCola): void | Promise<void>;
  avisar?(a: AvisoCola): void;
}

const almacen = new AsyncLocalStorage<TurnoCola>();

export function conTurnoCola<T>(turno: TurnoCola, fn: () => T): T { return almacen.run(turno, fn); }

/**
 * Fija el turno para el resto de la ejecución asíncrona en curso (las llamadas que se hagan después lo ven).
 * La uso donde se arma el turno sin poder envolver la llamada (una sola línea en el chat): es por petición, así que no cruza a otros padres.
 */
export function entrarTurnoCola(turno: TurnoCola): void { almacen.enterWith(turno); }

export function turnoColaActual(): TurnoCola | undefined { return almacen.getStore(); }
