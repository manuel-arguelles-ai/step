// 007 · R3 a R5: el servidor resuelve al hijo y las cifras salen del código.
import { describe, expect, it } from 'vitest';
import {
  RegistroEnMemoria, SolicitudesEnMemoria, crearHerramientas, fortalezasYDebilidades, resolverHijos, resumirAsistencia, resumirNotas, verificarCifras,
} from '@/modules/agent';
import { ASISTENCIA, CTX_DOS_HIJOS, CTX_UN_HIJO, NOTAS, lmsDoble, recuperadorFijo } from './dobles';

describe('R3 resolverHijos', () => {
  it('con un solo hijo y sin nombre, es ese hijo', () => {
    expect(resolverHijos(CTX_UN_HIJO)).toEqual({ tipo: 'ok', hijos: [CTX_UN_HIJO.hijos[0]] });
  });
  it('con dos hijos y sin nombre, pide aclaración con los nombres', () => {
    expect(resolverHijos(CTX_DOS_HIJOS, '')).toEqual({ tipo: 'aclaracion', opciones: ['Ana Lucía Quispe Rojas', 'Luis Alberto Quispe Rojas'] });
  });
  it('un apellido compartido por los hermanos es ambiguo', () => {
    expect(resolverHijos(CTX_DOS_HIJOS, 'Quispe').tipo).toBe('aclaracion');
  });
  it('resuelve por alias, sin tildes ni mayúsculas', () => {
    expect(resolverHijos(CTX_DOS_HIJOS, 'lucho')).toMatchObject({ tipo: 'ok', hijos: [{ alumnoId: 'alu-02' }] });
    expect(resolverHijos(CTX_DOS_HIJOS, 'ANA LUCIA')).toMatchObject({ tipo: 'ok', hijos: [{ alumnoId: 'alu-01' }] });
  });
  it('«ambos», «los dos» y «Ana y Luis» devuelven a los dos', () => {
    for (const q of ['ambos', 'los dos', 'mis hijos', 'Ana y Luis']) {
      expect(resolverHijos(CTX_DOS_HIJOS, q)).toMatchObject({ tipo: 'ok', hijos: [{ alumnoId: 'alu-01' }, { alumnoId: 'alu-02' }] });
    }
  });
  it('un nombre que no es de sus hijos no se encuentra', () => {
    expect(resolverHijos(CTX_DOS_HIJOS, 'Pedro')).toEqual({ tipo: 'no_encontrado' });
    expect(resolverHijos(CTX_DOS_HIJOS, 'Ana y Pedro')).toEqual({ tipo: 'no_encontrado' });
  });
});

function herramientas(ctx = CTX_DOS_HIJOS, demoraMs?: number) {
  const d = lmsDoble({ demoraMs });
  const registro = new RegistroEnMemoria();
  const solicitudes = new SolicitudesEnMemoria();
  const tools = crearHerramientas({ ctx, lms: d.lms, recuperador: recuperadorFijo([]), solicitudes, registro });
  const ejecutar = (nombre: keyof typeof tools, entrada: unknown) =>
    (tools[nombre] as unknown as { execute: (e: unknown, o: unknown) => Promise<unknown> }).execute(entrada, { toolCallId: 't', messages: [] });
  return { ...d, registro, solicitudes, tools, ejecutar };
}

describe('R3 y R4 en las herramientas', () => {
  it('hijo ambiguo: pide aclaración y no llama al LMS', async () => {
    const h = herramientas();
    const r = await h.ejecutar('consultar_asistencia', {});
    expect(r).toEqual({ necesitaAclaracion: true, opciones: ['Ana Lucía Quispe Rojas', 'Luis Alberto Quispe Rojas'] });
    expect(h.llamadas).toHaveLength(0);
    expect(h.registro.eventos.map((e) => e.tipo)).toContain('aclaracion');
  });

  it('alias correcto: consulta solo a ese hijo con el apoderado de la sesión', async () => {
    const h = herramientas();
    await h.ejecutar('consultar_notas', { hijo: 'Anita' });
    expect(h.llamadas).toEqual([{ metodo: 'notas', alumnoId: 'alu-01', apoderado: 'gua-01', datos: {} }]);
  });

  it('nombre ajeno: «no encontrado entre tus hijos» y ninguna llamada al LMS', async () => {
    const h = herramientas();
    for (const nombre of ['consultar_asistencia', 'consultar_notas', 'consultar_silabo', 'fortalezas_y_debilidades'] as const) {
      const r = await h.ejecutar(nombre, { hijo: 'Pedro Ajeno' });
      expect(r).toEqual({ noEncontrado: true, mensaje: 'no encontrado entre tus hijos' });
    }
    expect(h.llamadas).toHaveLength(0);
    expect(h.registro.eventos.filter((e) => e.tipo === 'no_encontrado')).toHaveLength(4);
  });

  it('«ambos» consulta a los dos hijos en paralelo', async () => {
    const h = herramientas(CTX_DOS_HIJOS, 30);
    const r = (await h.ejecutar('consultar_asistencia', { hijo: 'ambos' })) as { resultados: { hijo: string }[] };
    expect(r.resultados.map((x) => x.hijo)).toEqual(['Ana Lucía Quispe Rojas', 'Luis Alberto Quispe Rojas']);
    expect(h.llamadas.filter((l) => l.metodo === 'asistencia').map((l) => l.alumnoId)).toEqual(['alu-01', 'alu-02']);
    expect(h.maxEnVuelo()).toBe(2);
  });

  it('los esquemas de entrada son estrictos: no aceptan id de alumno ni cifras', () => {
    const h = herramientas();
    const esquema = (n: keyof typeof h.tools) => (h.tools[n] as unknown as { inputSchema: { safeParse: (x: unknown) => { success: boolean } } }).inputSchema;
    expect(esquema('consultar_asistencia').safeParse({ hijo: 'Ana', alumnoId: 'alu-99' }).success).toBe(false);
    expect(esquema('consultar_notas').safeParse({ hijo: 'Ana', promedio: 20 }).success).toBe(false);
    expect(esquema('solicitar_justificacion').safeParse({ hijo: 'Ana', fecha: '2026-05-12', motivo: 'Fiebre', estado: 'aprobada' }).success).toBe(false);
  });
});

describe('R5 cálculos deterministas', () => {
  it('asistencia: conteos y porcentaje calculados de los registros (no del resumen del LMS)', async () => {
    expect(resumirAsistencia(ASISTENCIA['alu-01']!)).toEqual({
      total: 10, presente: 8, tardanza: 1, falta: 1, falta_justificada: 0, inasistencias: 1,
      porcentajeAsistencia: 90, porcentajeInasistencia: 10,
    });
    const h = herramientas(CTX_UN_HIJO);
    const r = (await h.ejecutar('consultar_asistencia', {})) as { resultados: { porcentajeAsistencia: number; sinJustificar: string[]; enRevision: string[] }[] };
    expect(r.resultados[0]!.porcentajeAsistencia).toBe(90); // el doble del LMS dice 99,9: se ignora
    // Hallazgo 3: las listas salen de clasificarFaltas (el doble no tiene justificaciones ni solicitudes: la falta está sin justificar).
    expect(r.resultados[0]).toMatchObject({ sinJustificar: ['2026-03-11'], enRevision: [], cantidadSinJustificar: 1, cantidadEnRevision: 0 });
  });

  it('notas: promedios por curso, por bimestre y tendencia', () => {
    const r = resumirNotas(NOTAS);
    expect(r.promedioGeneral).toBe(12.1);
    expect(r.cursos).toEqual([
      { curso: 'Álgebra', promedio: 9.3, evaluaciones: 4, porBimestre: [{ bimestre: 1, promedio: 9 }, { bimestre: 2, promedio: 9.5 }], tendencia: 'estable' },
      { curso: 'Aritmética', promedio: 15, evaluaciones: 4, porBimestre: [{ bimestre: 1, promedio: 13 }, { bimestre: 2, promedio: 17 }], tendencia: 'mejora' },
    ]);
  });

  it('fortalezas y debilidades por tema (escala vigesimal, aprobatorio 11)', () => {
    const r = fortalezasYDebilidades(NOTAS);
    expect(r.fortalezas.map((t) => [t.tema, t.promedio])).toEqual([['Divisibilidad', 17]]);
    expect(r.debilidades.map((t) => [t.tema, t.promedio])).toEqual([['Polinomios', 9], ['Factorización', 9.5]]);
  });

  it('verificarCifras marca porcentajes y promedios que no salen de las herramientas', () => {
    const cifras = [90, 85, 12.1];
    expect(verificarCifras('Ana tiene 90 % de asistencia y promedio 12,1.', cifras).noRespaldadas).toEqual([]);
    expect(verificarCifras('Ana tiene 95 % de asistencia y Luis 85%.', cifras).noRespaldadas).toEqual(['95 %']);
    expect(verificarCifras('Promedio 13,4 en total.', cifras).noRespaldadas).toEqual(['13,4']);
  });
});
