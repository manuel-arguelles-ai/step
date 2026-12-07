# Plan · 018 reranking

- `src/modules/rag/` (módulo nuevo, como pedía su README): `reranker.ts` con `Reranker`, `rerankerNinguno`, `rerankerLlmListwise`
  (puerto `completar` inyectable; por defecto DeepSeek con el AI SDK), `configReranking(env)` y `rerankerDesdeConfig`.
- `src/modules/agent/recuperador.ts`: `recuperadorPostgres(pool, { embeber, reranking })` aplica el reranker cuando no es `ninguno`.
  `Recuperador.buscar(consulta, k, contexto?)` acepta `{ traceId, alReordenar }` para el evento; el span sale de un registro de turnos
  abiertos (`turnos.ts`) que llena el trazador de `modules/trace`, porque `bucle.ts` no se puede tocar en este encargo.
- `src/modules/agent/herramientas.ts`: cambio mínimo en `buscar_politicas` para pasar el contexto y emitir `reranking`.
- `src/modules/trace`: `reranking` en el mapa de decision_log (con costo estimado por tokens) y publicación del turno abierto.
- `evals/datasets/recuperacion-politicas.jsonl`, `evals/lib/recuperacion.ts` (métricas puras), `evals/recuperacion.ts` (corrida) y
  `evals/registrar_recuperacion.py` (MLflow).
- Pruebas: `tests/unit/reranking.test.ts` (raíz) y `evals/tests/recuperacion.test.ts`.
