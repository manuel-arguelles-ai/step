# src/modules/rag

Reranking después de la búsqueda híbrida (spec `018-reranking`, D42). Expone solo `index.ts`.

- **Búsqueda:** sigue en la función SQL `buscar_hibrido(consulta, embedding, k)` de `db/migrations/004_rag.sql`: vector (bge-m3) más texto
  completo de Postgres, fusionados por rango (RRF, k=60), solo sobre versiones vigentes (D23). La carga la hace `services/ingesta` (D21 a D24).
- **Reranking (este módulo):** interfaz `Reranker` con `rerank(consulta, candidatos, k) → { ordenados, puntajes, latenciaMs, modelo, degradado, motivo? }`.
  - `rerankerNinguno()`: el orden RRF tal cual (línea base).
  - `rerankerLlmListwise()`: DeepSeek en un solo llamado con la consulta y los N candidatos numerados; salida JSON validada con Zod
    (índice y puntaje 0 a 3), temperatura 0, razonamiento apagado, timeout corto. Si falla, tarda, no hay clave o la salida no cumple, devuelve
    el orden RRF marcado `degradado` con su motivo.
  - Siguiente fase, no implementada: un cross-encoder local (bge-reranker-v2-m3) como otro `Reranker` con el mismo contrato. Pesa más de 1 GB y hoy no cabe en el disco.
- **Configuración:** `STEP_RERANKING=true|false` (por defecto true, D42), `STEP_RERANKER_MODELO` (`llm-listwise`, el único implementado), `STEP_RERANK_CANDIDATOS` (20), `STEP_RERANK_K`
  (por defecto el k de quien llama) y `STEP_RERANK_TIMEOUT_MS` (8000). Un valor inválido es un error al arrancar.
- **Uso desde el agente:** `recuperadorPostgres` (en `modules/agent`) pide los candidatos, llama al reranker y se queda con k, conservando título,
  versión y vigencia. `buscar_politicas` deja el evento `reranking` en decision_log (ids de fragmento antes y después, modelo, latencia,
  degradado) y el recuperador cuelga el span `rerank.<nombre>` (tipo RERANKER) en la traza abierta del turno.
- **Evaluación:** `evals/recuperacion.ts` (hit@1, hit@3, hit@5, MRR@5, latencia y costo). Resultados en `docs/evidencia/reranking.md`.
