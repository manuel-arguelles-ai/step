// D28 y D38: registro de decisiones sobre decision_log. Solo inserta, con el rol step_app y el contexto de la sesión.
import { z } from 'zod';
import { conContexto, type Pool } from '@/modules/db';
import type { EventoDecision, RegistroDecisiones, TipoEvento } from '@/modules/agent';
import { estimarCostoUsd } from './costos';
import { hashEntrada, salDeHash } from './redactar';

const Uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

type TipoFila = 'ruteo' | 'herramienta' | 'modelo' | 'escritura';
type Capa = 'jev' | 'modelo' | 'herramienta' | 'escritura';

const MAPA: Record<TipoEvento, { tipo: TipoFila; capa: Capa; actor: string }> = {
  ruteo: { tipo: 'ruteo', capa: 'jev', actor: 'jev' },
  modelo: { tipo: 'modelo', capa: 'modelo', actor: 'agente' },
  respaldo: { tipo: 'modelo', capa: 'modelo', actor: 'agente' },
  cifras_no_respaldadas: { tipo: 'modelo', capa: 'modelo', actor: 'agente' },
  // Como las cifras: es una verificación del texto del modelo, no una herramienta ni una escritura.
  derivacion_no_respaldada: { tipo: 'modelo', capa: 'modelo', actor: 'agente' },
  herramienta: { tipo: 'herramienta', capa: 'herramienta', actor: 'agente' },
  aclaracion: { tipo: 'herramienta', capa: 'herramienta', actor: 'agente' },
  no_encontrado: { tipo: 'herramienta', capa: 'herramienta', actor: 'agente' },
  error_herramienta: { tipo: 'herramienta', capa: 'herramienta', actor: 'agente' },
  borrador_mensaje: { tipo: 'herramienta', capa: 'herramienta', actor: 'agente' },
  abstencion: { tipo: 'herramienta', capa: 'herramienta', actor: 'agente' },
  solicitud_creada: { tipo: 'escritura', capa: 'escritura', actor: 'agente' },
  // El mensaje solo se envía cuando el padre lo confirma: ahí el actor es él, no el agente.
  mensaje_enviado: { tipo: 'escritura', capa: 'escritura', actor: 'apoderado' },
  // D28: la decisión humana sobre una solicitud también es parte del rastro. Uso «escritura», que el CHECK de 003 ya admite, en vez de una
  // migración con un tipo nuevo: lo que distingue a la fila es el actor y `decision.evento`.
  decision_secretaria: { tipo: 'escritura', capa: 'escritura', actor: 'secretaria' },
  // D42: el reranking es parte de buscar_politicas. Uso tipo y capa «herramienta», que el CHECK de 003 ya admite, en vez de migrar:
  // lo distingue `decision.evento = 'reranking'`.
  reranking: { tipo: 'herramienta', capa: 'herramienta', actor: 'agente' },
  // D28 (019): la espera en cola o el reintento tras un 429 es parte de la llamada al modelo, así que va como «modelo», que el CHECK de 003
  // ya admite; si la petición era de Jev, va con el enrutador (ver eventoAFila). Lo distingue `decision.evento = 'cola'`, sin migración.
  cola: { tipo: 'modelo', capa: 'modelo', actor: 'agente' },
};

/** D42: el costo del reranking lo estimo aquí con los tokens que trae el evento, con la misma tabla de precios que las llamadas del bucle. */
function costoDe(e: EventoDecision): number | null {
  if (e.costoUsd !== undefined) return e.costoUsd;
  const te = e.detalle.tokensEntrada, ts = e.detalle.tokensSalida;
  if (e.tipo !== 'reranking' || !e.modeloVersion || typeof te !== 'number') return null;
  return estimarCostoUsd(e.modeloVersion, te, typeof ts === 'number' ? ts : 0);
}

export interface FilaDecision {
  trace_id: string;
  instante: string;
  actor: string;
  sesion_tipo: 'google' | 'prueba';
  capa: Capa;
  tipo: TipoFila;
  entrada_hash: string;
  decision: Record<string, unknown>;
  modelo_version: string | null;
  prompts_version: string | null;
  herramienta: string | null;
  evidencia: Record<string, unknown>;
  costo_usd: number | null;
  latencia_ms: number | null;
  modo: 'jev' | 'modelo';
}

/**
 * Función pura: un EventoDecision del agente pasa a una fila de decision_log.
 * D36: la decisión lleva metadatos y ids resueltos por el servidor, no el texto del padre; el apoderado va en `evidencia` como uuid interno.
 */
export function eventoAFila(e: EventoDecision, sal: string): FilaDecision {
  const traceId = Uuid.parse(e.traceId);
  let m = MAPA[e.tipo];
  // Una abstención sin herramienta es del enrutador (Jev seguro de que es otro tema), no de escalar_a_persona.
  if (e.tipo === 'abstencion' && !e.herramienta) m = { tipo: 'ruteo', capa: 'jev', actor: 'jev' };
  if (e.tipo === 'cola' && e.detalle.proveedor === 'jev') m = { tipo: 'ruteo', capa: 'jev', actor: 'jev' };
  return {
    trace_id: traceId,
    instante: e.instante,
    actor: m.actor,
    sesion_tipo: e.sesionTipo,
    capa: m.capa,
    tipo: m.tipo,
    entrada_hash: e.entradaHash ?? hashEntrada(`${traceId}:${e.tipo}`, sal),
    decision: { evento: e.tipo, ...e.detalle },
    modelo_version: e.modeloVersion ?? null,
    prompts_version: e.promptsVersion ?? null,
    herramienta: e.herramienta ?? null,
    evidencia: { apoderadoId: e.apoderadoId },
    costo_usd: costoDe(e),
    latencia_ms: e.latenciaMs == null ? null : Math.round(e.latenciaMs),
    modo: e.modo ?? (m.capa === 'jev' && e.detalle.modo === 'jev' ? 'jev' : 'modelo'),
  };
}

const INSERTAR = `insert into decision_log
  (trace_id, instante, actor, sesion_tipo, capa, tipo, entrada_hash, decision, modelo_version, prompts_version, herramienta, evidencia, costo_usd, latencia_ms, modo)
  values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12::jsonb,$13,$14,$15)`;

export interface OpcionesRegistroPg {
  /** Sal del HMAC de la entrada. Por defecto STEP_HASH_SAL. */
  sal?: string;
}

/**
 * D28: cada evento es una inserción con el rol step_app. Fijo el contexto con conContexto (set_config local a la transacción):
 * el trigger de 005 compara sesion_tipo con app.sesion_tipo, así que una sesión de prueba no puede firmar como google.
 * Si la inserción falla, el error sube: prefiero que una decisión sin registro se note a servirla sin rastro (constitución V).
 * Sin RETURNING: step_app tiene INSERT pero no SELECT sobre decision_log.
 */
export function registroDecisionesPg(pool: Pool, op: OpcionesRegistroPg = {}): RegistroDecisiones {
  const sal = op.sal ?? salDeHash();
  return {
    async registrar(e) {
      const f = eventoAFila(e, sal);
      const ctxDb = e.tipo === 'decision_secretaria'
        ? { rol: 'secretaria' as const, sesionTipo: e.sesionTipo }
        : { rol: 'apoderado' as const, apoderadoId: e.apoderadoId, sesionTipo: e.sesionTipo };
      await conContexto(pool, ctxDb, (c) => c.query(INSERTAR, [
        f.trace_id, f.instante, f.actor, f.sesion_tipo, f.capa, f.tipo, f.entrada_hash, JSON.stringify(f.decision), f.modelo_version,
        f.prompts_version, f.herramienta, JSON.stringify(f.evidencia), f.costo_usd, f.latencia_ms, f.modo,
      ]));
    },
  };
}
