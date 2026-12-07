// 007 · integración: conector y herramientas contra el lms-mock real; solicitudes y RLS contra Postgres (step_c_test).
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import pg from 'pg';
import { llamada, modeloConGuion, texto } from '../unit/dobles';
import { ErrorLms, crearClienteLms, type ClienteLms } from '@/modules/lms';
import { ErrorRolInseguro, conContexto, crearPool } from '@/modules/db';
import {
  RegistroEnMemoria, SolicitudesEnMemoria, ejecutarAgente, crearHerramientas, enviarMensajeConfirmado, recuperadorPostgres, repositorioSolicitudesPg, resumirAsistencia,
  type ContextoAgente,
} from '@/modules/agent';

const APO_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const APO_B = 'bbbbbbbb-0000-4000-8000-00000000000b';

let lms: ClienteLms;
let ctxA: ContextoAgente;
let ctxB: ContextoAgente;
let pool: pg.Pool;
let poolUno: pg.Pool;
let adm: pg.Client;

const dbConf = (user: string, max = 4): pg.PoolConfig => ({ host: '127.0.0.1', port: Number(process.env.STEP_DB_PORT ?? 5433), database: inject('baseDatos'), user, max });

async function contexto(lmsApoderadoId: string, apoderadoId: string, traceId: string): Promise<ContextoAgente> {
  const hijos = await lms.hijosDeApoderado(lmsApoderadoId);
  return {
    apoderadoId, lmsApoderadoId, emailApoderado: `${lmsApoderadoId}@step.test`, sesionTipo: 'prueba', traceId,
    hijos: hijos.map((h) => ({ alumnoId: h.id, nombre: `${h.givenName} ${h.familyName1}`, alias: [h.givenName.split(' ')[0]!] })),
  };
}

beforeAll(async () => {
  lms = crearClienteLms({ baseUrl: inject('lmsBaseUrl'), serviceKey: inject('lmsServiceKey') });
  ctxA = await contexto('gua-01', APO_A, '00000000-0000-4000-8000-0000000000a1');
  ctxB = await contexto('gua-02', APO_B, '00000000-0000-4000-8000-0000000000b1');
  pool = new pg.Pool(dbConf('step_app'));
  poolUno = new pg.Pool(dbConf('step_app', 1));
  adm = new pg.Client(dbConf('postgres'));
  await adm.connect();
  // Provisión de vínculos como superusuario (step_app no puede crearlos, D38), igual que lo haría el proceso de alta.
  await adm.query('truncate mensajes_chat, conversaciones, solicitudes, docente_alumno, apoderado_alumno, apoderados restart identity cascade');
  await adm.query(`insert into apoderados (id, email, nombre, lms_apoderado_ref) values ($1, 'a@ejemplo.test', 'Apoderado A', 'gua-01'), ($2, 'b@ejemplo.test', 'Apoderado B', 'gua-02')`, [APO_A, APO_B]);
  for (const [ctx, apo] of [[ctxA, APO_A], [ctxB, APO_B]] as const) {
    for (const h of ctx.hijos) await adm.query(`insert into apoderado_alumno (apoderado_id, alumno_lms_ref, parentesco) values ($1, $2, 'padre')`, [apo, h.alumnoId]);
  }
});

afterAll(async () => {
  await pool?.end();
  await poolUno?.end();
  await adm?.end();
});

describe('conector contra el lms-mock real', () => {
  it('apoderado por correo e hijos validados con el contrato', async () => {
    const g = await lms.apoderadoPorEmail('padre01@step.test');
    expect(g.id).toBe('gua-01');
    expect(ctxA.hijos.map((h) => h.alumnoId)).toEqual(['alu-01', 'alu-02']);
  });

  it('el resumen calculado por el agente coincide con el del LMS (misma regla, sin el modelo)', async () => {
    for (const h of ctxA.hijos) {
      const a = await lms.asistencia(h.alumnoId, 'gua-01');
      const mio = resumirAsistencia(a.records);
      expect({ total: mio.total, presente: mio.presente, tardanza: mio.tardanza, falta: mio.falta, falta_justificada: mio.falta_justificada, inasistencias: mio.inasistencias, porcentajeAsistencia: mio.porcentajeAsistencia }).toEqual(a.summary);
    }
  });

  it('un alumno ajeno con el apoderado de la sesión: 403 tipado', async () => {
    const ajeno = ctxB.hijos[0]!.alumnoId;
    await expect(lms.notas(ajeno, 'gua-01')).rejects.toMatchObject({ tipo: 'http', status: 403, codigo: 'alumno_ajeno' });
  });

  it('una clave de servicio incorrecta: 401 tipado', async () => {
    const malo = crearClienteLms({ baseUrl: inject('lmsBaseUrl'), serviceKey: 'incorrecta' });
    const e = await malo.hijosDeApoderado('gua-01').catch((x) => x);
    expect(e).toBeInstanceOf(ErrorLms);
    expect(e.status).toBe(401);
  });
});

describe('herramientas contra el lms-mock real', () => {
  const tools = (ctx: ContextoAgente) => {
    const registro = new RegistroEnMemoria();
    const t = crearHerramientas({ ctx, lms, recuperador: { buscar: async () => [] }, solicitudes: new SolicitudesEnMemoria(), registro });
    const run = (n: keyof typeof t, e: unknown) => (t[n] as unknown as { execute: (e: unknown, o: unknown) => Promise<unknown> }).execute(e, { toolCallId: 'x', messages: [] });
    return { run, registro };
  };

  it('«ambos» trae a los dos hijos con las cifras del LMS', async () => {
    const r = (await tools(ctxA).run('consultar_asistencia', { hijo: 'ambos' })) as { resultados: { hijo: string; porcentajeAsistencia: number }[] };
    expect(r.resultados).toHaveLength(2);
    for (const [i, h] of ctxA.hijos.entries()) {
      expect(r.resultados[i]!.porcentajeAsistencia).toBe((await lms.asistencia(h.alumnoId, 'gua-01')).summary.porcentajeAsistencia);
    }
  });

  it('notas, sílabo y fortalezas con datos reales del LMS', async () => {
    const { run } = tools(ctxA);
    const nombre = ctxA.hijos[0]!.alias![0]!;
    const notas = (await run('consultar_notas', { hijo: nombre })) as { resultados: { promedioGeneral: number; cursos: unknown[] }[] };
    expect(notas.resultados[0]!.cursos.length).toBeGreaterThan(0);
    expect(notas.resultados[0]!.promedioGeneral).toBeGreaterThan(0);
    const silabo = (await run('consultar_silabo', { hijo: nombre })) as { resultados: { cursos: { temas?: unknown; bimestres: unknown[] }[] }[] };
    expect(silabo.resultados[0]!.cursos.length).toBe(6);
    const fd = (await run('fortalezas_y_debilidades', { hijo: nombre })) as { resultados: { criterio: string }[] };
    expect(fd.resultados[0]!.criterio).toMatch(/aprobatorio/);
  });

  it('el nombre de un hijo de otro apoderado no se encuentra', async () => {
    const ajeno = ctxB.hijos[0]!.nombre;
    expect(await tools(ctxA).run('consultar_notas', { hijo: ajeno })).toEqual({ noEncontrado: true, mensaje: 'no encontrado entre tus hijos' });
  });
});

describe('db: conContexto y RLS (D38)', () => {
  it('rechaza un pool que se conecta como superusuario', async () => {
    const sup = new pg.Pool(dbConf('postgres', 1));
    await expect(conContexto(sup, { rol: 'secretaria', sesionTipo: 'prueba' }, async () => 1)).rejects.toBeInstanceOf(ErrorRolInseguro);
    await sup.end();
  });

  it('rechaza un contexto inválido antes de tocar la base', async () => {
    await expect(conContexto(pool, { rol: 'apoderado', apoderadoId: "x' or 1=1 --", sesionTipo: 'prueba' } as never, async () => 1)).rejects.toThrow();
  });

  it('fija el contexto solo dentro de la transacción', async () => {
    const dentro = await conContexto(pool, { rol: 'apoderado', apoderadoId: APO_A, sesionTipo: 'google' }, async (c) =>
      (await c.query(`select app_rol() as rol, app_apoderado_id()::text as apo, app_sesion_tipo() as ses`)).rows[0]);
    expect(dentro).toEqual({ rol: 'apoderado', apo: APO_A, ses: 'google' });
  });

  it('un apoderado no puede crear una solicitud para un alumno ajeno (la RLS lo rechaza)', async () => {
    const ajeno = ctxB.hijos[0]!.alumnoId;
    await expect(conContexto(pool, { rol: 'apoderado', apoderadoId: APO_A, sesionTipo: 'prueba' }, (c) =>
      c.query(`insert into solicitudes (tipo, apoderado_id, alumno_lms_ref) values ('justificacion', $1, $2)`, [APO_A, ajeno]))).rejects.toThrow(/row-level security/);
  });
});

describe('solicitud de justificación real (step + LMS)', () => {
  let fecha: string;
  let hijo: string;
  beforeAll(async () => {
    for (const h of ctxA.hijos) {
      const f = (await lms.asistencia(h.alumnoId, 'gua-01')).records.find((r) => r.status === 'falta');
      if (f) { fecha = f.date; hijo = h.alumnoId; break; }
    }
    expect(fecha).toBeTruthy();
  });

  it('crea la solicitud pendiente en step y en el LMS, y la asistencia sigue en falta', async () => {
    const repo = repositorioSolicitudesPg(pool, lms);
    const s = await repo.crearJustificacion(ctxA, { alumnoId: hijo, fecha, motivo: 'Estuvo con fiebre (prueba de integración)' });
    expect(s.estado).toBe('pendiente');
    const fila = (await adm.query('select tipo, estado, creada_por, alumno_lms_ref, carga from solicitudes where id = $1', [s.id])).rows[0];
    expect(fila).toMatchObject({ tipo: 'justificacion', estado: 'pendiente', creada_por: 'agente', alumno_lms_ref: hijo, carga: { fecha, lmsJustificacionId: s.lmsJustificacionId } });
    const enLms = (await lms.justificaciones(hijo, 'gua-01')).find((j) => j.id === s.lmsJustificacionId);
    expect(enLms?.status).toBe('pendiente');
    expect((await lms.asistencia(hijo, 'gua-01')).records.find((r) => r.date === fecha)?.status).toBe('falta');
  });

  it('si el LMS rechaza (ya hay una solicitud ese día), no queda nada nuevo en step', async () => {
    const antes = Number((await adm.query('select count(*) from solicitudes')).rows[0].count);
    await expect(repositorioSolicitudesPg(pool, lms).crearJustificacion(ctxA, { alumnoId: hijo, fecha, motivo: 'Segundo intento' }))
      .rejects.toMatchObject({ tipo: 'http', status: 409 });
    expect(Number((await adm.query('select count(*) from solicitudes')).rows[0].count)).toBe(antes);
  });

  it('un alumno sin vínculo en step no llega al LMS', async () => {
    const ajeno = ctxB.hijos[0]!.alumnoId;
    await expect(repositorioSolicitudesPg(pool, lms).crearJustificacion(ctxA, { alumnoId: ajeno, fecha, motivo: 'Intento ajeno' }))
      .rejects.toMatchObject({ codigo: 'vinculo_no_provisionado' });
    expect((await lms.justificaciones(ajeno, 'gua-02')).filter((j) => j.reason === 'Intento ajeno')).toHaveLength(0);
  });
});

describe('pool reutilizado sin contexto', () => {
  it('una conexión devuelta al pool no conserva el contexto, ni siquiera tras un SET de sesión dentro de fn', async () => {
    expect(Number((await adm.query('select count(*) from solicitudes')).rows[0].count)).toBeGreaterThan(0);
    await conContexto(poolUno, { rol: 'apoderado', apoderadoId: APO_A, sesionTipo: 'prueba' }, async (c) => {
      expect(Number((await c.query('select count(*) from solicitudes')).rows[0].count)).toBeGreaterThan(0);
      // Un SET de sesión (no local) por error: RESET ALL al soltar la conexión lo borra.
      await c.query(`select set_config('app.rol', 'apoderado', false), set_config('app.apoderado_id', $1, false)`, [APO_A]);
    });
    const misma = await poolUno.connect();
    try {
      const r = await misma.query(`select count(*)::int as n, coalesce(current_setting('app.rol', true), '') as rol from solicitudes`);
      expect(r.rows[0]).toEqual({ n: 0, rol: '' });
    } finally { misma.release(); }
  });
});

describe('envío confirmado de un mensaje (acción aparte del agente)', () => {
  it('envía al LMS con visibilidad solo_hijo y deja la solicitud enviada en step', async () => {
    const registro = new RegistroEnMemoria();
    const nombre = ctxA.hijos[1]!.alias![0]!;
    const r = await enviarMensajeConfirmado({ pool, lms, registro }, ctxA, { hijo: nombre, texto: 'Estoy orgulloso de tu esfuerzo. (prueba)' });
    expect(r.visibilidad).toBe('solo_hijo');
    const fila = (await adm.query('select tipo, estado, visibilidad from solicitudes where id = $1', [r.id])).rows[0];
    expect(fila).toEqual({ tipo: 'mensaje', estado: 'enviada', visibilidad: 'solo_hijo' });
    expect(registro.eventos.map((e) => e.tipo)).toEqual(['mensaje_enviado']);
  });
});

describe('recuperador de políticas sobre buscar_hibrido', () => {
  it('trae solo documentos vigentes, con título, versión y vigencia', async () => {
    const vec = `[${Array.from({ length: 1024 }, (_, i) => (i % 7) / 10 + 0.01).join(',')}]`;
    const sha = (n: number) => String(n).repeat(64).slice(0, 64);
    await adm.query(`insert into documentos (id, sha256, titulo, version, vigente_desde, vigente_hasta, origen) values
      ('d0000000-0000-4000-8000-000000000001', $1, 'Reglamento de asistencia', '2.1', '2026-03-01', null, 'reglamento.pdf'),
      ('d0000000-0000-4000-8000-000000000002', $2, 'Reglamento antiguo', '1.0', '2025-03-01', '2025-12-31', 'viejo.pdf')`, [sha(1), sha(2)]);
    await adm.query(`insert into fragmentos (documento_id, orden, texto, embedding, embedding_modelo, embedding_dim) values
      ('d0000000-0000-4000-8000-000000000001', 1, 'Las inasistencias se justifican dentro de las 48 horas con un documento.', $1::vector, 'bge-m3', 1024),
      ('d0000000-0000-4000-8000-000000000002', 1, 'Las inasistencias se justifican dentro de 7 días.', $1::vector, 'bge-m3', 1024)`, [vec]);
    const r = await recuperadorPostgres(pool, { embeber: async () => null }).buscar('justificar inasistencias');
    expect(r.map((f) => [f.titulo, f.version, f.vigenteDesde, f.vigenteHasta])).toEqual([['Reglamento de asistencia', '2.1', '2026-03-01', null]]);
  });
});

describe('H3 atomicidad de conContexto', () => {
  it('si fn inserta y luego lanza, la fila no queda (rollback, no commit)', async () => {
    const marca = `h3-${Date.now()}`;
    const alumno = ctxA.hijos[0]!.alumnoId;
    await expect(conContexto(pool, { rol: 'apoderado', apoderadoId: APO_A, sesionTipo: 'prueba' }, async (c) => {
      await c.query(`insert into solicitudes (tipo, apoderado_id, alumno_lms_ref, carga) values ('justificacion', $1, $2, $3)`, [APO_A, alumno, JSON.stringify({ marca })]);
      // Dentro de la transacción la fila sí se ve: lo que falla es el commit, no el insert.
      expect(Number((await c.query(`select count(*) from solicitudes where carga->>'marca' = $1`, [marca])).rows[0].count)).toBe(1);
      throw new Error('falla a mitad de la operación');
    })).rejects.toThrow('falla a mitad de la operación');
    expect(Number((await adm.query(`select count(*) from solicitudes where carga->>'marca' = $1`, [marca])).rows[0].count)).toBe(0);
  });
});

describe('H8 agente (modelo simulado) → solicitar_justificacion → repositorio Pg real', () => {
  it('la fila pendiente queda visible con el contexto del apoderado dueño y no con el de otro', async () => {
    let fecha = ''; let alumno = ''; let nombre = '';
    for (const h of ctxA.hijos) {
      const f = (await lms.asistencia(h.alumnoId, 'gua-01')).records.filter((r) => r.status === 'falta').at(-1);
      if (f) { fecha = f.date; alumno = h.alumnoId; nombre = h.alias![0]!; break; }
    }
    expect(fecha).toBeTruthy();
    // Si otra prueba ya justificó ese día, el LMS respondería 409: tomo una fecha sin solicitud previa.
    const previas = new Set((await lms.justificaciones(alumno, 'gua-01')).map((j) => j.date));
    if (previas.has(fecha)) {
      const libre = (await lms.asistencia(alumno, 'gua-01')).records.find((r) => r.status === 'falta' && !previas.has(r.date));
      if (!libre) throw new Error('no hay una falta sin solicitud previa en los datos sembrados');
      fecha = libre.date;
    }
    const modelo = modeloConGuion(
      llamada('solicitar_justificacion', { hijo: nombre, fecha, motivo: 'Cita médica (integración agente + Postgres)' }),
      texto('Dejé la solicitud pendiente; secretaría la revisará.'),
    );
    const r = await ejecutarAgente({
      ctx: ctxA, pregunta: `Justifica la falta del ${fecha}, tuvo cita médica`, modelos: { principal: modelo }, lms,
      recuperador: { buscar: async () => [] }, solicitudes: repositorioSolicitudesPg(pool, lms), registro: new RegistroEnMemoria(),
    });
    expect(r.solicitudesCreadas).toHaveLength(1);
    const id = (r.solicitudesCreadas[0] as { id: string }).id;
    const ver = (apoderadoId: string) => conContexto(pool, { rol: 'apoderado', apoderadoId, sesionTipo: 'prueba' }, async (c) =>
      (await c.query('select estado, alumno_lms_ref, creada_por from solicitudes where id = $1', [id])).rows);
    expect(await ver(APO_A)).toEqual([{ estado: 'pendiente', alumno_lms_ref: alumno, creada_por: 'agente' }]);
    expect(await ver(APO_B)).toEqual([]);
  });
});

// QA C H4 (tanda 2): fijo el comportamiento ACTUAL ante un LMS caído. Orden: vínculo bajo RLS → LMS → fila en step, todo en una transacción.
// No lo invierto (insertar primero y llamar al LMS después): ver specs/007-conector-y-agente/spec.md, «Límite del orden LMS/step».
describe('H4 LMS caído al crear una justificación o enviar un mensaje (comportamiento fijado)', () => {
  const lmsCaido: ClienteLms = new Proxy({} as ClienteLms, {
    get: (_t, metodo) => async () => { throw new ErrorLms('red', `LMS caído (${String(metodo)})`); },
  });
  const cuenta = async () => Number((await adm.query('select count(*) from solicitudes')).rows[0].count);

  it('justificación: el error del LMS sube tal cual y no queda fila ni pendiente ni huérfana en step', async () => {
    const hijo = ctxA.hijos[0]!.alumnoId;
    const antes = await cuenta();
    await expect(repositorioSolicitudesPg(pool, lmsCaido).crearJustificacion(ctxA, { alumnoId: hijo, fecha: '2026-03-02', motivo: 'LMS caído' }))
      .rejects.toMatchObject({ tipo: 'red' });
    expect(await cuenta()).toBe(antes);
  });

  it('mensaje: el error del LMS sube, no queda solicitud en step y no se registra mensaje_enviado', async () => {
    const registro = new RegistroEnMemoria();
    const antes = await cuenta();
    await expect(enviarMensajeConfirmado({ pool, lms: lmsCaido, registro }, ctxA, { hijo: ctxA.hijos[0]!.alias![0]!, texto: 'No debe quedar rastro' }))
      .rejects.toMatchObject({ tipo: 'red' });
    expect(await cuenta()).toBe(antes);
    expect(registro.eventos).toEqual([]);
  });
});
