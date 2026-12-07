// 018 · R6: métricas puras de la evaluación de recuperación (D42). Sin base ni modelos: las prueba evals/tests/recuperacion.test.ts.
import { z } from 'zod';

const Esperado = z.strictObject({
  titulo: z.string().min(3),
  version: z.string().regex(/^v\d+$/),
  /** Orden del fragmento dentro del documento (columna fragmentos.orden). */
  orden: z.number().int().min(1),
  /** Frase copiada tal cual del fragmento: el script comprueba contra la base que la etiqueta es real. */
  cita: z.string().min(10),
});

export const CasoRecuperacion = z.strictObject({
  id: z.string().regex(/^r\d{2}$/),
  pregunta: z.string().min(5),
  /** Cualquiera de estos fragmentos cuenta como acierto (casi siempre es uno). */
  esperados: z.array(Esperado).min(1),
});
export type CasoRecuperacion = z.infer<typeof CasoRecuperacion>;

export const claveFragmento = (f: { titulo: string; version: string; orden: number }) => `${f.titulo} ${f.version} #${f.orden}`;

/** Posición (desde 1) del primer obtenido que está entre los esperados; null si ninguno. */
export function rangoDelEsperado(obtenidos: string[], esperados: string[]): number | null {
  const i = obtenidos.findIndex((o) => esperados.includes(o));
  return i < 0 ? null : i + 1;
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** hit@1, hit@3, hit@5 y MRR@k (un acierto más allá de k cuenta 0). Redondeo a tres decimales. */
export function metricasRecuperacion(casos: { obtenidos: string[]; esperados: string[] }[], k = 5) {
  const rangos = casos.map((c) => rangoDelEsperado(c.obtenidos.slice(0, k), c.esperados));
  const hit = (n: number) => r3(rangos.filter((r) => r !== null && r <= n).length / casos.length);
  return { casos: casos.length, hit1: hit(1), hit3: hit(3), hit5: hit(5), mrr: r3(rangos.reduce<number>((s, r) => s + (r ? 1 / r : 0), 0) / casos.length) };
}
