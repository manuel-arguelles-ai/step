'use client';
// Libreta de un hijo (spec 015): fila compacta por curso con 5 fichas; al tocar una ficha, su detalle; si es una falta sin justificar,
// «Justificar esta falta» con confirmación explícita (D31: nace pendiente y la decide secretaría; nada se envía sin el clic del padre).
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { CursoLibreta, FichaLibreta, LibretaDeHijo, NivelNota } from '@/modules/portal';
import { FormJustificar } from './form-justificar';
import { cabeceraHijo, etiquetaCurso, motivoAtencion, textoDesglose, textoTendencia } from './libreta-textos';
import { BASE_FICHA, CLASE_NIVEL, PALABRA_NIVEL, claseFicha, simboloFicha } from './ficha-estilo';
import { fechaCorta, fechaLarga, iniciales, numero } from './formato';

const TENDENCIA: Record<CursoLibreta['tendencia'], { flecha: string; texto: string; clase: string } | null> = {
  mejora: { flecha: '↑', texto: 'sube', clase: 'text-ok-texto' },
  baja: { flecha: '↓', texto: 'baja', clase: 'text-error-texto' },
  estable: { flecha: '→', texto: 'igual', clase: 'text-tinta-suave' },
  sin_datos: null,
};
const BARRA_ATENCION: Record<CursoLibreta['atencion'], string> = { urgente: 'border-l-error', atencion: 'border-l-alerta', bien: 'border-l-transparent' };
const nivelPromedio = (p: number): NivelNota => (p < 11 ? 'rojo' : p < 14 ? 'ambar' : p < 17 ? 'verde' : 'verde_fuerte');

/**
 * Corrección 27-nov: «ver más» solo si el texto de verdad se recorta (antes bastaba con que pasara de 90 caracteres y el botón no mostraba nada
 * nuevo). Mido el bloque recortado con line-clamp: si scrollHeight supera a clientHeight, hay texto oculto. Se vuelve a medir al cambiar el ancho.
 */
function useRecortado<T extends HTMLElement>(abierto: boolean) {
  const ref = useRef<T>(null);
  const [recortado, setRecortado] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || abierto) return;
    const medir = () => setRecortado(el.scrollHeight > el.clientHeight + 1);
    medir();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [abierto]);
  return { ref, recortado };
}

/** Diálogo nativo (<dialog>): foco atrapado, Esc cierra y el foco vuelve a la ficha. Funciona igual en un Android de gama baja. */
function DetalleFicha({ f, curso, hijo, alCerrar, dialogo }: { f: FichaLibreta | null; curso: string; hijo: string; alCerrar: () => void; dialogo: React.RefObject<HTMLDialogElement | null> }) {
  const router = useRouter();
  const [justificando, setJustificando] = useState(false);
  const titulo = useId();

  const tipo = f?.tipo === 'examen' ? 'Examen (evaluación principal del bimestre)' : 'Práctica (evaluación corta)';
  return (
    <dialog ref={dialogo} aria-labelledby={titulo} onClose={alCerrar}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-tarjeta border border-linea bg-superficie p-0 text-tinta shadow-tarjeta backdrop:bg-tinta/40">
      {f && (
        <div className="grid gap-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-tinta-suave">{curso}</p>
              <h3 id={titulo} className="text-lg font-bold text-step-800">{f.titulo}</h3>
            </div>
            <span aria-hidden="true" className={`${BASE_FICHA} size-12 text-lg ${claseFicha(f)}`}>{simboloFicha(f)}</span>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-base">
            <dt className="text-tinta-suave">Tipo</dt><dd>{tipo}</dd>
            <dt className="text-tinta-suave">Fecha</dt><dd className="first-letter:uppercase">{fechaLarga(f.fecha)}</dd>
            <dt className="text-tinta-suave">Nota</dt>
            <dd className="font-semibold">
              {f.estado === 'nota' && `${f.nota} de 20 · ${PALABRA_NIVEL[f.nivel!]}`}
              {f.estado === 'justificada' && 'No la rindió. La falta está justificada.'}
              {f.estado === 'en_revision' && 'No la rindió. La justificación está en revisión en secretaría.'}
              {f.justificable && 'No la rindió. Faltó ese día y la falta no está justificada.'}
              {f.estado === 'sin_nota' && 'Aún no hay nota registrada.'}
            </dd>
          </dl>
          <p className="text-sm text-tinta-suave">Todas las evaluaciones cuentan igual en el promedio del curso.</p>

          {f.justificable && !justificando && (
            <button type="button" onClick={() => setJustificando(true)}
              className="min-h-11 rounded-xl bg-oro-500 px-4 font-bold text-oro-tinta hover:bg-oro-300">Justificar esta falta</button>
          )}
          {f.justificable && justificando && (
            <FormJustificar hijo={hijo} fecha={f.fecha} alCancelar={() => setJustificando(false)} alEnviar={() => router.refresh()} />
          )}
          <form method="dialog" className="flex justify-end">
            <button className="min-h-11 rounded-xl border border-linea-fuerte px-4 font-semibold text-step-700 hover:bg-step-50">Cerrar</button>
          </form>
        </div>
      )}
    </dialog>
  );
}

function FilaCurso({ c, abrir }: { c: CursoLibreta; abrir: (f: FichaLibreta, curso: string) => void }) {
  const [abierta, setAbierta] = useState(false);
  const [completo, setCompleto] = useState(false);
  const { ref: refComentario, recortado } = useRecortado<HTMLQuoteElement>(completo);
  const panel = useId();
  const t = TENDENCIA[c.tendencia];
  const explicacion = textoTendencia(c);
  // R13: en el celular, los cursos que van bien se ven plegados (sin fichas) hasta tocarlos; desde 640 px, siempre abiertos.
  const plegable = c.atencion === 'bien' && !abierta ? 'hidden sm:block' : '';
  return (
    <li className={`border-b border-l-4 border-b-linea py-2.5 pl-3 last:border-b-0 ${BARRA_ATENCION[c.atencion]}`}>
      {/* Patrón acordeón: el encabezado del curso es el botón que despliega el detalle (comentario, bimestres, sección).
          Corrección 27-nov: el nombre accesible es una frase completa (etiquetaCurso); lo visible va oculto al lector para no leerlo dos veces. */}
      <h4 className="text-base">
        <button type="button" aria-expanded={abierta} aria-controls={panel} onClick={() => setAbierta(!abierta)} aria-label={etiquetaCurso(c, abierta)}
          className="flex min-h-11 w-full items-center gap-2 rounded-lg text-left hover:bg-step-50">
          <span aria-hidden="true" className="min-w-0 flex-1">
            <span className="block font-bold leading-snug text-tinta">{c.curso}</span>
            {c.motivo && <span className="mt-0.5 inline-block rounded-full bg-error-suave px-2 py-0.5 text-xs font-bold text-error-texto">{motivoAtencion(c.motivo)}</span>}
            {explicacion && <span className="mt-0.5 block text-xs text-tinta-suave">{explicacion}</span>}
          </span>
          {c.promedio !== null && (
            <span aria-hidden="true" className={`rounded-md border-2 px-1.5 py-0.5 font-extrabold tabular-nums ${CLASE_NIVEL[nivelPromedio(c.promedio)]}`}>{numero(c.promedio)}</span>
          )}
          {t && <span aria-hidden="true" className={`w-12 shrink-0 text-sm font-semibold ${t.clase}`}>{t.flecha} {t.texto}</span>}
          <svg aria-hidden="true" viewBox="0 0 20 20" className={`size-5 shrink-0 text-step-700 transition-transform ${abierta ? 'rotate-180' : ''}`}><path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </h4>
      {/* Corrección 27-nov: el orden se lee en la pantalla, no solo en la posición: fecha corta bajo cada ficha y la más reciente marcada. */}
      <div className={plegable}>
      <p aria-hidden="true" className="mt-1 text-xs text-tinta-suave">más antigua → más reciente</p>
      <ol className="mt-0.5 flex gap-1.5" aria-label={`Últimas ${c.fichas.length} evaluaciones de ${c.curso}, de la más antigua a la más reciente`}>
        {c.fichas.map((f) => (
          <li key={f.id} className="grid w-11 justify-items-center gap-0.5">
            <button type="button" onClick={() => abrir(f, c.curso)} aria-label={f.etiqueta} title={f.etiqueta}
              className={`${BASE_FICHA} size-11 text-base ${claseFicha(f)} ${f.reciente ? 'ring-2 ring-step-700 ring-offset-2 ring-offset-superficie' : ''} transition-transform hover:-translate-y-0.5`}>
              {simboloFicha(f)}
            </button>
            <span aria-hidden="true" className={`whitespace-nowrap text-[11px] leading-tight ${f.reciente ? 'font-bold text-step-800' : 'text-tinta-suave'}`}>
              {f.reciente ? 'última' : fechaCorta(f.fecha)}
            </span>
          </li>
        ))}
      </ol>
      </div>
      <div id={panel} hidden={!abierta} className="mt-3 grid gap-3 rounded-lg bg-step-50 p-3 text-sm">
        {c.comentario ? (
          <figure>
            <blockquote ref={refComentario} className={`text-base text-tinta ${completo ? '' : 'line-clamp-2'}`}>«{c.comentario.texto}»</blockquote>
            <figcaption className="mt-1 text-tinta-suave">Prof. {c.comentario.docente} · {fechaCorta(c.comentario.fecha)} · bimestre {c.comentario.bimestre}</figcaption>
            {(recortado || completo) && (
              <button type="button" aria-expanded={completo} onClick={() => setCompleto(!completo)} className="mt-1 min-h-11 font-semibold text-step-700 underline underline-offset-2">
                {completo ? 'ver menos' : 'ver más'}
              </button>
            )}
          </figure>
        ) : <p className="text-tinta-suave">Aún no hay comentario del docente.</p>}
        {c.porBimestre.length > 0 && (
          <div>
            <p className="font-semibold text-tinta">Promedio por bimestre</p>
            <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
              {c.porBimestre.map((b) => <li key={b.bimestre}>{b.bimestre}.º: <strong>{numero(b.promedio)}</strong></li>)}
            </ul>
          </div>
        )}
        {c.promedioSeccion !== null && <p className="text-tinta-suave">Promedio de su sección en el curso: <strong className="text-tinta">{numero(c.promedioSeccion)}</strong></p>}
      </div>
    </li>
  );
}

/** Comentario del tutor: dos líneas; «ver más» solo si se recorta, y al abrir trae también los comentarios de cada curso del mismo bimestre. */
function ComentarioTutor({ conducta }: { conducta: NonNullable<NonNullable<LibretaDeHijo['libreta']>['conducta']> }) {
  const [abierto, setAbierto] = useState(false);
  const { ref, recortado } = useRecortado<HTMLParagraphElement>(abierto);
  const extra = useId();
  const hayCursos = conducta.comentariosCursos.length > 0;
  const boton = abierto ? 'ver menos' : recortado ? 'ver más' : hayCursos ? 'ver comentarios de los cursos' : null;
  return (
    <div className="text-sm text-tinta-suave">
      <p ref={ref} className={`text-tinta ${abierto ? '' : 'line-clamp-2'}`}>«{conducta.comentario}»</p>
      <p className="mt-0.5">Tutor{conducta.tutor ? `: ${conducta.tutor}` : ''} · {fechaCorta(conducta.fecha)}
        {boton && (
          <button type="button" aria-expanded={abierto} aria-controls={extra} onClick={() => setAbierto(!abierto)}
            className="ml-2 min-h-11 font-semibold text-step-700 underline underline-offset-2">{boton}</button>
        )}
      </p>
      <div id={extra} hidden={!abierto || !hayCursos} className="mt-1 grid gap-2 rounded-lg bg-step-50 p-3">
        <p className="font-semibold text-tinta">Comentarios de los docentes · {conducta.bimestre}.º bimestre</p>
        <ul className="grid gap-2">
          {conducta.comentariosCursos.map((k) => (
            <li key={k.curso}><strong className="text-tinta">{k.curso}</strong> ({k.docente}): <span className="text-tinta">{k.texto}</span></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function LibretaHijo({ h }: { h: LibretaDeHijo }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [sel, setSel] = useState<{ f: FichaLibreta; curso: string; n: number } | null>(null);
  const titulo = useId();
  const l = h.libreta;

  function abrir(f: FichaLibreta, curso: string) {
    // n cambia en cada apertura: el diálogo vuelve a su estado inicial (sin motivo escrito de otra ficha).
    setSel((s) => ({ f, curso, n: (s?.n ?? 0) + 1 }));
    requestAnimationFrame(() => dialogo.current?.showModal());
  }

  return (
    <article aria-labelledby={titulo} className="overflow-hidden rounded-tarjeta border border-linea bg-superficie shadow-tarjeta">
      <header className="flex items-center gap-3 border-b border-linea bg-step-50 px-4 py-3 sm:px-5">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-step-700 text-base font-bold text-oro-300">{iniciales(h.nombre)}</span>
        <div className="min-w-0">
          <h2 id={titulo} className="text-lg font-bold leading-tight text-step-800">{h.nombre}</h2>
          <p className="text-sm text-tinta-suave">{cabeceraHijo(h)}</p>
        </div>
        {l?.promedioGeneral != null && (
          <div className="ml-auto shrink-0 text-right">
            <p className="text-xs font-semibold text-tinta-suave">Promedio general</p>
            <p className={`mt-0.5 inline-block rounded-md border-2 px-1.5 text-lg font-extrabold tabular-nums ${CLASE_NIVEL[nivelPromedio(l.promedioGeneral)]}`}>{numero(l.promedioGeneral)}</p>
          </div>
        )}
      </header>

      {!l ? (
        <p role="alert" className="m-5 rounded-lg bg-error-suave p-3 text-sm text-error-texto">{h.error}</p>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 sm:p-5">
          <section aria-label="Conducta y asistencia" className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-linea p-3">
              <p className="text-sm font-semibold text-tinta-suave">Conducta</p>
              <p className="mt-0.5 text-lg font-extrabold text-step-800">{l.conducta ? `${l.conducta.palabra} (${l.conducta.nota})` : 'Sin dato'}</p>
              {l.conducta && <p className="mt-1 text-sm text-tinta-suave">{l.conducta.bimestre}.º bimestre</p>}
            </div>
            <div className="rounded-xl border border-linea p-3">
              <p className="text-sm font-semibold text-tinta-suave">Asistencia en el año</p>
              <p className="mt-0.5 text-lg font-extrabold tabular-nums text-step-800">{numero(l.asistencia.anio.porcentaje)} %</p>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-linea" role="img" aria-label={`${numero(l.asistencia.anio.porcentaje)} % de asistencia en el año`}>
                <div className={`h-full rounded-full ${l.asistencia.anio.porcentaje >= 90 ? 'bg-ok' : l.asistencia.anio.porcentaje >= 80 ? 'bg-alerta' : 'bg-error'}`} style={{ width: `${Math.min(100, l.asistencia.anio.porcentaje)}%` }} />
              </div>
              <p className="mt-1 text-sm text-tinta-suave">{textoDesglose(l.asistencia.anio.faltas, l.asistencia.anio.desglose)}</p>
            </div>
          </section>
          {l.conducta && <ComentarioTutor conducta={l.conducta} />}
          {l.faltas.enRevision.length > 0 && (
            // R13: un solo aviso por hijo; antes se repetía en cada curso con la misma fecha.
            <p className="rounded-lg border border-dashed border-linea-fuerte px-3 py-2 text-sm text-tinta-suave">
              Justificación en revisión en secretaría: {l.faltas.enRevision.map((d) => fechaCorta(d)).join(', ')}
            </p>
          )}

          <section aria-label={`Cursos de ${h.nombreCorto}`}>
            <div className="flex items-end justify-between gap-2 border-b border-linea pb-1 text-xs font-semibold uppercase tracking-wider text-tinta-suave">
              <span>Curso · promedio del año</span><span className="sr-only">Primero los cursos que piden atención.</span>
            </div>
            <ul>{l.cursos.map((c) => <FilaCurso key={c.cursoId} c={c} abrir={abrir} />)}</ul>
          </section>

          <div className="grid gap-2 sm:grid-cols-2">
            <Link href={`/chat?q=${encodeURIComponent(`¿Cómo va ${h.nombreCorto} en sus cursos este bimestre?`)}`}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-linea-fuerte px-4 text-sm font-semibold text-step-700 hover:bg-step-50">
              Preguntar por {h.nombreCorto}
            </Link>
            {/* D33: la IA ayuda con el borrador; el padre decide el texto, el envío y quién lo lee. */}
            <Link href={`/chat?q=${encodeURIComponent(`Ayúdame a escribirle un mensaje corto a ${h.nombreCorto}`)}`}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-linea-fuerte px-4 text-sm font-semibold text-step-700 hover:bg-step-50">
              Escribirle un mensaje
            </Link>
          </div>
        </div>
      )}
      <DetalleFicha key={sel?.n ?? 0} f={sel?.f ?? null} curso={sel?.curso ?? ''} hijo={h.nombre} dialogo={dialogo} alCerrar={() => undefined} />
    </article>
  );
}
