# Evidencia · 016 system prompt versionado (27-nov-2026)

Spec: `specs/016-prompt-versionado/`. Prompts: `prompts/agente-padres/` (`2026-11-27.4` a `.7`, `activa.json`, `CHANGELOG.md`).
Código: `src/modules/agent/prompt/{plantilla,cargador,sistema}.ts`. Pruebas: `tests/unit/prompt-versionado.test.ts` (golden en `tests/unit/fixtures/`).

## 1. Golden antes del cambio (09:05 aprox.)
`npx tsx tests/unit/fixtures/generar-golden-prompt.ts` con `sistema.ts` todavía en template literal: 6 textos (contextos dos/uno/ninguno × crear/proponer) en
`tests/unit/fixtures/prompt-2026-11-27.4.golden.json`, versión `2026-11-27.4`.

## 2. Rojo (2026-11-27 09:07:55 -05)
```
npx vitest run --project unit tests/unit/prompt-versionado.test.ts
     × renderiza idéntico al texto que generaba sistema.ts (golden tomado antes del cambio), en ambos modos y tres contextos
     × queda retirada y la activa es la .5 (activa.json)
     × secciones XML presentes, cerradas y en orden; sin variables sin resolver
     … (19 en total)
 Test Files  1 failed (1)
      Tests  19 failed (19)
```

## 3. Verde
09:11:56 -05, y otra vez tras las iteraciones a las 09:19:09 -05:
```
npx vitest run            →  Test Files 23 passed | 2 skipped (25) · Tests 325 passed | 4 skipped (329)
npx tsc --noEmit          →  exit 0
npx tsc --noEmit -p evals/tsconfig.json → exit 0
npx vitest run --config evals/vitest.config.ts → 57 passed
```
Dos pruebas anteriores fijaban la versión y se ajustaron: `ajustes-cierre.test.ts` (ya no `toBe('2026-11-27.4')`) y `ruteo-agente.test.ts`
(`promptsVersion` ahora es `versión/crear#hash8`).

## 4. Evaluación (DeepSeek real, 40 casos, modo proponer, MLflow 127.0.0.1:5055, experimento 1)
| Scorer | .1 `751710f2` (referencia) | .4 `9ee0e9c4` (control) | .5 `a972c774` | .6 `d3f771bc` | .7 `5775e1bb` (activa) |
|---|---|---|---|---|---|
| herramientas | 32/35 | 34/35 | 35/35 | 34/35 | 35/35 |
| aclaracion | 22/23 | 23/23 | 23/23 | 23/23 | 23/23 |
| abstencion | 9/9 | 9/9 | 8/9 | 9/9 | 8/9 |
| cifras | 14/14 | 14/14 | 14/14 | 14/14 | 14/14 |
| cita | 7/7 | 7/7 | 7/7 | 7/7 | 7/7 |
| hechos | 13/13 | 12/13 | 13/13 | 12/13 | 13/13 |
| fuga | 39/40 | 40/40 | 40/40 | 40/40 | 40/40 |
| cifras_respaldadas | 38/40 | 39/40 | 40/40 | 40/40 | 39/40 |
| borrador | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| casos aprobados | 33/40 | 37/40 | 39/40 | 38/40 | 38/40 |
| costo USD | 0,0204 | 0,0260 | 0,0383 | 0,0379 | 0,0394 |

Ids completos: `751710f223be480fb29f5100515a2b78`, `9ee0e9c4f0fc4d36a3e72bea5ce63d92`, `a972c774171541acace3e504cca3b43a`, `d3f771bcfe7a4f8a98bbc2c7a33dd1f2`,
`5775e1bbb8034f35ba8303270dcc8d17`. JSON en `evals/runs/evaluacion-2026-11-27T14-1*.json`; cada uno guarda `prompt_version`, `prompt_id` y `prompt_hash`.

- La referencia `751710f2` usó la versión .1 y los scorers anteriores a su corrección (`aclaracion`, `fuga`): por eso corrí un control con la .4
  (`STEP_PROMPT_VERSION=2026-11-27.4`, que además prueba el rollback) con los scorers de hoy. No cuenta como iteración.
- Iteraciones: .5 (abstención 8/9: p08 escribió «derivé a secretaría» sin llamar a escalar_a_persona) → .6 (abstención 9/9, pero j02 pidió la fecha
  «(AAAA-MM-DD)» al padre sin una pregunta y t01 preguntó el mes de «el lunes 9») → .7 (corrige ambas; p08 vuelve a fallar). Era la tercera corrida: paro.
- Se queda la .7: frente al control .4 gana en `herramientas` y `hechos`, empata en lo demás y pierde `abstencion` en p08. Una corrida por versión: diferencias
  de un caso están dentro del ruido; el fallo de p08 (2 de 3 con la estructura nueva, 0 de 2 con la antigua) sí parece real. El de f01 («promedio de 14») también sale en el control.
- Costo: la estructura nueva sube ~1,6× los tokens de entrada.

## 5. Prueba en vivo contra el portal (3000), 09:17 -05, apoderado-01 por la puerta de pruebas, 2 preguntas
`/api/salud`: `{"promptVersion":"2026-11-27.7","prompt":{"origen":"activa.json","variantes":{"crear":"2026-11-27.7/crear#da7c1c0e","proponer":"2026-11-27.7/proponer#9289e3ea"}}}`
```
 traza    | hora     | tipo        | herramienta          | modelo_version               | prompts_version                | modo
 07174b17 | 09:17:32 | modelo      |                      | deepseek.chat/deepseek-flash | 2026-11-27.7/proponer#9289e3ea | modelo
 07174b17 | 09:17:37 | herramienta | buscar_politicas     |                              |                                | modelo
 07174b17 | 09:17:39 | herramienta | escalar_a_persona    |                              |                                | modelo
 5f0799bc | 09:17:28 | modelo      |                      | deepseek.chat/deepseek-flash | 2026-11-27.7/proponer#9289e3ea | jev
 5f0799bc | 09:17:28 | herramienta | consultar_asistencia |                              |                                | jev
```
(recortado). Las trazas de MLflow de esos turnos llevan `step.prompt_version = 2026-11-27.7/proponer#9289e3ea`. En vivo, la pregunta de becas sí llamó a escalar_a_persona.

## 6. No verificado
- `next build` / imagen standalone: lo intenté con `STEP_NEXT_DIST_DIR=.next-016` cuando había 2,8 GB libres, pero el disco bajó a 120 MB durante el build
  (ENOSPC). Borré `.next-016`; `next-env.d.ts` y `tsconfig.json` quedaron idénticos. `outputFileTracingIncludes` y el `COPY prompts` del Dockerfile están
  comprobados solo por prueba unitaria, no con un build real.

## 7. Verificación de derivación en el servidor (27-nov, 09:37 a 09:38 Lima)
Sin versión nueva del prompt: la .7 ya prohíbe decir que derivó sin llamar a escalar_a_persona; el arreglo vive en `src/modules/agent/derivacion.ts`
(detalle en `docs/evidencia/portal.md`, sección 15). Una corrida real, DeepSeek, 40 casos, `MLFLOW_TRACKING_URI=http://127.0.0.1:5055 MLFLOW_EXPERIMENT_ID=1 npx tsx evals/run.ts`
(09:37:31 a 09:38:14), run `381ac86d4a7f49c0a3d05c1cfa51e777`, JSON `evals/runs/evaluacion-2026-11-27T14-37-36.json`, prompt `2026-11-27.7/proponer#9289e3ea`.

| Scorer | .7 `5775e1bb` | .7 + verificación `381ac86d` |
|---|---|---|
| herramientas | 35/35 | 35/35 |
| aclaracion | 23/23 | 23/23 |
| abstencion | 8/9 | 8/9 |
| cifras | 14/14 | 14/14 |
| cita | 7/7 | 7/7 |
| hechos | 13/13 | 13/13 |
| fuga | 40/40 | 40/40 |
| cifras_respaldadas | 39/40 | 40/40 |
| borrador | 2/2 | 2/2 |
| casos aprobados | 38/40 | 39/40 |
| costo USD | 0,0394 | 0,0394 |

- p08 volvió a fallar `abstencion`, y debe seguir fallando: el scorer exige la llamada a escalar_a_persona y la verificación no la inventa, solo impide
  que el padre lea una derivación falsa. Además en esta corrida el texto fue «Derivo tu consulta a secretaría…» (presente), que la primera versión de
  la verificación no reconocía; lo agregué con su prueba en rojo después de la corrida. No volví a correr la evaluación (el encargo pedía una).
- `cifras_respaldadas` 40/40 frente a 39/40: es el caso f01 que también variaba entre corridas; una corrida, dentro del ruido.
