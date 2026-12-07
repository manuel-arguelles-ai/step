// Dataset 100 % simulado y determinista: función pura, sin base de datos ni reloj.
// D34: la semilla es código con un PRNG de semilla fija porque quiero la misma demo en cada corrida y en cada máquina.
import nombres from './seed-data/nombres.json';
import type { CuentasPrueba } from '../../../contracts/lms';

const SEED = 20260301;

// mulberry32: generador pequeño y reproducible
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const day = (s: string) => new Date(`${s}T12:00:00Z`);

export type Sex = 'M' | 'F';
export interface DGuardian { id: string; slug: string; givenName: string; familyName1: string; familyName2: string; email: string; relationship: 'padre' | 'madre' }
export interface DStudent { id: string; slug: string; givenName: string; familyName1: string; familyName2: string; sex: Sex; birthDate: string; grade: string; section: 'A' | 'B'; guardianId: string }
export interface DTeacher { id: string; givenName: string; familyName1: string; familyName2: string }
export interface DCourse { id: string; name: string; teacherId: string }
export interface DTopic { id: string; courseId: string; position: number; title: string; bimester: number }
export interface DEnrollment { id: string; studentId: string; courseId: string; section: 'A' | 'B' }
export interface DLineItem { id: string; courseId: string; topicId: string; bimester: number; kind: 'practica' | 'examen'; title: string; date: string }
export interface DResult { id: string; lineItemId: string; studentId: string; score: number }
export interface DAttendance { id: string; studentId: string; date: string; status: 'presente' | 'tardanza' | 'falta' | 'falta_justificada' }
export interface DJustification { id: string; studentId: string; date: string; reason: string; status: 'pendiente' | 'aprobada' | 'rechazada'; requestedBy: 'apoderado'; createdAt: string; decidedAt: string | null; decisionComment: string | null }
export type ConductGrade = 'AD' | 'A' | 'B' | 'C';
export interface DConduct { id: string; studentId: string; bimester: number; grade: ConductGrade; comment: string; tutorId: string; date: string }
export interface DTeacherComment { id: string; studentId: string; courseId: string; bimester: number; teacherId: string; date: string; body: string }
export interface Dataset {
  guardians: DGuardian[]; students: DStudent[]; teachers: DTeacher[]; courses: DCourse[]; topics: DTopic[];
  enrollments: DEnrollment[]; lineItems: DLineItem[]; results: DResult[]; attendance: DAttendance[];
  justifications: DJustification[]; holidays: string[]; conduct: DConduct[]; teacherComments: DTeacherComment[];
  profiles: Record<string, { base: number; trend: 'mejora' | 'baja' | 'estable' }>; // solo para verificar la tendencia; no se persiste
}

// D35: materias de academia preuniversitaria con sílabo inventado, porque es lo que se parece a la institución.
const SILABOS: Record<string, { id: string; name: string; temas: string[] }> = {
  arit: { id: 'cur-arit', name: 'Aritmética', temas: ['Teoría de conjuntos', 'Numeración y sistemas de base', 'Las cuatro operaciones', 'Divisibilidad', 'MCD y MCM', 'Fracciones y decimales', 'Razones y proporciones', 'Regla de tres y porcentajes', 'Promedios y mezclas'] },
  alge: { id: 'cur-alge', name: 'Álgebra', temas: ['Leyes de exponentes', 'Polinomios', 'Productos notables', 'Factorización', 'Ecuaciones lineales y cuadráticas', 'Sistemas de ecuaciones', 'Inecuaciones', 'Funciones', 'Logaritmos', 'Sucesiones y series'] },
  geom: { id: 'cur-geom', name: 'Geometría', temas: ['Segmentos y ángulos', 'Triángulos', 'Congruencia y semejanza', 'Polígonos y cuadriláteros', 'Circunferencia', 'Áreas de regiones planas', 'Poliedros y prismas', 'Cilindro, cono y esfera', 'Geometría analítica básica'] },
  trig: { id: 'cur-trig', name: 'Trigonometría', temas: ['Sistemas de medida angular', 'Razones trigonométricas de ángulos agudos', 'Resolución de triángulos rectángulos', 'Ángulos verticales', 'Circunferencia trigonométrica', 'Identidades trigonométricas', 'Ecuaciones trigonométricas', 'Ley de senos y de cosenos'] },
  rm: { id: 'cur-rm', name: 'Razonamiento Matemático', temas: ['Series y sucesiones', 'Analogías y distribuciones numéricas', 'Planteo de ecuaciones', 'Edades', 'Móviles', 'Fracciones y porcentajes', 'Orden de información', 'Cuatro operaciones', 'Conteo de figuras', 'Probabilidades y combinatoria'] },
  rv: { id: 'cur-rv', name: 'Razonamiento Verbal', temas: ['Analogías', 'Sinonimia y antonimia', 'Plan de redacción', 'Conectores lógicos', 'Comprensión lectora', 'Eliminación de oraciones', 'Precisión léxica', 'Términos excluidos'] },
};

// Feriados nacionales peruanos 2026 que caen de lunes a viernes entre marzo y noviembre.
const HOLIDAYS = ['2026-04-02', '2026-04-03', '2026-05-01', '2026-06-29', '2026-07-23', '2026-07-28', '2026-07-29', '2026-08-06', '2026-10-08'];
const RECESO = { from: '2026-07-20', to: '2026-07-24' }; // vacaciones de medio año
export const BIMESTRES = [
  { n: 1, from: '2026-03-02', to: '2026-05-08' },
  { n: 2, from: '2026-05-11', to: '2026-07-17' },
  { n: 3, from: '2026-07-27', to: '2026-09-25' },
  { n: 4, from: '2026-09-28', to: '2026-11-27' },
];
const RECHAZOS = ['Certificado sin sello ni fecha', 'El sustento no corresponde al día de la falta', 'Presentada fuera del plazo de tres días', 'No adjuntó documento de sustento'];
const MOTIVOS = ['Cita médica', 'Resfrío con fiebre', 'Trámite familiar', 'Control odontológico', 'Viaje por motivo familiar', 'Malestar estomacal'];

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/**
 * Grado escolar en 2026 según la fecha de nacimiento. D34: uso la regla peruana de matrícula (la edad cumplida al 31 de marzo fija el grado:
 * 6 años, 1.º de primaria; 12, 1.º de secundaria) porque así el grado nunca contradice la edad. Desde los 17 ya terminó el colegio:
 * en una academia preuniversitaria es lo más común, y lo digo como «Egresado de secundaria».
 */
export function gradoPorNacimiento(nacimiento: string, anio = 2026): string {
  const [y, m] = nacimiento.split('-').map(Number);
  const edad = anio - y - (m > 3 ? 1 : 0); // cumple después del 31 de marzo: aún no cumplió esa edad al cierre de matrícula
  if (edad < 6) return 'Inicial';
  if (edad <= 11) return `${edad - 5}.º de primaria`;
  if (edad <= 16) return `${edad - 11}.º de secundaria`;
  return 'Egresado de secundaria';
}

// ---- Libreta (spec 015): conducta y comentarios del docente ----
// FNV-1a: convierte la clave de una fila en semilla, así cada fila tiene su propio generador y cambiar una no mueve a las demás.
function fnv(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/** Puntos en contra de la conducta del bimestre: media tardanza vale medio punto y cada falta sin justificar, uno. */
export const penalidadConducta = (tardanzas: number, faltas: number) => tardanzas * 0.5 + faltas;
function notaConducta(p: number, r: number): ConductGrade {
  if (p <= 1) return r < 0.5 ? 'AD' : 'A'; // con casi nada en contra, el «destacado» depende de lo que el tutor ve en el aula
  if (p <= 2.5) return 'A';
  if (p <= 4) return 'B';
  return 'C';
}
const veces = (n: number, uno: string, varios: string) => `${n === 1 ? 'una' : n} ${n === 1 ? uno : varios}`;

/**
 * Comentario del tutor (corrección 27-nov). Antes eran tres frases fijas por calificación y dos hermanos podían recibir el mismo texto palabra por
 * palabra. Ahora lo armo con cuatro piezas que salen de los datos del alumno en ese bimestre: apertura según la calificación, asistencia (solo si
 * hubo tardanzas o faltas), una observación académica (tendencia del promedio general o su curso más fuerte o más débil) y, a veces, un cierre.
 * Cada pieza tiene varias formas y las elige un generador propio por fila; las combinaciones son miles y los nombres de curso y los conteos las
 * vuelven casi únicas. Descarté que el modelo de lenguaje los escriba: el LMS es determinista y sin red (D34).
 */
function comentarioConducta(e: {
  g: ConductGrade; t: number; f: number; sex: Sex; r: () => number; delta: number | null; fuerte?: string; debil?: string;
}): string {
  const { g, t, f } = e;
  const o = e.sex === 'M' ? 'o' : 'a';
  const el = e.sex === 'M' ? 'lo' : 'la';
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(e.r() * xs.length)];
  const apertura: Record<ConductGrade, readonly string[]> = {
    AD: [
      `Respetuos${o} y solidari${o} con sus compañeros; es un ejemplo de convivencia en el aula`,
      'Cumple las normas sin que haya que recordárselas y ayuda a quien lo necesita',
      'Muy buena actitud: participa, escucha y respeta los acuerdos del aula',
      `Se muestra responsable, ordenad${o} y amable con todos`,
      'Su comportamiento en el aula es ejemplar',
      'Trabaja con autonomía y contagia buena disposición al grupo',
    ],
    A: [
      'Cumple las normas de convivencia y mantiene buena relación con sus compañeros',
      'Buena actitud en clase; participa cuando se le pide y respeta los acuerdos del aula',
      `Responsable y respetuos${o} en el aula`,
      'Se integra bien al grupo y sigue las indicaciones',
      'Mantiene un trato cordial con compañeros y docentes',
      'Cumple con sus deberes y se comporta con respeto',
    ],
    B: ['En proceso', 'Su conducta está en proceso', 'Necesita reforzar algunos hábitos'],
    C: ['En inicio', 'Su conducta está en inicio y nos preocupa'],
  };
  const vecesTarde = t ? pick([`llegó tarde ${veces(t, 'vez', 'veces')}`, `sumó ${veces(t, 'tardanza', 'tardanzas')}`, `registró ${veces(t, 'tardanza', 'tardanzas')}`]) : '';
  const vecesFalta = f ? pick([`tuvo ${veces(f, 'falta', 'faltas')} sin justificar`, `acumuló ${veces(f, 'falta', 'faltas')} sin justificar`]) : '';
  const asistencia = [vecesTarde, vecesFalta].filter(Boolean).join(' y ');

  const piezas: string[] = [];
  if (g === 'AD' || g === 'A') {
    piezas.push(`${pick(apertura[g])}.`);
    if (asistencia) piezas.push(`${asistencia[0]!.toUpperCase()}${asistencia.slice(1)} este bimestre${t ? pick([': cuidemos la puntualidad', '; la puntualidad también cuenta', '']) : ''}.`);
  } else {
    // B y C nombran siempre la causa: es lo que el padre puede corregir desde casa.
    piezas.push(`${pick(apertura[g])}: ${asistencia || 'le cuesta respetar los acuerdos del aula'} en el bimestre.`);
  }

  // Observación académica: solo lo que dicen sus notas de este bimestre.
  const academicas: string[] = [];
  if (e.delta !== null && e.delta >= 1) academicas.push(pick(['Este bimestre mejoró su rendimiento general', 'Viene subiendo en sus notas; se nota el esfuerzo', 'Subió su promedio frente al bimestre anterior: buen trabajo']));
  if (e.delta !== null && e.delta <= -1) academicas.push(pick(['Este bimestre bajó su rendimiento general; conversemos en casa', `Viene bajando en sus notas y conviene acompañar${el}`, 'Bajó su promedio frente al bimestre anterior']));
  if (e.fuerte) academicas.push(pick([`Se le ve motivad${o} en ${e.fuerte}`, `Destaca en ${e.fuerte}`, `En ${e.fuerte} participa con seguridad`]));
  if (e.debil && e.debil !== e.fuerte) academicas.push(pick([`Conviene apoyar${el} en ${e.debil}`, `${e.debil} es el curso que más le cuesta`, `Le sugerimos repasar ${e.debil} en casa`]));
  if (academicas.length) piezas.push(`${pick(academicas)}.`);

  const cierres = g === 'C'
    ? ['Necesitamos conversar; pide una cita con tutoría en secretaría.']
    : g === 'B'
      ? ['Te pedimos reforzar ese hábito desde casa.', 'Contamos con tu apoyo en casa.', 'Hablemos si notas algo que debamos saber.']
      : asistencia
        ? ['', 'Gracias por el acompañamiento desde casa.'] // con tardanzas o faltas no cierro con una felicitación
        : ['', '', 'Sigamos así.', 'Gracias por el acompañamiento desde casa.', 'Felicitaciones.'];
  const cierre = pick(cierres);
  if (cierre) piezas.push(cierre);
  return piezas.join(' ');
}

type Nivel = 'alto' | 'bueno' | 'justo' | 'bajo';
/** Primeras palabras del comentario del docente según el promedio del bimestre (vigesimal: se aprueba con 11). */
export const FRASES_NIVEL: Record<Nivel, readonly string[]> = {
  alto: ['Excelente bimestre', 'Rinde muy por encima de lo esperado', 'Domina los temas del bimestre', 'Trabajo sobresaliente', 'Un bimestre muy destacado', 'Resuelve con soltura y precisión'],
  bueno: ['Buen bimestre', 'Va bien en el curso', 'Rendimiento sólido', 'Cumple y entiende los temas', 'Trabaja con constancia', 'Avanza con buen paso'],
  justo: ['Aprueba, pero con poco margen', 'Va justo', 'Entiende lo básico, pero se equivoca en los problemas largos', 'Le falta seguridad para aprobar con holgura', 'Aprueba raspando', 'Está al límite de la nota aprobatoria'],
  bajo: ['Le está costando el curso', 'Todavía no alcanza la nota aprobatoria', 'Necesita apoyo en el curso', 'Está por debajo de lo esperado', 'Su promedio está en rojo', 'Todavía no consolida los temas'],
};
export const nivelComentario = (p: number): Nivel => (p >= 17 ? 'alto' : p >= 14 ? 'bueno' : p >= 11 ? 'justo' : 'bajo');

/**
 * Comentario del docente: dos frases. La primera, el nivel del bimestre y su cambio; la segunda, lo que pasó (evaluación no rendida, tema más
 * flojo, afinidad con el curso o su mejor tema). Corrección 27-nov: más formas por pieza y la segunda frase casi siempre nombra un tema o el
 * curso, así los seis cursos de un mismo alumno no se leen iguales.
 */
function comentarioDocente(e: {
  r: () => number; curso: string; prom: number | null; previo: number | null; afinidad: number | null;
  peor?: string; mejor?: string; noRendidas: DLineItem[]; temaDe: (li: DLineItem) => string;
}): string {
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(e.r() * xs.length)];
  const puntos = (d: number) => `${Math.round(Math.abs(d))} ${Math.round(Math.abs(d)) === 1 ? 'punto' : 'puntos'}`;
  let primera: string;
  if (e.prom === null) primera = pick(['Sin notas este bimestre', 'Este bimestre no tiene notas registradas']);
  else {
    const nivel = nivelComentario(e.prom);
    const d = e.previo === null ? 0 : e.prom - e.previo;
    const frente = pick(['frente al bimestre anterior', 'respecto del bimestre pasado', 'en comparación con el bimestre anterior']);
    const cambio = d >= 1.5 ? `: subió ${puntos(d)} ${frente}` : d <= -1.5 ? `: bajó ${puntos(d)} ${frente}` : '';
    primera = `${pick(FRASES_NIVEL[nivel])}${cambio}`;
  }
  let segunda: string;
  const flojo = e.prom !== null && e.prom < 14;
  if (e.noRendidas.length === 1) {
    const li = e.noRendidas[0];
    const cual = `${li.kind === 'examen' ? 'el examen' : 'la práctica'} de ${e.temaDe(li)}`;
    segunda = flojo
      ? pick([`No rindió ${cual}; conviene ponerse al día con ese tema`, `No rindió ${cual}, y le hace falta repasarlo`])
      : pick([`No rindió ${cual}`, `No rindió ${cual}; que revise ese tema con un compañero`]);
  } else if (e.noRendidas.length > 1) {
    segunda = `No rindió ${e.noRendidas.length} evaluaciones del bimestre${flojo ? pick([', y eso le pesa en el promedio', '; necesita ponerse al día']) : ''}`;
  } else if (flojo && e.peor) {
    segunda = pick([`Debe reforzar ${e.peor}`, `Le recomiendo repasar ${e.peor} con los ejercicios de clase`, `Donde más se equivoca es en ${e.peor}`, `Le conviene practicar más ${e.peor}`, `${e.peor} es el tema que más le cuesta`]);
  } else if (e.afinidad !== null && e.afinidad >= 2) {
    segunda = pick([`${e.curso} es uno de sus cursos más fuertes`, `Aquí rinde mejor que en sus otros cursos${e.mejor ? `, sobre todo en ${e.mejor}` : ''}`, `Se nota su gusto por ${e.curso}`]);
  } else if (e.afinidad !== null && e.afinidad <= -2 && e.peor) {
    segunda = pick([`Le cuesta más que sus otros cursos; conviene practicar ${e.peor}`, `Rinde menos aquí que en sus otros cursos, sobre todo en ${e.peor}`]);
  } else if (e.mejor) {
    segunda = pick([`Destacó en ${e.mejor}`, `Su mejor tema fue ${e.mejor}`, `Se le vio con seguridad en ${e.mejor}`, `Resolvió muy bien los ejercicios de ${e.mejor}`, `${e.mejor} le salió especialmente bien`]);
  } else {
    segunda = pick(['Sigue así', 'Que mantenga el ritmo']);
  }
  return `${primera}. ${segunda}.`;
}

export function buildDataset(opts: { cuentas?: CuentasPrueba } = {}): Dataset {
  const rnd = prng(SEED);
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  // "Marco" figura también como nombre peruano común; no lo uso como extranjero para que el conteo sea limpio.
  const extM = nombres.extranjeros.masculinos.map((x) => x.nombre).filter((n) => n !== 'Marco');
  const extF = nombres.extranjeros.femeninos.map((x) => x.nombre);
  const nombreDe = (sex: Sex, extranjero: boolean) => (extranjero ? pick(sex === 'M' ? extM : extF) : pick(sex === 'M' ? nombres.masculinos : nombres.femeninos));
  const apellido = (excluir: string[] = []) => {
    let a = pick(nombres.apellidos);
    while (excluir.includes(a)) a = pick(nombres.apellidos);
    return a;
  };

  // ---- Familias y apoderados ----
  // D34: 40 alumnos y 34 apoderados; un apoderado por alumno, con 6 apoderados que tienen dos hijos (hermanos).
  const DOS_HIJOS = new Set([0, 5, 10, 15, 20, 25]); // 6 apoderados con dos hijos (padres y madres mezclados)
  const EXT_APODERADO = new Set([7, 14]); // ~5 % de personas con nombre extranjero (junto con dos alumnos)
  const EXT_ALUMNO = new Set([11, 31]);
  const guardians: DGuardian[] = [];
  const students: DStudent[] = [];
  const profiles: Dataset['profiles'] = {};
  const cuentas = new Map((opts.cuentas ?? []).map((c) => [c.guardianSlug, c.email]));

  let si = 0;
  for (let f = 0; f < 34; f++) {
    // D34: mitad padres y mitad madres de forma exacta, alternando por índice, porque la decisión de datos lo fija y así la proporción es exacta
    const rel: 'padre' | 'madre' = f % 2 === 0 ? 'padre' : 'madre';
    const fatherPat = apellido();
    const fatherMat = apellido([fatherPat]);
    const motherPat = apellido([fatherPat]);
    const motherMat = apellido([motherPat]);
    const slug = `apoderado-${pad(f + 1)}`;
    const sexG: Sex = rel === 'padre' ? 'M' : 'F';
    const g: DGuardian = {
      id: `gua-${pad(f + 1)}`,
      slug,
      givenName: nombreDe(sexG, EXT_APODERADO.has(f)),
      familyName1: rel === 'padre' ? fatherPat : motherPat,
      familyName2: rel === 'padre' ? fatherMat : motherMat,
      email: cuentas.get(slug)?.toLowerCase() ?? `${rel}${pad(f + 1)}@step.test`,
      relationship: rel,
    };
    guardians.push(g);

    const hijos = DOS_HIJOS.has(f) ? 2 : 1;
    const usados: string[] = [];
    for (let h = 0; h < hijos; h++, si++) {
      const sex: Sex = (si >> 1) % 2 === 0 ? 'M' : 'F';
      let nombre = nombreDe(sex, EXT_ALUMNO.has(si));
      while (usados.includes(nombre)) nombre = nombreDe(sex, EXT_ALUMNO.has(si));
      usados.push(nombre);
      const nac = addDays(day('2008-03-02'), Math.floor(rnd() * 1095)); // 15 a 17 años al 1-mar-2026
      const id = `alu-${pad(si + 1)}`;
      students.push({
        id,
        slug: `alumno-${pad(si + 1)}`,
        givenName: nombre,
        // El alumno lleva el paterno del padre (ausente si el apoderado es la madre) y el paterno de la madre como materno.
        familyName1: fatherPat,
        familyName2: motherPat,
        sex,
        birthDate: iso(nac),
        grade: gradoPorNacimiento(iso(nac)),
        section: si % 2 === 0 ? 'A' : 'B', // 20 y 20 exactos; los hermanos quedan en secciones distintas
        guardianId: g.id,
      });
      // Nivel base y tendencia: mejora, baja o estable según el índice, para que la evolución tenga sentido
      const trend = (['mejora', 'baja', 'estable'] as const)[si % 3];
      const base = trend === 'mejora' ? 8 + rnd() * 6 : trend === 'baja' ? 12 + rnd() * 6 : 8.5 + rnd() * 8.5;
      profiles[id] = { base: Math.round(base * 10) / 10, trend };
    }
  }

  // D36: la persona local (archivo no versionado) solo renombra a ese apoderado y a sus hijos y sube su nivel base. No consume el generador,
  // así que el resto del dataset queda idéntico y lo versionado sigue siendo 100 % simulado.
  for (const c of opts.cuentas ?? []) {
    if (!c.persona) continue;
    const g = guardians.find((x) => x.slug === c.guardianSlug);
    if (!g) continue;
    const pe = c.persona;
    if (pe.nombres) g.givenName = pe.nombres;
    if (pe.apellido1) g.familyName1 = pe.apellido1;
    if (pe.apellido2) g.familyName2 = pe.apellido2;
    students.filter((s) => s.guardianId === g.id).forEach((s, i) => {
      if (g.relationship === 'padre' && pe.apellido1) s.familyName1 = pe.apellido1;
      const h = pe.hijos?.[i];
      if (h) {
        s.givenName = h.nombres;
        s.sex = h.sexo;
        if (h.apellido1) s.familyName1 = h.apellido1;
        if (h.apellido2) s.familyName2 = h.apellido2;
        // Corrección 27-nov: la persona puede fijar el nacimiento y el grado reales; sin grado, lo deduzco del nacimiento.
        if (h.nacimiento) s.birthDate = h.nacimiento;
        s.grade = h.grado ?? gradoPorNacimiento(s.birthDate);
      }
      if (pe.subirPromedio) profiles[s.id].base = Math.round((profiles[s.id].base + pe.subirPromedio) * 10) / 10;
    });
  }

  // ---- Docentes, cursos y sílabos ----
  const teachers: DTeacher[] = [];
  const courses: DCourse[] = [];
  const topics: DTopic[] = [];
  Object.values(SILABOS).forEach((c, i) => {
    const sex: Sex = i % 2 === 0 ? 'M' : 'F';
    const a1 = apellido();
    teachers.push({ id: `doc-${i + 1}`, givenName: nombreDe(sex, false), familyName1: a1, familyName2: apellido([a1]) });
    courses.push({ id: c.id, name: c.name, teacherId: `doc-${i + 1}` });
    c.temas.forEach((t, k) =>
      topics.push({ id: `${c.id}-t${pad(k + 1)}`, courseId: c.id, position: k + 1, title: t, bimester: Math.floor((k * 4) / c.temas.length) + 1 }),
    );
  });

  const enrollments: DEnrollment[] = [];
  for (const s of students) for (const c of courses) enrollments.push({ id: `mat-${s.id}-${c.id}`, studentId: s.id, courseId: c.id, section: s.section });

  // ---- Calendario ----
  const habiles: string[] = [];
  for (let d = day('2026-03-02'); iso(d) <= '2026-11-27'; d = addDays(d, 1)) {
    const dow = d.getUTCDay();
    const f = iso(d);
    if (dow === 0 || dow === 6 || HOLIDAYS.includes(f) || (f >= RECESO.from && f <= RECESO.to)) continue;
    habiles.push(f);
  }

  // ---- Evaluaciones y notas ----
  const lineItems: DLineItem[] = [];
  for (const c of courses) {
    for (const b of BIMESTRES) {
      const temas = topics.filter((t) => t.courseId === c.id && t.bimester === b.n);
      const dias = habiles.filter((f) => f >= b.from && f <= b.to);
      const n = 5 + (rnd() < 0.4 ? 1 : 0); // 5 o 6 evaluaciones; nunca menos de 5
      const tipos: Array<'practica' | 'examen'> = n === 5 ? ['practica', 'practica', 'practica', 'practica', 'examen'] : ['practica', 'practica', 'examen', 'practica', 'practica', 'examen'];
      let np = 0;
      tipos.forEach((kind, k) => {
        const tema = temas[k % temas.length];
        if (kind === 'practica') np++;
        lineItems.push({
          id: `ev-${c.id.slice(4)}-b${b.n}-${pad(k + 1)}`,
          courseId: c.id,
          topicId: tema.id,
          bimester: b.n,
          kind,
          title: kind === 'practica' ? `Práctica ${np}: ${tema.title}` : `Examen: ${tema.title}`,
          date: dias[Math.floor(((k + 1) * dias.length) / (n + 1))],
        });
      });
    }
  }
  const results: DResult[] = [];
  for (const s of students) {
    const p = profiles[s.id];
    const slope = p.trend === 'mejora' ? 1.2 + rnd() * 0.6 : p.trend === 'baja' ? -(1.2 + rnd() * 0.6) : (rnd() - 0.5) * 0.2;
    const afinidad = new Map(courses.map((c) => [c.id, (rnd() - 0.5) * 4]));
    const afinTema = new Map(topics.map((t) => [t.id, (rnd() - 0.5) * 3]));
    for (const li of lineItems) {
      const raw = p.base + slope * (li.bimester - 1) + afinidad.get(li.courseId)! + afinTema.get(li.topicId)! + (rnd() - 0.5) * 3;
      results.push({ id: `res-${li.id}-${s.id}`, lineItemId: li.id, studentId: s.id, score: clamp(Math.round(raw), 0, 20) });
    }
  }

  // ---- Asistencia y justificaciones aprobadas ----
  const attendance: DAttendance[] = [];
  const justifications: DJustification[] = [];
  for (const f of habiles) {
    for (const s of students) {
      const r = rnd();
      let status: DAttendance['status'] = r < 0.93 ? 'presente' : r < 0.97 ? 'tardanza' : 'falta';
      if (status === 'falta' && rnd() < 0.4) {
        // Una parte de las faltas ya tiene su justificación aprobada por secretaría
        status = 'falta_justificada';
        const sig = iso(addDays(day(f), 1));
        justifications.push({
          id: `jus-${pad(justifications.length + 1, 4)}`,
          studentId: s.id,
          date: f,
          reason: pick(MOTIVOS),
          status: 'aprobada',
          requestedBy: 'apoderado',
          createdAt: `${sig}T14:00:00.000Z`,
          decidedAt: `${sig}T16:00:00.000Z`,
          decisionComment: 'Documento de sustento revisado',
        });
      }
      attendance.push({ id: `asi-${s.id}-${f}`, studentId: s.id, date: f, status });
    }
  }

  // D31 y D34: quiero justificaciones en los tres estados porque el portal y la bandeja de secretaría tienen que mostrar casos reales.
  // Uso un generador propio (semilla distinta) para no mover ni un número de lo que ya se sembraba: asistencia y notas quedan idénticas.
  // Pendiente y rechazada dejan la falta sin justificar; solo la aprobada la convierte en falta_justificada.
  const rnd2 = prng(SEED ^ 0x31d34);
  const yaTiene = new Set(justifications.map((j) => `${j.studentId}|${j.date}`));
  const sinJustificar = attendance.filter((a) => a.status === 'falta' && !yaTiene.has(`${a.studentId}|${a.date}`));
  const nueva = (a: DAttendance, status: 'pendiente' | 'rechazada'): void => {
    const sig = iso(addDays(day(a.date), 1));
    const rechazada = status === 'rechazada';
    justifications.push({
      id: `jus-${pad(justifications.length + 1, 4)}`,
      studentId: a.studentId,
      date: a.date,
      reason: pick2(MOTIVOS),
      status,
      requestedBy: 'apoderado',
      createdAt: `${sig}T14:00:00.000Z`,
      decidedAt: rechazada ? `${sig}T16:00:00.000Z` : null,
      decisionComment: rechazada ? pick2(RECHAZOS) : null,
    });
    yaTiene.add(`${a.studentId}|${a.date}`);
  };
  const pick2 = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd2() * xs.length)];
  // Casos garantizados para la demo: apoderado-01 (dos hijos) y apoderado-02. Por cada hijo, su primera falta sin justificar
  // queda rechazada y la última pendiente (hace falta más de una falta para tener ambos estados).
  const demo = new Set(guardians.filter((g) => g.slug === 'apoderado-01' || g.slug === 'apoderado-02').map((g) => g.id));
  const forzadas = new Set<string>();
  for (const s of students.filter((x) => demo.has(x.guardianId))) {
    const fs = sinJustificar.filter((a) => a.studentId === s.id);
    if (fs.length < 2) continue;
    nueva(fs[0], 'rechazada');
    nueva(fs[fs.length - 1], 'pendiente');
    forzadas.add(fs[0].id).add(fs[fs.length - 1].id);
  }
  // El resto: de las faltas aún sin justificar, cerca de 12 % queda pendiente y 10 % rechazada; el resto no se pidió.
  for (const a of sinJustificar) {
    if (forzadas.has(a.id)) continue;
    const r = rnd2();
    if (r < 0.12) nueva(a, 'pendiente');
    else if (r < 0.22) nueva(a, 'rechazada');
  }

  // D31 y D34 (corrección 27-nov): la libreta solo pinta una «X» roja si faltó a un examen sin justificar, y con la regla de arriba ningún hijo
  // de apoderado-01 la tenía a la vista (la falta de examen del 18-nov nace pendiente; el otro hijo no faltó a ningún examen). Garantizo una por
  // hijo: si no tiene ya una falta sin justificar (o rechazada) en un día de examen del 4.º bimestre, su último día de examen en que asistió pasa
  // a falta sin solicitud. Va después de todo sorteo y no usa generador: el resto del dataset queda idéntico. Descarté convertir la pendiente
  // del 18-nov en rechazada porque así ese hijo perdía su ficha «en revisión», que también quiero mostrar.
  const diasExamen = [...new Set(lineItems.filter((l) => l.kind === 'examen').map((l) => l.date))].sort().reverse();
  const estadoJust = new Map(justifications.map((j) => [`${j.studentId}|${j.date}`, j.status]));
  const g01 = guardians.find((g) => g.slug === 'apoderado-01')!;
  for (const s of students.filter((x) => x.guardianId === g01.id)) {
    const propia = attendance.filter((a) => a.studentId === s.id);
    const yaTieneX = propia.some((a) => a.status === 'falta' && a.date >= BIMESTRES[3].from && diasExamen.includes(a.date)
      && [undefined, 'rechazada'].includes(estadoJust.get(`${s.id}|${a.date}`)));
    if (yaTieneX) continue;
    const dia = diasExamen.map((f) => propia.find((a) => a.date === f)).find((a) => a && (a.status === 'presente' || a.status === 'tardanza'));
    if (dia) dia.status = 'falta';
  }

  // ---- Spec 015: evaluaciones no rendidas ----
  // D34: quien faltó (justificado o no) el día de una evaluación no la rindió, y esa evaluación queda sin nota. Es un filtro sobre lo ya
  // generado, sin sorteo nuevo: la asistencia, las justificaciones y el resto de las notas quedan idénticas a la semilla anterior.
  const ausencias = new Set(attendance.filter((a) => a.status === 'falta' || a.status === 'falta_justificada').map((a) => `${a.studentId}|${a.date}`));
  const fechaDe = new Map(lineItems.map((l) => [l.id, l.date]));
  const rendidas = results.filter((r) => !ausencias.has(`${r.studentId}|${fechaDe.get(r.lineItemId)}`));

  // ---- Spec 015: conducta por bimestre y comentario del docente por curso y bimestre ----
  // Como rnd2, un generador propio con semilla distinta (aquí uno por fila, derivado de su clave) para no mover nada de lo anterior.
  // Así la persona local, que sube las notas de sus hijos, solo cambia los comentarios de esos hijos.
  const rnd3 = (clave: string) => prng((SEED ^ 0xc0d0c7) ^ fnv(clave));
  // El tutor de cada sección: el docente de Aritmética en la A y el de Razonamiento Verbal en la B.
  const tutorDe = (s: DStudent) => (s.section === 'A' ? courses[0].teacherId : courses[courses.length - 1].teacherId);
  const temaPorId = new Map(topics.map((t) => [t.id, t.title]));
  const notaDe = new Map(rendidas.map((r) => [`${r.studentId}|${r.lineItemId}`, r.score]));
  const media = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);
  const notasDe = (sid: string, lis: DLineItem[]) => lis.map((l) => notaDe.get(`${sid}|${l.id}`)).filter((x): x is number => x !== undefined);
  const promGeneral = (sid: string, b: number) => media(notasDe(sid, lineItems.filter((l) => l.bimester === b)));
  const promPorCurso = (sid: string, b: number) => courses
    .map((c) => ({ c, p: media(notasDe(sid, lineItems.filter((l) => l.courseId === c.id && l.bimester === b))) }))
    .filter((x): x is { c: DCourse; p: number } => x.p !== null);
  // Corrección 27-nov: los textos (tutor y docentes) salen de rnd4, otro generador por fila con semilla distinta de rnd3. rnd3 sigue decidiendo
  // solo AD o A (su primer número), así las calificaciones no se mueven al cambiar las plantillas.
  const rnd4 = (clave: string) => prng((SEED ^ 0x7e7710) ^ fnv(clave));

  const conduct: DConduct[] = [];
  for (const s of students) {
    for (const b of BIMESTRES) {
      const regs = attendance.filter((a) => a.studentId === s.id && a.date >= b.from && a.date <= b.to);
      const t = regs.filter((a) => a.status === 'tardanza').length;
      const f = regs.filter((a) => a.status === 'falta').length;
      const r = rnd3(`conducta|${s.id}|${b.n}`);
      const grade = notaConducta(penalidadConducta(t, f), r());
      const actual = promGeneral(s.id, b.n);
      const previo = b.n > 1 ? promGeneral(s.id, b.n - 1) : null;
      // Más fuerte y más débil del bimestre; a igual promedio, el primero del plan de estudios. Solo los nombro si se distinguen (1 punto o más).
      const ps = promPorCurso(s.id, b.n);
      const fuerte = ps.reduce((m, x) => (x.p > m.p ? x : m), ps[0]!);
      const debil = ps.reduce((m, x) => (x.p < m.p ? x : m), ps[0]!);
      const distintos = ps.length > 1 && fuerte.p - debil.p >= 1;
      const comment = comentarioConducta({
        g: grade, t, f, sex: s.sex, r: rnd4(`conducta|${s.id}|${b.n}`),
        delta: actual !== null && previo !== null ? actual - previo : null,
        fuerte: distintos ? fuerte.c.name : undefined, debil: distintos ? debil.c.name : undefined,
      });
      conduct.push({ id: `con-${s.id}-b${b.n}`, studentId: s.id, bimester: b.n, grade, comment, tutorId: tutorDe(s), date: b.to });
    }
  }

  const teacherComments: DTeacherComment[] = [];
  for (const s of students) {
    for (const b of BIMESTRES) {
      const promCurso = new Map(courses.map((c) => {
        const lis = lineItems.filter((l) => l.courseId === c.id && l.bimester === b.n);
        return [c.id, media(lis.map((l) => notaDe.get(`${s.id}|${l.id}`)).filter((x): x is number => x !== undefined))];
      }));
      for (const c of courses) {
        const lis = lineItems.filter((l) => l.courseId === c.id && l.bimester === b.n);
        const conNota = lis.filter((l) => notaDe.has(`${s.id}|${l.id}`));
        const prom = promCurso.get(c.id)!;
        const previas = b.n > 1 ? lineItems.filter((l) => l.courseId === c.id && l.bimester === b.n - 1).map((l) => notaDe.get(`${s.id}|${l.id}`)).filter((x): x is number => x !== undefined) : [];
        const otros = courses.filter((x) => x.id !== c.id).map((x) => promCurso.get(x.id)).filter((x): x is number => x !== null);
        // El tema más flojo y el más fuerte salen de las notas del bimestre; a igual nota, el que se evaluó primero.
        const ordenadas = [...conNota].sort((x, y) => notaDe.get(`${s.id}|${x.id}`)! - notaDe.get(`${s.id}|${y.id}`)! || x.date.localeCompare(y.date));
        const body = comentarioDocente({
          r: rnd4(`comentario|${s.id}|${c.id}|${b.n}`), curso: c.name,
          prom, previo: media(previas), afinidad: prom === null || !otros.length ? null : prom - media(otros)!,
          peor: ordenadas[0] && temaPorId.get(ordenadas[0].topicId), mejor: ordenadas.at(-1) && temaPorId.get(ordenadas.at(-1)!.topicId),
          noRendidas: lis.filter((l) => !notaDe.has(`${s.id}|${l.id}`)), temaDe: (li) => temaPorId.get(li.topicId)!,
        });
        teacherComments.push({ id: `com-${s.id}-${c.id.slice(4)}-b${b.n}`, studentId: s.id, courseId: c.id, bimester: b.n, teacherId: c.teacherId, date: lis.map((l) => l.date).sort().at(-1)!, body });
      }
    }
  }

  return { guardians, students, teachers, courses, topics, enrollments, lineItems, results: rendidas, attendance, justifications, holidays: HOLIDAYS, profiles, conduct, teacherComments };
}
