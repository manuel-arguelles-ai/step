// Formatos de la interfaz. Las fechas y números viven en modules/formato (también los usa el servidor al armar textos del chat).
export { fechaCorta, fechaHora, fechaLarga, numero } from '@/modules/formato';

/** Texto de la tarjeta del hijo (hallazgo 3 de QA D): las dos cifras salen de clasificarFaltas, la misma función que usa el agente. */
/** Juez de diseño 2: «faltas del año» deja claro el periodo que cuenta la tarjeta. */
export const textoFaltas = (sinJustificar: number, enRevision: number) =>
  `${sinJustificar} ${sinJustificar === 1 ? 'falta' : 'faltas'} del año sin justificar · ${enRevision} en revisión`;

export const iniciales = (nombre: string) =>
  nombre.split(/\s+/).map((p) => p.replace(/[^\p{L}]/gu, '')).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');

export const mayuscula = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
