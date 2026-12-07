// Spec 015 (libreta): evaluaciones no rendidas, conducta por bimestre y comentarios del docente, todo determinista.
import { describe, it, expect } from 'vitest';
import { BIMESTRES, buildDataset, FRASES_NIVEL, nivelComentario, penalidadConducta } from '../prisma/dataset';

const ds = buildDataset();
const asistencia = new Map(ds.attendance.map((a) => [`${a.studentId}|${a.date}`, a.status]));
const conNota = new Set(ds.results.map((r) => `${r.studentId}|${r.lineItemId}`));
const ausente = (studentId: string, date: string) => ['falta', 'falta_justificada'].includes(asistencia.get(`${studentId}|${date}`) ?? '');

describe('R1 evaluaciones no rendidas', () => {
  it('sin Result exactamente cuando el alumno faltó (justificada o no) el día de la evaluación', () => {
    let sin = 0;
    for (const s of ds.students)
      for (const li of ds.lineItems) {
        const tiene = conNota.has(`${s.id}|${li.id}`);
        expect(tiene, `${s.id} ${li.id} ${li.date}`).toBe(!ausente(s.id, li.date));
        if (!tiene) sin++;
      }
    expect(sin).toBeGreaterThan(20);
    expect(ds.results).toHaveLength(ds.lineItems.length * 40 - sin);
  });
  it('no hay evaluaciones ni faltas después del 27-nov-2026', () => {
    expect(ds.lineItems.every((l) => l.date <= '2026-11-27')).toBe(true);
    expect(ds.attendance.every((a) => a.date <= '2026-11-27')).toBe(true);
  });
  it('hay no rendidas con falta sin justificar, con falta justificada, de práctica y de examen', () => {
    const faltas = ds.students.flatMap((s) => ds.lineItems.filter((li) => ausente(s.id, li.date)).map((li) => ({ li, st: asistencia.get(`${s.id}|${li.date}`) })));
    expect(faltas.some((x) => x.st === 'falta')).toBe(true);
    expect(faltas.some((x) => x.st === 'falta_justificada')).toBe(true);
    expect(faltas.some((x) => x.li.kind === 'examen')).toBe(true);
    expect(faltas.some((x) => x.li.kind === 'practica')).toBe(true);
  });
});

const rango = (b: number) => BIMESTRES.find((x) => x.n === b)!;
const delBimestre = (studentId: string, b: number) => ds.attendance.filter((a) => a.studentId === studentId && a.date >= rango(b).from && a.date <= rango(b).to);
const NIVEL = { AD: 3, A: 2, B: 1, C: 0 } as const;

describe('R2 conducta por bimestre (escala MINEDU)', () => {
  it('una fila por alumno y bimestre, con la escala AD/A/B/C y el tutor de su sección', () => {
    expect(ds.conduct).toHaveLength(40 * 4);
    for (const c of ds.conduct) {
      expect(['AD', 'A', 'B', 'C']).toContain(c.grade);
      const s = ds.students.find((x) => x.id === c.studentId)!;
      expect(c.tutorId).toBe(s.section === 'A' ? 'doc-1' : 'doc-6');
      expect(c.date).toBe(rango(c.bimester).to);
    }
  });
  it('coherente con la asistencia: a más tardanzas y faltas sin justificar, nunca mejor calificación', () => {
    const filas = ds.conduct.map((c) => {
      const regs = delBimestre(c.studentId, c.bimester);
      const p = penalidadConducta(regs.filter((r) => r.status === 'tardanza').length, regs.filter((r) => r.status === 'falta').length);
      return { ...c, p };
    });
    for (const a of filas) for (const b of filas) if (a.p < b.p) expect(NIVEL[a.grade] >= NIVEL[b.grade] || (a.grade === 'A' && b.grade === 'AD'), `${a.p}/${a.grade} vs ${b.p}/${b.grade}`).toBe(true);
    for (const f of filas.filter((x) => x.grade === 'AD')) expect(f.p).toBeLessThanOrEqual(1);
  });
  it('distribución creíble: la mayoría A o AD, hay B, y C es poco frecuente', () => {
    const n = (g: string) => ds.conduct.filter((c) => c.grade === g).length;
    expect(n('AD') + n('A')).toBeGreaterThan(ds.conduct.length * 0.6);
    expect(n('AD')).toBeGreaterThan(5);
    expect(n('B')).toBeGreaterThan(3);
    expect(n('C')).toBeLessThan(ds.conduct.length * 0.1);
  });
  it('el comentario del tutor nombra la causa cuando la hay', () => {
    for (const c of ds.conduct) {
      expect(c.comment.length).toBeGreaterThan(30);
      const regs = delBimestre(c.studentId, c.bimester);
      const t = regs.filter((r) => r.status === 'tardanza').length;
      const f = regs.filter((r) => r.status === 'falta').length;
      if ((c.grade === 'B' || c.grade === 'C') && t >= 2) expect(c.comment).toMatch(/tard/i);
      if ((c.grade === 'B' || c.grade === 'C') && f >= 2) expect(c.comment).toMatch(/falta/i);
    }
  });
});

describe('R3 comentarios del docente por curso y bimestre', () => {
  const prom = (studentId: string, courseId: string, b: number) => {
    const lis = new Set(ds.lineItems.filter((l) => l.courseId === courseId && l.bimester === b).map((l) => l.id));
    const xs = ds.results.filter((r) => r.studentId === studentId && lis.has(r.lineItemId)).map((r) => r.score);
    return xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null;
  };
  it('uno por alumno, curso y bimestre, firmado por el docente del curso y fechado en su última evaluación', () => {
    expect(ds.teacherComments).toHaveLength(40 * 6 * 4);
    for (const c of ds.teacherComments) {
      expect(c.teacherId).toBe(ds.courses.find((x) => x.id === c.courseId)!.teacherId);
      const ultima = ds.lineItems.filter((l) => l.courseId === c.courseId && l.bimester === c.bimester).map((l) => l.date).sort().at(-1);
      expect(c.date).toBe(ultima);
    }
  });
  it('una o dos frases, variadas (nada de plantilla única)', () => {
    for (const c of ds.teacherComments) {
      const frases = c.body.split(/(?<=[.!])\s+/).filter(Boolean);
      expect(frases.length).toBeGreaterThanOrEqual(1);
      expect(frases.length).toBeLessThanOrEqual(2);
      expect(c.body).not.toMatch(/lorem|undefined|NaN|\{|\}/i);
    }
    expect(new Set(ds.teacherComments.map((c) => c.body)).size).toBeGreaterThan(400);
    expect(new Set(ds.teacherComments.map((c) => c.body.split(/[.,:;]/)[0])).size).toBeGreaterThan(12);
  });
  it('coherente con el promedio del bimestre, su cambio y las evaluaciones no rendidas', () => {
    for (const c of ds.teacherComments) {
      const p = prom(c.studentId, c.courseId, c.bimester);
      if (p !== null) expect(FRASES_NIVEL[nivelComentario(p)].some((f) => c.body.startsWith(f)), `${p} → ${c.body}`).toBe(true);
      const ant = c.bimester > 1 ? prom(c.studentId, c.courseId, c.bimester - 1) : null;
      if (/subió/.test(c.body)) expect(p! - ant!).toBeGreaterThanOrEqual(1.5);
      if (/bajó/.test(c.body)) expect(p! - ant!).toBeLessThanOrEqual(-1.5);
      const noRindio = ds.lineItems.filter((l) => l.courseId === c.courseId && l.bimester === c.bimester && !conNota.has(`${c.studentId}|${l.id}`)).length;
      expect(/No rindió/.test(c.body)).toBe(noRindio > 0);
    }
    expect(ds.teacherComments.some((c) => /subió/.test(c.body))).toBe(true);
    expect(ds.teacherComments.some((c) => /bajó/.test(c.body))).toBe(true);
  });
});

describe('R5 persona local intacta', () => {
  it('con persona, el resto de conducta y comentarios no cambia', () => {
    const g0 = ds.guardians[0];
    const hijos = new Set(ds.students.filter((s) => s.guardianId === g0.id).map((s) => s.id));
    const otro = buildDataset({ cuentas: [{ guardianSlug: g0.slug, email: 'prueba@ejemplo.test', persona: { hijos: [{ nombres: 'Uno', sexo: 'M' }, { nombres: 'Dos', sexo: 'F' }], subirPromedio: 2 } }] });
    const resto = (d: typeof ds) => JSON.stringify({ c: d.conduct.filter((x) => !hijos.has(x.studentId)), t: d.teacherComments.filter((x) => !hijos.has(x.studentId)) });
    expect(resto(otro)).toBe(resto(ds));
    expect(otro.teacherComments.filter((x) => hijos.has(x.studentId))).toHaveLength(48);
  });
});
