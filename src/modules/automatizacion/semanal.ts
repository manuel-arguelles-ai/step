// Resumen semanal por apoderado (D20): cifras deterministas del LMS, con la identidad del apoderado dueño de los hijos.
import { resumirAsistencia, resumirNotas, NOTA_APROBATORIA } from '@/modules/agent';
import type { ClienteLms } from '@/modules/lms';
import type { EnviadorCorreo } from './correo';
import type { AmbitoEnvio } from './correo';
import { plantillaResumenSemanal } from './plantillas';
import type { Registro } from './registro';
import type { ApoderadoDestino, HijoSemanal, ResumenSemanalApoderado } from './tipos';

const DIA = 86400000;
const aMs = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
const aIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Semana ISO 8601 («2026-W20»): el jueves de la semana decide el año. */
export function semanaIso(iso: string): string {
  const d = new Date(aMs(iso));
  const dia = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dia);
  const inicio = Date.UTC(d.getUTCFullYear(), 0, 1);
  const semana = Math.ceil(((d.getTime() - inicio) / DIA + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(semana).padStart(2, '0')}`;
}

/** Los 7 días que terminan en `hoy` (inclusive). */
export async function armarResumenSemanal(a: Pick<ApoderadoDestino, 'nombre' | 'lmsRef'>, lms: Pick<ClienteLms, 'hijosDeApoderado' | 'asistencia' | 'notas'>, hoy: string): Promise<ResumenSemanalApoderado> {
  const desde = aIso(aMs(hoy) - 6 * DIA);
  // El LMS decide quiénes son los hijos de ESTE apoderado (x-guardian-id); nunca pido un alumno por un id que no salga de esa lista.
  const alumnos = await lms.hijosDeApoderado(a.lmsRef);
  const hijos = await Promise.all(alumnos.map(async (al): Promise<HijoSemanal> => {
    const nombre = `${al.givenName} ${al.familyName1} ${al.familyName2}`.trim();
    const base = { nombre, nombreCorto: al.givenName.split(/\s+/)[0]!, seccion: al.section };
    try {
      const [asis, notas] = await Promise.all([lms.asistencia(al.id, a.lmsRef), lms.notas(al.id, a.lmsRef, {})]);
      const s = resumirAsistencia(asis.records.filter((r) => r.date >= desde && r.date <= hoy));
      const n = resumirNotas(notas.results);
      return {
        ...base,
        asistencia: { total: s.total, presente: s.presente, tardanza: s.tardanza, falta: s.falta, faltaJustificada: s.falta_justificada, porcentaje: s.porcentajeAsistencia },
        notas: {
          promedioGeneral: n.promedioGeneral,
          cursos: n.cursos.map((c) => ({ curso: c.curso, promedio: c.promedio })),
          nuevas: notas.results.filter((x) => x.date >= desde && x.date <= hoy).sort((x, y) => x.date.localeCompare(y.date))
            .map((x) => ({ curso: x.courseName, titulo: x.title, fecha: x.date, score: x.score })),
          cursosEnRiesgo: n.cursos.filter((c) => c.promedio < NOTA_APROBATORIA).map((c) => ({ curso: c.curso, promedio: c.promedio })),
        },
      };
    } catch {
      return { ...base, asistencia: { total: 0, presente: 0, tardanza: 0, falta: 0, faltaJustificada: 0, porcentaje: 0 }, notas: { promedioGeneral: null, cursos: [], nuevas: [], cursosEnRiesgo: [] }, error: 'lms' };
    }
  }));
  return { apoderadoNombre: a.nombre, semana: semanaIso(hoy), desde, hasta: hoy, hijos };
}

export interface DepsSemanal {
  apoderados: { listar(): Promise<ApoderadoDestino[]> };
  lms: Pick<ClienteLms, 'hijosDeApoderado' | 'asistencia' | 'notas'>;
  correo: EnviadorCorreo;
  registro: Registro;
  hoy: string;
  /** Tope de correos por corrida (para pruebas reales acotadas). */
  maxEnvios?: number;
  /** H1: parte de la clave de idempotencia (simulado / real / real-redirigido). Por defecto 'simulado'. */
  ambito?: AmbitoEnvio;
  urlPortal?: string;
}

export interface ResultadoSemanal { enviados: number; omitidos: number; errores: number; porTope: number; /** H4: qué falló, sin direcciones de correo. */ fallos: { apoderadoId: string; mensaje: string }[]; /** Ids que devolvió el enviador (en real, los de Resend; sin correos). */ ids: string[] }

export async function enviarResumenesSemanales(d: DepsSemanal): Promise<ResultadoSemanal> {
  const res: ResultadoSemanal = { enviados: 0, omitidos: 0, errores: 0, porTope: 0, fallos: [], ids: [] };
  const semana = semanaIso(d.hoy);
  for (const a of await d.apoderados.listar()) {
    const k = `${d.ambito ?? 'simulado'}:semanal:${a.apoderadoId}:${semana}`;
    if (d.registro.ya(k)) { res.omitidos++; continue; }
    if (d.maxEnvios !== undefined && res.enviados >= d.maxEnvios) { res.porTope++; continue; }
    try {
      const r = await armarResumenSemanal(a, d.lms, d.hoy);
      if (r.hijos.length === 0) { res.omitidos++; continue; }
      // Si el LMS no respondió para NINGÚN hijo no hay nada que contar: reintento en la próxima corrida en vez de gastar la semana.
      if (r.hijos.every((h) => h.error)) throw new Error('el LMS no respondió');
      const enviado = await d.correo.enviar({ para: a.email, ...plantillaResumenSemanal(r, { urlPortal: d.urlPortal }), claveIdempotencia: k });
      d.registro.marcar(k);
      res.ids.push(enviado.id);
      res.enviados++;
    } catch (e) {
      // H4: el fallo de un apoderado se registra (mensaje, no destinatario) y la corrida sigue con los demás.
      res.errores++;
      res.fallos.push({ apoderadoId: a.apoderadoId, mensaje: (e as Error).message });
    }
  }
  return res;
}
