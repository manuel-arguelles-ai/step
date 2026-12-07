# 013 · Plan

- `evals/lib/tipos.ts`: caso crudo, esperado resuelto, salida del agente.
- `evals/lib/puntuadores.ts`: scorers puros + `puntuar`. TDD con salidas sintéticas buenas y malas (`evals/tests/puntuadores.test.ts`).
- `evals/lib/esperados.ts`: resuelve referencias contra un «mundo» (apoderados, alumnos, asistencia, notas, cursos) leído del LMS; probado con un mundo en memoria.
- `evals/lib/entorno.ts`: lms-mock propio (puerto libre, SQLite temporal, clave aleatoria) y base `step_i_test` con el corpus de políticas ingestado.
- `evals/run.ts`: orquesta (entorno, casos en paralelo limitado, puntuación, JSON en `evals/runs/`, registro en MLflow).
- `evals/registrar_mlflow.py`: registra el JSON en MLflow con el entorno de `~/lab/mlflow-smoke` (el cliente de MLflow para subir artefactos es Python).
- Pruebas con `npx vitest run --config evals/vitest.config.ts` (config propia: la raíz solo incluye `tests/**`).
- Una sola corrida real; el costo sale de `estimarCostoUsd` con los tokens de cada llamada.
