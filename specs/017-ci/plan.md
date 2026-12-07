# Plan · 017 ci

1. `tests/unit/fronteras.test.ts` + `tests/apoyo/fronteras.ts`: recorre `src`, `tests`, `scripts` y `evals`, resuelve `@/` y rutas
   relativas y marca todo importe que entra en `src/modules/<otro>/` sin pasar por su `index`.
2. `db/tests/global-setup.ts`: `levantaClusterLocal(env)` decide si correr `up.sh`; con `STEP_DB_EXTERNA=1` no lo hace (prueba en
   `db/tests/09-entorno-externo.test.ts`).
3. `.github/workflows/ci.yml`: Node 22 con caché de npm sobre los cinco `package-lock.json`; `npm ci` en raíz, `contracts`, `db`,
   `lms-mock` y `mcp`; `prisma generate` del lms-mock; servicio `pgvector/pgvector:pg17` en 5433 con auth trust (D38: roles sin contraseña).
   Job Python con `astral-sh/setup-uv` (3.12), `tesseract-ocr-spa` por apt y `TESSDATA_PREFIX` calculado; usa `npm ci` en `db` porque
   las pruebas migran con `npm run migrate`.
4. Validación en una rama temporal; luego a `main` en commits atómicos.
