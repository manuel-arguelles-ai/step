// Tarjetas del inicio: cifras deterministas por hijo, calculadas en el servidor con las mismas funciones que usa el agente.
import { clasificarFaltas, hoyEnLima, repositorioSolicitudesPg, resumirAsistencia, resumirNotas, NOTA_APROBATORIA } from '@/modules/agent';
import type { SesionApoderado } from '@/modules/auth';
import { hijosDeSesion, nombreCompleto, type DepsContexto } from './contexto';

export type EstadoDia = 'presente' | 'tardanza' | 'falta' | 'falta_justificada';

export interface ResumenHijo {
  nombre: string;
  nombreCorto: string;
  seccion: string;
  mes: { etiqueta: string; desde: string; hasta: string; porcentaje: number; total: number; presente: number; tardanza: number; falta: number; faltaJustificada: number; dias: { fecha: string; estado: EstadoDia }[] };
  promedioGeneral: number | null;
  cursosEnRiesgo: { curso: string; promedio: number }[];
  /** Faltas del año sin ninguna justificación ni solicitud vigente, de la más antigua a la más reciente. Misma definición que el agente (clasificarFaltas). */
  sinJustificar: string[];
  /** Faltas del año con una justificación pendiente (en el LMS o en step), de la más antigua a la más reciente. */
  enRevision: string[];
  solicitudesPendientes: number;
  error?: string;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** AGENTS.md: las cifras salen de una consulta determinista; el modelo no participa en esta página. */
export async function resumenDeHijos(s: SesionApoderado, deps: DepsContexto, hoy = hoyEnLima()): Promise<ResumenHijo[]> {
  const { hijos } = await hijosDeSesion(s, deps);
  const solicitudes = repositorioSolicitudesPg(deps.pool, deps.lms);
  const desde = `${hoy.slice(0, 7)}-01`;
  const etiqueta = `${MESES[Number(hoy.slice(5, 7)) - 1]} ${hoy.slice(0, 4)}`;
  return Promise.all(hijos.map(async (h): Promise<ResumenHijo> => {
    const base = { nombre: nombreCompleto(h), nombreCorto: h.givenName.split(/\s+/)[0]!, seccion: h.section };
    try {
      const [anio, notas, justs, enStep] = await Promise.all([
        deps.lms.asistencia(h.id, s.lmsApoderadoId),
        deps.lms.notas(h.id, s.lmsApoderadoId, {}),
        deps.lms.justificaciones(h.id, s.lmsApoderadoId),
        solicitudes.justificacionesDe!(s, h.id),
      ]);
      const delMes = anio.records.filter((r) => r.date >= desde && r.date <= hoy).sort((a, b) => a.date.localeCompare(b.date));
      const m = resumirAsistencia(delMes);
      const n = resumirNotas(notas.results);
      const f = clasificarFaltas({ asistencia: anio.records, justificaciones: justs, solicitudes: enStep });
      return {
        ...base,
        mes: { etiqueta, desde, hasta: hoy, porcentaje: m.porcentajeAsistencia, total: m.total, presente: m.presente, tardanza: m.tardanza, falta: m.falta,
          faltaJustificada: m.falta_justificada, dias: delMes.map((r) => ({ fecha: r.date, estado: r.status })) },
        promedioGeneral: n.promedioGeneral,
        cursosEnRiesgo: n.cursos.filter((c) => c.promedio < NOTA_APROBATORIA).map((c) => ({ curso: c.curso, promedio: c.promedio })),
        sinJustificar: f.sinJustificar,
        enRevision: f.enRevision,
        solicitudesPendientes: justs.filter((j) => j.status === 'pendiente').length,
      };
    } catch {
      return {
        ...base, mes: { etiqueta, desde, hasta: hoy, porcentaje: 0, total: 0, presente: 0, tardanza: 0, falta: 0, faltaJustificada: 0, dias: [] },
        promedioGeneral: null, cursosEnRiesgo: [], sinJustificar: [], enRevision: [], solicitudesPendientes: 0,
        error: 'No pudimos traer los datos del sistema académico. Intenta de nuevo en unos minutos.',
      };
    }
  }));
}
