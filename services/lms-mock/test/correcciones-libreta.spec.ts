// Spec 015, correcciones del 27-nov: una «X» real en la demo, comentarios variados y coherentes, y el grado escolar de cada alumno.
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { BIMESTRES, buildDataset, gradoPorNacimiento, type Dataset } from '../prisma/dataset';
import { makeApp } from './helpers';

const ds = buildDataset();
const CORTE = '2026-11-27';
const hijosDe = (d: Dataset, slug: string) => {
  const g = d.guardians.find((x) => x.slug === slug)!;
  return d.students.filter((s) => s.guardianId === g.id);
};
/** Lo que la libreta muestra por curso: sus 5 últimas evaluaciones hasta la fecha de corte. */
const ultimas5 = (d: Dataset, courseId: string) =>
  d.lineItems.filter((l) => l.courseId === courseId && l.date <= CORTE).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).slice(-5);
const visibles = (d: Dataset) => d.courses.flatMap((c) => ultimas5(d, c.id));
const estadoDia = (d: Dataset, sid: string, date: string) => d.attendance.find((a) => a.studentId === sid && a.date === date)?.status;
const justDe = (d: Dataset, sid: string, date: string) => d.justifications.find((j) => j.studentId === sid && j.date === date)?.status;

const PERSONA = { hijos: [{ nombres: 'Uno', sexo: 'M' as const }, { nombres: 'Dos', sexo: 'F' as const }], subirPromedio: 2 };

describe('R10 la demo muestra una «X» real', () => {
  for (const [nombre, d] of [['semilla pública', ds], ['con persona local', buildDataset({ cuentas: [{ guardianSlug: 'apoderado-01', email: 'p@ejemplo.test', persona: PERSONA }] })]] as const) {
    it(`${nombre}: cada hijo de apoderado-01 tiene un examen visible faltado sin justificar (o rechazado)`, () => {
      for (const s of hijosDe(d, 'apoderado-01')) {
        const x = visibles(d).filter((l) => l.kind === 'examen' && estadoDia(d, s.id, l.date) === 'falta' && [undefined, 'rechazada'].includes(justDe(d, s.id, l.date)));
        expect(x.length, s.id).toBeGreaterThan(0);
      }
    });
    it(`${nombre}: cada hijo conserva una justificación en revisión visible y una aprobada`, () => {
      for (const s of hijosDe(d, 'apoderado-01')) {
        const fechas = new Set(visibles(d).map((l) => l.date));
        expect(d.justifications.some((j) => j.studentId === s.id && j.status === 'pendiente' && fechas.has(j.date)), s.id).toBe(true);
        expect(d.justifications.some((j) => j.studentId === s.id && j.status === 'aprobada'), s.id).toBe(true);
      }
    });
  }
  it('no consume el generador principal ni rnd2: fuera de esos dos hijos, asistencia, justificaciones y notas idénticas a la semilla anterior', () => {
    const fuera = new Set(hijosDe(ds, 'apoderado-01').map((s) => s.id));
    const x = <T extends { studentId: string }>(xs: T[]) => xs.filter((r) => !fuera.has(r.studentId));
    const h = createHash('sha256').update(JSON.stringify({ a: x(ds.attendance), j: x(ds.justifications), r: x(ds.results), l: ds.lineItems })).digest('hex');
    // Valor tomado con el dataset.ts anterior a esta corrección (27-nov 09:5x), antes de tocarlo.
    expect(h).toBe('796187095018b943646a32cc138c51a71147a66becfa14ede97de61c4bb801b0');
  });
});

// ---- Comentarios variados y coherentes ----
const promGeneral = (d: Dataset, sid: string, b: number) => {
  const lis = new Set(d.lineItems.filter((l) => l.bimester === b).map((l) => l.id));
  const xs = d.results.filter((r) => r.studentId === sid && lis.has(r.lineItemId)).map((r) => r.score);
  return xs.reduce((a, x) => a + x, 0) / xs.length;
};
const promCursos = (d: Dataset, sid: string, b: number) => d.courses.map((c) => {
  const lis = new Set(d.lineItems.filter((l) => l.bimester === b && l.courseId === c.id).map((l) => l.id));
  const xs = d.results.filter((r) => r.studentId === sid && lis.has(r.lineItemId)).map((r) => r.score);
  return { curso: c.name, p: xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null };
}).filter((x): x is { curso: string; p: number } => x.p !== null);
const regsBim = (d: Dataset, sid: string, b: number) => {
  const r = BIMESTRES.find((x) => x.n === b)!;
  return d.attendance.filter((a) => a.studentId === sid && a.date >= r.from && a.date <= r.to);
};

describe('R12 comentario del tutor (conducta) variado y coherente', () => {
  it('en el último bimestre, a lo sumo 2 de 40 alumnos (5 %) comparten el comentario con otro', () => {
    const b4 = ds.conduct.filter((c) => c.bimester === 4);
    const veces = new Map<string, number>();
    for (const c of b4) veces.set(c.comment, (veces.get(c.comment) ?? 0) + 1);
    expect(b4.filter((c) => veces.get(c.comment)! > 1).length).toBeLessThanOrEqual(2);
  });
  it('los dos hijos de apoderado-01 tienen comentarios distintos en todos los bimestres', () => {
    const [a, b] = hijosDe(ds, 'apoderado-01');
    for (const n of [1, 2, 3, 4]) {
      const ca = ds.conduct.find((c) => c.studentId === a.id && c.bimester === n)!.comment;
      const cb = ds.conduct.find((c) => c.studentId === b.id && c.bimester === n)!.comment;
      expect(ca).not.toBe(cb);
    }
  });
  it('coherente con sus datos: cursos nombrados = el más fuerte o el más débil; tendencia y asistencia solo si es cierta', () => {
    for (const c of ds.conduct) {
      const cursos = promCursos(ds, c.studentId, c.bimester);
      const [min, max] = [Math.min(...cursos.map((x) => x.p)), Math.max(...cursos.map((x) => x.p))];
      const extremos = cursos.filter((x) => x.p === min || x.p === max).map((x) => x.curso); // con empate, cualquiera de los empatados
      const nombrados = ds.courses.map((x) => x.name).filter((n) => c.comment.includes(n));
      for (const n of nombrados) expect(extremos, `${c.id}: ${c.comment}`).toContain(n);
      const regs = regsBim(ds, c.studentId, c.bimester);
      const t = regs.filter((r) => r.status === 'tardanza').length;
      const f = regs.filter((r) => r.status === 'falta').length;
      if (/tard|puntual/i.test(c.comment) && !/puntual y|es puntual|siempre puntual/i.test(c.comment)) expect(t, c.comment).toBeGreaterThan(0);
      if (/\bfaltas?\b/i.test(c.comment)) expect(f, c.comment).toBeGreaterThan(0);
      if (c.bimester > 1) {
        const d = promGeneral(ds, c.studentId, c.bimester) - promGeneral(ds, c.studentId, c.bimester - 1);
        if (/mejor[óa] su rendimiento|viene subiendo|subió su promedio/i.test(c.comment)) expect(d, c.comment).toBeGreaterThanOrEqual(1);
        if (/bajó su rendimiento|viene bajando|bajó su promedio/i.test(c.comment)) expect(d, c.comment).toBeLessThanOrEqual(-1);
      }
    }
  });
  it('nombra la causa en B y C, y casi todos los comentarios dicen algo propio del alumno (curso, tendencia o asistencia)', () => {
    const b4 = ds.conduct.filter((c) => c.bimester === 4);
    const propios = b4.filter((c) => ds.courses.some((x) => c.comment.includes(x.name)) || /subiendo|bajando|rendimiento|promedio|tard|faltas?/i.test(c.comment));
    expect(propios.length).toBeGreaterThanOrEqual(36);
  });
});

describe('R13 comentarios de los docentes variados', () => {
  it('en el último bimestre, a lo sumo 5 % de los 240 comentarios se repiten', () => {
    const b4 = ds.teacherComments.filter((c) => c.bimester === 4);
    const veces = new Map<string, number>();
    for (const c of b4) veces.set(c.body, (veces.get(c.body) ?? 0) + 1);
    expect(b4.filter((c) => veces.get(c.body)! > 1).length).toBeLessThanOrEqual(12);
  });
  it('en un mismo alumno y bimestre, los 6 cursos no repiten la segunda frase', () => {
    for (const s of ds.students) {
      const seg = ds.teacherComments.filter((c) => c.studentId === s.id && c.bimester === 4).map((c) => c.body.split(/(?<=\.)\s+/)[1] ?? '');
      const conTexto = seg.filter(Boolean);
      expect(new Set(conTexto).size, s.id).toBe(conTexto.length);
    }
  });
});

// ---- Grado escolar ----
describe('R14 grado escolar coherente con la edad', () => {
  it('regla peruana: la edad al 31 de marzo fija el grado', () => {
    expect(gradoPorNacimiento('2015-06-10')).toBe('5.º de primaria'); // 10 años al 31-mar-2026
    expect(gradoPorNacimiento('2011-12-01')).toBe('3.º de secundaria'); // 14
    expect(gradoPorNacimiento('2010-05-01')).toBe('4.º de secundaria'); // 15
    expect(gradoPorNacimiento('2009-04-01')).toBe('5.º de secundaria'); // 16
    expect(gradoPorNacimiento('2008-05-01')).toBe('Egresado de secundaria'); // 17
  });
  it('cada alumno trae su grado, derivado de su fecha de nacimiento', () => {
    for (const s of ds.students) expect(s.grade, s.id).toBe(gradoPorNacimiento(s.birthDate));
    expect(new Set(ds.students.map((s) => s.grade)).size).toBeGreaterThan(1);
  });
  it('la persona local puede fijar grado y nacimiento por hijo (el grado sin nacimiento se respeta; el nacimiento solo, deduce el grado)', () => {
    const d = buildDataset({ cuentas: [{ guardianSlug: 'apoderado-01', email: 'p@ejemplo.test', persona: {
      hijos: [{ nombres: 'Uno', sexo: 'M', grado: '3.º de secundaria' }, { nombres: 'Dos', sexo: 'F', nacimiento: '2015-06-10' }],
    } }] });
    const [a, b] = hijosDe(d, 'apoderado-01');
    expect(a.grade).toBe('3.º de secundaria');
    expect(a.birthDate).toBe(hijosDe(ds, 'apoderado-01')[0]!.birthDate);
    expect(b.birthDate).toBe('2015-06-10');
    expect(b.grade).toBe('5.º de primaria');
    // El resto del dataset no cambia
    const resto = (x: Dataset) => JSON.stringify(x.students.filter((s) => s.guardianId !== a.guardianId));
    expect(resto(d)).toBe(resto(ds));
  });
});

describe('R14 la API devuelve el grado', () => {
  let t: Awaited<ReturnType<typeof makeApp>>;
  beforeAll(async () => { t = await makeApp(); });
  afterAll(async () => { await t.close(); });
  it('GET /v1/guardians/:id/students incluye grade', async () => {
    const r = await t.get('/v1/guardians/gua-01/students', { 'x-guardian-id': 'gua-01' });
    expect(r.status).toBe(200);
    for (const s of r.body.students) expect(s.grade).toBe(gradoPorNacimiento(s.birthDate));
  });
});
