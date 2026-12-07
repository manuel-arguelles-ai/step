# .github

`workflows/ci.yml` es la integración continua (D39, spec `specs/017-ci/`). Corre en cada push y cada PR a `main`, con dos jobs:

- **node**: `tsc --noEmit` de la raíz, `evals`, `db`, `lms-mock` y `mcp`; la prueba de fronteras entre módulos; Vitest de la raíz (unit,
  integración con el lms-mock real y portal), de las evaluaciones, de `db`, del lms-mock y del MCP. Postgres 17 con pgvector llega como
  contenedor de servicio en 127.0.0.1:5433; `STEP_DB_EXTERNA=1` evita que el setup de `db/` intente `db/dev/up.sh`.
- **python**: `uv run pytest` de `services/ingesta` con Python 3.12 y Tesseract en español instalado por apt.

El workflow no lleva secretos. Se saltan solos, igual que en local sin claves: los humos con DeepSeek, Groq y Jev, lo que necesita MLflow
y las pruebas de embeddings y corpus que piden Ollama con bge-m3 (la normalización se prueba igual con un servidor simulado).
Quedan fuera el e2e de Playwright y el humo de Docker Compose, que se corren a mano.
