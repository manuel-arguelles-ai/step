// Estilo de las fichas de la libreta (spec 015, R8). Lo comparten la libreta y su leyenda para que nunca digan cosas distintas.
// Contrastes medidos en docs/diseno.md. El estado nunca depende solo del color: la ficha lleva número, «–» o «X», y su etiqueta en texto.
import type { EstadoFicha, FichaLibreta, NivelNota } from '@/modules/portal';

export const CLASE_NIVEL: Record<NivelNota, string> = {
  rojo: 'border-error/45 bg-error-suave text-error-texto',
  ambar: 'border-alerta/55 bg-oro-100 text-oro-texto',
  verde: 'border-ok/35 bg-ok-suave text-ok-texto',
  verde_fuerte: 'border-ok bg-ok text-white',
};

// La «X» es roja SÓLIDA con letra blanca; una nota roja es fondo claro con número oscuro: así no se confunden (jueces, punto 2).
export const CLASE_ESTADO: Record<Exclude<EstadoFicha, 'nota'>, string> = {
  justificada: 'border-gris-ficha bg-gris-ficha text-tinta-suave',
  sin_nota: 'border-gris-ficha bg-gris-ficha text-tinta-suave',
  en_revision: 'border-dashed border-justificada bg-gris-ficha text-tinta-suave',
  practica_sin_justificar: 'border-alerta bg-gris-ficha text-tinta-suave',
  examen_sin_justificar: 'border-error bg-error text-white',
};

/** Todas las fichas miden igual (borde de 2 px siempre presente); cambia solo el color o el trazo del borde. */
export const BASE_FICHA = 'grid shrink-0 place-items-center rounded-lg border-2 font-extrabold tabular-nums leading-none';
export const claseFicha = (f: Pick<FichaLibreta, 'estado' | 'nivel'>) => (f.estado === 'nota' ? CLASE_NIVEL[f.nivel!] : CLASE_ESTADO[f.estado]);
export const simboloFicha = (f: Pick<FichaLibreta, 'estado' | 'nota'>) => (f.estado === 'nota' ? String(f.nota) : f.estado === 'examen_sin_justificar' ? 'X' : '–');

export const PALABRA_NIVEL: Record<NivelNota, string> = {
  rojo: 'desaprobada', ambar: 'aprueba raspando', verde: 'aprobada', verde_fuerte: 'muy buena nota',
};
