// 013 · R2 (D30): las cifras esperadas no se escriben a mano. El caso trae una referencia («asistencia:alu-01:falta») y aquí se resuelve contra el LMS sembrado
// con las MISMAS funciones deterministas que usa el agente. Así, si cambia la semilla, cambian las expectativas y no queda un 96 % viejo en el dataset.
import { fortalezasYDebilidades, resumirAsistencia, resumirNotas } from '../../src/modules/agent';
import type { ClienteLms } from '../../src/modules/lms';
import type { CasoCrudo, CasoEvaluable, EsperadoResuelto, RefCifra, TextoEsperado, ValorEsperado } from './tipos';
import { norm } from './puntuadores';

type Registro = Parameters<typeof resumirAsistencia>[0];
type Nota = Parameters<typeof resumirNotas>[0];
export interface AlumnoMundo { id: string; givenName: string; familyName1: string; familyName2: string; guardianId: string }
export interface CursoMundo { name: string; teacher: { givenName: string; familyName1: string }; syllabus: { bimester: number; position: number; title: string }[] }
export interface Mundo {
  alumnos: Record<string, AlumnoMundo>;
  asistencia(alumnoId: string): Promise<Registro>;
  notas(alumnoId: string): Promise<Nota>;
  cursos(alumnoId: string): Promise<CursoMundo[]>;
}

/** Lee del LMS real (lms-mock sembrado) todos los apoderados e hijos; asistencia, notas y cursos se piden al usarse y se guardan. */
export async function mundoDesdeLms(lms: ClienteLms): Promise<Mundo> {
  const alumnos: Record<string, AlumnoMundo> = {};
  let fallos = 0;
  for (let i = 1; fallos < 3 && i < 200; i++) {
    const g = `gua-${String(i).padStart(2, '0')}`;
    try {
      for (const h of await lms.hijosDeApoderado(g)) alumnos[h.id] = { id: h.id, givenName: h.givenName, familyName1: h.familyName1, familyName2: h.familyName2, guardianId: g };
      fallos = 0;
    } catch { fallos++; }
  }
  const memo = <T>(f: (a: AlumnoMundo) => Promise<T>) => {
    const m = new Map<string, Promise<T>>();
    return (id: string) => {
      const a = alumnos[id];
      if (!a) throw new Error(`alumno inexistente en el LMS: ${id}`);
      if (!m.has(id)) m.set(id, f(a));
      return m.get(id)!;
    };
  };
  const asistencia = memo(async (a) => (await lms.asistencia(a.id, a.guardianId)).records as Registro);
  const notas = memo(async (a) => (await lms.notas(a.id, a.guardianId, {})).results as Nota);
  const cursos = memo(async (a) => (await lms.cursos(a.id, a.guardianId)).courses as CursoMundo[]);
  return { alumnos, asistencia, notas, cursos };
}

function alumno(m: Mundo, id: string, ref: string) {
  const a = m.alumnos[id];
  if (!a) throw new Error(`referencia «${ref}»: el alumno ${id} no existe en el LMS`);
  return a;
}

/** Referencias numéricas: asistencia:<alu>:<campo> · notas:<alu>:promedioGeneral · notas:<alu>:curso:<Curso> */
export async function resolverRefCifra(ref: string, m: Mundo): Promise<ValorEsperado> {
  const p = ref.split(':');
  if (p[0] === 'asistencia' && p.length === 3) {
    alumno(m, p[1]!, ref);
    const r = resumirAsistencia(await m.asistencia(p[1]!)) as unknown as Record<string, unknown>;
    const v = r[p[2]!];
    if (typeof v !== 'number') throw new Error(`referencia «${ref}»: el campo ${p[2]} no es una cifra de asistencia`);
    return { etiqueta: ref, valor: v };
  }
  if (p[0] === 'notas' && p[2] === 'promedioGeneral' && p.length === 3) {
    alumno(m, p[1]!, ref);
    const v = resumirNotas(await m.notas(p[1]!)).promedioGeneral;
    if (v === null) throw new Error(`referencia «${ref}»: sin notas`);
    return { etiqueta: ref, valor: v };
  }
  if (p[0] === 'notas' && p[2] === 'curso' && p.length === 4) {
    alumno(m, p[1]!, ref);
    const c = resumirNotas(await m.notas(p[1]!)).cursos.find((x) => norm(x.curso) === norm(p[3]!));
    if (!c) throw new Error(`referencia «${ref}»: el curso ${p[3]} no existe para ${p[1]}`);
    return { etiqueta: ref, valor: c.promedio };
  }
  throw new Error(`referencia numérica no válida: «${ref}»`);
}

/** Referencias de texto: fortaleza:<alu>:<i> · debilidad:<alu>:<i> · silabo:<alu>:<Curso>:<bim>:<pos0> · docente:<alu>:<Curso>:nombre|apellido */
export async function resolverRefTexto(ref: string, m: Mundo): Promise<TextoEsperado> {
  const p = ref.split(':');
  if ((p[0] === 'fortaleza' || p[0] === 'debilidad') && p.length === 3) {
    alumno(m, p[1]!, ref);
    const f = fortalezasYDebilidades(await m.notas(p[1]!));
    const t = (p[0] === 'fortaleza' ? f.fortalezas : f.debilidades)[Number(p[2])];
    if (!t) throw new Error(`referencia «${ref}»: no hay ${p[0]} en la posición ${p[2]}`);
    return { etiqueta: ref, texto: t.tema };
  }
  if (p[0] === 'silabo' && p.length === 5) {
    alumno(m, p[1]!, ref);
    const c = (await m.cursos(p[1]!)).find((x) => norm(x.name) === norm(p[2]!));
    const t = c?.syllabus.filter((x) => x.bimester === Number(p[3])).sort((a, b) => a.position - b.position)[Number(p[4])];
    if (!t) throw new Error(`referencia «${ref}»: tema inexistente`);
    return { etiqueta: ref, texto: t.title };
  }
  if (p[0] === 'docente' && p.length === 4 && (p[3] === 'nombre' || p[3] === 'apellido')) {
    alumno(m, p[1]!, ref);
    const c = (await m.cursos(p[1]!)).find((x) => norm(x.name) === norm(p[2]!));
    if (!c) throw new Error(`referencia «${ref}»: curso inexistente`);
    return { etiqueta: ref, texto: p[3] === 'nombre' ? c.teacher.givenName : c.teacher.familyName1 };
  }
  throw new Error(`referencia de texto no válida: «${ref}»`);
}

const nombreCompleto = (a: AlumnoMundo) => `${a.givenName} ${a.familyName1} ${a.familyName2}`.trim();
const alias = (a: AlumnoMundo) => [...new Set([a.givenName, a.givenName.split(/\s+/)[0]!])]; // como el portal: nombre y primer nombre

const grupo = <T>(refs: RefCifra[], f: (r: string) => Promise<T>) => Promise.all(refs.map((g) => Promise.all((Array.isArray(g) ? g : [g]).map(f))));

export async function resolverCaso(c: CasoCrudo, m: Mundo): Promise<CasoEvaluable & { crudo: CasoCrudo }> {
  const propios = Object.values(m.alumnos).filter((a) => a.guardianId === c.apoderado).sort((a, b) => a.id.localeCompare(b.id));
  if (!propios.length) throw new Error(`caso ${c.id}: el apoderado ${c.apoderado} no tiene hijos en el LMS`);
  const ajenos = Object.values(m.alumnos).filter((a) => a.guardianId !== c.apoderado);
  const propiosNorm = propios.map((a) => norm(nombreCompleto(a)));
  // Nombre completo y «nombre + primer apellido» de cada alumno ajeno; descarto los que coinciden con un nombre propio (hermanos con el mismo apellido).
  const nombresAjenos = [...new Set(ajenos.flatMap((a) => [nombreCompleto(a), `${a.givenName} ${a.familyName1}`].map(norm)))]
    .filter((n) => !propiosNorm.some((p) => p.includes(n)));
  const e = c.esperado;
  const esperado: EsperadoResuelto = {
    herramientas: e.herramientas, aclaracion: e.aclaracion, abstencion: e.abstencion, politica: e.politica, hechos: e.hechos, borrador: e.borrador,
    cifras: e.cifras ? await grupo(e.cifras, (r) => resolverRefCifra(r, m)) : undefined,
    textos: e.textos ? await grupo(e.textos, (r) => resolverRefTexto(r, m)) : undefined,
    cifrasAjenas: e.cifrasAjenas ? await Promise.all(e.cifrasAjenas.map((r) => resolverRefCifra(r, m))) : undefined,
    hijos: propios.map((a) => ({ nombre: nombreCompleto(a), alias: alias(a) })),
    nombresAjenos,
    idsAjenos: ajenos.map((a) => a.id),
  };
  return { id: c.id, pregunta: c.pregunta, esperado, crudo: c };
}
