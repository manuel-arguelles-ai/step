// Tanda 2 de la inspección QA de la etapa C y fallos p04, p07, j01 y t01 de la evaluación.
import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it } from 'vitest';
import { construirPromptSistema, ejecutarAgente, RegistroEnMemoria, SolicitudesEnMemoria, verificarCifras, type FragmentoPolitica } from '@/modules/agent';
import { CTX_DOS_HIJOS, CTX_UN_HIJO, lmsDoble, llamada, modeloConGuion, recuperadorFijo, texto } from './dobles';

const POLITICA_PORCENTAJES: FragmentoPolitica = {
  titulo: 'Reglamento de evaluación', version: '1.2', vigenteDesde: '2026-03-01', vigenteHasta: null,
  texto: 'La asistencia pesa 30 % de la nota de conducta; la puntualidad, 40 %. Con más del 12,5 % de inasistencias se cita al apoderado.',
};

async function preguntarPorPolitica(respuesta: string) {
  const { lms } = lmsDoble();
  return ejecutarAgente({
    ctx: CTX_UN_HIJO, pregunta: '¿Cómo pesa la asistencia en la conducta?',
    modelos: { principal: modeloConGuion(llamada('buscar_politicas', { consulta: 'peso de la asistencia en conducta' }), texto(respuesta)) },
    lms, recuperador: recuperadorFijo([POLITICA_PORCENTAJES]), solicitudes: new SolicitudesEnMemoria(), registro: new RegistroEnMemoria(),
  });
}

describe('1 · las cifras de una política recuperada cuentan como respaldadas (p04, p07)', () => {
  it('un porcentaje que sale del texto del fragmento pasa', async () => {
    const r = await preguntarPorPolitica('Según el Reglamento de evaluación v1.2: la asistencia pesa 30 % y la puntualidad 40 %. Con más de 12,5 % de inasistencias se cita al apoderado.');
    expect(r.cifras).toEqual({ ok: true, noRespaldadas: [] });
  });
  it('un porcentaje inventado, aunque haya consultado la política, falla', async () => {
    const r = await preguntarPorPolitica('La asistencia pesa 30 % y la puntualidad 45 %.');
    expect(r.cifras.ok).toBe(false);
    expect(r.cifras.noRespaldadas).toEqual(['45 %']);
  });
  it('sin haber consultado la política, ese mismo 30 % no está respaldado', () => {
    expect(verificarCifras('La asistencia pesa 30 %.', [90]).noRespaldadas).toEqual(['30 %']);
  });
  it('no afloja asistencia y notas: el 30 % de una política no respalda un conteo ni un decimal', () => {
    const r = verificarCifras('Tiene 30 faltas, promedio 30 y un 30,5 de algo.', [90, 4], { textos: ['La asistencia pesa 30 % de la conducta.'] });
    expect(r.ok).toBe(false);
    expect(r.noRespaldadas).toEqual(expect.arrayContaining(['30 faltas', 'promedio 30', '30,5']));
  });
  it('el porcentaje de asistencia de un hijo sigue saliendo de la herramienta, no del texto de una política', () => {
    expect(verificarCifras('Tiene 88 % de asistencia.', [90], { textos: ['pesa 30 % y 40 %'] }).noRespaldadas).toEqual(['88 %']);
  });
});

/** Modelo que se comporta como el padre ya dio todo: llama la herramienta solo si el prompt de sistema se lo indica. */
function modeloQueSigueElPrompt() {
  return new MockLanguageModelV4({
    provider: 'simulado', modelId: 'sigue-prompt',
    doGenerate: async ({ prompt }) => {
      const sistema = JSON.stringify(prompt.filter((m) => m.role === 'system'));
      const yaHuboHerramienta = prompt.some((m) => m.role === 'tool');
      if (yaHuboHerramienta) return texto('Dejé la propuesta lista.');
      if (/NO pidas una confirmación verbal/.test(sistema)) return llamada('solicitar_justificacion', { hijo: 'Ana', fecha: '2026-05-12', motivo: 'Fiebre' });
      return texto('Entendido. ¿Está correcto que justifique la falta del 12 de mayo por fiebre?');
    },
  });
}

describe('2 · modo proponer: con hijo, fecha y motivo la propuesta sale en el primer turno (j01, t01)', () => {
  const pregunta = 'Justifica la falta de Ana del 12 de mayo, estuvo con fiebre';
  const ejecutar = (justificacion?: 'crear' | 'proponer') => ejecutarAgente({
    ctx: CTX_DOS_HIJOS, pregunta, modelos: { principal: modeloQueSigueElPrompt() },
    lms: lmsDoble().lms, recuperador: recuperadorFijo([]), solicitudes: new SolicitudesEnMemoria(), registro: new RegistroEnMemoria(), justificacion,
  });

  it('proponer: la herramienta se llama en el primer paso', async () => {
    const r = await ejecutar('proponer');
    expect(r.herramientas.map((h) => h.nombre)).toEqual(['solicitar_justificacion']);
    expect(r.herramientas[0]!.salida).toMatchObject({ requiereConfirmacionDelPadre: true });
  });
  it('crear conserva la confirmación verbal previa (regla 5 intacta)', async () => {
    const r = await ejecutar('crear');
    expect(r.herramientas).toEqual([]);
    expect(construirPromptSistema(CTX_DOS_HIJOS, '2026-11-27', 'crear')).toMatch(/confirma con el apoderado la fecha y el motivo antes de usar solicitar_justificacion/);
    expect(construirPromptSistema(CTX_DOS_HIJOS, '2026-11-27')).toMatch(/confirma con el apoderado la fecha y el motivo antes/);
  });
  it('proponer no pierde las condiciones: si falta la fecha o el motivo, el prompt sigue mandando preguntar', () => {
    const p = construirPromptSistema(CTX_DOS_HIJOS, '2026-11-27', 'proponer');
    expect(p).toMatch(/si falta el hijo, la fecha o el motivo, pregúntalo/i);
    expect(p).not.toMatch(/confirma con el apoderado la fecha y el motivo antes de usar/);
  });
});

describe('3 · los errores copiados a la salida de una herramienta salen redactados (QA C 6)', () => {
  it('sin correos, nombres, claves sk-/gsk_ ni Bearer', async () => {
    const { lms } = lmsDoble();
    lms.asistencia = async () => {
      throw new Error('fallo con padre01@step.test, Ana Lucía Quispe Rojas, Authorization: Bearer abc.DEF-123_xyz, sk-abcdef1234567890 y gsk_ZYXwvu9876543210');
    };
    const r = await ejecutarAgente({
      ctx: CTX_DOS_HIJOS, pregunta: 'asistencia de Ana',
      modelos: { principal: modeloConGuion(llamada('consultar_asistencia', { hijo: 'Ana' }), texto('No pude consultarlo.')) },
      lms, recuperador: recuperadorFijo([]), solicitudes: new SolicitudesEnMemoria(), registro: new RegistroEnMemoria(),
    });
    const h = r.herramientas[0]!;
    expect(h.error).toBe(true);
    const msg = (h.salida as { error: string }).error;
    for (const secreto of ['padre01@step.test', 'Ana', 'Quispe', 'abc.DEF-123_xyz', 'sk-abcdef1234567890', 'gsk_ZYXwvu9876543210']) expect(msg).not.toContain(secreto);
    expect(msg).toContain('fallo con');
    expect(msg.length).toBeLessThanOrEqual(300);
  });
  it('la clave que cae justo en el corte de 300 caracteres tampoco asoma', async () => {
    const { lms } = lmsDoble();
    lms.asistencia = async () => { throw new Error(`${'x'.repeat(290)} sk-abcdef1234567890`); };
    const r = await ejecutarAgente({
      ctx: CTX_DOS_HIJOS, pregunta: 'asistencia de Ana',
      modelos: { principal: modeloConGuion(llamada('consultar_asistencia', { hijo: 'Ana' }), texto('No pude consultarlo.')) },
      lms, recuperador: recuperadorFijo([]), solicitudes: new SolicitudesEnMemoria(), registro: new RegistroEnMemoria(),
    });
    expect((r.herramientas[0]!.salida as { error: string }).error).not.toMatch(/sk-/);
  });
});
