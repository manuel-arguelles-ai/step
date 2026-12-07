// 015 · Libreta de un vistazo: conector de las rutas nuevas y cálculo determinista de la libreta por hijo.
import { describe, expect, it, vi } from 'vitest';
import { ErrorLms, crearClienteLms, type EvaluacionLms } from '@/modules/lms';
import { armarLibreta, fraseAtender, fraseSimple, type EntradaLibreta } from '@/modules/portal';
import { cabeceraHijo, etiquetaCurso, motivoAtencion, textoDesglose, textoTendencia } from '@/components/libreta-textos';
import { resumirNotas } from '@/modules/agent';

const BASE = 'http://lms.prueba';
const CLAVE = 'clave-de-prueba-no-real-123';
const ok = (cuerpo: unknown) => vi.fn(async (_u: string | URL | Request, _i?: RequestInit) => new Response(JSON.stringify(cuerpo), { status: 200 }));
const DOC = { id: 'doc-1', givenName: 'Rosa', familyName1: 'Paredes', familyName2: 'Lima' };

describe('R6 conector: evaluaciones, conducta y comentarios', () => {
  it('llama a las rutas nuevas con el apoderado de la sesión y valida la salida', async () => {
    const f = ok({ studentId: 'alu-01', assessments: [], sectionAverages: [] });
    const lms = crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: f });
    await lms.evaluaciones('alu-01', 'gua-01');
    expect(String(f.mock.calls[0]![0])).toBe(`${BASE}/v1/students/alu-01/assessments`);
    expect(new Headers(f.mock.calls[0]![1]?.headers).get('x-guardian-id')).toBe('gua-01');

    const g = ok({ studentId: 'alu-01', conduct: [{ bimester: 4, grade: 'A', comment: 'Bien.', tutor: DOC, date: '2026-11-27' }] });
    expect((await crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: g }).conducta('alu-01', 'gua-01')).conduct[0]!.grade).toBe('A');
    expect(String(g.mock.calls[0]![0])).toBe(`${BASE}/v1/students/alu-01/conduct`);

    const h = ok({ studentId: 'alu-01', comments: [] });
    await crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: h }).comentariosDocentes('alu-01', 'gua-01', { bimestre: 4 });
    expect(String(h.mock.calls[0]![0])).toBe(`${BASE}/v1/students/alu-01/teacher-comments?bimester=4`);
  });
  it('una conducta fuera de la escala MINEDU es error de contrato', async () => {
    const f = ok({ studentId: 'alu-01', conduct: [{ bimester: 4, grade: 'Z', comment: 'x', tutor: DOC, date: '2026-11-27' }] });
    await expect(crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: f }).conducta('alu-01', 'gua-01')).rejects.toMatchObject({ tipo: 'contrato' });
    expect(new ErrorLms('contrato', 'x')).toBeInstanceOf(Error);
  });
});

// ---- Fixture: dos cursos, Álgebra floja con un examen faltado sin justificar ----
let n = 0;
const ev = (courseId: string, courseName: string, date: string, kind: 'practica' | 'examen', score: number | null, bimester = 4): EvaluacionLms => ({
  lineItemId: `li-${++n}`, courseId, courseName, bimester, topicId: `t-${n}`, topic: `Tema ${n}`, kind,
  title: kind === 'examen' ? `Examen: Tema ${n}` : `Práctica ${n}: Tema ${n}`, date, score,
});
function entrada(extra: Partial<EntradaLibreta> = {}): EntradaLibreta {
  n = 0;
  return {
    hoy: '2026-11-27',
    evaluaciones: [
      ev('cur-arit', 'Aritmética', '2026-09-10', 'practica', 12, 3),
      ev('cur-arit', 'Aritmética', '2026-10-01', 'practica', 18),
      ev('cur-arit', 'Aritmética', '2026-10-08', 'practica', 17),
      ev('cur-arit', 'Aritmética', '2026-10-20', 'practica', 14),
      ev('cur-arit', 'Aritmética', '2026-11-03', 'practica', null), // falta justificada
      ev('cur-arit', 'Aritmética', '2026-11-17', 'examen', 19),
      ev('cur-arit', 'Aritmética', '2026-12-04', 'examen', null), // futura: no entra
      ev('cur-alge', 'Álgebra', '2026-09-10', 'practica', 13, 3),
      ev('cur-alge', 'Álgebra', '2026-10-01', 'practica', 9),
      ev('cur-alge', 'Álgebra', '2026-10-06', 'practica', null), // falta en revisión
      ev('cur-alge', 'Álgebra', '2026-10-20', 'practica', null), // práctica sin justificar
      ev('cur-alge', 'Álgebra', '2026-11-03', 'practica', 10),
      ev('cur-alge', 'Álgebra', '2026-11-17', 'examen', null), // examen sin justificar
    ],
    // El LMS los manda en el orden del plan de estudios.
    promediosSeccion: [{ courseId: 'cur-arit', average: 14.2 }, { courseId: 'cur-alge', average: 12.9 }],
    asistencia: [
      { date: '2026-10-01', status: 'presente' }, { date: '2026-10-06', status: 'falta' }, { date: '2026-10-20', status: 'falta' },
      { date: '2026-11-02', status: 'tardanza' }, { date: '2026-11-03', status: 'falta_justificada' }, { date: '2026-11-10', status: 'presente' },
      { date: '2026-11-17', status: 'falta' }, { date: '2026-11-20', status: 'presente' },
    ],
    justificaciones: [{ date: '2026-11-17', status: 'rechazada' }], // rechazada: se puede volver a pedir, cuenta como sin justificar
    solicitudes: [{ fecha: '2026-10-06', estado: 'pendiente' }],
    conducta: [
      { bimester: 3, grade: 'AD', comment: 'Muy bien.', tutor: DOC, date: '2026-09-25' },
      { bimester: 4, grade: 'A', comment: 'Cumple las normas.', tutor: DOC, date: '2026-11-27' },
    ],
    comentarios: [
      { courseId: 'cur-alge', courseName: 'Álgebra', bimester: 3, teacher: DOC, date: '2026-09-10', body: 'Antes.' },
      { courseId: 'cur-alge', courseName: 'Álgebra', bimester: 4, teacher: DOC, date: '2026-11-17', body: 'Le está costando el curso. No rindió el examen de Tema 13.' },
    ],
    ...extra,
  };
}

describe('R7-R8 libreta: fichas, orden y resumen', () => {
  const l = armarLibreta(entrada());
  const alge = l.cursos.find((c) => c.curso === 'Álgebra')!;
  const arit = l.cursos.find((c) => c.curso === 'Aritmética')!;

  it('últimas 5 evaluaciones con fecha hasta hoy, de la más antigua a la más reciente', () => {
    expect(arit.fichas.map((f) => f.fecha)).toEqual(['2026-10-01', '2026-10-08', '2026-10-20', '2026-11-03', '2026-11-17']);
    expect(alge.fichas).toHaveLength(5);
  });
  it('regla de fichas: nota por rangos con 11 como frontera; gris, en revisión, borde de alerta y X', () => {
    expect(arit.fichas.map((f) => [f.estado, f.nivel])).toEqual([
      ['nota', 'verde_fuerte'], ['nota', 'verde_fuerte'], ['nota', 'verde'], ['justificada', null], ['nota', 'verde_fuerte'],
    ]);
    expect(alge.fichas.map((f) => f.estado)).toEqual(['nota', 'en_revision', 'practica_sin_justificar', 'nota', 'examen_sin_justificar']);
    expect(alge.fichas[0]!.nivel).toBe('rojo');
    const nivel = (score: number) => armarLibreta(entrada({ evaluaciones: [ev('cur-x', 'X', '2026-11-01', 'practica', score)] })).cursos[0]!.fichas[0]!.nivel;
    expect([0, 10, 11, 13, 14, 16, 17, 20].map(nivel)).toEqual(['rojo', 'rojo', 'ambar', 'ambar', 'verde', 'verde', 'verde_fuerte', 'verde_fuerte']);
  });
  it('solo la falta sin justificar se puede justificar desde la ficha', () => {
    expect(alge.fichas.filter((f) => f.justificable).map((f) => f.fecha)).toEqual(['2026-10-20', '2026-11-17']);
    expect(arit.fichas.some((f) => f.justificable)).toBe(false);
  });
  it('cada ficha trae su texto completo para lector de pantalla', () => {
    // Corrección 27-nov: la última ficha dice además que es la más reciente (el orden no puede depender de la posición en pantalla).
    expect(alge.fichas[4]!.etiqueta).toMatch(/^Examen: Tema 13, martes, 17 de noviembre: no la rindió, falta sin justificar\. Es la más reciente\.$/);
    expect(arit.fichas[0]!.etiqueta).toMatch(/: 18 de 20$/);
    expect(alge.fichas[1]!.etiqueta).toMatch(/justificación en revisión/);
  });
  it('sin nota y sin falta registrada queda gris como «sin nota registrada»', () => {
    const x = armarLibreta(entrada({ evaluaciones: [ev('cur-x', 'X', '2026-11-20', 'examen', null)] })).cursos[0]!.fichas[0]!;
    expect(x.estado).toBe('sin_nota');
    expect(x.justificable).toBe(false);
  });
  it('promedio y tendencia con la misma función que el agente; promedio por bimestre y de la sección', () => {
    const notas = entrada().evaluaciones.filter((e) => e.score !== null && e.date <= '2026-11-27').map((e) => ({ ...e, score: e.score! }));
    const ref = resumirNotas(notas).cursos.find((c) => c.curso === 'Álgebra')!;
    expect(alge.promedio).toBe(ref.promedio);
    expect(alge.tendencia).toBe(ref.tendencia);
    expect(alge.porBimestre).toEqual(ref.porBimestre);
    expect(alge.promedioSeccion).toBe(12.9);
  });
  it('cursos que piden atención primero', () => {
    expect(l.cursos.map((c) => c.curso)).toEqual(['Álgebra', 'Aritmética']);
    expect(alge.atencion).toBe('urgente');
    expect(arit.atencion).toBe('bien');
  });
  it('último comentario del docente con su nombre y fecha', () => {
    expect(alge.comentario).toEqual({ docente: 'Rosa Paredes', fecha: '2026-11-17', bimestre: 4, texto: 'Le está costando el curso. No rindió el examen de Tema 13.' });
    expect(arit.comentario).toBeNull();
  });
  it('conducta del último bimestre en palabras; sin datos de conducta, null', () => {
    expect(l.conducta).toMatchObject({ nota: 'A', palabra: 'Buena', bimestre: 4, comentario: 'Cumple las normas.', tutor: 'Rosa Paredes' });
    expect(armarLibreta(entrada({ conducta: null })).conducta).toBeNull();
    expect(armarLibreta(entrada({ conducta: [{ bimester: 1, grade: 'C', comment: 'x', tutor: DOC, date: '2026-05-08' }] })).conducta!.palabra).toBe('Necesita mejorar');
  });
  it('asistencia rotulada: del año y del mes', () => {
    expect(l.asistencia.anio).toMatchObject({ total: 8, faltas: 4, porcentaje: 50 });
    expect(l.asistencia.mes).toMatchObject({ etiqueta: 'noviembre', total: 5, faltas: 2 });
  });
  it('faltas con la misma definición que el agente y frase de «Atender ahora»', () => {
    expect(l.faltas).toEqual({ sinJustificar: ['2026-10-20', '2026-11-17'], enRevision: ['2026-10-06'] });
    expect(l.atender).toEqual({ cursosPorMejorar: ['Álgebra'], faltasPorJustificar: 2 });
    expect(fraseAtender('Diego', l.atender)).toBe('Diego: 1 curso por mejorar · 2 faltas por justificar');
    expect(fraseAtender('Ana', { cursosPorMejorar: [], faltasPorJustificar: 1 })).toBe('Ana: 1 falta por justificar');
    expect(fraseAtender('Ana', { cursosPorMejorar: [], faltasPorJustificar: 0 })).toBe('Ana: nada urgente');
  });
  it('determinista: misma entrada, misma libreta', () => {
    expect(JSON.stringify(armarLibreta(entrada()))).toBe(JSON.stringify(armarLibreta(entrada())));
  });
});

// ---- Correcciones del 27-nov (pedidos 6 y 7 de Manu, y grado del alumno) ----
describe('R9 orden temporal, textos accesibles, comentarios del último bimestre y cabecera', () => {
  const l = armarLibreta(entrada());
  const alge = l.cursos.find((c) => c.curso === 'Álgebra')!;
  it('solo la última ficha de cada curso está marcada como la más reciente', () => {
    for (const c of l.cursos) expect(c.fichas.map((f) => f.reciente)).toEqual([false, false, false, false, true]);
    expect(alge.fichas[0]!.etiqueta).not.toMatch(/reciente/);
  });
  it('la etiqueta del curso es una frase con espacios y comas (nada de «año13,6» ni «↑ , tendencia:sube»)', () => {
    const e = etiquetaCurso(alge, false);
    expect(e).toMatch(/^Álgebra, curso para atender\. Promedio del año: \d+(,\d)?\. Tendencia: (sube|baja|se mantiene)\. Ver detalle$/);
    expect(etiquetaCurso(alge, true)).toMatch(/Ocultar detalle$/);
    expect(e).not.toMatch(/[↑↓→]|\p{L}\d|\d\p{L}|:\S|\p{L},\p{L}/u);
    const arit = l.cursos.find((c) => c.curso === 'Aritmética')!;
    expect(etiquetaCurso(arit, false)).not.toMatch(/atender/);
    expect(etiquetaCurso({ ...arit, promedio: null, tendencia: 'sin_datos' }, false)).toBe('Aritmética. Sin notas todavía. Ver detalle');
  });
  it('el comentario del tutor trae los comentarios por curso del último bimestre (lo que muestra «ver más»)', () => {
    expect(l.conducta!.comentariosCursos).toEqual([{ curso: 'Álgebra', docente: 'Rosa Paredes', fecha: '2026-11-17', texto: 'Le está costando el curso. No rindió el examen de Tema 13.' }]);
  });
  it('cabecera de la tarjeta: grado y sección; sin grado (LMS anterior), solo la sección', () => {
    expect(cabeceraHijo({ grado: '3.º de secundaria', seccion: 'A' })).toBe('3.º de secundaria · Sección A');
    expect(cabeceraHijo({ seccion: 'B' })).toBe('Sección B');
  });
});

describe('R10 conector: el grado del alumno', () => {
  const alumno = { id: 'alu-01', slug: 'alumno-01', givenName: 'Ana', familyName1: 'Paz', familyName2: 'Rey', sex: 'F', birthDate: '2010-05-01', section: 'A', guardianId: 'gua-01' };
  it('lo trae del LMS y lo valida; un LMS anterior sin grado sigue sirviendo', async () => {
    const f = ok({ students: [{ ...alumno, grade: '4.º de secundaria' }] });
    expect((await crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: f }).hijosDeApoderado('gua-01'))[0]!.grade).toBe('4.º de secundaria');
    const g = ok({ students: [alumno] });
    expect((await crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: g }).hijosDeApoderado('gua-01'))[0]!.grade).toBeUndefined();
    const h = ok({ students: [{ ...alumno, grade: '' }] });
    await expect(crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: h }).hijosDeApoderado('gua-01')).rejects.toMatchObject({ tipo: 'contrato' });
  });
});

describe('R13 ronda 2 de jueces padres: una sola cuenta de faltas, frase simple y tendencia explicada', () => {
  const l = armarLibreta(entrada());
  const alge = l.cursos.find((c) => c.curso === 'Álgebra')!;
  const arit = l.cursos.find((c) => c.curso === 'Aritmética')!;

  it('el desglose de faltas del año suma el total y usa la misma cifra que «Atender ahora»', () => {
    const d = l.asistencia.anio.desglose;
    expect(d).toEqual({ sinJustificar: 2, enRevision: 1, justificadas: 1 });
    expect(d.sinJustificar + d.enRevision + d.justificadas).toBe(l.asistencia.anio.faltas);
    expect(d.sinJustificar).toBe(l.atender.faltasPorJustificar);
    expect(textoDesglose(l.asistencia.anio.faltas, d)).toBe('4 faltas en el año: 2 sin justificar · 1 en revisión · 1 justificada');
    expect(textoDesglose(1, { sinJustificar: 0, enRevision: 0, justificadas: 1 })).toBe('1 falta en el año: justificada');
    expect(textoDesglose(0, { sinJustificar: 0, enRevision: 0, justificadas: 0 })).toBe('Sin faltas en el año');
  });
  it('cada falta sin justificar trae las evaluaciones que perdió ese día, la más reciente primero (lista «Justificar faltas»)', () => {
    expect(l.faltasDetalle).toEqual([
      { fecha: '2026-11-17', evaluaciones: [{ curso: 'Álgebra', titulo: 'Examen: Tema 13', tipo: 'examen' }] },
      { fecha: '2026-10-20', evaluaciones: [{ curso: 'Álgebra', titulo: 'Práctica 11: Tema 11', tipo: 'practica' }] },
    ]);
  });
  it('promedio general del hijo con la misma función que el agente', () => {
    expect(l.promedioGeneral).toBe(14);
  });
  it('la tendencia lleva sus extremos y se explica en palabras', () => {
    expect(alge.tendenciaDetalle).toEqual({ desde: { bimestre: 3, promedio: 13 }, hasta: { bimestre: 4, promedio: 9.5 } });
    expect(textoTendencia(alge)).toBe('Bajó del 3.º bimestre (13) al 4.º (9,5)');
    expect(textoTendencia(arit)).toBe('Subió del 3.º bimestre (12) al 4.º (17)');
    expect(textoTendencia({ tendencia: 'sin_datos', tendenciaDetalle: null })).toBeNull();
    expect(textoTendencia({ tendencia: 'estable', tendenciaDetalle: { desde: { bimestre: 1, promedio: 14 }, hasta: { bimestre: 4, promedio: 14.4 } } }))
      .toBe('Se mantiene del 1.º bimestre (14) al 4.º (14,4)');
  });
  it('la etiqueta de atención dice por qué: promedio bajo antes que examen faltado', () => {
    expect(alge.motivo).toBe('promedio_bajo');
    expect(arit.motivo).toBeNull();
    const conX = armarLibreta(entrada({ evaluaciones: [ev('cur-alge', 'Álgebra', '2026-11-03', 'practica', 18), ev('cur-alge', 'Álgebra', '2026-11-17', 'examen', null)] }));
    expect(conX.cursos[0]!.motivo).toBe('falto_examen');
    expect(motivoAtencion('promedio_bajo')).toBe('Promedio bajo');
    expect(motivoAtencion('falto_examen')).toBe('Faltó al examen');
  });
  it('frase simple por hijo, sin siglas ni símbolos', () => {
    expect(fraseSimple('Diego', l)).toBe('Diego aprueba 1 de 2 cursos. Necesita mejorar en Álgebra. Faltó sin justificar al examen de Álgebra. Tiene 2 faltas por justificar en el año.');
    const bien = armarLibreta(entrada({ evaluaciones: [ev('cur-arit', 'Aritmética', '2026-11-03', 'practica', 18)], asistencia: [], justificaciones: [], solicitudes: [] }));
    expect(fraseSimple('Ana', bien)).toBe('Ana aprueba su curso y no tiene faltas por justificar.');
  });
});
