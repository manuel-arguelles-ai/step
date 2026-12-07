# 016 · Plan

- `src/modules/agent/prompt/plantilla.ts`: frontmatter YAML mínimo a mano (sin dependencias nuevas), bloques `{{#modo x}}`, variables `{{nombre}}`, validación Zod.
- `src/modules/agent/prompt/cargador.ts`: lee `prompts/agente-padres/` (o `STEP_PROMPTS_DIR`), resuelve la versión (`STEP_PROMPT_VERSION` > `activa.json`), renderiza y calcula el hash.
- `src/modules/agent/prompt/sistema.ts`: queda como fachada (`construirPromptSistema` devuelve el texto; `renderizarPromptSistema` el objeto completo); calcula las variables (`hoy`, `hoy_frase`, `anio`, `hijos`).
- `bucle.ts`: renderiza una vez por turno y usa `id` en eventos, trazas y resultado. `evals/run.ts`: parámetros `prompt_version`, `prompt_id`, `prompt_hash`.
- Hash de la **plantilla de la variante** (no del texto con datos del padre): así el hash identifica el texto exacto que se usó y se puede recomputar desde el repo.
- Pruebas: `tests/unit/prompt-versionado.test.ts` (golden de .4, estructura de .5, variantes, hash, rollback, errores de validación) y ajustes de las que fijaban la versión.
