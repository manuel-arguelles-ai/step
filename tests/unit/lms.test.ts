// 007 · R1 y R2: el conector valida con Zod lo que entra y sale, y sus errores son tipados.
import { describe, expect, it, vi } from 'vitest';
import { ErrorLms, clienteLmsDesdeEntorno, crearClienteLms } from '@/modules/lms';

const CLAVE = 'clave-de-prueba-no-real-123';
const BASE = 'http://lms.prueba';

const resumenOk = {
  studentId: 'alu-01',
  from: null,
  to: null,
  records: [
    { date: '2026-03-02', status: 'presente' },
    { date: '2026-03-03', status: 'falta' },
  ],
  summary: { total: 2, presente: 1, tardanza: 0, falta: 1, falta_justificada: 0, inasistencias: 1, porcentajeAsistencia: 50 },
};

function respuesta(status: number, cuerpo: unknown) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } });
}

function fetchFalso(status: number, cuerpo: unknown) {
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => respuesta(status, cuerpo));
}

describe('R2 cabeceras y ruta', () => {
  it('envía la clave de servicio, el rol apoderado y el apoderado de la sesión', async () => {
    const f = fetchFalso(200, resumenOk);
    const lms = crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: f });
    const r = await lms.asistencia('alu-01', 'gua-01', { desde: '2026-03-01', hasta: '2026-03-31' });
    expect(r.summary.porcentajeAsistencia).toBe(50);
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toBe(`${BASE}/v1/students/alu-01/attendance?from=2026-03-01&to=2026-03-31`);
    const h = new Headers(init?.headers);
    expect(h.get('x-service-key')).toBe(CLAVE);
    expect(h.get('x-role')).toBe('apoderado');
    expect(h.get('x-guardian-id')).toBe('gua-01');
  });

  it('codifica los segmentos de la ruta (un id raro no cambia la ruta)', async () => {
    const f = fetchFalso(200, { ...resumenOk, studentId: '../x' });
    const lms = crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: f });
    await lms.asistencia('../x', 'gua-01');
    expect(String(f.mock.calls[0]![0])).toBe(`${BASE}/v1/students/..%2Fx/attendance`);
  });
});

describe('R1 validación con el contrato', () => {
  it('rechaza una respuesta malformada con un error de tipo contrato', async () => {
    const malo = { ...resumenOk, summary: { ...resumenOk.summary, porcentajeAsistencia: '50 %' } };
    const lms = crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: fetchFalso(200, malo) });
    const e = await lms.asistencia('alu-01', 'gua-01').catch((x) => x);
    expect(e).toBeInstanceOf(ErrorLms);
    expect(e.tipo).toBe('contrato');
  });

  it('rechaza notas con un puntaje fuera de la escala vigesimal', async () => {
    const notas = {
      studentId: 'alu-01', courseId: null, bimester: null,
      results: [{ lineItemId: 'li', courseId: 'c', courseName: 'C', bimester: 1, topicId: 't', topic: 'T', kind: 'examen', title: 'x', date: '2026-03-02', score: 27 }],
      averages: { general: 27, byCourseBimester: [], byCourse: [], byTopic: [] },
    };
    const lms = crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: fetchFalso(200, notas) });
    await expect(lms.notas('alu-01', 'gua-01')).rejects.toMatchObject({ tipo: 'contrato' });
  });

  it('valida la entrada antes de llamar: una fecha inválida no sale de la app', async () => {
    const f = fetchFalso(201, {});
    const lms = crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: f });
    await expect(lms.crearJustificacion('alu-01', 'gua-01', { date: '12/05/2026', reason: 'Fiebre alta' })).rejects.toMatchObject({ tipo: 'entrada' });
    expect(f).not.toHaveBeenCalled();
  });

  it('un error HTTP del LMS se convierte en ErrorLms con su código', async () => {
    const f = fetchFalso(403, { error: { code: 'alumno_ajeno', message: 'El alumno no es hijo de ese apoderado' } });
    const lms = crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: f });
    const e = await lms.notas('alu-99', 'gua-01').catch((x) => x);
    expect(e).toBeInstanceOf(ErrorLms);
    expect(e).toMatchObject({ tipo: 'http', status: 403, codigo: 'alumno_ajeno' });
    expect(String(e.message)).not.toContain(CLAVE);
  });
});

describe('R1 tiempo máximo y red', () => {
  it('corta la llamada al pasar el tiempo máximo', async () => {
    const colgado = vi.fn((_u: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_, rechazar) => init?.signal?.addEventListener('abort', () => rechazar(init.signal!.reason))));
    const lms = crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: colgado, timeoutMs: 40 });
    const t0 = Date.now();
    await expect(lms.asistencia('alu-01', 'gua-01')).rejects.toMatchObject({ tipo: 'tiempo' });
    expect(Date.now() - t0).toBeLessThan(1000);
  });

  it('un fallo de red es de tipo red', async () => {
    const roto = vi.fn(async () => { throw new TypeError('fetch failed'); });
    const lms = crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: roto });
    await expect(lms.hijosDeApoderado('gua-01')).rejects.toMatchObject({ tipo: 'red' });
  });
});

describe('configuración desde el entorno', () => {
  it('exige LMS_BASE_URL y LMS_SERVICE_KEY sin revelar valores', () => {
    expect(() => clienteLmsDesdeEntorno({ LMS_BASE_URL: BASE })).toThrow(/LMS_SERVICE_KEY/);
    expect(() => clienteLmsDesdeEntorno({ LMS_SERVICE_KEY: CLAVE })).toThrow(/LMS_BASE_URL/);
    try { clienteLmsDesdeEntorno({ LMS_SERVICE_KEY: CLAVE }); } catch (e) { expect(String(e)).not.toContain(CLAVE); }
  });
});

describe('H5 enviarMensaje valida la entrada antes de llamar al LMS', () => {
  const casos: [string, { body: string; visibility?: never } | { body: string; visibility: string }][] = [
    ['cuerpo vacío', { body: '' }],
    ['cuerpo solo espacios', { body: '    ' }],
    ['cuerpo de más de 1000 caracteres', { body: 'x'.repeat(1001) }],
    ['visibilidad fuera del contrato', { body: 'Hola', visibility: 'todo_el_colegio' }],
  ];
  for (const [nombre, datos] of casos) {
    it(`rechaza ${nombre} con ErrorLms de tipo entrada y sin tocar la red`, async () => {
      const f = fetchFalso(200, {});
      const lms = crearClienteLms({ baseUrl: BASE, serviceKey: CLAVE, fetch: f });
      const e = await lms.enviarMensaje('alu-01', 'gua-01', datos as never).catch((x) => x);
      expect(e).toBeInstanceOf(ErrorLms);
      expect(e.tipo).toBe('entrada');
      expect(f).not.toHaveBeenCalled();
    });
  }
});
