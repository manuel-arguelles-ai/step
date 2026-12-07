// D26: Jev (TypeSafe) clasifica; no genera texto. Cliente tipado con Zod, al estilo del conector del LMS.
// Descarté copiar el cliente del enrutador de contenido: allá los reintentos (3 x 90 s) harían imposible el tope de 3 s de aquí.
import { z } from 'zod';
import { fetchConCola } from '@/modules/cola';
import { TIEMPO_JEV_MS } from './categorias';

export type TipoErrorJev = 'red' | 'tiempo' | 'http' | 'contrato' | 'configuracion';

export class ErrorJev extends Error {
  constructor(readonly tipo: TipoErrorJev, mensaje: string, readonly status?: number) {
    super(mensaje);
    this.name = 'ErrorJev';
  }
}

export interface ResultadoJev {
  categoria: string;
  probabilidad: number;
  probabilidades: Record<string, number>;
  modelo?: string;
  usoTokens?: { entrada: number; salida: number };
}

export interface ClienteJev {
  clasificar(texto: string, categorias: Record<string, string>, opciones?: { abortSignal?: AbortSignal }): Promise<ResultadoJev>;
}

const RespuestaJev = z.object({
  model: z.string().optional(),
  answers: z.object({
    intencion: z.object({
      choice: z.string().min(1),
      confidence: z.number().min(0).max(1),
      probabilities: z.record(z.string(), z.number()).default({}),
    }),
  }),
  usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }).optional(),
});

export interface OpcionesClienteJev {
  apiKey: string;
  baseUrl?: string;
  modelo?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export function crearClienteJev(op: OpcionesClienteJev): ClienteJev {
  if (!op.apiKey) throw new ErrorJev('configuracion', 'falta la clave de Jev');
  const base = (op.baseUrl ?? 'https://api.typesafe.ai').replace(/\/$/, '');
  const hacerFetch = op.fetch ?? fetch;
  const ms = op.timeoutMs ?? TIEMPO_JEV_MS;
  return {
    async clasificar(texto, categorias, o = {}) {
      const ctl = AbortSignal.timeout(ms);
      const signal = o.abortSignal ? AbortSignal.any([o.abortSignal, ctl]) : ctl;
      let res: Response;
      try {
        res = await hacerFetch(`${base}/v1/systemone`, {
          method: 'POST',
          // La clave solo viaja en la cabecera: nunca en el cuerpo ni en un mensaje de error.
          headers: { Authorization: `Bearer ${op.apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: op.modelo ?? 'jev-latest',
            state: texto,
            questions: {
              intencion: {
                type: 'choice',
                instructions: 'Elige la intención principal del mensaje de un padre de familia a un asistente de una academia preuniversitaria. Decide por lo que pide, no por las palabras sueltas.',
                criteria: categorias,
              },
            },
          }),
          signal,
        });
      } catch (e) {
        if (signal.aborted || (e as Error)?.name === 'TimeoutError' || (e as Error)?.name === 'AbortError') throw new ErrorJev('tiempo', `Jev superó ${ms} ms`);
        throw new ErrorJev('red', 'no se pudo conectar con Jev');
      }
      if (!res.ok) {
        // No copio el cuerpo del error: podría ecoar la entrada del padre o una cabecera.
        throw new ErrorJev('http', `Jev respondió ${res.status}`, res.status);
      }
      let json: unknown;
      try { json = await res.json(); } catch { throw new ErrorJev('contrato', 'Jev no devolvió JSON'); }
      const p = RespuestaJev.safeParse(json);
      if (!p.success) throw new ErrorJev('contrato', 'la respuesta de Jev no cumple el contrato');
      const a = p.data.answers.intencion;
      return {
        categoria: a.choice, probabilidad: a.confidence, probabilidades: a.probabilities, modelo: p.data.model,
        usoTokens: p.data.usage ? { entrada: p.data.usage.input_tokens, salida: p.data.usage.output_tokens } : undefined,
      };
    },
  };
}

/** JEV_API_KEY es obligatoria. Nunca la imprimo. */
export function clienteJevDesdeEntorno(env: Record<string, string | undefined> = process.env, op: Omit<OpcionesClienteJev, 'apiKey'> = {}): ClienteJev {
  if (!env.JEV_API_KEY) throw new ErrorJev('configuracion', 'falta la variable de entorno JEV_API_KEY');
  // 019: el cliente del entorno (el del portal) pasa por la cola de Jev: espera corta y un solo reintento, siempre dentro del tope de 3 s.
  return crearClienteJev({ ...op, apiKey: env.JEV_API_KEY, baseUrl: op.baseUrl ?? env.JEV_BASE_URL, fetch: fetchConCola('jev', op.fetch, env) });
}
