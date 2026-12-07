// Limitador por proveedor: concurrencia, ventana deslizante de peticiones (RPM) y de tokens (TPM), cola FIFO con espera máxima.
import { ErrorCola } from './errores';

export interface OpcionesLimitador {
  concurrencia: number;
  /** Peticiones admitidas por ventana. */
  rpm: number;
  /** Tokens estimados (corregidos con el usage real) por ventana. */
  tpm: number;
  /** Tiempo máximo en la cola antes de rendirse con un error amable. */
  esperaMaxMs: number;
  /** 60 s por defecto (los límites de los proveedores son por minuto). Las pruebas de carga usan una ventana corta. */
  ventanaMs?: number;
}

export interface Permiso {
  /** Suelta el lugar de concurrencia. Con los tokens reales corrige la ventana (el usage de la respuesta). Idempotente. */
  liberar(tokensReales?: number): void;
  /** Un reintento cuenta como otra petición en la ventana; la anterior (rechazada por el proveedor) deja de contar tokens. */
  contarOtra(tokens: number): void;
}

export interface EstadoLimitador { enVuelo: number; enCola: number; peticionesVentana: number; tokensVentana: number }

export interface Limitador {
  adquirir(tokens: number, signal?: AbortSignal): Promise<Permiso>;
  /** Tras un 429/503: nadie nuevo entra hasta que pase lo que el proveedor pidió. */
  pausar(ms: number): void;
  estado(): EstadoLimitador;
}

interface Hecha { t: number; n: number }
interface Pendiente {
  tokens: number;
  resolver(p: Permiso): void;
  rechazar(e: unknown): void;
  reloj?: ReturnType<typeof setTimeout>;
  signal?: AbortSignal;
  alAbortar?: () => void;
}

/**
 * D16: el ritmo lo controlo yo antes de llamar, no el proveedor con un 429 después. Copio el patrón de ventana deslizante que ya me funcionó
 * en el panel de estudio (gasto por modelo en los últimos 60 s, esperar a que se libere lo justo) y le sumo concurrencia y una cola FIFO
 * estricta: la cabeza bloquea a las demás. Descarté dejar colarse a una petición chica detrás de una grande: el orden de llegada es lo
 * que el padre entiende como justo, y una grande nunca pasaría con tráfico constante.
 */
export function crearLimitador(op: OpcionesLimitador): Limitador {
  const ventana = op.ventanaMs ?? 60000;
  const hechas: Hecha[] = [];
  const cola: Pendiente[] = [];
  let enVuelo = 0;
  let pausaHasta = 0;
  let reloj: ReturnType<typeof setTimeout> | undefined;

  const podar = () => {
    const corte = Date.now() - ventana;
    while (hechas.length && hechas[0]!.t <= corte) hechas.shift();
  };
  const tokensEnVentana = () => hechas.reduce((a, h) => a + h.n, 0);

  /** Milisegundos hasta que una petición de `tokens` cabe en la ventana (sin mirar la concurrencia). 0 = ya. */
  function faltaPara(tokens: number): number {
    podar();
    const ahora = Date.now();
    let falta = Math.max(0, pausaHasta - ahora);
    if (hechas.length >= op.rpm) falta = Math.max(falta, hechas[hechas.length - op.rpm]!.t + ventana - ahora);
    let total = tokensEnVentana();
    if (total + tokens > op.tpm && hechas.length) {
      // Se van liberando las más viejas: busco la primera cuya salida deja lugar. Si no alcanza ni con la ventana vacía (una petición más
      // grande que todo el TPM), espero a que se vacíe y la dejo pasar sola; si no, quedaría bloqueada para siempre.
      let i = 0;
      for (; i < hechas.length; i++) {
        total -= hechas[i]!.n;
        if (total + tokens <= op.tpm) break;
      }
      falta = Math.max(falta, hechas[Math.min(i, hechas.length - 1)]!.t + ventana - ahora);
    }
    return Math.max(0, falta);
  }

  function quitar(p: Pendiente) {
    const i = cola.indexOf(p);
    if (i >= 0) cola.splice(i, 1);
    clearTimeout(p.reloj);
    if (p.signal && p.alAbortar) p.signal.removeEventListener('abort', p.alAbortar);
  }

  function permiso(inicial: Hecha): Permiso {
    let actual = inicial;
    let suelto = false;
    return {
      liberar(real) {
        if (suelto) return;
        suelto = true;
        enVuelo--;
        if (typeof real === 'number' && real >= 0) actual.n = real;
        bombear();
      },
      contarOtra(tokens) {
        actual.n = 0;
        actual = { t: Date.now(), n: tokens };
        hechas.push(actual);
      },
    };
  }

  function bombear() {
    clearTimeout(reloj);
    reloj = undefined;
    while (cola.length && enVuelo < op.concurrencia) {
      const p = cola[0]!;
      const falta = faltaPara(p.tokens);
      if (falta > 0) { reloj = setTimeout(bombear, falta); return; }
      quitar(p);
      enVuelo++;
      const h = { t: Date.now(), n: p.tokens };
      hechas.push(h);
      p.resolver(permiso(h));
    }
  }

  return {
    adquirir(tokens, signal) {
      return new Promise<Permiso>((resolver, rechazar) => {
        if (signal?.aborted) { rechazar(signal.reason); return; }
        const p: Pendiente = { tokens, resolver, rechazar, signal };
        p.reloj = setTimeout(() => {
          // El padre recibe un número concreto: lo que falta para que la ventana deje entrar a la cabeza, con un mínimo de 5 s
          // (si lo que bloquea es la concurrencia no sé cuánto tarda la llamada en curso).
          quitar(p);
          rechazar(new ErrorCola(Math.max(5, Math.ceil(faltaPara(cola[0]?.tokens ?? tokens) / 1000)), 'espera_maxima'));
          bombear();
        }, op.esperaMaxMs);
        if (signal) {
          p.alAbortar = () => { quitar(p); rechazar(signal.reason); bombear(); };
          signal.addEventListener('abort', p.alAbortar, { once: true });
        }
        cola.push(p);
        bombear();
      });
    },
    pausar(ms) {
      pausaHasta = Math.max(pausaHasta, Date.now() + ms);
      bombear();
    },
    estado() {
      podar();
      return { enVuelo, enCola: cola.length, peticionesVentana: hechas.length, tokensVentana: tokensEnVentana() };
    },
  };
}
