// 018 · R6: métricas de recuperación (hit@k y MRR@k) y validez del conjunto de consultas etiquetadas.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CasoRecuperacion, claveFragmento, metricasRecuperacion, rangoDelEsperado } from '../lib/recuperacion';

describe('métricas de recuperación', () => {
  it('rangoDelEsperado da la posición 1-based del primer acierto, o null', () => {
    expect(rangoDelEsperado(['a', 'b', 'c'], ['c'])).toBe(3);
    expect(rangoDelEsperado(['a', 'b', 'c'], ['x', 'b'])).toBe(2);
    expect(rangoDelEsperado(['a', 'b'], ['z'])).toBeNull();
  });

  it('hit@1, hit@3, hit@5 y MRR@5 sobre varios casos', () => {
    const m = metricasRecuperacion([
      { obtenidos: ['e', 'x', 'y', 'z', 'w'], esperados: ['e'] }, // rango 1
      { obtenidos: ['x', 'y', 'e', 'z', 'w'], esperados: ['e'] }, // rango 3
      { obtenidos: ['x', 'y', 'z', 'w', 'e'], esperados: ['e'] }, // rango 5
      { obtenidos: ['x', 'y', 'z', 'w', 'v'], esperados: ['e'] }, // fallo
    ], 5);
    expect(m).toEqual({ casos: 4, hit1: 0.25, hit3: 0.5, hit5: 0.75, mrr: Math.round(((1 + 1 / 3 + 1 / 5) / 4) * 1000) / 1000 });
  });

  it('MRR@k ignora aciertos más allá de k', () => {
    expect(metricasRecuperacion([{ obtenidos: ['x', 'y', 'z', 'w', 'v', 'e'], esperados: ['e'] }], 5).mrr).toBe(0);
  });

  it('la clave de fragmento es título, versión y orden', () => {
    expect(claveFragmento({ titulo: 'Pensiones y pagos', version: 'v1', orden: 3 })).toBe('Pensiones y pagos v1 #3');
  });
});

describe('conjunto recuperacion-politicas.jsonl', () => {
  const casos = readFileSync(join(import.meta.dirname, '../datasets/recuperacion-politicas.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const titulos = ['asistencia-v2', 'comunicacion', 'datos-personales-escaneado', 'evaluacion', 'pensiones']
    .map((f) => JSON.parse(readFileSync(join(import.meta.dirname, `../../services/ingesta/corpus/${f}.meta.json`), 'utf8')) as { titulo: string; version: string })
    .map(({ titulo, version }) => ({ titulo, version }));

  it('entre 15 y 25 consultas con ids únicos y esquema estricto', () => {
    expect(casos.length).toBeGreaterThanOrEqual(15);
    expect(casos.length).toBeLessThanOrEqual(25);
    expect(new Set(casos.map((c) => c.id)).size).toBe(casos.length);
    for (const c of casos) { const r = CasoRecuperacion.safeParse(c); expect(r.success, `${c.id}`).toBe(true); }
  });

  it('cada esperado apunta a un documento vigente del corpus', () => {
    for (const c of casos) for (const e of c.esperados) expect(titulos, c.id).toContainEqual({ titulo: e.titulo, version: e.version });
  });

  it('cubre las cinco políticas vigentes', () => {
    expect(new Set(casos.flatMap((c) => c.esperados.map((e: { titulo: string }) => e.titulo))).size).toBe(5);
  });
});
