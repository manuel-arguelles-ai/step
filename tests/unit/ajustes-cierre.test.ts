// 007 R16 a R18 y 008 R13 a R15: ajustes de cierre (juez de diseño 2 y hallazgos de K).
import { describe, expect, it } from 'vitest';
import {
  PROMPT_SISTEMA_VERSION, RegistroEnMemoria, SolicitudesEnMemoria, construirPromptSistema, crearHerramientas, ejecutarAgente, resolverHijos,
  type ContextoAgente,
} from '@/modules/agent';
import { crearEnrutador, type ClienteJev } from '@/modules/intent-router';
import { fechaEnFrase, fechaLarga, fechasLegibles } from '@/modules/formato';
import { hijoContexto, modeloSimulado } from '@/modules/portal';
import { textoFaltas } from '@/components/formato';
import type { AlumnoLms } from '@/modules/lms';
import { CTX_DOS_HIJOS, lmsDoble, llamada, modeloConGuion, recuperadorFijo, texto } from './dobles';

const ISO = /\d{4}-\d{2}-\d{2}/;

describe('R16 fechas legibles', () => {
  it('fechaEnFrase escribe «martes 6 de octubre» (sin coma, para ir dentro de una frase)', () => {
    expect(fechaEnFrase('2026-10-06')).toBe('martes 6 de octubre');
    expect(fechaLarga('2026-10-06')).toBe('martes, 6 de octubre');
  });

  it('fechasLegibles reescribe cada fecha ISO válida y deja lo demás igual', () => {
    expect(fechasLegibles('Faltó el 2026-10-06 y el 2026-11-02.')).toBe('Faltó el martes 6 de octubre y el lunes 2 de noviembre.');
    expect(fechasLegibles('Sin fechas: 90,0 % y 3 faltas.')).toBe('Sin fechas: 90,0 % y 3 faltas.');
    expect(fechasLegibles('código 2026-13-45')).toBe('código 2026-13-45');
  });

  it('la respuesta del agente nunca muestra AAAA-MM-DD aunque el modelo la escriba', async () => {
    const d = lmsDoble();
    const r = await ejecutarAgente({
      ctx: CTX_DOS_HIJOS, pregunta: '¿Cuándo faltó Ana?', lms: d.lms, recuperador: recuperadorFijo([]), solicitudes: new SolicitudesEnMemoria(),
      registro: new RegistroEnMemoria(), modelos: { principal: modeloConGuion(texto('Ana faltó el 2026-05-12, sin justificar.')) },
    });
    expect(r.texto).not.toMatch(ISO);
    expect(r.texto).toContain('martes 12 de mayo');
  });

  it('el día de la semana que escribe el modelo se corrige en el servidor (DeepSeek escribió «lunes 15 de octubre de 2026», que es jueves)', () => {
    expect(fechasLegibles('Tiene una falta del lunes 15 de octubre de 2026 en revisión.', '2026-11-27')).toBe('Tiene una falta del jueves 15 de octubre de 2026 en revisión.');
    expect(fechasLegibles('Faltó el Lunes 15 de octubre.', '2026-11-27')).toBe('Faltó el Jueves 15 de octubre.');
    expect(fechasLegibles('Faltó el martes 18 de agosto.', '2026-11-27')).toBe('Faltó el martes 18 de agosto.');
    // Sin año, una fecha que quedaría en el futuro es del año anterior: 10 de diciembre pedido en noviembre de 2026 es 2025 (miércoles).
    expect(fechasLegibles('el lunes 10 de diciembre', '2026-11-27')).toBe('el miércoles 10 de diciembre');
  });

  it('una fecha ISO de otro año lleva el año, y un día de la semana delante no se duplica', () => {
    expect(fechasLegibles('Faltó el 2025-12-10.', '2026-11-27')).toBe('Faltó el miércoles 10 de diciembre de 2025.');
    expect(fechasLegibles('Faltó el martes 2026-10-06.', '2026-11-27')).toBe('Faltó el martes 6 de octubre.');
    expect(fechasLegibles('Faltó el lunes, 2026-10-06.', '2026-11-27')).toBe('Faltó el martes 6 de octubre.');
  });

  it('el agente corrige un día de la semana equivocado con la fecha de hoy del turno', async () => {
    const d = lmsDoble();
    const r = await ejecutarAgente({
      ctx: CTX_DOS_HIJOS, pregunta: '¿Cuándo faltó Ana?', lms: d.lms, recuperador: recuperadorFijo([]), solicitudes: new SolicitudesEnMemoria(), hoy: '2026-11-27',
      registro: new RegistroEnMemoria(), modelos: { principal: modeloConGuion(texto('Ana faltó el lunes 15 de octubre.')) },
    });
    expect(r.texto).toBe('Ana faltó el jueves 15 de octubre.');
  });

  it('el prompt pide copiar la fecha AAAA-MM-DD sin calcular el día de la semana (lo pone el servidor)', () => {
    const p = construirPromptSistema(CTX_DOS_HIJOS, '2026-11-27');
    expect(p).toMatch(/no calcules (tú )?el día de la semana/i);
  });

  it('el prompt de sistema manda escribir fechas legibles, da hoy legible y sube la versión', () => {
    const p = construirPromptSistema(CTX_DOS_HIJOS, '2026-11-27');
    expect(p).toMatch(/martes 6 de octubre/);
    expect(p).toMatch(/viernes 27 de noviembre de 2026/);
    // .3 en los ajustes de cierre; .4 en las correcciones tras K (R22); desde 016 el texto vive en prompts/agente-padres y la .4 quedó retirada.
    expect(PROMPT_SISTEMA_VERSION).toMatch(/^2026-11-27\.\d+$/);
    expect(PROMPT_SISTEMA_VERSION).not.toBe('2026-11-27.4');
  });

  it('el modelo simulado propone la justificación con la fecha legible', async () => {
    const m = modeloSimulado(CTX_DOS_HIJOS, '2026-11-27');
    const r = await m.doGenerate({
      prompt: [
        { role: 'user', content: [{ type: 'text', text: 'Quiero justificar la falta de Ana del 2026-10-06 por una cita' }] },
        { role: 'tool', content: [{ type: 'tool-result', toolName: 'solicitar_justificacion', output: { type: 'json', value: { propuesta: { hijo: 'Ana Lucía Quispe Rojas', fecha: '2026-10-06', motivo: 'una cita' } } } }] },
      ],
    } as never);
    const t = (r.content[0] as { text: string }).text;
    expect(t).not.toMatch(ISO);
    expect(t).toContain('martes 6 de octubre');
  });
});

function jev(categoria: string, probabilidad = 0.97): ClienteJev {
  return { async clasificar() { return { categoria, probabilidad, probabilidades: { [categoria]: probabilidad } }; } };
}
async function abstencionDirecta(pregunta: string) {
  const d = lmsDoble();
  const registro = new RegistroEnMemoria();
  const r = await ejecutarAgente({
    ctx: CTX_DOS_HIJOS, pregunta, lms: d.lms, recuperador: recuperadorFijo([]), solicitudes: new SolicitudesEnMemoria(), registro,
    modelos: { principal: modeloConGuion() }, enrutador: crearEnrutador({ jev: jev('fuera_de_alcance') }),
  });
  return { r, registro };
}

describe('R17 abstención honesta', () => {
  it('fuera de la academia (bolsa): cálido, ofrece lo que sí hace y NO deriva a secretaría', async () => {
    const { r, registro } = await abstencionDirecta('¿En qué acciones de la bolsa me conviene invertir?');
    expect(r.texto).not.toMatch(/secretar/i);
    expect(r.texto).toMatch(/asistencia|notas/i);
    expect(registro.eventos.find((e) => e.tipo === 'abstencion')?.detalle).toMatchObject({ area: 'fuera_de_la_academia' });
  });

  it('tema de la academia que no resuelve (pensión): deriva a secretaría', async () => {
    const { r, registro } = await abstencionDirecta('¿Cuánto debo de la pensión de setiembre?');
    expect(r.texto).toMatch(/secretar/i);
    expect(registro.eventos.find((e) => e.tipo === 'abstencion')?.detalle).toMatchObject({ area: 'secretaria' });
  });

  it('escalar_a_persona con area fuera_de_la_academia no escala ni nombra a secretaría', async () => {
    const registro = new RegistroEnMemoria();
    const tools = crearHerramientas({ ctx: CTX_DOS_HIJOS, lms: lmsDoble().lms, recuperador: recuperadorFijo([]), solicitudes: new SolicitudesEnMemoria(), registro });
    const s = await (tools.escalar_a_persona as unknown as { execute: (e: unknown, o: unknown) => Promise<Record<string, unknown>> })
      .execute({ motivo: 'inversiones en bolsa', area: 'fuera_de_la_academia' }, { toolCallId: 't', messages: [] });
    expect(s.escalado).toBe(false);
    expect(String(s.mensaje)).not.toMatch(/secretar/i);
    expect(registro.eventos.some((e) => e.tipo === 'abstencion')).toBe(true);
  });

  it('el prompt distingue los dos casos', () => {
    const p = construirPromptSistema(CTX_DOS_HIJOS, '2026-11-27');
    expect(p).toMatch(/fuera_de_la_academia/);
    expect(p).toMatch(/no derives a secretaría/i);
  });
});

// Hermanos de prueba: Ana (F, 2009), Luis (M, 2011), Sofía (F, 2013).
const TRES: ContextoAgente = {
  ...CTX_DOS_HIJOS,
  hijos: [
    { alumnoId: 'alu-01', nombre: 'Ana Lucía Quispe Rojas', alias: ['Ana'], nacimiento: '2009-04-10', sexo: 'F' },
    { alumnoId: 'alu-02', nombre: 'Luis Alberto Quispe Rojas', alias: ['Luis'], nacimiento: '2011-08-01', sexo: 'M' },
    { alumnoId: 'alu-04', nombre: 'Sofía Quispe Rojas', alias: ['Sofía'], nacimiento: '2013-01-20', sexo: 'F' },
  ],
};
const DOS = { ...CTX_DOS_HIJOS, hijos: TRES.hijos.slice(0, 2) };
const id = (ctx: Pick<ContextoAgente, 'hijos'>, q: string) => {
  const r = resolverHijos(ctx, q);
  return r.tipo === 'ok' ? r.hijos.map((h) => h.alumnoId) : r.tipo;
};

describe('R18 (D32) «el mayor», «el menor», «mi hija», «mi hijo»', () => {
  it('hijoContexto pasa la fecha de nacimiento y el sexo del contrato del LMS', () => {
    const a = { id: 'alu-09', givenName: 'Rosa', familyName1: 'Paz', familyName2: 'Soto', sex: 'F', birthDate: '2010-02-03' } as unknown as AlumnoLms;
    expect(hijoContexto(a)).toMatchObject({ alumnoId: 'alu-09', nacimiento: '2010-02-03', sexo: 'F' });
  });

  it('con un hijo y una hija: mayor, menor, mi hija y mi hijo se resuelven en el servidor', () => {
    expect(id(DOS, 'el mayor')).toEqual(['alu-01']);
    expect(id(DOS, 'el menor')).toEqual(['alu-02']);
    expect(id(DOS, 'mi hija')).toEqual(['alu-01']);
    expect(id(DOS, 'mi hijo')).toEqual(['alu-02']);
    expect(id(DOS, 'la mayor')).toEqual(['alu-01']);
  });

  it('con tres: «la menor» es la hija menor, «mi hija mayor», «el menor de mis hijos»; «mi hija» sola es ambigua', () => {
    expect(id(TRES, 'la menor')).toEqual(['alu-04']);
    expect(id(TRES, 'mi hija mayor')).toEqual(['alu-01']);
    expect(id(TRES, 'el menor de mis hijos')).toEqual(['alu-04']);
    expect(id(TRES, 'Mi hijo')).toEqual(['alu-02']);
    expect(resolverHijos(TRES, 'mi hija')).toEqual({ tipo: 'aclaracion', opciones: ['Ana Lucía Quispe Rojas', 'Sofía Quispe Rojas'] });
  });

  it('mellizos o sin fecha de nacimiento: sigue preguntando', () => {
    const mellizos = { hijos: DOS.hijos.map((h) => ({ ...h, nacimiento: '2010-05-05' })) };
    expect(resolverHijos(mellizos, 'el mayor').tipo).toBe('aclaracion');
    expect(resolverHijos(CTX_DOS_HIJOS, 'el mayor').tipo).toBe('aclaracion');
    expect(resolverHijos(CTX_DOS_HIJOS, 'mi hija').tipo).toBe('aclaracion');
  });

  it('la herramienta resuelve «el mayor» sin que el modelo vea un id ni la fecha de nacimiento', async () => {
    const d = lmsDoble();
    const m = modeloConGuion(llamada('consultar_asistencia', { hijo: 'el mayor' }), texto('Listo.'));
    const r = await ejecutarAgente({
      ctx: DOS, pregunta: '¿Cómo va el mayor en asistencia?', lms: d.lms, recuperador: recuperadorFijo([]), solicitudes: new SolicitudesEnMemoria(),
      registro: new RegistroEnMemoria(), modelos: { principal: m },
    });
    expect(d.llamadas.filter((l) => l.metodo === 'asistencia').map((l) => l.alumnoId)).toEqual(['alu-01']);
    expect(r.herramientas[0]?.salida).toMatchObject({ resultados: [{ hijo: 'Ana Lucía Quispe Rojas' }] });
    expect(construirPromptSistema(DOS, '2026-11-27')).not.toMatch(/2009-04-10|alu-0/);
  });

  it('el modelo simulado reconoce «el mayor» como referencia al hijo', async () => {
    const r = await modeloSimulado(DOS, '2026-11-27').doGenerate({ prompt: [{ role: 'user', content: [{ type: 'text', text: '¿Cómo van las notas de mi hijo mayor?' }] }] } as never);
    const c = r.content.find((x) => x.type === 'tool-call') as { input: string };
    expect(JSON.parse(c.input)).toMatchObject({ hijo: 'mi hijo mayor' });
  });
});

describe('R15 opcionales del juez 2', () => {
  it('texto de faltas: «N faltas del año sin justificar · M en revisión»', () => {
    expect(textoFaltas(5, 1)).toBe('5 faltas del año sin justificar · 1 en revisión');
    expect(textoFaltas(1, 0)).toBe('1 falta del año sin justificar · 0 en revisión');
  });
});
