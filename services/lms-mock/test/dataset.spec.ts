import { describe, it, expect } from 'vitest';
import { buildDataset } from '../prisma/dataset';
import nombres from '../prisma/seed-data/nombres.json';

const ds = buildDataset();
const edadAl = (nac: string, ref = '2026-03-01') => {
  const [y, m, d] = nac.split('-').map(Number);
  const [ry, rm, rd] = ref.split('-').map(Number);
  return ry - y - (rm < m || (rm === m && rd < d) ? 1 : 0);
};

describe('R1 alumnos y secciones', () => {
  it('hay 40 alumnos de 15 a 17 años', () => {
    expect(ds.students).toHaveLength(40);
    for (const s of ds.students) expect([15, 16, 17]).toContain(edadAl(s.birthDate));
  });
  it('dos secciones A y B de 20', () => {
    expect(ds.students.filter((s) => s.section === 'A')).toHaveLength(20);
    expect(ds.students.filter((s) => s.section === 'B')).toHaveLength(20);
  });
});

describe('R2 apoderados', () => {
  it('34 apoderados, 17 padres y 17 madres exactos', () => {
    expect(ds.guardians).toHaveLength(34);
    expect(ds.guardians.filter((g) => g.relationship === 'padre')).toHaveLength(17);
    expect(ds.guardians.filter((g) => g.relationship === 'madre')).toHaveLength(17);
  });
  it('6 apoderados con dos hijos y un solo apoderado por alumno', () => {
    const porApoderado = new Map<string, number>();
    for (const s of ds.students) porApoderado.set(s.guardianId, (porApoderado.get(s.guardianId) ?? 0) + 1);
    expect(porApoderado.size).toBe(34);
    expect([...porApoderado.values()].filter((n) => n === 2)).toHaveLength(6);
    expect([...porApoderado.values()].filter((n) => n === 1)).toHaveLength(28);
    for (const id of porApoderado.keys()) expect(ds.guardians.some((g) => g.id === id)).toBe(true);
  });
});

describe('R3 apellidos', () => {
  const g = (id: string) => ds.guardians.find((x) => x.id === id)!;
  it('todas las personas tienen dos apellidos', () => {
    for (const p of [...ds.students, ...ds.guardians]) {
      expect(p.familyName1.length).toBeGreaterThan(1);
      expect(p.familyName2.length).toBeGreaterThan(1);
    }
  });
  it('el alumno lleva el paterno del padre y el materno de la madre', () => {
    for (const s of ds.students) {
      const ap = g(s.guardianId);
      if (ap.relationship === 'padre') expect(s.familyName1).toBe(ap.familyName1);
      else expect(s.familyName2).toBe(ap.familyName1); // paterno de la madre
    }
  });
  it('los hermanos comparten ambos apellidos', () => {
    const porApoderado = new Map<string, typeof ds.students>();
    for (const s of ds.students) porApoderado.set(s.guardianId, [...(porApoderado.get(s.guardianId) ?? []), s]);
    for (const hijos of porApoderado.values())
      if (hijos.length === 2) {
        expect(hijos[0].familyName1).toBe(hijos[1].familyName1);
        expect(hijos[0].familyName2).toBe(hijos[1].familyName2);
      }
  });
});

describe('R4 extranjeros', () => {
  it('cerca de 5 % de las personas usa nombres o apellidos de la lista extranjeros', () => {
    const nom = new Set([...nombres.extranjeros.masculinos, ...nombres.extranjeros.femeninos].map((x) => x.nombre));
    const ape = new Set(nombres.extranjeros.apellidos.map((x) => x.apellido));
    // "Marco" está en ambas listas; para contar solo cuento nombres que no son peruanos comunes
    const comunes = new Set([...nombres.masculinos, ...nombres.femeninos]);
    const personas = [...ds.students, ...ds.guardians];
    const n = personas.filter(
      (p) =>
        (nom.has(p.givenName) && !comunes.has(p.givenName)) || ape.has(p.familyName1) || ape.has(p.familyName2),
    ).length;
    expect(n / personas.length).toBeGreaterThanOrEqual(0.03);
    expect(n / personas.length).toBeLessThanOrEqual(0.08);
  });
});

describe('R5 cursos, sílabos y docentes', () => {
  it('6 cursos con los nombres pedidos', () => {
    expect(ds.courses.map((c) => c.name)).toEqual([
      'Aritmética', 'Álgebra', 'Geometría', 'Trigonometría', 'Razonamiento Matemático', 'Razonamiento Verbal',
    ]);
  });
  it('sílabo de 8 a 10 temas y un docente distinto por curso', () => {
    for (const c of ds.courses) {
      const n = ds.topics.filter((t) => t.courseId === c.id).length;
      expect(n).toBeGreaterThanOrEqual(8);
      expect(n).toBeLessThanOrEqual(10);
    }
    expect(ds.teachers).toHaveLength(6);
    expect(new Set(ds.courses.map((c) => c.teacherId)).size).toBe(6);
  });
  it('todos los alumnos están matriculados en los 6 cursos', () => {
    expect(ds.enrollments).toHaveLength(40 * 6);
  });
});

describe('R6 asistencia', () => {
  const fechas = [...new Set(ds.attendance.map((a) => a.date))].sort();
  it('solo lunes a viernes de marzo a noviembre 2026, sin feriados', () => {
    expect(fechas[0] >= '2026-03-01').toBe(true);
    expect(fechas[fechas.length - 1] <= '2026-11-30').toBe(true);
    for (const f of fechas) {
      const dow = new Date(`${f}T12:00:00Z`).getUTCDay();
      expect(dow).toBeGreaterThanOrEqual(1);
      expect(dow).toBeLessThanOrEqual(5);
    }
    for (const h of ds.holidays) expect(fechas).not.toContain(h);
    expect(ds.holidays.length).toBeGreaterThan(3);
  });
  it('cada alumno tiene un registro por día hábil', () => {
    expect(ds.attendance).toHaveLength(fechas.length * 40);
  });
  it('proporciones aproximadas 93/4/3', () => {
    const t = ds.attendance.length;
    const c = (f: (s: string) => boolean) => ds.attendance.filter((a) => f(a.status)).length / t;
    expect(c((s) => s === 'presente')).toBeGreaterThan(0.91);
    expect(c((s) => s === 'presente')).toBeLessThan(0.95);
    expect(c((s) => s === 'tardanza')).toBeGreaterThan(0.025);
    expect(c((s) => s === 'tardanza')).toBeLessThan(0.055);
    expect(c((s) => s === 'falta' || s === 'falta_justificada')).toBeGreaterThan(0.02);
    expect(c((s) => s === 'falta' || s === 'falta_justificada')).toBeLessThan(0.04);
  });
  it('hay faltas justificadas (con justificación aprobada) y faltas sin justificación', () => {
    const just = ds.justifications.filter((j) => j.status === 'aprobada');
    expect(just.length).toBeGreaterThan(5);
    for (const j of just) {
      const a = ds.attendance.find((x) => x.studentId === j.studentId && x.date === j.date)!;
      expect(a.status).toBe('falta_justificada');
    }
    expect(ds.attendance.filter((a) => a.status === 'falta').length).toBeGreaterThan(5);
  });
});

describe('R6b justificaciones en los tres estados (D31, D34)', () => {
  const estadoDe = (id: string) => ds.justifications.filter((j) => j.status === id);
  const deApoderado = (slug: string) => {
    const g = ds.guardians.find((x) => x.slug === slug)!;
    const hijos = new Set(ds.students.filter((s) => s.guardianId === g.id).map((s) => s.id));
    return ds.justifications.filter((j) => hijos.has(j.studentId));
  };
  it('hay aprobadas, pendientes y rechazadas, y la mayoría está aprobada', () => {
    const [a, p, r] = [estadoDe('aprobada').length, estadoDe('pendiente').length, estadoDe('rechazada').length];
    expect(p).toBeGreaterThanOrEqual(5);
    expect(r).toBeGreaterThanOrEqual(5);
    expect(a).toBeGreaterThan(p + r);
  });
  it('pendiente y rechazada dejan la falta sin justificar; solo la aprobada la justifica', () => {
    for (const j of ds.justifications) {
      const a = ds.attendance.find((x) => x.studentId === j.studentId && x.date === j.date)!;
      expect(a.status).toBe(j.status === 'aprobada' ? 'falta_justificada' : 'falta');
    }
  });
  it('coherencia de campos: la pendiente no tiene decisión; la rechazada trae fecha y comentario de secretaría', () => {
    for (const j of estadoDe('pendiente')) { expect(j.decidedAt).toBeNull(); expect(j.decisionComment).toBeNull(); }
    for (const j of estadoDe('rechazada')) { expect(j.decidedAt).not.toBeNull(); expect(j.decisionComment!.length).toBeGreaterThan(5); }
    for (const j of estadoDe('aprobada')) expect(j.decidedAt).not.toBeNull();
  });
  it('a lo sumo una justificación por alumno y día, con id único', () => {
    expect(new Set(ds.justifications.map((j) => `${j.studentId}|${j.date}`)).size).toBe(ds.justifications.length);
    expect(new Set(ds.justifications.map((j) => j.id)).size).toBe(ds.justifications.length);
  });
  it('apoderado-01 (dos hijos) y apoderado-02 tienen al menos una pendiente y una rechazada', () => {
    for (const slug of ['apoderado-01', 'apoderado-02']) {
      const js = deApoderado(slug);
      expect(js.some((j) => j.status === 'pendiente')).toBe(true);
      expect(js.some((j) => j.status === 'rechazada')).toBe(true);
    }
  });
});

describe('R7 notas', () => {
  it('al menos 5 evaluaciones por curso y bimestre, cada una ligada a un tema del mismo curso', () => {
    for (const c of ds.courses)
      for (const b of [1, 2, 3, 4]) {
        const items = ds.lineItems.filter((l) => l.courseId === c.id && l.bimester === b);
        expect(items.length).toBeGreaterThanOrEqual(5);
        for (const l of items) expect(ds.topics.find((t) => t.id === l.topicId)?.courseId).toBe(c.id);
      }
  });
  // Spec 015: una evaluación del día en que el alumno faltó queda sin nota (ver libreta-datos.spec.ts); el resto, una nota por alumno.
  it('notas enteras de 0 a 20 para cada alumno y evaluación que rindió', () => {
    const ausencias = new Set(ds.attendance.filter((a) => a.status !== 'presente' && a.status !== 'tardanza').map((a) => `${a.studentId}|${a.date}`));
    const rendidas = ds.students.reduce((n, s) => n + ds.lineItems.filter((l) => !ausencias.has(`${s.id}|${l.date}`)).length, 0);
    expect(ds.results).toHaveLength(rendidas);
    for (const r of ds.results) {
      expect(Number.isInteger(r.score)).toBe(true);
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(20);
    }
  });
  it('la tendencia se nota: quien mejora termina mejor que quien baja', () => {
    const media = (ids: string[], b: number) => {
      const li = new Set(ds.lineItems.filter((l) => l.bimester === b).map((l) => l.id));
      const rs = ds.results.filter((r) => ids.includes(r.studentId) && li.has(r.lineItemId));
      return rs.reduce((a, r) => a + r.score, 0) / rs.length;
    };
    const por = (t: string) => ds.students.filter((s) => ds.profiles[s.id].trend === t).map((s) => s.id);
    expect(por('mejora').length).toBeGreaterThan(5);
    expect(por('baja').length).toBeGreaterThan(5);
    expect(por('estable').length).toBeGreaterThan(5);
    expect(media(por('mejora'), 4) - media(por('mejora'), 1)).toBeGreaterThan(1);
    expect(media(por('baja'), 4) - media(por('baja'), 1)).toBeLessThan(-1);
    expect(Math.abs(media(por('estable'), 4) - media(por('estable'), 1))).toBeLessThan(1);
  });
});

describe('R8 correos ficticios', () => {
  it('por defecto todos son padreNN@step.test o madreNN@step.test', () => {
    for (const g of ds.guardians) expect(g.email).toMatch(/^(padre|madre)\d{2}@step\.test$/);
  });
  it('un archivo de cuentas de prueba reemplaza solo los correos indicados', () => {
    const otro = buildDataset({ cuentas: [{ guardianSlug: ds.guardians[2].slug, email: 'prueba@ejemplo.test' }] });
    expect(otro.guardians[2].email).toBe('prueba@ejemplo.test');
    expect(otro.guardians[3].email).toBe(ds.guardians[3].email);
  });
});

describe('R8b persona local opcional (solo en el archivo no versionado)', () => {
  const g0 = ds.guardians[0];
  const hijos0 = ds.students.filter((s) => s.guardianId === g0.id);
  const promedio = (d: typeof ds, id: string) => {
    const xs = d.results.filter((r) => r.studentId === id).map((r) => r.score);
    return xs.reduce((a, b) => a + b, 0) / xs.length;
  };
  const otro = buildDataset({
    cuentas: [{
      guardianSlug: g0.slug, email: 'prueba@ejemplo.test',
      persona: { nombres: 'Ana', apellido1: 'Prueba', apellido2: 'Local', hijos: [{ nombres: 'Uno', sexo: 'M' }, { nombres: 'Dos', sexo: 'F' }], subirPromedio: 2 },
    }],
  });
  const hijosOtro = otro.students.filter((s) => s.guardianId === g0.id);
  it('cambia el nombre del apoderado y de sus hijos, con el apellido del apoderado', () => {
    expect([otro.guardians[0].givenName, otro.guardians[0].familyName1, otro.guardians[0].familyName2]).toEqual(['Ana', 'Prueba', 'Local']);
    expect(hijosOtro.map((s) => [s.givenName, s.familyName1, s.sex])).toEqual([['Uno', 'Prueba', 'M'], ['Dos', 'Prueba', 'F']]);
  });
  it('acepta apellidos propios por hijo y una persona que solo renombra al hijo', () => {
    const g3 = ds.guardians[3];
    const d = buildDataset({ cuentas: [
      { guardianSlug: g0.slug, email: 'a@ejemplo.test', persona: { hijos: [{ nombres: 'Uno', sexo: 'M', apellido2: 'Salas' }, { nombres: 'Dos', sexo: 'F', apellido1: 'Otro', apellido2: 'Vega' }] } },
      { guardianSlug: g3.slug, email: 'b@ejemplo.test', persona: { hijos: [{ nombres: 'Tres', sexo: 'M', apellido1: 'Prueba', apellido2: 'Local' }] } },
    ] });
    const h0 = d.students.filter((s) => s.guardianId === g0.id).map((s) => [s.givenName, s.familyName1, s.familyName2]);
    expect(h0).toEqual([['Uno', g0.familyName1, 'Salas'], ['Dos', 'Otro', 'Vega']]);
    expect(d.guardians[0].givenName).toBe(g0.givenName);
    expect(d.students.filter((s) => s.guardianId === g3.id).map((s) => [s.givenName, s.familyName1, s.familyName2])).toEqual([['Tres', 'Prueba', 'Local']]);
    expect(d.guardians[3].givenName).toBe(g3.givenName);
  });
  it('sube el promedio de esos hijos y deja idéntico al resto del dataset', () => {
    for (let i = 0; i < 2; i++) expect(promedio(otro, hijosOtro[i].id)).toBeGreaterThan(promedio(ds, hijos0[i].id) + 1);
    const resto = (d: typeof ds) => JSON.stringify({ r: d.results.filter((r) => !hijos0.some((h) => h.id === r.studentId)), a: d.attendance, s: d.students.slice(2), g: d.guardians.slice(1) });
    expect(resto(otro)).toBe(resto(ds));
  });
});

describe('R9 determinismo', () => {
  it('dos construcciones dan exactamente lo mismo', () => {
    expect(JSON.stringify(buildDataset())).toBe(JSON.stringify(buildDataset()));
  });
});
