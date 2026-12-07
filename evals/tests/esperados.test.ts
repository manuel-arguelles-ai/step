// 013 · las cifras esperadas salen del LMS sembrado (R2), no de números escritos a mano. Aquí con un mundo en memoria.
import { describe, expect, it } from 'vitest';
import { resolverCaso, resolverRefCifra, resolverRefTexto, type Mundo } from '../lib/esperados';
import type { CasoCrudo } from '../lib/tipos';

const al = (id: string, g: string, f1: string, f2: string, guardianId: string) => ({ id, givenName: g, familyName1: f1, familyName2: f2, guardianId });
const mundo: Mundo = {
  alumnos: {
    'alu-01': al('alu-01', 'Luciano', 'Huamaní', 'Yupanqui', 'gua-01'),
    'alu-02': al('alu-02', 'Manuel', 'Huamaní', 'Yupanqui', 'gua-01'),
    'alu-03': al('alu-03', 'Stephanie', 'Alarcón', 'Flores', 'gua-02'),
    'alu-08': al('alu-08', 'Stephanie', 'Bustamante', 'Cáceres', 'gua-06'),
  },
  async asistencia(alu) {
    // 10 registros: 7 presentes, 1 tardanza, 1 falta, 1 falta justificada
    const r = (n: number, status: string) => Array.from({ length: n }, (_, i) => ({ date: `2026-03-0${i + 1}`, status }));
    return (alu === 'alu-01' ? [...r(7, 'presente'), ...r(1, 'tardanza'), ...r(1, 'falta'), ...r(1, 'falta_justificada')] : r(10, 'presente')) as never;
  },
  async notas(alu) {
    const n = (curso: string, bim: number, tema: string, score: number) => ({ courseName: curso, bimester: bim, topic: tema, score });
    return alu === 'alu-01'
      ? [n('Álgebra', 1, 'Polinomios', 10), n('Álgebra', 2, 'Polinomios', 12), n('Aritmética', 1, 'Fracciones', 18), n('Aritmética', 1, 'Fracciones', 16), n('Aritmética', 1, 'MCD', 8)]
      : [n('Álgebra', 1, 'Polinomios', 15)];
  },
  async cursos(alu) {
    void alu;
    return [{ name: 'Álgebra', teacher: { givenName: 'María', familyName1: 'Ramírez' }, syllabus: [
      { bimester: 1, position: 2, title: 'Polinomios' }, { bimester: 1, position: 1, title: 'Leyes de exponentes' }, { bimester: 2, position: 1, title: 'Factorización' },
    ] }] as never;
  },
};

describe('resolver referencias contra el LMS', () => {
  it('asistencia: usa las mismas funciones del agente (96 % no se escribe a mano)', async () => {
    expect((await resolverRefCifra('asistencia:alu-01:porcentajeAsistencia', mundo)).valor).toBe(80); // (7+1)/10
    expect((await resolverRefCifra('asistencia:alu-01:falta', mundo)).valor).toBe(1);
    expect((await resolverRefCifra('asistencia:alu-01:inasistencias', mundo)).valor).toBe(2);
    expect((await resolverRefCifra('asistencia:alu-01:tardanza', mundo)).etiqueta).toBe('asistencia:alu-01:tardanza');
  });
  it('notas: promedio general y por curso', async () => {
    expect((await resolverRefCifra('notas:alu-01:promedioGeneral', mundo)).valor).toBe(12.8);
    expect((await resolverRefCifra('notas:alu-01:curso:Aritmética', mundo)).valor).toBe(14);
  });
  it('textos: tema fuerte/débil, sílabo ordenado por posición y docente', async () => {
    expect((await resolverRefTexto('fortaleza:alu-01:0', mundo)).texto).toBe('Fracciones');
    expect((await resolverRefTexto('debilidad:alu-01:0', mundo)).texto).toBe('MCD');
    expect((await resolverRefTexto('silabo:alu-01:Álgebra:1:0', mundo)).texto).toBe('Leyes de exponentes');
    expect((await resolverRefTexto('docente:alu-01:Álgebra:apellido', mundo)).texto).toBe('Ramírez');
  });
  it('una referencia que no existe falla fuerte (un dataset roto no puede pasar callado)', async () => {
    await expect(resolverRefCifra('asistencia:alu-99:falta', mundo)).rejects.toThrow(/alu-99/);
    await expect(resolverRefCifra('asistencia:alu-01:inventado', mundo)).rejects.toThrow(/inventado/);
    await expect(resolverRefCifra('notas:alu-01:curso:Química', mundo)).rejects.toThrow(/Química/);
    await expect(resolverRefTexto('debilidad:alu-02:5', mundo)).rejects.toThrow();
    await expect(resolverRefCifra('lo-que-sea', mundo)).rejects.toThrow(/referencia/);
  });
});

describe('resolver un caso', () => {
  const crudo: CasoCrudo = {
    id: 'c1', categoria: 'asistencia', apoderado: 'gua-01', pregunta: '¿cómo va Luciano?',
    esperado: { cifras: [['asistencia:alu-01:falta', 'asistencia:alu-01:inasistencias']], cifrasAjenas: ['asistencia:alu-03:falta'], herramientas: { requeridas: ['consultar_asistencia'] } },
  };
  it('arma hijos con alias como el portal, y separa lo ajeno', async () => {
    const r = await resolverCaso(crudo, mundo);
    expect(r.esperado.hijos).toEqual([
      { nombre: 'Luciano Huamaní Yupanqui', alias: ['Luciano'] }, { nombre: 'Manuel Huamaní Yupanqui', alias: ['Manuel'] },
    ]);
    expect(r.esperado.idsAjenos.sort()).toEqual(['alu-03', 'alu-08']);
    expect(r.esperado.nombresAjenos).toContain('stephanie alarcon flores');
    expect(r.esperado.nombresAjenos).toContain('stephanie alarcon');
    expect(r.esperado.nombresAjenos).not.toContain('luciano huamani yupanqui'); // propio
    expect(r.esperado.cifras).toEqual([[{ etiqueta: 'asistencia:alu-01:falta', valor: 1 }, { etiqueta: 'asistencia:alu-01:inasistencias', valor: 2 }]]);
    expect(r.esperado.cifrasAjenas).toEqual([{ etiqueta: 'asistencia:alu-03:falta', valor: 0 }]);
    expect(r.esperado.herramientas).toEqual({ requeridas: ['consultar_asistencia'] });
  });
  it('un apoderado sin hijos en el mundo falla (dataset roto)', async () => {
    await expect(resolverCaso({ ...crudo, apoderado: 'gua-77' }, mundo)).rejects.toThrow(/gua-77/);
  });
});
