// Límites por proveedor desde el entorno y un limitador por proveedor y por proceso.
import { envolverFetch } from './fetch';
import { crearLimitador, type Limitador } from './limitador';
import type { TurnoCola } from './turno';

export type ProveedorCola = 'deepseek' | 'groq' | 'jev';

export interface LimitesProveedor { concurrencia: number; rpm: number; tpm: number; esperaMaxMs: number; reintentoMaxMs: number }

/**
 * D16: valores por defecto por debajo de lo que cada proveedor publica o de lo que medí, para que la cola frene antes que el proveedor.
 * - Groq (respaldo, plan gratuito con openai/gpt-oss-120b): 30 RPM y 8000 TPM publicados; dejo 25 y 7000. Con el prompt del agente
 *   (sistema + herramientas) eso es poco más de una llamada por minuto: es lo que da el plan, y por eso es respaldo y no principal.
 * - DeepSeek (principal): no publica un RPM fijo (bajo carga demora la respuesta en vez de cortar), así que el riesgo es la ráfaga.
 *   Limito la concurrencia a 4 y dejo 60 RPM / 200 000 TPM para un demo con pocos padres a la vez; se sube por entorno sin tocar código.
 * - Jev: el enrutador tiene tope de 3 s (D27). La espera máxima en cola es 1,5 s y el reintento tras un 429 no pasa de 1 s: si no
 *   alcanza, decide el modelo (esa caída ya queda registrada), que es mejor que hacer esperar al padre.
 * La espera máxima de los modelos (15 s) queda por debajo del tope de 30 s del principal: si la cola no alcanza, el error amable
 * llega antes que el corte, y con DeepSeek saturado entra Groq.
 */
const DEFECTOS: Record<ProveedorCola, LimitesProveedor> = {
  deepseek: { concurrencia: 4, rpm: 60, tpm: 200000, esperaMaxMs: 15000, reintentoMaxMs: 10000 },
  groq: { concurrencia: 2, rpm: 25, tpm: 7000, esperaMaxMs: 15000, reintentoMaxMs: 10000 },
  jev: { concurrencia: 4, rpm: 60, tpm: 100000, esperaMaxMs: 1500, reintentoMaxMs: 1000 },
};

type Entorno = Record<string, string | undefined>;
const entero = (v: string | undefined, d: number) => (v && /^\d+$/.test(v.trim()) && Number(v) > 0 ? Number(v) : d);

/** COLA_<PROVEEDOR>_CONCURRENCIA, _RPM, _TPM, _ESPERA_MAX_MS, _REINTENTO_MAX_MS. Un valor inválido cae al defecto. */
export function limitesDesdeEntorno(p: ProveedorCola, entorno: Entorno = process.env): LimitesProveedor {
  const d = DEFECTOS[p];
  const k = (s: string) => entorno[`COLA_${p.toUpperCase()}_${s}`];
  return {
    concurrencia: entero(k('CONCURRENCIA'), d.concurrencia),
    rpm: entero(k('RPM'), d.rpm),
    tpm: entero(k('TPM'), d.tpm),
    esperaMaxMs: entero(k('ESPERA_MAX_MS'), d.esperaMaxMs),
    reintentoMaxMs: entero(k('REINTENTO_MAX_MS'), d.reintentoMaxMs),
  };
}

// En globalThis para que la recarga de `next dev` no cree limitadores nuevos (y con ellos ventanas vacías) a mitad de una ráfaga.
const CLAVE = Symbol.for('step.cola.limitadores');
const limitadores = (): Map<ProveedorCola, Limitador> =>
  ((globalThis as Record<symbol, unknown>)[CLAVE] ??= new Map()) as Map<ProveedorCola, Limitador>;

/** El limitador del proveedor en este proceso (se crea la primera vez con el entorno de ese momento). */
export function limitadorDe(p: ProveedorCola, entorno: Entorno = process.env): Limitador {
  let l = limitadores().get(p);
  if (!l) { l = crearLimitador(limitesDesdeEntorno(p, entorno)); limitadores().set(p, l); }
  return l;
}

/** Solo pruebas: olvida los limitadores del proceso. */
export function reiniciarLimitadores(): void { limitadores().clear(); }

/** fetch con cola para un proveedor: lo que reciben createDeepSeek, createGroq y el cliente de Jev. */
export function fetchConCola(p: ProveedorCola, base?: typeof fetch, entorno: Entorno = process.env, turno?: TurnoCola): typeof fetch {
  const l = limitesDesdeEntorno(p, entorno);
  return envolverFetch(base ?? ((i, o) => globalThis.fetch(i, o)), {
    proveedor: p, limitador: limitadorDe(p, entorno), reintentoMaxMs: l.reintentoMaxMs, turno,
    umbralAvisoMs: entero(entorno.COLA_UMBRAL_AVISO_MS, 1500), umbralRegistroMs: entero(entorno.COLA_UMBRAL_REGISTRO_MS, 1000),
  });
}
