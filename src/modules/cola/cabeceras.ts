// Lectura de lo que el proveedor dice sobre cuánto esperar, y estimación de tokens de una petición antes de enviarla.

/** «1.5s», «6m0s», «120ms», «1h2m3s» (formato de Groq/OpenAI en x-ratelimit-reset-*). */
function duracion(v: string): number | undefined {
  const t = v.trim();
  if (/^\d+(\.\d+)?$/.test(t)) return Math.round(Number(t) * 1000);
  const partes = [...t.matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g)];
  if (!partes.length || partes.map((p) => p[0]).join('') !== t) return undefined;
  const por = { h: 3600000, m: 60000, s: 1000, ms: 1 } as const;
  return Math.round(partes.reduce((a, p) => a + Number(p[1]) * por[p[2] as keyof typeof por], 0));
}

/**
 * Milisegundos que el proveedor pide esperar: `retry-after-ms`, `retry-after` (segundos o fecha HTTP) y `x-ratelimit-reset-requests/tokens`.
 * Si vienen varias, tomo la mayor: reintentar antes de la más larga es volver a chocar.
 */
export function esperaIndicada(h: Headers, ahora: number = Date.now()): number | undefined {
  const candidatos: number[] = [];
  const ms = h.get('retry-after-ms');
  if (ms && /^\d+(\.\d+)?$/.test(ms.trim())) candidatos.push(Math.round(Number(ms)));
  const ra = h.get('retry-after');
  if (ra) {
    if (/^\d+(\.\d+)?$/.test(ra.trim())) candidatos.push(Math.round(Number(ra) * 1000));
    else {
      const f = Date.parse(ra);
      if (!Number.isNaN(f)) candidatos.push(Math.max(0, f - ahora));
    }
  }
  for (const k of ['x-ratelimit-reset-requests', 'x-ratelimit-reset-tokens']) {
    const v = h.get(k);
    const d = v ? duracion(v) : undefined;
    if (d !== undefined) candidatos.push(d);
  }
  return candidatos.length ? Math.max(...candidatos) : undefined;
}

const SALIDA_POR_DEFECTO = 1000;

/**
 * Tokens estimados de una petición: caracteres del cuerpo / 3 más la salida pedida (`max_tokens`), o 1000 si no la pide.
 * Peco por exceso a propósito (el español con JSON ronda 3,5-4 caracteres por token): sobrestimar hace esperar un poco de más,
 * subestimar es un 429. El usage real de la respuesta corrige la ventana después.
 */
export function estimarTokens(body: unknown): number {
  if (typeof body !== 'string') return SALIDA_POR_DEFECTO;
  const m = body.match(/"max_(?:completion_)?tokens"\s*:\s*(\d+)/);
  return Math.ceil(body.length / 3) + (m ? Number(m[1]) : SALIDA_POR_DEFECTO);
}

/** Tokens reales de una respuesta JSON: usage al estilo OpenAI (total o prompt+completion) o al estilo Jev (input+output). */
export function tokensReales(j: unknown): number | undefined {
  const u = (j as { usage?: Record<string, unknown> } | null)?.usage;
  if (!u || typeof u !== 'object') return undefined;
  const n = (k: string) => (typeof u[k] === 'number' ? (u[k] as number) : undefined);
  return n('total_tokens') ?? sumar(n('prompt_tokens'), n('completion_tokens')) ?? sumar(n('input_tokens'), n('output_tokens'));
}
const sumar = (a?: number, b?: number) => (a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0));
