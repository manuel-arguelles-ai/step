# src/modules/trace

Registro de decisiones y trazas. Spec: `specs/009-jev-y-trazas/`. Expone solo `index.ts`.

- `registroDecisionesPg(pool)`: implementa `RegistroDecisiones` sobre `decision_log` (solo INSERT con el rol `step_app`; el contexto de la sesión lo fija `conContexto`
  y el trigger de la migración 005 exige que `sesion_tipo` coincida). `eventoAFila` es la función pura que arma la fila (tipo, capa, actor, modo, hash HMAC de la entrada,
  versión de modelo y de prompt, latencia y costo estimado). Un fallo de inserción sube: una decisión sin registro se nota.
- `crearTrazador({ url, experimentId })` / `trazadorDesdeEntorno()` (`MLFLOW_TRACKING_URI`, `MLFLOW_EXPERIMENT_ID`): trazas OTLP/HTTP hacia MLflow con un proveedor propio (sin
  `register()` global). El trace id OTel es el `trace_id` del registro (uuid sin guiones, en MLflow `tr-<hex>`); el span raíz lleva `session.id`, `user.id` seudónimo (HMAC) y la
  etiqueta `trace_id`. `redactar` quita correos y nombres de hijos antes de cualquier atributo (D36); el texto libre (pregunta, respuesta, entradas de herramientas) pasa además por `redactarTextoLibre`, que tapa toda palabra con mayúscula fuera de un vocabulario fijo (nombres de otros alumnos o apoderados). Un exportador caído o lento no retrasa más de 1,5 s ni rompe el turno.
- `estimarCostoUsd`: tabla de precios ESTIMADOS (no contrastados con factura); modelo sin precio da `null`.

## Cómo encontrar una conversación
- decision_log (rol `step_audit`, el único que lee): `select id, tipo, capa, modo, herramienta, modelo_version, latencia_ms, costo_usd from decision_log where trace_id = '<uuid>' order by instante;`
- MLflow: experimento `step-agente` -> Traces, filtro `tag.trace_id = '<uuid>'`, o abrir directo `tr-<uuid sin guiones>`. Por REST:
  `POST /api/3.0/mlflow/traces/search` con `filter: "tag.trace_id = '<uuid>'"` y los spans en `GET /ajax-api/2.0/mlflow/get-trace-artifact?request_id=tr-<hex>`.
