// Textos de presentación de la libreta (corrección 27-nov). Funciones puras sin dependencias de servidor: las usa un componente de cliente,
// así que aquí solo entran tipos de '@/modules/portal' (import type) y el formato de números; importar valores del índice de portal arrastraba pg al navegador.
import type { CursoLibreta } from '@/modules/portal';
import { numero } from './formato';

const TENDENCIA_EN_PALABRAS = { mejora: 'sube', baja: 'baja', estable: 'se mantiene' } as const;

/**
 * Etiqueta accesible del botón de un curso (corrección 27-nov). Antes el lector leía los spans pegados («promedio del año13,6», «↑ , tendencia:sube»);
 * ahora es una frase completa y la flecha queda solo visual.
 */
export function etiquetaCurso(c: Pick<CursoLibreta, 'curso' | 'promedio' | 'tendencia' | 'atencion'>, abierta: boolean): string {
  const partes = [`${c.curso}${c.atencion === 'urgente' ? ', curso para atender' : ''}.`];
  if (c.promedio === null) partes.push('Sin notas todavía.');
  else partes.push(`Promedio del año: ${numero(c.promedio)}.`);
  if (c.tendencia !== 'sin_datos') partes.push(`Tendencia: ${TENDENCIA_EN_PALABRAS[c.tendencia]}.`);
  partes.push(abierta ? 'Ocultar detalle' : 'Ver detalle');
  return partes.join(' ');
}

/** «3.º de secundaria · Sección A». Sin grado (un LMS anterior), solo la sección. */
export const cabeceraHijo = (h: { grado?: string; seccion: string }) => (h.grado ? `${h.grado} · Sección ${h.seccion}` : `Sección ${h.seccion}`);


/** R13: la tendencia con sus extremos. «baja» en todos los cursos no decía cuánto ni desde cuándo. */
export function textoTendencia(c: Pick<CursoLibreta, 'tendencia' | 'tendenciaDetalle'>): string | null {
  if (c.tendencia === 'sin_datos' || !c.tendenciaDetalle) return null;
  const verbo = { mejora: 'Subió', baja: 'Bajó', estable: 'Se mantiene' }[c.tendencia];
  const { desde, hasta } = c.tendenciaDetalle;
  return `${verbo} del ${desde.bimestre}.º bimestre (${numero(desde.promedio)}) al ${hasta.bimestre}.º (${numero(hasta.promedio)})`;
}

/** R13: la etiqueta roja dice por qué pide atención. */
export const motivoAtencion = (m: NonNullable<CursoLibreta['motivo']>) => (m === 'promedio_bajo' ? 'Promedio bajo' : 'Faltó al examen');

/** R13: una sola cuenta de faltas del año, desglosada; las partes suman el total. */
export function textoDesglose(total: number, d: { sinJustificar: number; enRevision: number; justificadas: number }): string {
  if (!total) return 'Sin faltas en el año';
  const partes = [
    d.sinJustificar ? `${d.sinJustificar} sin justificar` : '',
    d.enRevision ? `${d.enRevision} en revisión` : '',
    d.justificadas ? `${d.justificadas} ${d.justificadas === 1 ? 'justificada' : 'justificadas'}` : '',
  ].filter(Boolean);
  const cabeza = `${total} ${total === 1 ? 'falta' : 'faltas'} en el año`;
  return total === d.justificadas && total === 1 ? `${cabeza}: justificada` : `${cabeza}: ${partes.join(' · ')}`;
}
