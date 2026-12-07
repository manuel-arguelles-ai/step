# 009 · Enrutador Jev, registro de decisiones y trazas

## Qué
Tres piezas que cuelgan del bucle del agente (007):
1. `src/modules/intent-router`: cliente tipado de Jev (TypeSafe) y enrutador con umbral. Jev clasifica la intención del padre; no genera texto,
   no decide el alumno y no escribe nada.
2. `src/modules/trace/decision-log`: implementación real de `RegistroDecisiones` sobre `decision_log` (solo inserción, rol `step_app`,
   contexto de la sesión con `conContexto`).
3. `src/modules/trace/otel`: trazas OpenTelemetry por HTTP hacia MLflow, enlazadas con `decision_log` por el mismo `trace_id`.
Decisiones: D26, D27, D28, D29, D30, D36, D38, D17.

## Reglas verificables
- R1 (D26, D27): Jev recibe SIEMPRE la definición de cada categoría en `criteria`. Con probabilidad >= umbral (0,8 por defecto, configurable)
  el agente recibe la intención como pista: restringe las herramientas visibles; con probabilidad < umbral decide el LLM con todas las herramientas.
  0,79 va al LLM y 0,8 va con pista.
- R2 (D26): `fuera_de_alcance` con Jev seguro: abstención directa, sin llamar al modelo ni a ninguna herramienta, con el evento `abstencion`.
- R3 (D26, D28): si Jev falla (red, HTTP, contrato) o tarda más de 3 s, decide el LLM y la caída queda registrada (`ruteo` con motivo `caida_jev`).
  Una categoría que Jev devuelva fuera del catálogo no es una caída: decide el LLM y el ruteo queda con motivo `categoria_desconocida`.
- R4 (D28): cada decisión (ruteo, modelo, herramienta, escritura) es una fila de `decision_log` con el `trace_id` de la conversación, `sesion_tipo`
  tomado del contexto, hash de la entrada (HMAC, nunca el texto), versión de modelo y de prompt, latencia y costo estimado.
  `step_app` inserta pero no lee, no actualiza ni borra (lo prueba la integración).
- R5 (D29, D36): cada turno produce una traza en MLflow cuyo trace id OTel es el `trace_id` del registro (uuid sin guiones), con `session.id`,
  `user.id` seudónimo y la etiqueta `mlflow.traceTag.trace_id`. Ningún atributo lleva correos ni nombres completos.
- R6: un fallo del exportador de trazas nunca rompe el turno del padre.
- R7 (D27): calibración con `evals/datasets/preguntas-padres.jsonl` (llamadas reales a Jev) a 0,7, 0,8 y 0,9.

## Límites conocidos
- H1: la redacción (D36) cubre correo, nombres de la lista protegida (sin tildes, mayúsculas ni ancho cero) y números de 8 o 9 dígitos. No cubre diminutivos ni apodos que no estén en la lista.
- H7: las salidas de herramientas (por ejemplo notas del menor) viajan a MLflow, que en local no tiene autenticación. Son datos simulados; con datos reales habría que protegerlo o redactar las salidas.

## Fuera de alcance
Interfaz y autenticación (etapa D), evaluación con `mlflow.genai.evaluate` (etapa K), recuperación de documentos (F).
