# infra/observability

Trazas de STEP: OpenTelemetry (OTLP por HTTP) hacia un MLflow local. La configuración vive en el código
(`src/modules/trace/trazador.ts`) y en el script que levanta el servidor, no en esta carpeta.

- **Levantar MLflow:** `scripts/mlflow.sh up` (también `down` y `estado`). Escucha en `http://127.0.0.1:5055` (el 5000 lo ocupa AirPlay
  en macOS) y guarda su almacén en `infra/mlflow/` (ignorado por git). Crea el experimento `step-agente` si no existe.
- **Activar las trazas en la app:** `MLFLOW_TRACKING_URI=http://127.0.0.1:5055` y `MLFLOW_EXPERIMENT_ID=<id>` (`scripts/dev.sh` los
  detecta solo si MLflow ya está arriba). Sin esas variables el agente funciona igual y no exporta nada.
- **Encontrar una traza por `trace_id`:** cada turno del chat tiene un `trace_id` (uuid) que aparece como «Ref.» bajo la respuesta y en
  cada fila de `decision_log`. En MLflow la traza lleva el mismo id como `tr-` más el uuid sin guiones (por ejemplo
  `tr-766da132c6c640bc93665408115aa29a`). Del otro lado, en Postgres, como dueño de la tabla:
  `select capa, tipo, herramienta from decision_log where trace_id = '<uuid>' order by id;`
- Antes de exportar, los nombres de los alumnos se redactan como `[nombre]` (D29, D36).
- En Docker Compose, MLflow es el perfil opcional `observabilidad` (puerto 5056; ver `infra/compose/README.md`).

Evidencia: [`docs/evidencia/trazas.md`](../../docs/evidencia/trazas.md).
