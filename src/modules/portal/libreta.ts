// Spec 015 · Libreta de un vistazo: por hijo, una fila por curso con sus 5 últimas evaluaciones como fichas, promedio y tendencia;
// conducta, asistencia y comentario del docente. Cifras deterministas: el modelo no participa en esta página.
import { clasificarFaltas, hoyEnLima, NOTA_APROBATORIA, NOTA_FORTALEZA, repositorioSolicitudesPg, resumirAsistencia, resumirNotas } from '@/modules/agent';
import type { SesionApoderado } from '@/modules/auth';
import { fechaLarga } from '@/modules/formato';
import type { ComentarioDocenteLms, ConductaBimestreLms, EvaluacionLms } from '@/modules/lms';
import { hijosDeSesion, nombreCompleto, type DepsContexto } from './contexto';

type Estado = 'presente' | 'tardanza' | 'falta' | 'falta_justificada';

/**
 * Regla de fichas (spec 015, R8), acordada con Manu y ajustada con los tres jueces padres:
 *  nota → el número con color por rendimiento; justificada → «–» gris; en_revision → «–» gris con «revisión»;
 *  practica_sin_justificar → «–» gris con borde de alerta (pesa poco, pero hay que justificarla);
 *  examen_sin_justificar → «X» roja sólida (requiere atención); sin_nota → «–» gris (no hay falta que lo explique).
 */
export type EstadoFicha = 'nota' | 'justificada' | 'en_revision' | 'practica_sin_justificar' | 'examen_sin_justificar' | 'sin_nota';
/** Escala vigesimal con 11 como frontera: rojo 0-10, ámbar 11-13 («aprueba raspando»), verde 14-16, verde intenso 17-20. */
export type NivelNota = 'rojo' | 'ambar' | 'verde' | 'verde_fuerte';

export interface FichaLibreta {
  id: string;
  titulo: string;
  tipo: 'practica' | 'examen';
  tema: string;
  bimestre: number;
  fecha: string;
  nota: number | null;
  estado: EstadoFicha;
  nivel: NivelNota | null;
  /** Solo una falta sin justificar (incluida una rechazada) se puede justificar desde la ficha. */
  justificable: boolean;
  /** La última de la fila (la más reciente): la pantalla la marca y la etiqueta lo dice. */
  reciente: boolean;
  /** Texto completo para lector de pantalla: no depende del color. */
  etiqueta: string;
}

export interface CursoLibreta {
  cursoId: string;
  curso: string;
  promedio: number | null;
  tendencia: 'mejora' | 'baja' | 'estable' | 'sin_datos';
  /** R13: los extremos que la explican («del 1.º bimestre (12) al 4.º (14,5)»); la palabra sola no le decía nada al padre. */
  tendenciaDetalle: { desde: { bimestre: number; promedio: number }; hasta: { bimestre: number; promedio: number } } | null;
  porBimestre: { bimestre: number; promedio: number }[];
  promedioSeccion: number | null;
  fichas: FichaLibreta[];
  comentario: { docente: string; fecha: string; bimestre: number; texto: string } | null;
  /** urgente: promedio bajo 11 o un examen faltado sin justificar; atencion: 11 a 13, práctica sin justificar o a la baja. */
  atencion: 'urgente' | 'atencion' | 'bien';
  /** R13: por qué es urgente. Un 16,8 con «Atender» confundía si no decía que faltó al examen. */
  motivo: 'promedio_bajo' | 'falto_examen' | null;
}

export interface Atender { cursosPorMejorar: string[]; faltasPorJustificar: number }

export interface FaltaPorJustificar { fecha: string; evaluaciones: { curso: string; titulo: string; tipo: 'practica' | 'examen' }[] }

export interface Libreta {
  cursos: CursoLibreta[];
  promedioGeneral: number | null;
  conducta: {
    bimestre: number; nota: ConductaBimestreLms['grade']; palabra: string; comentario: string; tutor: string; fecha: string;
    /** Comentarios de los docentes del mismo bimestre: es lo que agrega «ver más» bajo el comentario del tutor. */
    comentariosCursos: { curso: string; docente: string; fecha: string; texto: string }[];
  } | null;
  asistencia: {
    /** R13: una sola cuenta. sinJustificar + enRevision + justificadas = faltas, y sinJustificar es la cifra de «Atender ahora». */
    anio: { porcentaje: number; total: number; faltas: number; tardanzas: number; desglose: { sinJustificar: number; enRevision: number; justificadas: number } };
    mes: { etiqueta: string; porcentaje: number; total: number; faltas: number; tardanzas: number };
  };
  faltas: { sinJustificar: string[]; enRevision: string[] };
  /** Cada falta sin justificar con lo que perdió ese día: la lista «Justificar faltas (N)» la muestra con un botón por falta. */
  faltasDetalle: FaltaPorJustificar[];
  atender: Atender;
}

export interface EntradaLibreta {
  hoy: string;
  evaluaciones: EvaluacionLms[];
  /** En el orden del plan de estudios (así los manda el LMS); fija el orden de los cursos dentro de cada grupo. */
  promediosSeccion: { courseId: string; average: number }[];
  asistencia: { date: string; status: Estado }[];
  justificaciones: { date: string; status: string }[];
  solicitudes: { fecha: string; estado: string }[];
  conducta: ConductaBimestreLms[] | null;
  comentarios: ComentarioDocenteLms[] | null;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
// Escala de MINEDU dicha en palabras: los jueces pidieron «Conducta: Buena (A)», no la sigla sola.
const PALABRA_CONDUCTA: Record<ConductaBimestreLms['grade'], string> = { AD: 'Muy buena', A: 'Buena', B: 'Regular', C: 'Necesita mejorar' };
const FICHAS_POR_CURSO = 5;

export const nivelDeNota = (n: number): NivelNota => (n < NOTA_APROBATORIA ? 'rojo' : n < NOTA_FORTALEZA ? 'ambar' : n < 17 ? 'verde' : 'verde_fuerte');
const docente = (p: { givenName: string; familyName1: string }) => `${p.givenName.split(/\s+/)[0]} ${p.familyName1}`;

const DESCRIPCION: Record<Exclude<EstadoFicha, 'nota'>, string> = {
  justificada: 'no la rindió, falta justificada',
  en_revision: 'no la rindió, justificación en revisión',
  practica_sin_justificar: 'no la rindió, falta sin justificar',
  examen_sin_justificar: 'no la rindió, falta sin justificar',
  sin_nota: 'sin nota registrada',
};

export function armarLibreta(e: EntradaLibreta): Libreta {
  const pasadas = e.evaluaciones.filter((x) => x.date <= e.hoy);
  const asistenciaHastaHoy = e.asistencia.filter((r) => r.date <= e.hoy);
  const estadoDia = new Map(asistenciaHastaHoy.map((r) => [r.date, r.status]));
  // Misma definición de «sin justificar» y «en revisión» que el agente (hallazgo 3 de QA D).
  const faltas = clasificarFaltas({ asistencia: asistenciaHastaHoy, justificaciones: e.justificaciones, solicitudes: e.solicitudes });
  const sinJustificar = new Set(faltas.sinJustificar);
  const enRevision = new Set(faltas.enRevision);

  const estadoDe = (x: EvaluacionLms): EstadoFicha => {
    if (x.score !== null) return 'nota';
    const dia = estadoDia.get(x.date);
    if (dia === 'falta_justificada') return 'justificada';
    if (dia !== 'falta') return 'sin_nota';
    if (enRevision.has(x.date)) return 'en_revision';
    if (sinJustificar.has(x.date)) return x.kind === 'examen' ? 'examen_sin_justificar' : 'practica_sin_justificar';
    return 'justificada'; // aprobada en step y aún sin reflejar en el LMS
  };

  // Promedio y tendencia con la misma función que el agente: la página y el chat no pueden contar distinto.
  const notas = resumirNotas(pasadas.filter((x) => x.score !== null).map((x) => ({ courseName: x.courseName, bimester: x.bimester, topic: x.topic, score: x.score! })));
  const orden = e.promediosSeccion.map((p) => p.courseId);
  const ids = [...new Set(pasadas.map((x) => x.courseId))]
    .sort((a, b) => (orden.indexOf(a) + 1 || 99) - (orden.indexOf(b) + 1 || 99) || a.localeCompare(b));

  const cursos = ids.map((cursoId): CursoLibreta => {
    const delCurso = pasadas.filter((x) => x.courseId === cursoId).sort((a, b) => a.date.localeCompare(b.date) || a.lineItemId.localeCompare(b.lineItemId));
    const nombre = delCurso[0]!.courseName;
    const resumen = notas.cursos.find((c) => c.curso === nombre);
    const ultimas = delCurso.slice(-FICHAS_POR_CURSO);
    const fichas = ultimas.map((x, i): FichaLibreta => {
      const estado = estadoDe(x);
      const reciente = i === ultimas.length - 1;
      return {
        id: x.lineItemId, titulo: x.title, tipo: x.kind, tema: x.topic, bimestre: x.bimester, fecha: x.date, nota: x.score, estado,
        nivel: x.score === null ? null : nivelDeNota(x.score),
        justificable: estado === 'practica_sin_justificar' || estado === 'examen_sin_justificar',
        reciente,
        etiqueta: `${x.title}, ${fechaLarga(x.date)}: ${estado === 'nota' ? `${x.score} de 20` : DESCRIPCION[estado]}${reciente ? '. Es la más reciente.' : ''}`,
      };
    });
    const ultimo = (e.comentarios ?? []).filter((c) => c.courseId === cursoId && c.date <= e.hoy)
      .sort((a, b) => a.bimester - b.bimester || a.date.localeCompare(b.date)).at(-1);
    const promedio = resumen?.promedio ?? null;
    const tendencia = resumen?.tendencia ?? 'sin_datos';
    const atencion: CursoLibreta['atencion'] =
      (promedio !== null && promedio < NOTA_APROBATORIA) || fichas.some((f) => f.estado === 'examen_sin_justificar') ? 'urgente'
        : (promedio !== null && promedio < NOTA_FORTALEZA) || fichas.some((f) => f.estado === 'practica_sin_justificar') || tendencia === 'baja' ? 'atencion'
          : 'bien';
    const pb = resumen?.porBimestre ?? [];
    const faltoExamen = fichas.some((f) => f.estado === 'examen_sin_justificar');
    return {
      cursoId, curso: nombre, promedio, tendencia, porBimestre: pb,
      tendenciaDetalle: tendencia === 'sin_datos' || pb.length < 2 ? null : { desde: pb[0]!, hasta: pb.at(-1)! },
      motivo: atencion !== 'urgente' ? null : promedio !== null && promedio < NOTA_APROBATORIA ? 'promedio_bajo' : faltoExamen ? 'falto_examen' : null,
      promedioSeccion: e.promediosSeccion.find((p) => p.courseId === cursoId)?.average ?? null,
      fichas, atencion,
      comentario: ultimo ? { docente: docente(ultimo.teacher), fecha: ultimo.date, bimestre: ultimo.bimester, texto: ultimo.body } : null,
    };
  });
  // Lo que pide atención va arriba (jueces padres, punto 5); dentro de cada grupo, el orden del plan de estudios.
  const peso = { urgente: 0, atencion: 1, bien: 2 } as const;
  cursos.sort((a, b) => peso[a.atencion] - peso[b.atencion] || ids.indexOf(a.cursoId) - ids.indexOf(b.cursoId));

  const conducta = (e.conducta ?? []).filter((c) => c.date <= e.hoy).sort((a, b) => a.bimester - b.bimester).at(-1);
  const anio = resumirAsistencia(asistenciaHastaHoy);
  const mesIso = e.hoy.slice(0, 7);
  const mes = resumirAsistencia(asistenciaHastaHoy.filter((r) => r.date.startsWith(mesIso)));

  const enRevisionAnio = faltas.enRevision.length;
  const sinJustificarAnio = faltas.sinJustificar.length;
  return {
    cursos,
    promedioGeneral: notas.promedioGeneral,
    conducta: conducta
      ? {
        bimestre: conducta.bimester, nota: conducta.grade, palabra: PALABRA_CONDUCTA[conducta.grade], comentario: conducta.comment, tutor: docente(conducta.tutor), fecha: conducta.date,
        // En el orden en que salen los cursos en la libreta (lo urgente primero).
        comentariosCursos: cursos.flatMap((c) => (c.comentario && c.comentario.bimestre === conducta.bimester
          ? [{ curso: c.curso, docente: c.comentario.docente, fecha: c.comentario.fecha, texto: c.comentario.texto }] : [])),
      }
      : null,
    // Jueces padres, punto 10: el periodo va siempre rotulado («en el año», «este mes»); faltas = inasistencias (justificadas o no).
    asistencia: {
      anio: {
        porcentaje: anio.porcentajeAsistencia, total: anio.total, faltas: anio.inasistencias, tardanzas: anio.tardanza,
        desglose: { sinJustificar: sinJustificarAnio, enRevision: enRevisionAnio, justificadas: anio.inasistencias - sinJustificarAnio - enRevisionAnio },
      },
      mes: { etiqueta: MESES[Number(e.hoy.slice(5, 7)) - 1]!, porcentaje: mes.porcentajeAsistencia, total: mes.total, faltas: mes.inasistencias, tardanzas: mes.tardanza },
    },
    faltas,
    // La más reciente primero: es la que el padre recuerda y la que todavía entra en plazo.
    faltasDetalle: [...faltas.sinJustificar].reverse().map((fecha) => ({
      fecha,
      evaluaciones: pasadas.filter((x) => x.date === fecha && x.score === null)
        .sort((a, b) => a.courseName.localeCompare(b.courseName)).map((x) => ({ curso: x.courseName, titulo: x.title, tipo: x.kind })),
    })),
    atender: { cursosPorMejorar: cursos.filter((c) => c.promedio !== null && c.promedio < NOTA_APROBATORIA).map((c) => c.curso), faltasPorJustificar: faltas.sinJustificar.length },
  };
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** «Ana: 1 curso por mejorar · 2 faltas por justificar». Solo lo urgente; si no hay nada, lo dice. */
export function fraseAtender(nombre: string, a: Atender): string {
  const partes = [
    a.cursosPorMejorar.length ? plural(a.cursosPorMejorar.length, 'curso por mejorar', 'cursos por mejorar') : '',
    a.faltasPorJustificar ? plural(a.faltasPorJustificar, 'falta por justificar', 'faltas por justificar') : '',
  ].filter(Boolean);
  return `${nombre}: ${partes.length ? partes.join(' · ') : 'nada urgente'}`;
}

const lista = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);

/**
 * R13: la frase que lee un padre sin tiempo (pedido de Don Teodoro): cuántos cursos aprueba, dónde necesita mejorar, a qué examen faltó
 * y cuántas faltas quedan por justificar en el año. Sin siglas ni símbolos; sale de las mismas cifras que la tarjeta.
 */
export function fraseSimple(nombre: string, l: Libreta): string {
  const conNota = l.cursos.filter((c) => c.promedio !== null);
  const aprueba = conNota.filter((c) => c.promedio! >= NOTA_APROBATORIA).length;
  const inicio = aprueba === conNota.length
    ? `${nombre} aprueba ${conNota.length === 1 ? 'su curso' : `sus ${conNota.length} cursos`}`
    : `${nombre} aprueba ${aprueba} de ${conNota.length} cursos`;
  const examenes = l.cursos.filter((c) => c.fichas.some((f) => f.estado === 'examen_sin_justificar')).map((c) => c.curso);
  const k = l.atender.faltasPorJustificar;
  const resto = [
    l.atender.cursosPorMejorar.length ? `Necesita mejorar en ${lista(l.atender.cursosPorMejorar)}.` : '',
    examenes.length ? `Faltó sin justificar al examen de ${lista(examenes)}.` : '',
    k ? `Tiene ${plural(k, 'falta', 'faltas')} por justificar en el año.` : '',
  ].filter(Boolean);
  return resto.length ? `${inicio}. ${resto.join(' ')}` : `${inicio} y no tiene faltas por justificar.`;
}

export interface LibretaDeHijo { nombre: string; nombreCorto: string; seccion: string; grado?: string; libreta?: Libreta; error?: string }

/** AGENTS.md: los hijos los resuelve el servidor desde la sesión; las cifras salen de consultas deterministas. */
export async function libretaDeHijos(s: SesionApoderado, deps: DepsContexto, hoy = hoyEnLima()): Promise<LibretaDeHijo[]> {
  const { hijos } = await hijosDeSesion(s, deps);
  const solicitudes = repositorioSolicitudesPg(deps.pool, deps.lms);
  return Promise.all(hijos.map(async (h): Promise<LibretaDeHijo> => {
    const base = { nombre: nombreCompleto(h), nombreCorto: h.givenName.split(/\s+/)[0]!, seccion: h.section, grado: h.grade };
    try {
      const [evaluaciones, anio, justs, enStep, conducta, comentarios] = await Promise.all([
        // Un LMS sin la ruta de evaluaciones (anterior a la spec 015) sigue sirviendo: uso las notas rendidas.
        deps.lms.evaluaciones(h.id, s.lmsApoderadoId).catch(async () => {
          const n = await deps.lms.notas(h.id, s.lmsApoderadoId, {});
          return { studentId: h.id, assessments: n.results.map((r) => ({ ...r, score: r.score as number | null })), sectionAverages: [] };
        }),
        deps.lms.asistencia(h.id, s.lmsApoderadoId),
        deps.lms.justificaciones(h.id, s.lmsApoderadoId),
        solicitudes.justificacionesDe!(s, h.id),
        // Conducta y comentarios acompañan; si no llegan, la libreta sale sin ellos en vez de no salir.
        deps.lms.conducta(h.id, s.lmsApoderadoId).then((r) => r.conduct).catch(() => null),
        deps.lms.comentariosDocentes(h.id, s.lmsApoderadoId).then((r) => r.comments).catch(() => null),
      ]);
      return {
        ...base,
        libreta: armarLibreta({
          hoy, evaluaciones: evaluaciones.assessments, promediosSeccion: evaluaciones.sectionAverages, asistencia: anio.records,
          justificaciones: justs, solicitudes: enStep, conducta, comentarios,
        }),
      };
    } catch {
      return { ...base, error: 'No pudimos traer los datos del sistema académico. Intenta de nuevo en unos minutos.' };
    }
  }));
}
