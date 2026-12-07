# evals/runs

Una corrida = su JSON (`evaluacion-<fecha>.json`: parámetros, agregados y resultado por caso) y, si hubo, su revisión humana (`….revision.json`).
- `calibracion-jev-2026-11-27.json`: calibración del umbral de Jev (etapa E).
- `evaluacion-2026-11-27T08-34-26.json` (+ `.revision.json`): primera corrida real de la etapa I; MLflow run `751710f223be480fb29f5100515a2b78`.
Las corridas de MLflow viven en `infra/mlflow/` (ignorado por git) y se reabren con `scripts/mlflow.sh up`.
- 016 (system prompt versionado): `evaluacion-2026-11-27T14-12-14.json` (.5, `a972c774…`), `T14-13-34` (.6, `d3f771bc…`), `T14-14-39` (.7, `5775e1bb…`) y `T14-15-39`
  (control con la .4 vía `STEP_PROMPT_VERSION`, `9ee0e9c4…`). Comparación en `prompts/agente-padres/CHANGELOG.md` y `docs/evidencia/prompt.md`.
