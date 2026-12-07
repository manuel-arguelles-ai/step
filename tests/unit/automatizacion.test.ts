// Etapa H (spec 012): correo, plantillas, adaptadores simulados, aviso a secretaría y resumen semanal. Sin red ni base.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import * as fsMod from 'node:fs';
const require_ = (_: string) => fsMod;
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  armarResumenSemanal, avisarSecretaria, crearEnviadorCorreo, crearFreshdeskSimulado, crearWhatsappSimulado, enviarResumenesSemanales,
  plantillaAvisoSecretaria, plantillaResumenSemanal, registroEnArchivo, registroEnMemoria, semanaIso,
  adquirirBloqueo, ambitoDeEnvio, interpretarArgumentos,
  type Correo, type SolicitudPendiente,
} from '@/modules/automatizacion';
import type { ClienteLms } from '@/modules/lms';

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'step-h-')); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

const CORREO: Correo = { para: 'destino@step.test', asunto: 'Hola', html: '<p>Hola</p>', texto: 'Hola' };
const REPLY = 'respuestas@step.test';

describe('correo (R1, R2)', () => {
  it('modo simulado por defecto: no llama a la red y escribe html, txt y metadatos', async () => {
    const f = vi.fn(() => { throw new Error('no debe usar la red'); });
    const env = crearEnviadorCorreo({ dirSalida: join(dir, 'salida'), fetch: f as unknown as typeof fetch, replyTo: REPLY });
    const r = await env.enviar(CORREO);
    expect(f).not.toHaveBeenCalled();
    expect(r.modo).toBe('simulado');
    const archivos = readdirSync(join(dir, 'salida'));
    expect(archivos.filter((a) => a.endsWith('.html'))).toHaveLength(1);
    expect(archivos.filter((a) => a.endsWith('.txt'))).toHaveLength(1);
    const meta = JSON.parse(readFileSync(join(dir, 'salida', archivos.find((a) => a.endsWith('.json'))!), 'utf8'));
    expect(meta.replyTo).toBe(REPLY);
    expect(meta.modo).toBe('simulado');
  });

  it('modo desconocido se trata como simulado, nunca como real', async () => {
    const f = vi.fn();
    const env = crearEnviadorCorreo({ modo: 'cualquier-cosa', dirSalida: dir, fetch: f as unknown as typeof fetch });
    expect((await env.enviar(CORREO)).modo).toBe('simulado');
    expect(f).not.toHaveBeenCalled();
  });

  it('modo real: una petición HTTP a Resend con remitente del dominio, Reply-To, html y texto', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ id: 'abc-123' }), { status: 200 }));
    const env = crearEnviadorCorreo({ modo: 'real', apiKey: 're_clave_falsa', replyTo: REPLY, dirSalida: dir, fetch: f as unknown as typeof fetch });
    const r = await env.enviar({ ...CORREO, claveIdempotencia: 'k1' });
    expect(r).toMatchObject({ modo: 'real', id: 'abc-123' });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    const h = init.headers as Record<string, string>;
    expect(h.authorization).toBe('Bearer re_clave_falsa');
    expect(h['idempotency-key']).toBe('k1');
    const cuerpo = JSON.parse(init.body as string);
    expect(cuerpo.from).toMatch(/@analizodatos\.com>?$/);
    expect(cuerpo.reply_to).toBe(REPLY);
    expect(cuerpo.to).toEqual(['destino@step.test']);
    expect(cuerpo.html).toContain('Hola');
    expect(cuerpo.text).toBe('Hola');
  });

  it('modo real sin clave o sin Reply-To falla antes de enviar', async () => {
    const f = vi.fn();
    const sinClave = crearEnviadorCorreo({ modo: 'real', replyTo: REPLY, fetch: f as unknown as typeof fetch });
    await expect(sinClave.enviar(CORREO)).rejects.toThrow(/RESEND_API_KEY/);
    const sinReply = crearEnviadorCorreo({ modo: 'real', apiKey: 'x', fetch: f as unknown as typeof fetch });
    await expect(sinReply.enviar(CORREO)).rejects.toThrow(/STEP_REPLY_TO/);
    expect(f).not.toHaveBeenCalled();
  });

  it('modo real: un error HTTP se informa sin imprimir la clave', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ message: 'dominio no verificado' }), { status: 403 }));
    const env = crearEnviadorCorreo({ modo: 'real', apiKey: 're_secreta', replyTo: REPLY, fetch: f as unknown as typeof fetch });
    const e = await env.enviar(CORREO).catch((x: Error) => x);
    expect((e as Error).message).toMatch(/403/);
    expect((e as Error).message).not.toContain('re_secreta');
  });

  it('destino forzado de pruebas: redirige y marca el asunto', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ id: 'x' }), { status: 200 }));
    const env = crearEnviadorCorreo({ modo: 'real', apiKey: 'k', replyTo: REPLY, destinoForzado: 'prueba@step.test', fetch: f as unknown as typeof fetch });
    await env.enviar(CORREO);
    const cuerpo = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(cuerpo.to).toEqual(['prueba@step.test']);
    expect(cuerpo.subject).toMatch(/^\[Prueba\]/);
  });
});

// ---------- datos de ejemplo ----------
const alumno = (id: string, nombre: string, apellido: string) => ({ id, givenName: nombre, familyName1: apellido, familyName2: 'Soto', slug: id, sex: 'F', birthDate: '2009-01-01', section: 'A', guardianId: 'x' });
const HIJOS: Record<string, ReturnType<typeof alumno>[]> = {
  'gua-01': [alumno('alu-01', 'Ana Lucía', 'Quispe'), alumno('alu-02', 'Luis Alberto', 'Quispe')],
  'gua-02': [alumno('alu-03', 'Valeria', 'Huamán')],
};
const HOY = '2026-05-15'; // viernes de la semana ISO 20
const lmsFalso = (): ClienteLms => ({
  hijosDeApoderado: async (g: string) => HIJOS[g] ?? [],
  asistencia: async (alumnoId: string, g: string) => {
    if (!HIJOS[g]?.some((h) => h.id === alumnoId)) throw new Error(`alumno ajeno ${alumnoId} para ${g}`);
    return { studentId: alumnoId, from: null, to: null, summary: {} as never, records: [
      { date: '2026-05-04', status: 'falta' }, // fuera de la ventana de 7 días
      { date: '2026-05-11', status: 'presente' }, { date: '2026-05-12', status: 'falta' }, { date: '2026-05-13', status: 'tardanza' },
      { date: '2026-05-14', status: 'presente' }, { date: '2026-05-15', status: 'presente' },
    ] };
  },
  notas: async (alumnoId: string, g: string) => {
    if (!HIJOS[g]?.some((h) => h.id === alumnoId)) throw new Error(`alumno ajeno ${alumnoId} para ${g}`);
    const e = (courseName: string, bimester: number, score: number, date: string, n: number) =>
      ({ lineItemId: `li-${n}`, courseId: courseName, courseName, bimester, topicId: 't', topic: 'Tema', kind: 'practica', title: `Práctica ${n}`, date, score });
    return { studentId: alumnoId, courseId: null, bimester: null, averages: {} as never, results: [
      e('Aritmética', 1, 12, '2026-04-10', 1), e('Aritmética', 2, 16, '2026-05-13', 2), e('Álgebra', 2, 8, '2026-05-14', 3),
    ] };
  },
}) as unknown as ClienteLms;

const APOD = [
  { apoderadoId: 'aaaaaaaa-0000-4000-8000-00000000000a', nombre: 'Rosa Quispe', email: 'rosa@step.test', lmsRef: 'gua-01' },
  { apoderadoId: 'bbbbbbbb-0000-4000-8000-00000000000b', nombre: 'Elena Huamán', email: 'elena@step.test', lmsRef: 'gua-02' },
];

describe('plantillas (R4)', () => {
  it('resumen semanal: leyenda, texto alterno, accesibilidad y marca', async () => {
    const r = await armarResumenSemanal(APOD[0]!, lmsFalso(), HOY);
    const c = plantillaResumenSemanal(r);
    expect(c.html).toContain('Datos simulados');
    expect(c.texto).toContain('Datos simulados');
    expect(c.html).toMatch(/<html lang="es"/);
    expect(c.html).toContain('role="presentation"');
    for (const color of ['#1B3A6B', '#E0A526', '#FAF7F2']) expect(c.html.toUpperCase()).toContain(color);
    expect(c.texto.length).toBeGreaterThan(80);
    expect(c.texto).not.toMatch(/<\w+/);
    expect(c.html).toContain('Ana Lucía');
    expect(c.texto).toContain('Hola, familia de Ana y Luis.');
    // cifras deterministas: 5 registros en la ventana 9-15 de mayo => (3 presentes + 1 tardanza) / 5 = 80 %... aquí 4 de 5
    expect(c.texto).toContain('80');
  });

  it('sin correos electrónicos en el cuerpo y sin datos de otro apoderado', async () => {
    const a = plantillaResumenSemanal(await armarResumenSemanal(APOD[0]!, lmsFalso(), HOY));
    const b = plantillaResumenSemanal(await armarResumenSemanal(APOD[1]!, lmsFalso(), HOY));
    const correo = /[\w.+-]+@[\w-]+\.[a-z]{2,}/i;
    for (const c of [a, b]) { expect(c.html).not.toMatch(correo); expect(c.texto).not.toMatch(correo); }
    expect(a.html).not.toContain('Valeria');
    expect(a.texto).not.toContain('Elena');
    expect(b.html).not.toContain('Ana Lucía');
    expect(b.html).not.toContain('Luis Alberto');
    expect(b.texto).not.toContain('Rosa');
  });

  it('escapa HTML en nombres y motivos', () => {
    const c = plantillaAvisoSecretaria({
      pendientes: [{ id: 'sol-1', alumnoRef: 'alu-01', alumnoNombre: '<script>alert(1)</script>', apoderadoNombre: 'A & B', fecha: '2026-05-12', motivo: '<img src=x onerror=1>', creadaEn: '2026-05-13T10:00:00Z' }],
      tickets: [{ solicitudId: 'sol-1', id: 'SIM-FD-0001' }],
    });
    expect(c.html).not.toContain('<script>');
    expect(c.html).not.toContain('<img src=x');
    expect(c.html).toContain('A &amp; B');
  });

  it('aviso a secretaría: nombra los tickets SIMULADOS y la leyenda', () => {
    const c = plantillaAvisoSecretaria({
      pendientes: [{ id: 'sol-1', alumnoRef: 'alu-01', apoderadoNombre: 'Rosa Quispe', fecha: '2026-05-12', motivo: 'Cita médica', creadaEn: '2026-05-13T10:00:00Z' }],
      tickets: [{ solicitudId: 'sol-1', id: 'SIM-FD-0001' }],
    });
    expect(c.html).toContain('SIMULADO');
    expect(c.texto).toContain('SIMULADO');
    expect(c.html).toContain('Datos simulados');
  });
});

describe('plantilla del resumen: diseño (revisión de correo)', () => {
  const resumen = async () => plantillaResumenSemanal(await armarResumenSemanal(APOD[0]!, lmsFalso(), HOY), { urlPortal: 'http://localhost:3999/x?a=1&b=2' });
  const pos = (t: string, s: string) => { const i = t.indexOf(s); expect(i, `falta «${s}»`).toBeGreaterThanOrEqual(0); return i; };

  it('el pie no trae la errata «Datos simulados. esta» y la leyenda empieza con mayúscula', async () => {
    const c = await resumen();
    expect(c.html).not.toMatch(/simulados\.(<\/strong>)?\s+esta/);
    expect(c.html).toContain('Esta es una demostración');
    expect(c.texto).toContain('Datos simulados. Esta es una demostración');
    const a = plantillaAvisoSecretaria({ pendientes: [], tickets: [] });
    expect(a.html).not.toMatch(/simulados\.(<\/strong>)?\s+esta/);
  });

  it('saludo «Hola, familia de …» con los nombres de los hijos', async () => {
    const c = await resumen();
    expect(c.html).toContain('Hola, familia de Ana y Luis.');
    const b = plantillaResumenSemanal(await armarResumenSemanal(APOD[1]!, lmsFalso(), HOY));
    expect(b.html).toContain('Hola, familia de Valeria.');
  });

  it('primero lo de la semana (faltas y evaluaciones nuevas) y después el promedio rotulado como acumulado del año', async () => {
    const c = await resumen();
    for (const t of [c.html, c.texto]) {
      expect(pos(t, 'Esta semana')).toBeLessThan(pos(t, 'Promedio acumulado del año'));
      expect(pos(t.toLowerCase(), 'falta')).toBeLessThan(pos(t, 'Promedio acumulado del año'));
      expect(pos(t, 'Práctica 2')).toBeLessThan(pos(t, 'Promedio acumulado del año'));
    }
    expect(c.html).not.toMatch(/Promedio general/);
  });

  it('oculta las filas en 0', async () => {
    const c = await resumen(); // en el ejemplo, «Falta justificada» = 0
    expect(c.html).not.toContain('Falta justificada');
    expect(c.texto).not.toContain('falta justificada');
    expect(c.html).toContain('Tardanza');
  });

  it('«Para reforzar»: un solo mensaje cálido, sin listar notas bajas ni la nota aprobatoria', async () => {
    const c = await resumen();
    expect(c.html.match(/Para reforzar/g)).toHaveLength(2); // uno por hijo, no uno por curso
    expect(c.html).not.toMatch(/Álgebra \(\d/);
    expect(c.html).not.toContain('nota aprobatoria');
    expect(c.texto).not.toContain('nota aprobatoria');
    expect(c.texto).not.toMatch(/\(\d+,?\d*\)\./);
  });

  it('botón «Ver el detalle en el portal» en tabla, alto >= 44 px, con la URL del portal (escapada)', async () => {
    const c = await resumen();
    expect(c.html).toContain('Ver el detalle en el portal');
    expect(c.html).toContain('href="http://localhost:3999/x?a=1&amp;b=2"');
    const alto = Number(/height="?(\d+)/.exec(c.html.slice(c.html.indexOf('Ver el detalle') - 600, c.html.indexOf('Ver el detalle')))?.[1]);
    expect(alto).toBeGreaterThanOrEqual(44);
    expect(c.html).toMatch(/line-height:\s*4[4-9]px|line-height:\s*[5-9]\dpx/);
    expect(c.texto).toContain('http://localhost:3999/x?a=1&b=2');
    const porDefecto = plantillaResumenSemanal(await armarResumenSemanal(APOD[0]!, lmsFalso(), HOY));
    expect(porDefecto.html).toContain('href="http://localhost:3000"');
  });

  it('franja «Datos simulados · demostración» visible arriba del título', async () => {
    for (const c of [await resumen(), plantillaAvisoSecretaria({ pendientes: [], tickets: [] })]) {
      expect(pos(c.html, 'Datos simulados · demostración')).toBeLessThan(pos(c.html, '<h1'));
      expect(pos(c.html, 'Datos simulados · demostración')).toBeLessThan(pos(c.html, '>STEP<'));
    }
  });

  it('ancho fijo de 600 px en tabla contenedora (Outlook lee el atributo, no max-width)', async () => {
    const c = await resumen();
    expect(c.html).toMatch(/<table[^>]*width="600"[^>]*width:600px/);
    expect(c.html).not.toMatch(/<table[^>]*width="100%"[^>]*max-width:600px/);
    expect(c.html).toMatch(/@media[^{]*max-width:620px[^}]*\.ct\{width:100%!important/); // en móvil se encoge (si no, 390 px desborda)
  });
});

describe('adaptadores simulados (R3, D37)', () => {
  it('Freshdesk y WhatsApp llevan la marca SIMULADO en el registro y en el texto', async () => {
    const fd = crearFreshdeskSimulado({ archivo: join(dir, 'freshdesk.jsonl') });
    const wa = crearWhatsappSimulado({ archivo: join(dir, 'whatsapp.jsonl') });
    const t = await fd.crearTicket({ solicitudId: 'sol-1', asunto: 'Justificación pendiente', descripcion: 'Falta del 12 de mayo' });
    const w = await wa.avisar({ mensaje: '1 justificación nueva' });
    expect(t.id).toMatch(/^SIM-FD-/);
    expect(w.id).toMatch(/^SIM-WA-/);
    for (const [archivo, texto] of [['freshdesk.jsonl', 'asunto'], ['whatsapp.jsonl', 'mensaje']] as const) {
      const linea = JSON.parse(readFileSync(join(dir, archivo), 'utf8').trim());
      expect(linea.marca).toBe('SIMULADO');
      expect(linea[texto]).toMatch(/^\[SIMULADO\]/);
    }
  });

  it('el id del ticket es estable para la misma solicitud', async () => {
    const fd = crearFreshdeskSimulado({ archivo: join(dir, 'f.jsonl') });
    const a = await fd.crearTicket({ solicitudId: 'sol-1', asunto: 'a', descripcion: 'd' });
    const b = await fd.crearTicket({ solicitudId: 'sol-1', asunto: 'a', descripcion: 'd' });
    expect(a.id).toBe(b.id);
  });
});

describe('aviso a secretaría (R5)', () => {
  const pend = (id: string): SolicitudPendiente => ({ id, alumnoRef: 'alu-01', apoderadoNombre: 'Rosa Quispe', fecha: '2026-05-12', motivo: 'Cita médica', creadaEn: '2026-05-13T10:00:00Z' });
  function montar(pendientes: SolicitudPendiente[]) {
    const correos: Correo[] = [];
    const enviar = vi.fn(async (c: Correo) => { correos.push(c); return { modo: 'simulado' as const, id: `sim-${correos.length}` }; });
    const registro = registroEnArchivo(join(dir, 'registro.jsonl'));
    const deps = {
      fuente: { pendientes: async () => pendientes },
      freshdesk: crearFreshdeskSimulado({ archivo: join(dir, 'fd.jsonl') }),
      whatsapp: crearWhatsappSimulado({ archivo: join(dir, 'wa.jsonl') }),
      correo: { enviar },
      registro,
      secretariaEmail: 'secretaria@step.test',
    };
    return { deps, enviar, correos, pendientes };
  }

  it('avisa una vez por canal y no repite en la segunda corrida', async () => {
    const m = montar([pend('s1'), pend('s2')]);
    const r1 = await avisarSecretaria(m.deps);
    expect(r1).toMatchObject({ nuevas: 2, tickets: 2, whatsapp: true, correo: true });
    expect(m.enviar).toHaveBeenCalledTimes(1);
    const r2 = await avisarSecretaria({ ...m.deps, registro: registroEnArchivo(join(dir, 'registro.jsonl')) }); // registro releído del archivo
    expect(r2).toMatchObject({ nuevas: 0, tickets: 0, whatsapp: false, correo: false });
    expect(m.enviar).toHaveBeenCalledTimes(1);
    expect(readFileSync(join(dir, 'fd.jsonl'), 'utf8').trim().split('\n')).toHaveLength(2);
    expect(readFileSync(join(dir, 'wa.jsonl'), 'utf8').trim().split('\n')).toHaveLength(1);
  });

  it('una solicitud nueva se avisa sola; las ya avisadas no', async () => {
    const m = montar([pend('s1')]);
    await avisarSecretaria(m.deps);
    const r = await avisarSecretaria({ ...m.deps, fuente: { pendientes: async () => [pend('s1'), pend('s3')] } });
    expect(r.nuevas).toBe(1);
    expect(m.correos).toHaveLength(2);
    expect(m.correos[1]!.texto).toContain('1 justificación');
  });

  it('si el correo falla, queda registrado, no se marca y el reintento repite solo el correo (no duplica ticket ni WhatsApp)', async () => {
    const m = montar([pend('s1')]);
    m.enviar.mockRejectedValueOnce(new Error('Resend caído'));
    const r0 = await avisarSecretaria(m.deps); // H4: un canal caído ya no corta la corrida
    expect(r0).toMatchObject({ tickets: 1, whatsapp: true, correo: false });
    expect(r0.errores).toEqual([{ canal: 'correo', mensaje: 'Resend caído' }]);
    const r = await avisarSecretaria(m.deps);
    expect(r).toMatchObject({ tickets: 0, whatsapp: false, correo: true, errores: [] });
    expect(readFileSync(join(dir, 'fd.jsonl'), 'utf8').trim().split('\n')).toHaveLength(1);
    expect(readFileSync(join(dir, 'wa.jsonl'), 'utf8').trim().split('\n')).toHaveLength(1);
  });

  it('H4 si falla el ticket de una solicitud, WhatsApp y correo salen igual y la fallida se reintenta sola', async () => {
    const m = montar([pend('s1'), pend('s2')]);
    let n = 0;
    const real = m.deps.freshdesk;
    m.deps.freshdesk = { crearTicket: async (t) => { if (++n === 1) throw new Error('Freshdesk 500'); return real.crearTicket(t); } };
    const r = await avisarSecretaria(m.deps);
    expect(r).toMatchObject({ tickets: 1, whatsapp: true, correo: true });
    expect(r.errores).toEqual([{ canal: 'ticket', mensaje: 'Freshdesk 500' }]);
    const r2 = await avisarSecretaria(m.deps);
    expect(r2).toMatchObject({ tickets: 1, errores: [] });
  });

  it('H1 el registro de correo de un ámbito no bloquea al otro (simulado, real, real redirigido)', async () => {
    const m = montar([pend('s1')]);
    await avisarSecretaria({ ...m.deps, ambito: 'simulado' });
    expect(m.enviar).toHaveBeenCalledTimes(1);
    await avisarSecretaria({ ...m.deps, ambito: 'simulado' });
    expect(m.enviar).toHaveBeenCalledTimes(1); // mismo ámbito: idempotente
    await avisarSecretaria({ ...m.deps, ambito: 'real' });
    expect(m.enviar).toHaveBeenCalledTimes(2); // la corrida real NO hereda el «ya enviado» de la simulada
    expect(m.correos[1]!.claveIdempotencia).not.toBe(m.correos[0]!.claveIdempotencia);
    await avisarSecretaria({ ...m.deps, ambito: 'real-redirigido' });
    expect(m.enviar).toHaveBeenCalledTimes(3);
  });

  it('sin pendientes no envía nada', async () => {
    const m = montar([]);
    expect(await avisarSecretaria(m.deps)).toMatchObject({ nuevas: 0, correo: false });
    expect(m.enviar).not.toHaveBeenCalled();
    expect(existsSync(join(dir, 'fd.jsonl'))).toBe(false);
  });

  it('el correo a secretaría lleva el Reply-To del enviador y los tickets SIMULADOS', async () => {
    const m = montar([pend('s1')]);
    await avisarSecretaria(m.deps);
    expect(m.correos[0]!.para).toBe('secretaria@step.test');
    expect(m.correos[0]!.html).toContain('SIMULADO');
  });
});

describe('resumen semanal (R5, R6)', () => {
  it('semanaIso', () => {
    expect(semanaIso('2026-05-15')).toBe('2026-W20');
    expect(semanaIso('2026-01-01')).toBe('2026-W01');
    expect(semanaIso('2027-01-01')).toBe('2026-W53');
  });

  it('cifras deterministas de la ventana de 7 días y solo de los hijos del apoderado', async () => {
    const r = await armarResumenSemanal(APOD[0]!, lmsFalso(), HOY);
    expect(r.hijos.map((h) => h.nombreCorto)).toEqual(['Ana', 'Luis']);
    const h = r.hijos[0]!;
    expect(h.asistencia).toMatchObject({ total: 5, presente: 3, tardanza: 1, falta: 1, porcentaje: 80 });
    expect(h.notas.promedioGeneral).toBe(12); // (12 + 16 + 8) / 3
    expect(h.notas.nuevas.map((n) => n.score).sort()).toEqual([16, 8]);
    expect(h.notas.cursosEnRiesgo.map((c) => c.curso)).toEqual(['Álgebra']);
  });

  it('un correo por apoderado, idempotente por semana, con tope y tolerante a fallos', async () => {
    const correos: Correo[] = [];
    const enviar = vi.fn(async (c: Correo) => { correos.push(c); return { modo: 'simulado' as const, id: 'x' }; });
    const registro = registroEnMemoria();
    const base = { apoderados: { listar: async () => APOD }, lms: lmsFalso(), correo: { enviar }, registro, hoy: HOY };
    const r1 = await enviarResumenesSemanales(base);
    expect(r1).toMatchObject({ enviados: 2, omitidos: 0, errores: 0 });
    expect(correos.map((c) => c.para).sort()).toEqual(['elena@step.test', 'rosa@step.test']);
    const r2 = await enviarResumenesSemanales(base);
    expect(r2).toMatchObject({ enviados: 0, omitidos: 2 });
    const r3 = await enviarResumenesSemanales({ ...base, hoy: '2026-05-22' }); // semana siguiente
    expect(r3.enviados).toBe(2);
    // tope
    const r4 = await enviarResumenesSemanales({ ...base, hoy: '2026-05-29', registro: registroEnMemoria(), maxEnvios: 1 });
    expect(r4.enviados).toBe(1);
    // fallo de uno no frena al otro
    enviar.mockRejectedValueOnce(new Error('boom'));
    const r5 = await enviarResumenesSemanales({ ...base, hoy: '2026-06-05', registro: registroEnMemoria() });
    expect(r5).toMatchObject({ enviados: 1, errores: 1 });
  });
});

describe('H1 ámbito de envío', () => {
  it('ambitoDeEnvio distingue simulado, real y real redirigido', () => {
    expect(ambitoDeEnvio({})).toBe('simulado');
    expect(ambitoDeEnvio({ modo: 'cualquier-cosa' })).toBe('simulado');
    expect(ambitoDeEnvio({ modo: 'real' })).toBe('real');
    expect(ambitoDeEnvio({ modo: 'real', destinoForzado: 'x@step.test' })).toBe('real-redirigido');
    expect(ambitoDeEnvio({ modo: 'simulado', destinoForzado: 'x@step.test' })).toBe('simulado');
  });

  it('el resumen semanal de un ámbito no bloquea al otro, y la clave de Resend cambia', async () => {
    const correos: Correo[] = [];
    const enviar = vi.fn(async (c: Correo) => { correos.push(c); return { modo: 'simulado' as const, id: 'x' }; });
    const base = { apoderados: { listar: async () => [APOD[0]!] }, lms: lmsFalso(), correo: { enviar }, registro: registroEnMemoria(), hoy: HOY };
    expect((await enviarResumenesSemanales({ ...base, ambito: 'simulado' })).enviados).toBe(1);
    expect((await enviarResumenesSemanales({ ...base, ambito: 'simulado' })).omitidos).toBe(1);
    expect((await enviarResumenesSemanales({ ...base, ambito: 'real' })).enviados).toBe(1);
    expect((await enviarResumenesSemanales({ ...base, ambito: 'real-redirigido' })).enviados).toBe(1);
    expect(new Set(correos.map((c) => c.claveIdempotencia)).size).toBe(3);
  });
});

describe('ventana de 7 días y fallos por apoderado', () => {
  it('el borde: 9 de mayo (7 días antes del 15) entra; 8 de mayo no', async () => {
    const lms = lmsFalso();
    const base = lms.asistencia;
    lms.asistencia = async (a: string, g: string) => ({ ...(await base(a, g)), records: [
      { date: '2026-05-08', status: 'falta' }, { date: '2026-05-09', status: 'presente' }, { date: '2026-05-15', status: 'presente' },
    ] } as never);
    const r = await armarResumenSemanal(APOD[0]!, lms, HOY);
    expect(r.hijos[0]!.asistencia).toMatchObject({ total: 2, falta: 0 });
    expect(r.desde).toBe('2026-05-09');
  });

  it('H4 el error de un apoderado queda registrado (sin su correo) y no corta a los demás', async () => {
    const enviar = vi.fn(async (c: Correo) => { if (c.para === 'rosa@step.test') throw new Error('Resend 500'); return { modo: 'simulado' as const, id: 'x' }; });
    const r = await enviarResumenesSemanales({ apoderados: { listar: async () => APOD }, lms: lmsFalso(), correo: { enviar }, registro: registroEnMemoria(), hoy: HOY });
    expect(r).toMatchObject({ enviados: 1, errores: 1 });
    expect(r.fallos).toEqual([{ apoderadoId: APOD[0]!.apoderadoId, mensaje: 'Resend 500' }]);
    expect(JSON.stringify(r)).not.toContain('rosa@step.test');
  });
});

describe('H5 bloqueo de archivo entre corridas', () => {
  it('una segunda corrida simultánea se rechaza; al liberar, se puede de nuevo', () => {
    const f = join(dir, 'a.lock');
    const b = adquirirBloqueo(f);
    expect(() => adquirirBloqueo(f)).toThrow(/otra corrida/);
    b.liberar();
    expect(existsSync(f)).toBe(false);
    adquirirBloqueo(f).liberar();
  });

  it('un bloqueo de un proceso que ya no existe se toma sin intervención', () => {
    const f = join(dir, 'b.lock');
    require_('node:fs').writeFileSync(f, '999999999');
    adquirirBloqueo(f).liberar();
  });
});

describe('H3 el modo real exige --confirmar-envio-real', () => {
  const env = (extra: Record<string, string> = {}) => ({ STEP_CORREO_MODO: 'real', STEP_SECRETARIA_EMAIL: 's@step.test', ...extra });
  it('sin la bandera falla; con ella pasa; en simulado no hace falta', () => {
    expect(() => interpretarArgumentos(['semanal'], env())).toThrow(/--confirmar-envio-real/);
    expect(interpretarArgumentos(['semanal', '--confirmar-envio-real'], env())).toMatchObject({ modo: 'semanal', real: true });
    expect(interpretarArgumentos(['todo'], {})).toMatchObject({ modo: 'todo', real: false });
  });
  it('valida modo y --max-envios', () => {
    expect(() => interpretarArgumentos(['otro'], {})).toThrow(/uso/);
    expect(() => interpretarArgumentos(['todo', '--max-envios', '-1'], {})).toThrow(/entero/);
    expect(interpretarArgumentos(['todo', '--max-envios', '2'], {}).maxEnvios).toBe(2);
  });
  it('el script real se niega antes de tocar la base o la red', () => {
    const r = spawnSync('npx', ['tsx', 'scripts/automatizacion.ts', 'semanal'], {
      cwd: join(import.meta.dirname, '..', '..'), encoding: 'utf8' as const,
      env: { PATH: process.env.PATH ?? '', STEP_CORREO_MODO: 'real', RESEND_API_KEY: 're_falsa', STEP_REPLY_TO: 'r@step.test', STEP_AUTOMATIZACION_DIR: dir } as unknown as NodeJS.ProcessEnv,
    });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('--confirmar-envio-real');
  });
});
