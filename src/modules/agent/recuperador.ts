import type { Pool } from '@/modules/db';
import { configReranking, rerankerDesdeConfig, type Reranker } from '@/modules/rag';
import type { FragmentoPolitica, Recuperador } from './tipos';
import { turnoAbierto } from './turnos';

export type Embebedor = (texto: string) => Promise<number[] | null>;

/**
 * Embeddings bge-m3 por Ollama (EMBEDDINGS_URL, por defecto http://localhost:11434).
 * Si Ollama no responde devuelvo null y la búsqueda sigue solo por texto: buscar_hibrido acepta un embedding nulo.
 */
export function embebedorOllama(op: { url?: string; modelo?: string; timeoutMs?: number } = {}): Embebedor {
  const url = (op.url ?? process.env.EMBEDDINGS_URL ?? 'http://localhost:11434').replace(/\/+$/, '');
  return async (texto) => {
    try {
      const r = await fetch(`${url}/api/embed`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: op.modelo ?? 'bge-m3', input: texto }),
        signal: AbortSignal.timeout(op.timeoutMs ?? 5000),
      });
      if (!r.ok) return null;
      const j = (await r.json()) as { embeddings?: number[][] };
      const v = j.embeddings?.[0];
      return Array.isArray(v) && v.length === 1024 ? v : null;
    } catch {
      return null;
    }
  };
}

export interface OpcionesReranking {
  reranker: Reranker;
  /** Candidatos que se piden a buscar_hibrido antes de reordenar (STEP_RERANK_CANDIDATOS). */
  candidatos: number;
  /** Con cuántos se queda; sin valor, el k de quien llama (STEP_RERANK_K). */
  k?: number;
}

type Fila = { fragmento_id: string | number; titulo: string; version: string; desde: string; hasta: string | null; origen: string; texto: string; score: number };

/**
 * D04 y D23: búsqueda híbrida en Postgres (vector + texto en español, RRF) que ya filtra por vigencia y trae título, versión y vigencia.
 * D42: si hay reranker, pido más candidatos, los reordeno y me quedo con k. Sin `reranking` explícito lo leo de las variables STEP_RERANK*.
 */
export function recuperadorPostgres(pool: Pool, op: { embeber?: Embebedor; reranking?: OpcionesReranking } = {}): Recuperador {
  const rr = op.reranking ?? (() => { const c = configReranking(); return { reranker: rerankerDesdeConfig(c), candidatos: c.candidatos, k: c.k }; })();
  const consultar = async (consulta: string, emb: number[] | null, k: number) => (await pool.query<Fila>(
    `select fragmento_id, titulo, version, vigente_desde::text as desde, vigente_hasta::text as hasta, origen, texto, score
     from buscar_hibrido($1, $2::vector, $3)`,
    [consulta, emb ? `[${emb.join(',')}]` : null, k],
  )).rows.map((x): FragmentoPolitica => ({
    titulo: x.titulo, version: x.version, vigenteDesde: x.desde, vigenteHasta: x.hasta, origen: x.origen, texto: x.texto, score: x.score,
    fragmentoId: Number(x.fragmento_id),
  }));

  return {
    async buscar(consulta, k = 4, contexto = {}) {
      const emb = op.embeber ? await op.embeber(consulta) : null;
      // D42: sin reranker, la misma llamada de siempre (la línea base de la evaluación).
      if (rr.reranker.nombre === 'ninguno') return consultar(consulta, emb, k);

      const kFinal = rr.k ?? k;
      const candidatos = await consultar(consulta, emb, Math.max(rr.candidatos, kFinal));
      const ids = (xs: FragmentoPolitica[]) => xs.map((f) => f.fragmentoId!);
      // D28: el span del reranking va en la traza del turno; solo ids y conteos, ni la consulta ni el texto de los fragmentos.
      const span = turnoAbierto(contexto.traceId)?.span(`rerank.${rr.reranker.nombre}`, 'RERANKER', { candidatos: ids(candidatos), k: kFinal });
      const r = await rr.reranker.rerank(consulta, candidatos.map((f) => ({ ...f, id: f.fragmentoId! })), kFinal);
      const salida = r.ordenados.map(({ id: _id, ...f }) => f as FragmentoPolitica);
      const info = {
        modelo: r.modelo, latenciaMs: r.latenciaMs, degradado: r.degradado, ...(r.motivo ? { motivo: r.motivo } : {}),
        candidatos: candidatos.length, k: kFinal, antes: ids(candidatos.slice(0, kFinal)), despues: ids(salida), puntajes: r.puntajes,
        tokensEntrada: r.tokensEntrada, tokensSalida: r.tokensSalida,
      };
      span?.fin({
        salida: { despues: info.despues, puntajes: info.puntajes },
        atributos: {
          'step.rerank.modelo': r.modelo, 'step.rerank.degradado': r.degradado, 'step.rerank.latencia_ms': r.latenciaMs,
          'step.rerank.candidatos': candidatos.length, 'step.rerank.k': kFinal, ...(r.motivo ? { 'step.rerank.motivo': r.motivo } : {}),
        },
      });
      await contexto.alReordenar?.(info);
      return salida;
    },
  };
}
