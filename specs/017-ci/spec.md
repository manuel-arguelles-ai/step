# 017 · Integración continua (D39)

## Objetivo
Que cada push y cada PR a `main` corra en GitHub Actions las mismas pruebas que hoy se corren a mano, con un flujo y dos jobs.

## Requisitos
- R1: job `node`: `tsc --noEmit` de la raíz, `evals`, `db`, `lms-mock` y `mcp`; Vitest de la raíz (unit, integración y portal), de `evals`,
  `db`, `lms-mock` y `mcp`.
- R2: verificación de fronteras entre módulos (AGENTS.md): nadie importa la carpeta interna de otro módulo de `src/modules/`.
- R3: job `python`: `uv run pytest` de `services/ingesta` con Python 3.12 y Tesseract en español.
- R4: Postgres 17 con pgvector como contenedor de servicio; el setup de `db/` no intenta `db/dev/up.sh` cuando `STEP_DB_EXTERNA=1`.
- R5: lo que necesita claves reales (DeepSeek, Groq, Jev, Resend, Google) u Ollama/MLflow se salta solo, como en local sin claves.
  El workflow no lleva secretos.
- R6: `permissions: contents: read`, `concurrency` que cancela corridas viejas de la misma rama y `timeout-minutes` por job.

## Criterio de aceptación
Ambos jobs en verde en GitHub para el commit de `main` que incorpora el workflow.

## Fuera de alcance
El e2e de Playwright (necesita navegador y la app compilada) y los humos con modelos reales.
