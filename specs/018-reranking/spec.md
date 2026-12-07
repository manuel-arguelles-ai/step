# 018 · Reranking tras la búsqueda híbrida (D42)

## Objetivo
Reordenar los candidatos de `buscar_hibrido` (D23, fusión RRF k=60) con un modelo que lea la consulta y el fragmento juntos, y medir con
honestidad si eso mejora la recuperación antes de dejarlo activo.

## Requisitos
- R1: interfaz `Reranker` intercambiable en `src/modules/rag` (expone solo `index.ts`):
  `rerank(consulta, candidatos, k) → { ordenados, puntajes, latenciaMs, modelo, degradado, motivo? }`.
- R2: implementación `ninguno` (orden RRF, línea base) e implementación `llm-listwise` con DeepSeek: un solo llamado con la consulta y los
  N candidatos numerados, salida JSON validada con Zod (índice y puntaje 0 a 3), temperatura 0, timeout corto.
- R3: degradación segura: si el modelo falla, tarda, no hay clave o la salida no cumple el esquema, se devuelve el orden RRF con
  `degradado: true` y el motivo; la búsqueda del padre nunca falla por el reranking.
- R4: flujo en `recuperadorPostgres`: con reranking pide `STEP_RERANK_CANDIDATOS` (20) a `buscar_hibrido`, reordena y se queda con
  `STEP_RERANK_K` (por defecto, el k de quien llama). Cada fragmento conserva título, versión, vigencia y origen. `STEP_RERANKING=true|false` enciende o apaga; `STEP_RERANKER_MODELO` elige la implementación (`llm-listwise`).
- R5: trazabilidad: evento `reranking` en decision_log (tipo `herramienta`, capa `herramienta`, admitidos por el CHECK de 003) con
  trace_id, modelo, latencia, ids de fragmento antes y después, si degradó y el motivo; nunca el texto. Span `rerank.<modelo>` de tipo
  `RERANKER` en la traza MLflow del turno.
- R6: evaluación de recuperación: 15 a 25 consultas de padres etiquetadas con el fragmento esperado, script en `evals/` con hit@1, hit@3,
  hit@5 y MRR@5 con y sin reranking contra la base `step` (solo lectura), latencia y costo, registrado en MLflow.
- R7: D42 en `docs/decisiones/decisiones.json` elegida según la evidencia; el cross-encoder local queda documentado como siguiente fase, sin instalar.

## Criterio de aceptación
Pruebas en rojo y luego en verde; `npx vitest run` y `npx tsc --noEmit` en verde; corrida de la evaluación con tabla antes/después en
`docs/evidencia/reranking.md`. Si el reranking no mejora, `ninguno` queda por defecto.

## Fuera de alcance
Cross-encoder local (bge-reranker-v2-m3, más de 1 GB: no cabe en disco hoy), APIs externas de reranking, cambios en `prompts/`, `bucle.ts` y la libreta.
