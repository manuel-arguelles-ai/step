// 009 · cierre de la inspección QA de la etapa E (H1 a H4, H8 y mutaciones M-C a M-G).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InMemorySpanExporter } from '@opentelemetry/sdk-trace-base';
import { RegistroEnMemoria, SolicitudesEnMemoria, ejecutarAgente, type EventoDecision, type TipoEvento } from '@/modules/agent';
import { crearTrazador, eventoAFila, redactar, registroDecisionesPg, salDeHash } from '@/modules/trace';
import { CTX_DOS_HIJOS, lmsDoble, llamada, modeloConGuion, modeloQueFalla, recuperadorFijo, texto } from './dobles';

const PROTEGIDOS = ['Ana Lucía Quispe Rojas', 'Ana', 'Lucía', 'Quispe', 'Rojas', 'Anita', 'Rosa Quispe Díaz', 'Rosa', 'Díaz', 'padre01@step.test'];

describe('H1 redacción robusta', () => {
  it('sin tildes y en cualquier mayúscula: «Lucia Quispe» y «ANA LUCIA»', () => {
    expect(redactar('Lucia Quispe', PROTEGIDOS)).toBe('[nombre] [nombre]');
    expect(redactar('hola ANA LUCIA, qué tal', PROTEGIDOS)).toBe('hola [nombre] [nombre], qué tal');
  });
  it('«Quíspe» con la tilde como marca combinada (NFD) también se redacta, y el resto del texto queda intacto', () => {
    expect(redactar('el apellido Quíspe es de Ana', PROTEGIDOS)).toBe('el apellido [nombre] es de [nombre]');
  });
  it('lo mismo al revés: la lista protegida sin tilde y el texto con ella', () => {
    expect(redactar('Lucía', ['lucia'])).toBe('[nombre]');
  });
  it('un carácter de ancho cero dentro del nombre no lo esconde', () => {
    expect(redactar('A​na y Qui‍spe', PROTEGIDOS)).toBe('[nombre] y [nombre]');
  });
  it('el nombre del apoderado: «Soy Rosa Quispe»', () => {
    const r = redactar('Soy Rosa Quispe, la mamá', PROTEGIDOS);
    expect(r).not.toMatch(/Rosa|Quispe/);
    expect(r).toContain('la mamá');
  });
  it('DNI (8) y teléfono (9, también con espacios) se redactan; 10 dígitos o 7 no', () => {
    expect(redactar('Mi DNI es 72345678', [])).toBe('Mi DNI es [número]');
    expect(redactar('llámame al 987654321 o al 987 654 321', [])).toBe('llámame al [número] o al [número]');
    expect(redactar('código 1234567890 y 1234567', [])).toBe('código 1234567890 y 1234567');
  });
  it('M-F: «Analizar» y «banana» NO se redactan (límite de palabra tras normalizar)', () => {
    expect(redactar('Analizar la banana de Ana', PROTEGIDOS)).toBe('Analizar la banana de [nombre]');
    expect(redactar('Anális de Lucíana', PROTEGIDOS)).toBe('Anális de Lucíana');
  });
  it('límite documentado: un diminutivo que no está en la lista no se redacta («Anito»)', () => {
    expect(redactar('Anito', PROTEGIDOS)).toBe('Anito');
  });
  it('el correo sigue saliendo como [correo]', () => {
    expect(redactar('a padre01@step.test', PROTEGIDOS)).toBe('a [correo]');
  });
});

describe('H2 sal del HMAC', () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  it('salDeHash: en producción sin STEP_HASH_SAL lanza; con ella la usa; fuera de producción hay valor por defecto', () => {
    expect(() => salDeHash({ NODE_ENV: 'production' })).toThrow(/STEP_HASH_SAL/);
    expect(salDeHash({ NODE_ENV: 'production', STEP_HASH_SAL: 'x' })).toBe('x');
    expect(salDeHash({ NODE_ENV: 'development' })).toBe('step-dev-sal');
    expect(salDeHash({ NODE_ENV: 'test' })).toBe('step-dev-sal');
  });
  it('los tres sitios (trazador, decision_log y bucle) fallan en cerrado en producción', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('STEP_HASH_SAL', '');
    expect(() => crearTrazador({ exportador: new InMemorySpanExporter() })).toThrow(/STEP_HASH_SAL/);
    expect(() => registroDecisionesPg({} as never)).toThrow(/STEP_HASH_SAL/);
    const d = lmsDoble();
    await expect(ejecutarAgente({
      ...d, ctx: CTX_DOS_HIJOS, registro: new RegistroEnMemoria(), solicitudes: new SolicitudesEnMemoria(), recuperador: recuperadorFijo([]),
      pregunta: 'hola', modelos: { principal: modeloConGuion(texto('Hola.')) },
    })).rejects.toThrow(/STEP_HASH_SAL/);
  });
});

describe('H3 error del proveedor en el evento respaldo', () => {
  it('lleva solo clase y código; ni el correo ni el nombre del mensaje llegan al registro', async () => {
    const d = lmsDoble();
    const registro = new RegistroEnMemoria();
    await ejecutarAgente({
      ...d, ctx: CTX_DOS_HIJOS, registro, solicitudes: new SolicitudesEnMemoria(), recuperador: recuperadorFijo([]),
      pregunta: 'hola', nombreApoderado: 'Rosa Quispe Díaz',
      modelos: { principal: modeloQueFalla('DeepSeek 503 para padre01@step.test sobre Ana Lucía Quispe Rojas y Rosa Díaz'), respaldo: modeloConGuion(texto('Hola.')) },
    });
    const ev = registro.eventos.filter((x) => x.tipo === 'respaldo');
    expect(ev.length).toBeGreaterThan(0);
    const todo = JSON.stringify(ev.map((x) => x.detalle));
    expect(todo).not.toMatch(/@|Ana|Quispe|Rosa|Díaz|padre01/);
    expect(ev[0]!.detalle.error).toBe('Error:503');
  });
});

describe('H1 en el bucle: el nombre del apoderado no llega a Jev ni a la traza', () => {
  it('«Soy Rosa Quispe» sale redactado de las trazas', async () => {
    const exp = new InMemorySpanExporter();
    const d = lmsDoble();
    await ejecutarAgente({
      ...d, ctx: CTX_DOS_HIJOS, registro: new RegistroEnMemoria(), solicitudes: new SolicitudesEnMemoria(), recuperador: recuperadorFijo([]),
      pregunta: 'Soy Rosa Díaz, DNI 72345678', nombreApoderado: 'Rosa Díaz', modelos: { principal: modeloConGuion(texto('Listo.')) },
      trazador: crearTrazador({ exportador: exp, sal: 's' }),
    });
    const todo = JSON.stringify(exp.getFinishedSpans().map((s) => s.attributes));
    expect(todo).not.toMatch(/Rosa|Díaz|72345678/);
  });
});

describe('H8 actor y tipo en eventoAFila', () => {
  const ev = (tipo: TipoEvento, extra: Partial<EventoDecision> = {}): EventoDecision => ({
    traceId: CTX_DOS_HIJOS.traceId, instante: '2026-11-27T10:00:00.000Z', tipo, apoderadoId: CTX_DOS_HIJOS.apoderadoId, sesionTipo: 'prueba', detalle: {}, ...extra,
  });
  it('una abstención sin herramienta es del enrutador: tipo ruteo, capa y actor jev', () => {
    expect(eventoAFila(ev('abstencion'), 's')).toMatchObject({ tipo: 'ruteo', capa: 'jev', actor: 'jev' });
  });
  it('una abstención por escalar_a_persona es de la herramienta, actor agente', () => {
    expect(eventoAFila(ev('abstencion', { herramienta: 'escalar_a_persona' }), 's')).toMatchObject({ tipo: 'herramienta', capa: 'herramienta', actor: 'agente' });
  });
  it('mensaje_enviado: actor apoderado (lo confirma él); solicitud_creada: agente; ruteo: jev', () => {
    expect(eventoAFila(ev('mensaje_enviado'), 's')).toMatchObject({ tipo: 'escritura', capa: 'escritura', actor: 'apoderado' });
    expect(eventoAFila(ev('solicitud_creada'), 's')).toMatchObject({ tipo: 'escritura', actor: 'agente' });
    expect(eventoAFila(ev('ruteo'), 's')).toMatchObject({ tipo: 'ruteo', actor: 'jev' });
  });
  it('modelo y respaldo: actor agente, capa modelo; herramienta: tipo herramienta', () => {
    expect(eventoAFila(ev('modelo'), 's')).toMatchObject({ tipo: 'modelo', capa: 'modelo', actor: 'agente' });
    expect(eventoAFila(ev('respaldo'), 's')).toMatchObject({ tipo: 'modelo', capa: 'modelo', actor: 'agente' });
    expect(eventoAFila(ev('error_herramienta'), 's')).toMatchObject({ tipo: 'herramienta', capa: 'herramienta', actor: 'agente' });
  });
  it('modo: un ruteo con modo jev en el detalle lo hereda; sin él, modelo', () => {
    expect(eventoAFila(ev('ruteo', { detalle: { modo: 'jev' } }), 's').modo).toBe('jev');
    expect(eventoAFila(ev('ruteo', { detalle: { modo: 'modelo' } }), 's').modo).toBe('modelo');
    expect(eventoAFila(ev('modelo', { detalle: { modo: 'jev' } }), 's').modo).toBe('modelo');
  });
});

describe('M-C, M-D, M-E, M-G spans sin datos personales', () => {
  const CORREO = CTX_DOS_HIJOS.emailApoderado;
  it('un error de herramienta con correo y nombre en el mensaje sale redactado en el span (status y error.tipo)', async () => {
    const exp = new InMemorySpanExporter();
    const d = lmsDoble();
    d.lms.asistencia = async () => { throw new Error(`fallo con ${CORREO} sobre Ana Lucía Quispe Rojas, DNI 72345678`); };
    await expect(ejecutarAgente({
      ...d, ctx: CTX_DOS_HIJOS, registro: new RegistroEnMemoria(), solicitudes: new SolicitudesEnMemoria(), recuperador: recuperadorFijo([]),
      pregunta: 'asistencia', modelos: { principal: modeloConGuion(llamada('consultar_asistencia', { hijo: 'Ana' }), texto('x')) },
      trazador: crearTrazador({ exportador: exp, sal: 's' }),
    })).resolves.toBeDefined();
    const s = exp.getFinishedSpans().find((x) => x.name === 'tool.consultar_asistencia')!;
    expect(s.status.code).toBe(2);
    expect(s.status.message).toContain('[correo]');
    expect(s.status.message).toContain('[nombre]');
    expect(s.status.message).not.toMatch(/@|Ana|Quispe|72345678/);
    expect(s.attributes['error.tipo']).toBe('Error');
  });
  it('un atributo de span con correo y nombre sale redactado, y los números no se tocan', async () => {
    const exp = new InMemorySpanExporter();
    const t = crearTrazador({ exportador: exp, sal: 's' });
    const turno = t.iniciarTurno({
      traceId: CTX_DOS_HIJOS.traceId, conversacionId: 'c', apoderadoId: CTX_DOS_HIJOS.apoderadoId, sesionTipo: 'prueba', pregunta: 'hola',
      datosProtegidos: ['Ana Lucía Quispe Rojas', 'Ana', CORREO], promptVersion: 'v',
    });
    turno.span('x', 'CHAIN', 'entrada', { 'step.nota': `escribe a ${CORREO} sobre ANA`, 'step.n': 7, 'step.ok': true }).fin({ atributos: { 'step.salida': `Quíspe y ${CORREO}` } });
    turno.fin({});
    await t.vaciar();
    const s = exp.getFinishedSpans().find((x) => x.name === 'x')!;
    expect(s.attributes['step.nota']).toBe('escribe a [correo] sobre [nombre]');
    expect(s.attributes['step.n']).toBe(7);
    expect(s.attributes['step.ok']).toBe(true);
    expect(s.attributes['step.salida']).not.toContain(CORREO);
    expect(s.attributes['step.salida']).toContain('[correo]');
  });
});
