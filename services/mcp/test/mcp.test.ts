// 011 · Servidor MCP contra un lms-mock real, con cliente MCP en memoria.
import { beforeAll, describe, expect, inject, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { crearClienteLms, type ClienteLms } from '../../../src/modules/lms/index';
import { crearServidorStep, type EventoMcp } from '../src/servidor';
import { AlmacenBorradores, VIGENCIA_MS } from '../src/confirmaciones';

let lms: ClienteLms;
let hijosPropios: { id: string; givenName: string; familyName1: string }[];
let hijosAjenos: { id: string; givenName: string; familyName1: string }[];
const llamadasLms: string[] = [];

async function conectar(apoderadoId: string, eventos: EventoMcp[] = [], borradores?: AlmacenBorradores) {
  const espia: typeof fetch = (u, i) => { llamadasLms.push(String(u)); return fetch(u, i); };
  const cliente = crearClienteLms({ baseUrl: inject('lmsBaseUrl'), serviceKey: inject('lmsServiceKey'), fetch: espia });
  const servidor = await crearServidorStep({ lms: cliente, apoderadoId, traza: (e) => eventos.push(e), borradores });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const c = new Client({ name: 'prueba', version: '0.0.0' });
  await Promise.all([servidor.connect(b), c.connect(a)]);
  return c;
}

const json = (r: unknown) => {
  const t = ((r as { content: { type: string; text: string }[] }).content[0]!).text;
  return JSON.parse(t);
};

beforeAll(async () => {
  lms = crearClienteLms({ baseUrl: inject('lmsBaseUrl'), serviceKey: inject('lmsServiceKey') });
  hijosPropios = await lms.hijosDeApoderado('gua-01');
  hijosAjenos = await lms.hijosDeApoderado('gua-02');
});

describe('servidor MCP de STEP', () => {
  it('T1 lista las herramientas de lectura y de solicitud', async () => {
    const c = await conectar('gua-01');
    const { tools } = await c.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'consultar_asistencia', 'consultar_notas', 'consultar_silabo', 'enviar_mensaje_confirmado', 'listar_hijos', 'preparar_mensaje_al_hijo', 'solicitar_justificacion',
    ]);
    // R1: ninguna herramienta acepta un id de apoderado ni de alumno.
    for (const t of tools) expect(Object.keys((t.inputSchema.properties ?? {}) as object)).not.toContain('apoderadoId');
    expect(tools.find((t) => t.name === 'listar_hijos')!.annotations?.readOnlyHint).toBe(true);
  });

  it('T2 lee la asistencia de un hijo propio con las cifras del LMS', async () => {
    const c = await conectar('gua-01');
    const h = hijosPropios[0]!;
    const r = await c.callTool({ name: 'consultar_asistencia', arguments: { hijo: h.givenName } });
    expect(r.isError).toBeFalsy();
    const datos = json(r);
    const esperado = await lms.asistencia(h.id, 'gua-01');
    expect(datos.resultados).toHaveLength(1);
    expect(datos.resultados[0].resumen).toEqual(esperado.summary);
  });

  it('T3 rechaza un alumno ajeno sin llamar al LMS', async () => {
    const c = await conectar('gua-01');
    llamadasLms.length = 0;
    const ajeno = hijosAjenos[0]!;
    for (const hijo of [ajeno.givenName, ajeno.id]) {
      const r = await c.callTool({ name: 'consultar_asistencia', arguments: { hijo } });
      expect(r.isError).toBe(true);
      expect(JSON.stringify(r.content)).toContain('no encontrado entre tus hijos');
    }
    // solo pudo listar a sus propios hijos, jamás pedir datos de un alumno ajeno
    expect(llamadasLms.filter((u) => u.includes(ajeno.id))).toEqual([]);
  });

  it('T4 crea una justificación pendiente, nunca aprobada', async () => {
    const c = await conectar('gua-01');
    const h = hijosPropios[0]!;
    // R2 de 004: la fecha debe ser una falta sin solicitud pendiente ni aprobada; la busco en los datos en vez de fijar una fecha.
    const asist = await lms.asistencia(h.id, 'gua-01');
    const previas = await lms.justificaciones(h.id, 'gua-01');
    const libre = asist.records.find((x) => x.status === 'falta' && !previas.some((p) => p.date === x.date && p.status !== 'rechazada'));
    expect(libre).toBeDefined();
    const r = await c.callTool({ name: 'solicitar_justificacion', arguments: { hijo: h.givenName, fecha: libre!.date, motivo: 'Cita médica con control' } });
    expect(r.isError, JSON.stringify(r.content)).toBeFalsy();
    const j = json(r);
    expect(j.estado).toBe('pendiente');
    const enLms = await lms.justificaciones(h.id, 'gua-01');
    expect(enLms.find((x) => x.id === j.id)?.status).toBe('pendiente');
  });

  it('T5 un mensaje sin token de confirmación no se envía; con token se envía una sola vez', async () => {
    const c = await conectar('gua-01');
    const h = hijosPropios[0]!;
    const antes = (await fetchMensajes(h.id)).length;

    const b = json(await c.callTool({ name: 'preparar_mensaje_al_hijo', arguments: { hijo: h.givenName, texto: 'Bien hecho con el examen' } }));
    expect(b.enviado).toBe(false);
    expect(b.visibilidad).toBe('solo_hijo');
    expect(typeof b.tokenConfirmacion).toBe('string');
    expect((await fetchMensajes(h.id)).length).toBe(antes); // preparar no escribe

    const sinToken = await c.callTool({ name: 'enviar_mensaje_confirmado', arguments: { confirmadoPorPadre: true } });
    expect(sinToken.isError).toBe(true);
    const falso = await c.callTool({ name: 'enviar_mensaje_confirmado', arguments: { token: 'inventado-123456', confirmadoPorPadre: true } });
    expect(falso.isError).toBe(true);
    expect((await fetchMensajes(h.id)).length).toBe(antes);

    const ok = await c.callTool({ name: 'enviar_mensaje_confirmado', arguments: { token: b.tokenConfirmacion, confirmadoPorPadre: true } });
    expect(ok.isError).toBeFalsy();
    const msgs = await fetchMensajes(h.id);
    expect(msgs.length).toBe(antes + 1);
    expect(msgs[0].body).toBe('Bien hecho con el examen');
    expect(msgs[0].visibility).toBe('solo_hijo');

    const otra = await c.callTool({ name: 'enviar_mensaje_confirmado', arguments: { token: b.tokenConfirmacion, confirmadoPorPadre: true } });
    expect(otra.isError).toBe(true); // un solo uso
    expect((await fetchMensajes(h.id)).length).toBe(antes + 1);
  });

  it('T5b el token de un apoderado no sirve en la sesión de otro (un solo almacén compartido)', async () => {
    // Almacén compartido: si el rechazo dependiera de que cada sesión tiene su propio almacén, esta prueba no lo vería.
    const compartido = new AlmacenBorradores();
    const a = await conectar('gua-01', [], compartido);
    const b = await conectar('gua-02', [], compartido);
    const h = hijosPropios[0]!;
    const antes = (await fetchMensajes(h.id)).length;
    const borr = json(await a.callTool({ name: 'preparar_mensaje_al_hijo', arguments: { hijo: h.givenName, texto: 'Hola' } }));
    const r = await b.callTool({ name: 'enviar_mensaje_confirmado', arguments: { token: borr.tokenConfirmacion, confirmadoPorPadre: true } });
    expect(r.isError).toBe(true);
    expect((await fetchMensajes(h.id)).length).toBe(antes);
    // y el intento ajeno no quemó el borrador: su dueño aún puede confirmarlo
    const propio = await a.callTool({ name: 'enviar_mensaje_confirmado', arguments: { token: borr.tokenConfirmacion, confirmadoPorPadre: true } });
    expect(propio.isError).toBeFalsy();
  });

  it('T5c el borrador vence a los 10 min: a +10 min +1 ms no se envía (reloj falso)', async () => {
    let ahora = Date.parse('2026-11-27T10:00:00Z');
    const almacen = new AlmacenBorradores(() => ahora);
    const c = await conectar('gua-01', [], almacen);
    const h = hijosPropios[0]!;
    const antes = (await fetchMensajes(h.id)).length;
    const borr = json(await c.callTool({ name: 'preparar_mensaje_al_hijo', arguments: { hijo: h.givenName, texto: 'Vencido' } }));
    ahora += VIGENCIA_MS + 1;
    const r = await c.callTool({ name: 'enviar_mensaje_confirmado', arguments: { token: borr.tokenConfirmacion, confirmadoPorPadre: true } });
    expect(r.isError).toBe(true);
    expect((await fetchMensajes(h.id)).length).toBe(antes);
  });

  it('T5d en el límite exacto (10 min) todavía vale', async () => {
    let ahora = Date.parse('2026-11-27T10:00:00Z');
    const c = await conectar('gua-01', [], new AlmacenBorradores(() => ahora));
    const borr = json(await c.callTool({ name: 'preparar_mensaje_al_hijo', arguments: { hijo: hijosPropios[0]!.givenName, texto: 'En el límite' } }));
    ahora += VIGENCIA_MS;
    const r = await c.callTool({ name: 'enviar_mensaje_confirmado', arguments: { token: borr.tokenConfirmacion, confirmadoPorPadre: true } });
    expect(r.isError).toBeFalsy();
  });

  it('T5e crear purga los borradores vencidos (no se acumulan)', () => {
    let ahora = 1_000_000;
    const almacen = new AlmacenBorradores(() => ahora);
    const base = { apoderadoId: 'gua-01', alumnoId: 'a', nombreHijo: 'A', texto: 't', visibilidad: 'solo_hijo' as const };
    almacen.crear(base); almacen.crear(base);
    expect(almacen.tamano).toBe(2);
    ahora += VIGENCIA_MS + 1;
    almacen.crear(base);
    expect(almacen.tamano).toBe(1); // solo el nuevo
  });

  it('T5f argumentos extra se rechazan (.strict()), también en herramientas sin argumentos', async () => {
    const c = await conectar('gua-01');
    const h = hijosPropios[0]!;
    const casos: [string, Record<string, unknown>][] = [
      ['listar_hijos', { apoderadoId: 'gua-02' }],
      ['consultar_asistencia', { hijo: h.givenName, apoderadoId: 'gua-02' }],
      ['consultar_notas', { hijo: h.givenName, alumnoId: 'x' }],
      ['consultar_silabo', { hijo: h.givenName, extra: 1 }],
      ['solicitar_justificacion', { hijo: h.givenName, fecha: '2026-03-02', motivo: 'Cita médica', estado: 'aprobada' }],
      ['preparar_mensaje_al_hijo', { hijo: h.givenName, texto: 'Hola', alumnoId: 'x' }],
      ['enviar_mensaje_confirmado', { token: 'inventado-123456', confirmadoPorPadre: true, texto: 'otro texto' }],
    ];
    for (const [name, args] of casos) {
      const r = await c.callTool({ name, arguments: args });
      expect(r.isError, name).toBe(true);
      expect(JSON.stringify(r.content), name).toMatch(/unrecognized|Unrecognized/i);
    }
  });

  it('T6 cada llamada deja un evento con trace_id', async () => {
    const eventos: EventoMcp[] = [];
    const c = await conectar('gua-01', eventos);
    await c.callTool({ name: 'listar_hijos', arguments: {} });
    await c.callTool({ name: 'consultar_asistencia', arguments: { hijo: hijosAjenos[0]!.givenName } });
    expect(eventos).toHaveLength(2);
    for (const e of eventos) expect(e.trace_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(eventos[0]!.herramienta).toBe('listar_hijos');
    expect(eventos[0]!.resultado).toBe('ok');
    expect(eventos[1]!.resultado).toBe('error');
    expect(new Set(eventos.map((e) => e.trace_id)).size).toBe(2);
  });
});

describe('arranque real por stdio', () => {
  it('T7 el proceso toma la identidad del entorno y escribe el evento en stderr', async () => {
    const t = new StdioClientTransport({
      command: process.execPath, args: ['--import', 'tsx', 'src/main.ts'], cwd: import.meta.dirname + '/..', stderr: 'pipe',
      env: { PATH: process.env.PATH ?? '', STEP_MCP_APODERADO: 'gua-01', LMS_BASE_URL: inject('lmsBaseUrl'), LMS_SERVICE_KEY: inject('lmsServiceKey') },
    });
    let err = '';
    t.stderr?.on('data', (d) => { err += String(d); });
    const c = new Client({ name: 'prueba-stdio', version: '0.0.0' });
    await c.connect(t);
    const r = json(await c.callTool({ name: 'listar_hijos', arguments: {} }));
    expect(r.hijos.map((h: { nombre: string }) => h.nombre.split(' ')[0])).toEqual(hijosPropios.map((h) => h.givenName.split(' ')[0]));
    await c.close();
    expect(err).toMatch(/"herramienta":"listar_hijos".*"trace_id"|"trace_id".*"herramienta":"listar_hijos"/);
    expect(err).not.toContain(inject('lmsServiceKey'));
  });
});

async function fetchMensajes(alumnoId: string) {
  const r = await fetch(`${inject('lmsBaseUrl')}/v1/students/${alumnoId}/messages`, {
    headers: { 'x-service-key': inject('lmsServiceKey'), 'x-role': 'apoderado', 'x-guardian-id': 'gua-01' },
  });
  return (await r.json()).messages as { body: string; visibility: string }[];
}
