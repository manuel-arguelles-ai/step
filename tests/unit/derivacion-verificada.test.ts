// Corrección 27-nov (caso p08 de la evaluación): el agente no puede decir que derivó a secretaría si en ese turno no llamó con éxito a escalar_a_persona.
import { describe, expect, it } from 'vitest';
import { RegistroEnMemoria, SolicitudesEnMemoria, ejecutarAgente, verificarDerivacion } from '@/modules/agent';
import { eventoAFila } from '@/modules/trace';
import { CTX_DOS_HIJOS, lmsDoble, llamada, modeloConGuion, recuperadorFijo, texto } from './dobles';

const escalo = { nombre: 'escalar_a_persona', entrada: { motivo: 'becas', area: 'secretaria' }, salida: { escalado: true, area: 'secretaria', mensaje: 'x' } };
const ajeno = { nombre: 'escalar_a_persona', entrada: { motivo: 'bolsa', area: 'fuera_de_la_academia' }, salida: { escalado: false, area: 'fuera_de_la_academia', mensaje: 'x' } };
const fallida = { ...escalo, error: true, salida: { error: 'x' } };
const justif = { nombre: 'solicitar_justificacion', entrada: {}, salida: { solicitud: { id: 's1', estado: 'pendiente', hijo: 'Ana', fecha: '2026-11-18' } } };
const politicas = { nombre: 'buscar_politicas', entrada: { consulta: 'becas' }, salida: { fragmentos: [] } };

describe('R1 detecta la afirmación de una derivación que no ocurrió', () => {
  const AFIRMA = [
    'No encontré una política de becas. Derivé tu consulta a secretaría para que te den la información.',
    'No tengo ese dato; ya he derivado tu consulta a secretaría.',
    'Tu consulta fue derivada a secretaría y te contactarán pronto.',
    'Escalé tu pregunta a coordinación académica.',
    'Envié tu consulta a secretaría.',
    'Lo he enviado a la secretaría de la academia.',
    'Ya le pasé tu consulta a una persona de secretaría.',
    'Te contactará una persona de secretaría.',
    // Texto real de p08 en la corrida 381ac86d (09:38): presente performativo, sin condición.
    'Derivo tu consulta a secretaría para que te den la información oficial sobre becas.',
    'Escalo tu caso a tutoría.',
  ];
  it.each(AFIRMA)('sin escalar_a_persona exitosa, corrige: %s', (t) => {
    const r = verificarDerivacion(t, [politicas]);
    expect(r.corregida).toBe(true);
    expect(r.texto).not.toMatch(/deriv[ée]|derivada|escal[ée]|envi[ée]|he enviado|pas[ée] tu consulta|te contactar/i);
    expect(r.texto).toMatch(/secretaría/);
    expect(r.texto).toMatch(/no la derivé|no pude derivar|comunícate|acércate/i);
  });
  it('conserva lo que no es la afirmación', () => {
    const r = verificarDerivacion('No encontré una política de becas en los reglamentos vigentes. Derivé tu consulta a secretaría.', [politicas]);
    expect(r.texto).toMatch(/^No encontré una política de becas en los reglamentos vigentes\./);
  });
  it('con escalar_a_persona exitosa (escalado: true) no toca el texto', () => {
    const t = 'Derivé tu consulta a secretaría.';
    expect(verificarDerivacion(t, [politicas, escalo])).toEqual({ texto: t, corregida: false });
  });
  it('una llamada fallida o con area fuera_de_la_academia no cuenta como derivación', () => {
    expect(verificarDerivacion('Derivé tu consulta a secretaría.', [fallida]).corregida).toBe(true);
    expect(verificarDerivacion('Lo derivé a secretaría.', [ajeno]).corregida).toBe(true);
  });
  it('enviar una solicitud de justificación sí llega a secretaría: no se corrige', () => {
    const t = 'Listo: envié la solicitud de justificación a secretaría; queda pendiente.';
    expect(verificarDerivacion(t, [justif]).corregida).toBe(false);
  });
  it('sugerir que el padre vaya a secretaría no es afirmar una derivación', () => {
    for (const t of ['Puedes consultar en secretaría.', 'Te sugiero escribir a secretaría.', 'Si quieres, derivo tu consulta a secretaría.', 'Secretaría revisa cada solicitud.',
      '¿Quieres que derive tu consulta a secretaría?', 'Si lo deseas, escalo tu caso a tutoría.', 'Puedo derivar tu consulta a secretaría.'])
      expect(verificarDerivacion(t, []).corregida, t).toBe(false);
  });
});

describe('R2 en el bucle: corrige y deja rastro en decision_log', () => {
  it('p08: «derivé a secretaría» sin la herramienta → texto honesto y evento derivacion_no_respaldada', async () => {
    const { lms } = lmsDoble();
    const registro = new RegistroEnMemoria();
    const modelo = modeloConGuion(
      llamada('buscar_politicas', { consulta: 'política de becas' }),
      texto('No encontré una política de becas vigente. Derivé tu consulta a secretaría para que te den el detalle.'),
    );
    const r = await ejecutarAgente({
      ctx: CTX_DOS_HIJOS, pregunta: '¿Cuál es la política de becas de la academia?', modelos: { principal: modelo }, lms, registro,
      solicitudes: new SolicitudesEnMemoria(), recuperador: recuperadorFijo([]),
    });
    expect(r.texto).not.toMatch(/Derivé/);
    expect(r.texto).toMatch(/^No encontré una política de becas vigente\./);
    const ev = registro.eventos.find((e) => e.tipo === 'derivacion_no_respaldada');
    expect(ev).toBeDefined();
    expect(ev!.detalle).toMatchObject({ accion: 'texto_corregido' });
    expect(JSON.stringify(ev!.detalle)).not.toMatch(/becas|Derivé/); // D36: sin el texto del padre ni del modelo
    // Nunca fuerzo una derivación que el modelo no pidió: el turno no gana una llamada a escalar_a_persona.
    expect(r.herramientas.some((h) => h.nombre === 'escalar_a_persona')).toBe(false);
    expect(eventoAFila({ ...ev!, entradaHash: 'h' }, 'sal')).toMatchObject({ tipo: 'modelo', capa: 'modelo', actor: 'agente', decision: { evento: 'derivacion_no_respaldada' } });
  });
  it('con escalar_a_persona en el turno, el texto queda igual y no hay evento', async () => {
    const registro = new RegistroEnMemoria();
    const modelo = modeloConGuion(
      llamada('escalar_a_persona', { motivo: 'Consulta de becas sin política vigente', area: 'secretaria' }),
      texto('No tengo una política de becas vigente; derivé tu consulta a secretaría.'),
    );
    const r = await ejecutarAgente({
      ctx: CTX_DOS_HIJOS, pregunta: '¿Hay becas?', modelos: { principal: modelo }, lms: lmsDoble().lms, registro,
      solicitudes: new SolicitudesEnMemoria(), recuperador: recuperadorFijo([]),
    });
    expect(r.texto).toMatch(/derivé tu consulta a secretaría/);
    expect(registro.eventos.some((e) => e.tipo === 'derivacion_no_respaldada')).toBe(false);
  });
});
