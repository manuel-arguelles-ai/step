---
name: qa-step-recorrido
description: Planifica y ejecuta el recorrido del padre y de secretaría en el portal STEP con la puerta de pruebas (D41), como lo haría una persona real, y deja evidencia por paso con oráculos que no son un modelo de lenguaje (cifras = LMS, fila en decision_log con su trace_id, solicitud con su estado). Usar antes de dar por cerrada una etapa que toca el portal o el agente, para re-confirmar un hallazgo, o cuando tiente dar un paso por bueno porque «la pantalla se ve bien».
---

# qa-step-recorrido — el recorrido del padre y de secretaría, paso a paso

El guion se escribe desde lo que la familia necesita lograr, no desde la interfaz actual: así aparece lo que falta.
Esta skill **observa y clasifica**; no arregla. Un arreglo sale después con su spec y su prueba en rojo (método del repo).

## 1. Guion (antes de ejecutar)
Escribe `docs/qa/<recorrido>/guion.md`. Persona: apoderado-01 (dos hijos), apoderado-02 (una hija), apoderado-05 (sin Google) o
secretaría (ver `src/modules/auth/personas.ts`). Un paso = una acción observable, numerado `E<etapa>.<n>`, con estos campos:

| Campo | Qué lleva |
|---|---|
| Intención | lo que quiere lograr la persona, con sus palabras |
| Acción | qué toca o escribe (texto literal) |
| Espera | qué feedback debería ver y en cuánto tiempo |
| Resultado verificable | el oráculo no-LLM de la tabla de abajo |
| Si algo sale mal | doble clic, volver atrás, recargar, sesión caducada, dato inválido, abandonar y retomar |
| Etiquetas | `[F]` funcional · `[H]` comportamiento humano · `[D]` diseño · `[E]` antierror |

Rutas obligatorias por etapa: camino feliz, error humano típico, «me arrepentí» y «retomo mañana».
**Gate humano:** el guion se presenta a Manu antes de ejecutar; sin aprobación no se pasa a la sección 2.

## 2. Qué comprobar en cada paso (oráculos)
| Paso del recorrido | Oráculo no-LLM | Cómo leerlo |
|---|---|---|
| Inicio / libreta (cifras) | % de asistencia, faltas y notas = lo que devuelve el LMS | consulta al lms-mock con la clave que `scripts/k-punta-a-punta.sh` toma del proceso (nunca impresa); paso 1 de `tests/e2e/k` |
| Pregunta al asistente | una fila en `decision_log` con el `trace_id` que el chat manda en `data-meta` | `psql -h 127.0.0.1 -p 5433 -U postgres -d step -c "select trace_id, capa, tipo, herramienta, modo from decision_log order by instante desc limit 5"` |
| Dos hijos sin nombrar (D32) | aparece la aclaración «¿De quién quieres consultar?» antes de cualquier cifra | DOM |
| Justificar (D31) | la solicitud existe **solo** tras el clic del padre y nace `pendiente` | `select tipo, estado, alumno_lms_ref, creada_en from solicitudes order by creada_en desc limit 5` |
| Secretaría decide | el estado pasa a `aprobada`/`rechazada` con `decidida_por` y el padre lo ve en «Mis solicitudes» tras recargar | base + DOM tras recarga |
| Mensaje al hijo (D33) | borrador editable; se envía solo con confirmación; visibilidad elegida | base + DOM |
| Trazas (D28, D29) | el `trace_id` del turno existe en MLflow (5055) y no lleva nombres ni correos | ver `qa-step-sondeo-seguridad` S17 |

Toda acción que escribe se recarga y se vuelve a leer: DOM actualizado + 200 no prueban que se guardó.

## 3. Ejecutar
- Recorrido automático con modelo simulado y servidor propio (puerto 3210, base `step_d_test`): `npx playwright test tests/e2e/recorrido.spec.ts`
  No lo corras si otro agente usa `step_d_test` en ese momento (exporta `STEP_E2E_BASE=step_d_<tuyo>`).
- Recorrido real (DeepSeek, Jev, MLflow; cuesta tokens) contra el demo de Manu, sin reiniciarlo:
  `scripts/k-punta-a-punta.sh` o un solo paso: `scripts/k-punta-a-punta.sh "6 ·"`. Exige `STEP_TEST_AUTH=1 scripts/dev.sh` y `scripts/mlflow.sh up`.
- A mano: navegador headless propio (Playwright con `channel: 'chrome'`), nunca el Chrome logueado de Manu salvo que lo pida.
  Clics y teclado reales; nada de fijar valores por JavaScript en el gesto que se prueba.
- Datos que crees: motivo o texto con el prefijo `qa-` y su hora, para encontrarlos y limpiarlos después.

## 4. Clasificar y reportar
Por paso: `funciona` · `brecha` (no existe todavía) · `bug` (existe y falla) · `fricción` (funciona pero confunde) · `antierror ausente`.
Una brecha no es un bug. Cada hallazgo: id, paso, esperado vs observado, evidencia (captura + oráculo), severidad y propuesta.
Guarda la salida real recortada con hora `TZ=America/Lima date` en `docs/evidencia/<bloque>.md` y deja las capturas en `docs/evidencia/capturas-k/`.
Al terminar, lista lo que creaste con prefijo `qa-` y lo que no pudiste limpiar.

## Señales de alarma
- Un paso marcado `funciona` sin oráculo de base, LMS o red: solo había una captura.
- Una cifra comparada contra lo que dijo el chat en vez de contra el LMS.
- Un turno del agente sin su fila en `decision_log`.
- Reiniciaste el portal de Manu o ejecutaste `db/dev/down.sh`.
