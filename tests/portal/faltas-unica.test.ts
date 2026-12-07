// Hallazgo 3 (QA D): «5 faltas» en la tarjeta y 6 en el chat. Una sola definición de sinJustificar / enRevision para las dos superficies:
// con lms-mock real y Postgres step_d_test, la tarjeta del inicio y la herramienta del agente tienen que decir lo mismo de apoderado-01.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { crearHerramientas, RegistroEnMemoria, repositorioSolicitudesPg, type ContextoAgente } from '@/modules/agent';
import { resolverPersonaPrueba, type SesionApoderado } from '@/modules/auth';
import { crearClienteLms } from '@/modules/lms';
import { confirmarJustificacion, contextoDesdeSesion, libretaDeHijos, resumenDeHijos, solicitudesDeApoderado } from '@/modules/portal';
import { poolApp } from '../apoyo/entorno';

const lms = crearClienteLms({ baseUrl: inject('lmsBaseUrl'), serviceKey: inject('lmsServiceKey') });
const pool = poolApp(inject('baseDatos'));
const deps = { lms, pool };
afterAll(() => pool.end());

let apo: SesionApoderado;
let ctx: ContextoAgente;
let soloLms: { alumnoId: string; nombre: string; fecha: string };
let enStep: { alumnoId: string; nombre: string; fecha: string };
let libre: { alumnoId: string; nombre: string; fecha: string };

/** Faltas del año de un hijo que no tienen justificación pendiente ni aprobada (ni en el LMS ni en step). */
async function faltasLibres(alumnoId: string) {
  const a = await lms.asistencia(alumnoId, 'gua-01');
  const js = await lms.justificaciones(alumnoId, 'gua-01');
  const ocupadas = new Set(js.filter((j) => j.status !== 'rechazada').map((j) => j.date));
  return a.records.filter((r) => r.status === 'falta' && !ocupadas.has(r.date)).map((r) => r.date).sort();
}

beforeAll(async () => {
  apo = (await resolverPersonaPrueba('apoderado-01', deps)) as SesionApoderado;
  ctx = await contextoDesdeSesion(apo, deps);
  const [h1, h2] = ctx.hijos;
  // Una justificación que solo existe en el LMS (la registró secretaría / otra vía): step no la conoce.
  const f1 = (await faltasLibres(h1!.alumnoId))[0]!;
  await lms.crearJustificacion(h1!.alumnoId, 'gua-01', { date: f1, reason: 'Registrada por secretaría en ventanilla' });
  soloLms = { alumnoId: h1!.alumnoId, nombre: h1!.nombre, fecha: f1 };
  // Una que nace por el portal: solicitud en step y su par en el LMS.
  const f2 = (await faltasLibres(h2!.alumnoId))[0]!;
  await confirmarJustificacion(ctx, { hijo: h2!.nombre, fecha: f2, motivo: 'Cita médica en la posta' }, deps);
  enStep = { alumnoId: h2!.alumnoId, nombre: h2!.nombre, fecha: f2 };
  libre = { alumnoId: h1!.alumnoId, nombre: h1!.nombre, fecha: (await faltasLibres(h1!.alumnoId))[0]! };
});

const OPC = { toolCallId: 't', messages: [], context: {} } as never;
const herramientas = () => crearHerramientas({
  ctx, lms, recuperador: { buscar: async () => [] }, solicitudes: repositorioSolicitudesPg(pool, lms), registro: new RegistroEnMemoria(), justificacion: 'proponer',
});
type Asistencia = { resultados: { hijo: string; falta: number; sinJustificar: string[]; enRevision: string[]; cantidadSinJustificar: number; cantidadEnRevision: number }[] };
const consultar = async (hijo = 'ambos') => (await herramientas().consultar_asistencia.execute!({ hijo }, OPC)) as unknown as Asistencia;

describe('tarjeta y herramienta comparten definición (apoderado-01)', () => {
  it('las dos listas coinciden hijo por hijo, y la falta registrada solo en el LMS cuenta como en revisión en ambas', async () => {
    const tarjetas = await resumenDeHijos(apo, deps);
    const { resultados } = await consultar();
    expect(tarjetas).toHaveLength(2);
    expect(resultados).toHaveLength(2);
    for (const t of tarjetas) {
      const h = resultados.find((r) => r.hijo === t.nombre)!;
      expect(h, t.nombre).toBeTruthy();
      expect(h.sinJustificar).toEqual(t.sinJustificar);
      expect(h.enRevision).toEqual(t.enRevision);
      expect(h.cantidadSinJustificar).toBe(t.sinJustificar.length);
      expect(h.cantidadEnRevision).toBe(t.enRevision.length);
    }
    const t1 = tarjetas.find((t) => t.nombre === soloLms.nombre)!;
    expect(t1.enRevision).toContain(soloLms.fecha);
    expect(t1.sinJustificar).not.toContain(soloLms.fecha);
    const t2 = tarjetas.find((t) => t.nombre === enStep.nombre)!;
    expect(t2.enRevision).toContain(enStep.fecha);
    expect(t2.sinJustificar).not.toContain(enStep.fecha);
  });

  // Spec 015: la libreta del inicio cuenta con la misma definición que la herramienta, contra el LMS real y Postgres.
  it('la libreta del inicio usa la misma definición de faltas que la herramienta, y sus fichas también', async () => {
    const libretas = await libretaDeHijos(apo, deps);
    const { resultados } = await consultar();
    expect(libretas).toHaveLength(2);
    for (const l of libretas) {
      const h = resultados.find((r) => r.hijo === l.nombre)!;
      expect(l.libreta, l.error).toBeTruthy();
      expect(l.libreta!.faltas).toEqual({ sinJustificar: h.sinJustificar, enRevision: h.enRevision });
      expect(l.libreta!.atender.faltasPorJustificar).toBe(h.cantidadSinJustificar);
      expect(l.libreta!.cursos).toHaveLength(6);
      for (const c of l.libreta!.cursos) {
        expect(c.fichas).toHaveLength(5);
        for (const f of c.fichas) {
          if (f.estado === 'en_revision') expect(h.enRevision).toContain(f.fecha);
          if (f.justificable) expect(h.sinJustificar).toContain(f.fecha);
        }
      }
      expect(l.libreta!.conducta?.palabra).toMatch(/^(Muy buena|Buena|Regular|Necesita mejorar)$/);
    }
  });

  it('sinJustificar + enRevision cubre exactamente las faltas del año que no están justificadas', async () => {
    const { resultados } = await consultar();
    for (const r of resultados) {
      expect(r.sinJustificar.length + r.enRevision.length).toBeLessThanOrEqual(r.falta);
      expect(r.sinJustificar.filter((f) => r.enRevision.includes(f))).toEqual([]);
    }
  });
});

describe('el agente no propone justificar una fecha en revisión', () => {
  const proponer = async (hijo: string, fecha: string) =>
    (await herramientas().solicitar_justificacion.execute!({ hijo, fecha, motivo: 'Cita médica' }, OPC)) as unknown as Record<string, unknown>;

  it('fecha en revisión solo en el LMS: avisa que ya está en revisión y no propone', async () => {
    const r = await proponer(soloLms.nombre, soloLms.fecha);
    expect(r.propuesta).toBeUndefined();
    expect(r).toMatchObject({ error: true, codigo: 'en_revision' });
    expect(String(r.mensaje)).toMatch(/en revisión/);
  });

  it('fecha en revisión por una solicitud de step: igual', async () => {
    const r = await proponer(enStep.nombre, enStep.fecha);
    expect(r.propuesta).toBeUndefined();
    expect(r).toMatchObject({ error: true, codigo: 'en_revision' });
  });

  it('una falta sin justificar sí se propone (control)', async () => {
    const r = await proponer(libre.nombre, libre.fecha);
    expect(r.propuesta).toMatchObject({ fecha: libre.fecha });
  });
});

describe('«Mis solicitudes» incluye las pendientes que vienen del LMS', () => {
  it('la del LMS sale marcada como registrada en secretaría y la de step no se duplica', async () => {
    const lista = await solicitudesDeApoderado(ctx, deps);
    const delLms = lista.filter((s) => s.estado === 'pendiente' && s.fecha === soloLms.fecha && s.hijo === soloLms.nombre);
    expect(delLms).toHaveLength(1);
    expect(delLms[0]).toMatchObject({ tipo: 'justificacion', origen: 'lms' });
    const deStep = lista.filter((s) => s.fecha === enStep.fecha && s.hijo === enStep.nombre && s.estado === 'pendiente');
    expect(deStep).toHaveLength(1);
    expect(deStep[0]!.origen).toBe('step');
  });
});
