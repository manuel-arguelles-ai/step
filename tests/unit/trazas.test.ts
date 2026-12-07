// 009 · R4, R5, R6: filas de decision_log, redacción y atributos de las trazas. Sin servicios: exportador en memoria.
import { describe, expect, it } from 'vitest';
import { InMemorySpanExporter, type ReadableSpan } from '@opentelemetry/sdk-trace-base';
import type { ExportResult } from '@opentelemetry/core';
import { PROMPT_SISTEMA_VERSION, RegistroEnMemoria, SolicitudesEnMemoria, ejecutarAgente, type EventoDecision, type TipoEvento } from '@/modules/agent';
import { crearTrazador, estimarCostoUsd, eventoAFila, hashEntrada, redactar } from '@/modules/trace';
import { CTX_DOS_HIJOS, POLITICA_ASISTENCIA, lmsDoble, llamada, modeloConGuion, recuperadorFijo, texto } from './dobles';

const SAL = 'sal-de-prueba';
const evento = (tipo: TipoEvento, extra: Partial<EventoDecision> = {}): EventoDecision => ({
  traceId: CTX_DOS_HIJOS.traceId, instante: '2026-11-27T10:00:00.000Z', tipo, apoderadoId: CTX_DOS_HIJOS.apoderadoId, sesionTipo: 'prueba', detalle: {}, ...extra,
});

describe('R4 hash y filas', () => {
  it('el hash es un HMAC de 64 hex: estable con la misma sal, distinto con otra, y no contiene el texto', () => {
    const h = hashEntrada('¿Cómo va Ana?', SAL);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(hashEntrada('¿Cómo va Ana?', SAL)).toBe(h);
    expect(hashEntrada('¿Cómo va Ana?', 'otra')).not.toBe(h);
    expect(h).not.toContain('Ana');
  });

  it('cada tipo de evento cae en un tipo y un modo válidos de decision_log, con el trace_id y la sesión del evento', () => {
    const tipos: TipoEvento[] = ['ruteo', 'modelo', 'herramienta', 'aclaracion', 'no_encontrado', 'abstencion', 'solicitud_creada', 'borrador_mensaje', 'mensaje_enviado', 'respaldo', 'error_herramienta', 'cifras_no_respaldadas'];
    for (const t of tipos) {
      const f = eventoAFila(evento(t, { entradaHash: 'a'.repeat(64) }), SAL);
      expect(['ruteo', 'herramienta', 'modelo', 'escritura']).toContain(f.tipo);
      expect(['jev', 'modelo']).toContain(f.modo);
      expect(f.trace_id).toBe(CTX_DOS_HIJOS.traceId);
      expect(f.sesion_tipo).toBe('prueba');
      expect(f.entrada_hash).toMatch(/^[0-9a-f]{64}$/);
      expect(f.capa.length).toBeGreaterThan(0);
    }
    expect(eventoAFila(evento('ruteo'), SAL)).toMatchObject({ tipo: 'ruteo', capa: 'jev' });
    expect(eventoAFila(evento('solicitud_creada'), SAL)).toMatchObject({ tipo: 'escritura', capa: 'escritura' });
    expect(eventoAFila(evento('mensaje_enviado'), SAL).tipo).toBe('escritura');
    expect(eventoAFila(evento('modelo', { modeloVersion: 'deepseek.chat/deepseek-flash', promptsVersion: PROMPT_SISTEMA_VERSION }), SAL))
      .toMatchObject({ tipo: 'modelo', capa: 'modelo', modelo_version: 'deepseek.chat/deepseek-flash', prompts_version: PROMPT_SISTEMA_VERSION });
    expect(eventoAFila(evento('herramienta', { herramienta: 'consultar_notas', latenciaMs: 12.6 }), SAL)).toMatchObject({ herramienta: 'consultar_notas', latencia_ms: 13 });
  });

  it('un trace_id que no es uuid se rechaza: sin traza reconstruible no hay registro', () => {
    expect(() => eventoAFila(evento('herramienta', { traceId: 'no-es-uuid' }), SAL)).toThrow();
  });

  it('el apoderado va en evidencia, no el correo; la decisión no lleva el texto del padre', () => {
    const f = eventoAFila(evento('ruteo', { detalle: { modo: 'jev', intencion: 'notas' } }), SAL);
    expect(f.evidencia).toEqual({ apoderadoId: CTX_DOS_HIJOS.apoderadoId });
    expect(JSON.stringify(f)).not.toContain('@');
  });

  it('el costo estimado sale de tokens y una tabla; un modelo sin precio da null y el simulado cero', () => {
    expect(estimarCostoUsd('deepseek.chat/deepseek-flash', 1_000_000, 1_000_000)).toBeGreaterThan(0);
    expect(estimarCostoUsd('modelo-desconocido/x', 100, 100)).toBeNull();
    expect(estimarCostoUsd('simulado/guion', 100, 100)).toBe(0);
  });
});

describe('D36 redacción', () => {
  it('cambia correos y nombres protegidos, en cualquier mayúscula, sin tocar palabras que los contienen', () => {
    const p = ['Ana Lucía Quispe Rojas', 'Ana', 'Quispe', 'padre01@step.test'];
    expect(redactar('Escribe a padre01@step.test o a otro@correo.com sobre Ana Lucía Quispe Rojas y ANA y la banana', p))
      .toBe('Escribe a [correo] o a [correo] sobre [nombre] y [nombre] y la banana');
  });
});

describe('R5 y R6 trazas', () => {
  const NOMBRE_COMPLETO = 'Ana Lucía Quispe Rojas';
  const CORREO = CTX_DOS_HIJOS.emailApoderado;

  async function turno(exportador: InMemorySpanExporter | { export(s: ReadableSpan[], cb: (r: ExportResult) => void): void; shutdown(): Promise<void> }) {
    const d = lmsDoble();
    const trazador = crearTrazador({ exportador: exportador as InMemorySpanExporter, sal: SAL });
    const modelo = modeloConGuion(llamada('consultar_asistencia', { hijo: 'ambos' }), texto(`Asistencia de ${NOMBRE_COMPLETO}: 90,0 %. Te escribí a ${CORREO}.`));
    const r = await ejecutarAgente({
      ...d, ctx: CTX_DOS_HIJOS, registro: new RegistroEnMemoria(), solicitudes: new SolicitudesEnMemoria(), recuperador: recuperadorFijo([POLITICA_ASISTENCIA]),
      pregunta: `Soy ${CORREO}: ¿cómo va la asistencia de ${NOMBRE_COMPLETO}?`, modelos: { principal: modelo }, trazador, conversacionId: 'conv-123',
    });
    return r;
  }

  it('una traza por turno: id OTel = trace_id sin guiones, raíz con session.id, user.id seudónimo y etiqueta trace_id', async () => {
    const exp = new InMemorySpanExporter();
    await turno(exp);
    const spans = exp.getFinishedSpans();
    const raiz = spans.find((s) => s.name === 'agent.turn')!;
    expect(raiz).toBeDefined();
    const esperado = CTX_DOS_HIJOS.traceId.replaceAll('-', '');
    expect(new Set(spans.map((s) => s.spanContext().traceId))).toEqual(new Set([esperado]));
    expect(raiz.attributes['session.id']).toBe('conv-123');
    expect(String(raiz.attributes['user.id'])).toMatch(/^u_[0-9a-f]{16}$/);
    expect(raiz.attributes['user.id']).not.toContain(CTX_DOS_HIJOS.apoderadoId);
    expect(raiz.attributes['mlflow.traceTag.trace_id']).toBe(CTX_DOS_HIJOS.traceId);
    expect(raiz.attributes['mlflow.spanType']).toBe(JSON.stringify('AGENT'));
    expect(spans.some((s) => s.name === 'tool.consultar_asistencia')).toBe(true);
    expect(spans.filter((s) => s.name.startsWith('llm.')).length).toBe(2);
    // Todos los spans cuelgan de la raíz.
    for (const s of spans.filter((x) => x !== raiz)) expect(s.parentSpanContext?.spanId).toBe(raiz.spanContext().spanId);
  });

  it('ningún atributo ni evento de ningún span lleva correos ni nombres completos', async () => {
    const exp = new InMemorySpanExporter();
    await turno(exp);
    const todo = JSON.stringify(exp.getFinishedSpans().map((s) => ({ a: s.attributes, e: s.events, n: s.name, st: s.status })));
    expect(todo).not.toContain(CORREO);
    expect(todo).not.toMatch(/@/);
    expect(todo).not.toContain(NOMBRE_COMPLETO);
    expect(todo).not.toContain('Luis Alberto Quispe Rojas');
    expect(todo).not.toContain(CTX_DOS_HIJOS.apoderadoId);
    expect(todo).toContain('[correo]');
  });

  it('un exportador que nunca responde no retrasa el turno más que el tope de espera (R6)', async () => {
    const colgado = { export() { /* nunca llama al callback */ }, async shutdown() {} };
    const d = lmsDoble();
    const trazador = crearTrazador({ exportador: colgado as unknown as InMemorySpanExporter, sal: SAL, esperaVaciadoMs: 150 });
    const t0 = Date.now();
    const r = await ejecutarAgente({
      ...d, ctx: CTX_DOS_HIJOS, registro: new RegistroEnMemoria(), solicitudes: new SolicitudesEnMemoria(), recuperador: recuperadorFijo([]),
      pregunta: 'hola', modelos: { principal: modeloConGuion(texto('Hola.')) }, trazador,
    });
    expect(r.texto).toBe('Hola.');
    expect(Date.now() - t0).toBeLessThan(1500);
  });

  it('un nombre pegado a un salto de línea también se redacta en entradas y salidas', async () => {
    const exp = new InMemorySpanExporter();
    const d = lmsDoble();
    const trazador = crearTrazador({ exportador: exp, sal: SAL });
    await ejecutarAgente({
      ...d, ctx: CTX_DOS_HIJOS, registro: new RegistroEnMemoria(), solicitudes: new SolicitudesEnMemoria(), recuperador: recuperadorFijo([]),
      pregunta: 'Hola\nAna Lucía Quispe Rojas\nAna', modelos: { principal: modeloConGuion(texto('Listo.')) }, trazador,
    });
    const todo = JSON.stringify(exp.getFinishedSpans().map((s) => s.attributes));
    expect(todo).not.toContain('Ana');
    expect(todo).not.toContain('Quispe');
  });

  it('si el exportador falla, el turno del padre responde igual (R6)', async () => {
    const roto = { export(_s: ReadableSpan[], cb: (r: ExportResult) => void) { cb({ code: 1, error: new Error('MLflow caído') }); }, async shutdown() {} };
    const r = await turno(roto);
    expect(r.texto).toContain('90,0 %');
  });
});
