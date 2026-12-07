// fetch envuelto: espera su turno en el limitador, maneja 429/503 con UN reintento y corrige la ventana con el usage real.
import { esperaIndicada, estimarTokens, tokensReales } from './cabeceras';
import { ErrorCola, type CausaDemanda } from './errores';
import type { Limitador, Permiso } from './limitador';
import { turnoColaActual, type AvisoCola, type EventoCola, type TurnoCola } from './turno';

export interface OpcionesFetchCola {
  proveedor: string;
  limitador: Limitador;
  /** Tope de espera antes del único reintento (10 s por defecto). Si el proveedor pide más, no reintento. */
  reintentoMaxMs?: number;
  /** Desde cuánto una espera en cola queda en decision_log (1000 ms por defecto). */
  umbralRegistroMs?: number;
  /** Desde cuánto el chat muestra «En cola…» (1500 ms por defecto). */
  umbralAvisoMs?: number;
  /** Turno explícito; si falta, el del contexto asíncrono. */
  turno?: TurnoCola;
}

const ESPERA_429_SIN_CABECERA = 2000;
const ESPERA_503_SIN_CABECERA = 1000;
const esLimite = (s: number) => s === 429 || s === 503;

function dormir(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((ok, mal) => {
    if (signal?.aborted) { mal(signal.reason); return; }
    const alAbortar = () => { clearTimeout(t); mal(signal!.reason); };
    const t = setTimeout(() => { signal?.removeEventListener('abort', alAbortar); ok(); }, ms);
    signal?.addEventListener('abort', alAbortar, { once: true });
  });
}

async function notificar(turno: TurnoCola | undefined, e: EventoCola) {
  try { await turno?.alEsperar?.(e); } catch (err) {
    // El registro de la cola es operativo: si falla, lo digo en el servidor pero no le quito la respuesta al padre.
    console.error('[cola] no se pudo registrar la espera', { proveedor: e.proveedor, motivo: e.motivo, error: (err as Error)?.name });
  }
}
function avisar(turno: TurnoCola | undefined, a: AvisoCola) { try { turno?.avisar?.(a); } catch { /* la interfaz no rompe la petición */ } }

/** Solo se puede reenviar un cuerpo que es texto (el AI SDK y Jev mandan JSON.stringify); un flujo ya se consumió. */
const reenviable = (input: RequestInfo | URL, init?: RequestInit) => !(input instanceof Request) && (init?.body == null || typeof init.body === 'string');

/** Suelta el permiso cuando el cuerpo termina de llegar. JSON: lo leo de un clon para sacar el usage. SSE: al cerrar el flujo. */
async function soltarAlTerminar(res: Response, permiso: Permiso): Promise<Response> {
  const tipo = res.headers.get('content-type') ?? '';
  if (tipo.includes('event-stream') && res.body) {
    const suelta = () => permiso.liberar();
    const cuerpo = res.body.pipeThrough(new TransformStream({ flush: suelta, cancel: suelta } as Transformer & { cancel: () => void }));
    return new Response(cuerpo, { status: res.status, statusText: res.statusText, headers: res.headers });
  }
  if (tipo.includes('json')) {
    try { permiso.liberar(tokensReales(await res.clone().json())); } catch { permiso.liberar(); }
    return res;
  }
  permiso.liberar();
  return res;
}

export function envolverFetch(base: typeof fetch, op: OpcionesFetchCola): typeof fetch {
  const tope = op.reintentoMaxMs ?? 10000;
  const umbralRegistro = op.umbralRegistroMs ?? 1000;
  const umbralAviso = op.umbralAvisoMs ?? 1500;
  const { proveedor, limitador } = op;

  const envuelto = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const turno = op.turno ?? turnoColaActual();
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    const tokens = estimarTokens(init?.body);
    const t0 = Date.now();

    // ---- 1. turno en la cola. El aviso al chat sale solo si la espera se nota (umbralAviso).
    let avisado = false;
    const relojAviso = turno?.avisar ? setTimeout(() => { avisado = true; avisar(turno, { estado: 'en_cola' }); }, umbralAviso) : undefined;
    let permiso: Permiso;
    try {
      permiso = await limitador.adquirir(tokens, signal ?? undefined);
    } catch (e) {
      clearTimeout(relojAviso);
      if (e instanceof ErrorCola) {
        await notificar(turno, { proveedor, motivo: 'demanda', causa: e.causa, esperaMs: Date.now() - t0, reintento: false });
        avisar(turno, { estado: 'saturado', segundos: e.segundos });
      }
      throw e;
    }
    clearTimeout(relojAviso);
    const enCola = Date.now() - t0;
    if (avisado) { avisar(turno, { estado: 'listo' }); avisado = false; }
    if (enCola >= umbralRegistro) await notificar(turno, { proveedor, motivo: 'espera_cola', esperaMs: enCola, reintento: false });

    const rendirse = async (espera: number, causa: CausaDemanda, status: number): Promise<never> => {
      permiso.liberar(0);
      const e = new ErrorCola(Math.max(1, Math.ceil(espera / 1000)), causa);
      await notificar(turno, { proveedor, motivo: 'demanda', causa, esperaMs: espera, reintento: false, status });
      avisar(turno, { estado: 'saturado', segundos: e.segundos });
      throw e;
    };

    // ---- 2. la llamada.
    let res: Response;
    try { res = await base(input, init); } catch (e) { permiso.liberar(); throw e; }
    if (!esLimite(res.status)) return soltarAlTerminar(res, permiso);

    // ---- 3. 429/503: espero lo que el proveedor dice (con tope) y reintento UNA vez. En bucle sería cavar más hondo.
    const espera = esperaIndicada(res.headers) ?? (res.status === 503 ? ESPERA_503_SIN_CABECERA : ESPERA_429_SIN_CABECERA);
    await res.body?.cancel().catch(() => {});
    limitador.pausar(espera);
    if (espera > tope || !reenviable(input, init)) return rendirse(espera, 'espera_larga', res.status);
    await notificar(turno, { proveedor, motivo: res.status === 503 ? 'reintento_503' : 'reintento_429', esperaMs: espera, reintento: true, status: res.status });
    if (espera >= umbralAviso) { avisado = true; avisar(turno, { estado: 'en_cola' }); }
    try { await dormir(espera, signal); } catch (e) { permiso.liberar(0); throw e; }
    permiso.contarOtra(tokens);
    try { res = await base(input, init); } catch (e) { permiso.liberar(); throw e; }
    if (avisado) avisar(turno, { estado: 'listo' });
    if (esLimite(res.status)) {
      const otra = esperaIndicada(res.headers) ?? espera;
      await res.body?.cancel().catch(() => {});
      limitador.pausar(otra);
      return rendirse(otra, res.status === 503 ? 'segundo_503' : 'segundo_429', res.status);
    }
    return soltarAlTerminar(res, permiso);
  };
  return envuelto as typeof fetch;
}
