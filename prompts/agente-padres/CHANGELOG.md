# CHANGELOG · system prompt del agente de padres

Cada versión es un archivo `<versión>.md` en esta carpeta; `activa.json` dice cuál usa el portal y `STEP_PROMPT_VERSION` la fija sin tocar código.
Cada variante (modo de justificación `crear` o `proponer`) se identifica como `versión/variante#hash8`, el mismo valor que queda en `decision_log.prompts_version`
y en la etiqueta `step.prompt_version` de la traza en MLflow. El hash es el SHA-256 de la plantilla de la variante, sin los datos del apoderado.

Iteración (componente 9): una versión nueva se activa solo con una corrida de `evals/run.ts` comparada por scorer con la anterior.

## 2026-11-27.7 · activa
Sobre la .6: los datos que faltan se piden con una pregunta y en lenguaje natural (nunca «escribe la fecha en AAAA-MM-DD»); fechas incompletas («el lunes 9»)
se interpretan como la más reciente que no sea futura. Corrida `5775e1bbb8034f35ba8303270dcc8d17`: 38/40. Se queda activa con una regresión conocida en
`abstencion` (p08, ver tabla); era la tercera y última iteración permitida.

## 2026-11-27.6 · retirada
Sobre la .5: derivar es llamar a escalar_a_persona; prohibido decir que se derivó sin llamarla. Corrida `d3f771bcfe7a4f8a98bbc2c7a33dd1f2`: 38/40 (abstención 9/9,
pero j02 pidió la fecha en formato AAAA-MM-DD sin preguntar y t01 preguntó el mes).

## 2026-11-27.5 · retirada
Estructura de 9 componentes con etiquetas XML, formato explícito, manejo de errores de herramientas, 5 ejemplos, variantes con hash.
Corrida `a972c774171541acace3e504cca3b43a`: 39/40, pero abstención 8/9 (p08 dijo «derivé a secretaría» sin llamar a escalar_a_persona).

## Comparación por scorer (40 casos, DeepSeek real, modo proponer)
| Scorer | .1 `751710f2` (referencia, scorers previos) | .4 `9ee0e9c4` (control, mismos scorers) | .5 `a972c774` | .6 `d3f771bc` | .7 `5775e1bb` |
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
| tokens de entrada | 124 443 | 164 878 | 255 555 | 255 274 | 265 248 |
| costo USD estimado | 0,0204 | 0,0260 | 0,0383 | 0,0379 | 0,0394 |

Lectura: una corrida por versión, sin repeticiones; diferencias de un caso están dentro del ruido. El fallo de la .7 en `cifras_respaldadas` (f01, «promedio de 14»)
también aparece en el control .4. El de `abstencion` (p08) aparece en 2 de 3 corridas con la estructura nueva y en 0 de 2 con la antigua: es la regresión pendiente.
El prompt nuevo cuesta ~1,6 veces más tokens de entrada por corrida.

## 2026-11-27.4 · retirada
Reconstrucción literal del prompt que vivía en `src/modules/agent/prompt/sistema.ts`: 9 reglas en texto corrido; la regla 5 cambia según el modo pero ambos modos
compartían la versión. Prueba de identidad: `tests/unit/prompt-versionado.test.ts` (golden `tests/unit/fixtures/prompt-2026-11-27.4.golden.json`, tomado antes del cambio).
Última corrida registrada antes de 016: `751710f223be480fb29f5100515a2b78`, hecha con la .1 (33/40 casos, 82,5 %).
