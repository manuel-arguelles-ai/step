# Evidencia · integración continua (D39)

Spec: `specs/017-ci/`. Workflow: `.github/workflows/ci.yml`.

## Fronteras entre módulos
Comando: `npx vitest run --project unit tests/unit/fronteras.test.ts`.

Rojo (27-nov-2026 09:31, sin el verificador):
```
 FAIL  tests/unit/fronteras.test.ts
Error: Cannot find module '../apoyo/fronteras'
 Test Files  1 failed (1)
      Tests  no tests
```
Verde (27-nov-2026 09:31):
```
 Test Files  1 passed (1)
      Tests  3 passed (3)
```

## Setup de db con Postgres externo
Comando: solo `db/tests/09-entorno-externo.test.ts`, sin el setup global (para no tocar la base `step_test` del clúster compartido).

Rojo (27-nov-2026 09:32, sin `levantaClusterLocal`):
```
 Test Files  1 failed (1)
      Tests  2 failed (2)
```
Verde (27-nov-2026 09:32):
```
 Test Files  1 passed (1)
      Tests  2 passed (2)
```

## Corridas en GitHub Actions (rama temporal de validación)
| Corrida | Job | Resultado | Duración |
|---|---|---|---|
| 46017031304 | node | verde | 1 min 44 s |
| 46017031304 | python | verde | 1 min 8 s |
| 46017398609 (acciones con Node 24) | node | verde | 1 min 51 s |
| 46017398609 (acciones con Node 24) | python | verde | 49 s |

Detalle del job `node` (corrida 46017031304):
```
Fronteras entre módulos       Test Files 1 passed (1)     Tests 3 passed (3)
Vitest de la raíz             Test Files 22 passed | 2 skipped (24)   Tests 293 passed | 6 skipped (299)
Evaluaciones del producto     Test Files 3 passed (3)     Tests 57 passed (57)
Vitest de db                  Test Files 9 passed (9)     Tests 72 passed (72)
Vitest del lms-mock           Test Files 7 passed (7)     Tests 94 passed (94)
Vitest del MCP                Test Files 1 passed (1)     Tests 12 passed (12)
```
Job `python`: `33 passed, 6 skipped in 4.22s`.

## Qué se salta en CI y por qué
- `tests/integration/humo-deepseek.test.ts` (2) y `humo-proponer.test.ts` (1): piden `DEEPSEEK_API_KEY` o `GROQ_API_KEY`.
- `tests/integration/jev-y-trazas.test.ts` (3): piden MLflow arriba y, el humo final, `DEEPSEEK_API_KEY` y `JEV_API_KEY`.
- `services/ingesta/tests/test_06_embeddings.py` (3) y `test_07_corpus.py` (3): piden Ollama con bge-m3. La normalización L2 de los
  embeddings sí corre, contra un servidor HTTP simulado.
- Fuera del flujo: e2e de Playwright y `scripts/compose-smoke.sh`.
