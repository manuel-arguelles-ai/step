// D28: costo estimado por llamada. Los precios son una ESTIMACIÓN en USD por millón de tokens, tomada de las tarifas públicas que
// conocía al escribirlo; no está contrastada con ninguna factura. Un modelo sin precio da null: prefiero un hueco a una cifra inventada.
const PRECIOS_POR_MILLON: { patron: RegExp; entrada: number; salida: number }[] = [
  { patron: /deepseek/i, entrada: 0.14, salida: 0.28 },
  { patron: /gpt-oss-120b/i, entrada: 0.15, salida: 0.6 },
];

export function estimarCostoUsd(modeloVersion: string, tokensEntrada: number, tokensSalida: number): number | null {
  if (modeloVersion.startsWith('simulado/')) return 0;
  const p = PRECIOS_POR_MILLON.find((x) => x.patron.test(modeloVersion));
  if (!p) return null;
  // La columna es numeric(12,6): redondeo a seis decimales.
  return Math.round(((tokensEntrada * p.entrada + tokensSalida * p.salida) / 1_000_000) * 1e6) / 1e6;
}
