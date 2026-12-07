// Leyenda de la libreta con palabras (jueces padres, punto 3): nadie entiende el gris o la X sin texto. Va pegada a la libreta.
import { BASE_FICHA, CLASE_ESTADO, CLASE_NIVEL } from './ficha-estilo';

const NOTAS = [
  { clase: CLASE_NIVEL.rojo, simbolo: '8', texto: '0 a 10: desaprobado' },
  { clase: CLASE_NIVEL.ambar, simbolo: '12', texto: '11 a 13: raspando' },
  { clase: CLASE_NIVEL.verde, simbolo: '15', texto: '14 a 16: bien' },
  { clase: CLASE_NIVEL.verde_fuerte, simbolo: '18', texto: '17 a 20: muy bien' },
];
const FALTAS = [
  { clase: CLASE_ESTADO.justificada, simbolo: '–', texto: 'No rindió, justificado' },
  { clase: CLASE_ESTADO.en_revision, simbolo: '–', texto: 'Justificación en revisión' },
  { clase: CLASE_ESTADO.practica_sin_justificar, simbolo: '–', texto: 'Faltó a práctica sin justificar' },
  { clase: CLASE_ESTADO.examen_sin_justificar, simbolo: 'X', texto: 'Faltó a examen sin justificar' },
];

/** Una línea por grupo, fichas de ejemplo chicas y letra de 12-13 px (corrección 27-nov: la leyenda ocupaba más que una fila de cursos). */
function Contenido() {
  return (
    <>
      <ul className="flex flex-wrap gap-x-3 gap-y-1">
        {[...NOTAS, ...FALTAS].map((x) => (
          <li key={x.texto} className="flex items-center gap-1 text-[13px] leading-tight text-tinta">
            <span aria-hidden="true" className={`${BASE_FICHA.replace("border-2", "border")} size-5 rounded-md text-[11px] ${x.clase}`}>{x.simbolo}</span>{x.texto}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-tinta-suave">Se aprueba con 11. Toca una ficha para ver el detalle; van de la más antigua a la más reciente (la última está marcada).</p>
    </>
  );
}

export function LeyendaLibreta() {
  return (
    <section aria-label="Cómo leer la libreta" className="rounded-xl border border-linea bg-superficie px-3 py-2">
      {/* En el celular se pliega: el padre la abre una vez y luego no le quita pantalla. Desde 1024 px queda siempre a la vista. */}
      <details className="lg:hidden">
        <summary className="min-h-11 cursor-pointer content-center text-sm font-bold text-step-800">Cómo leer las fichas</summary>
        <div className="pb-1"><Contenido /></div>
      </details>
      <div className="hidden lg:block">
        <p className="mb-1 text-[13px] font-bold text-step-800">Cómo leer las fichas</p>
        <Contenido />
      </div>
    </section>
  );
}
