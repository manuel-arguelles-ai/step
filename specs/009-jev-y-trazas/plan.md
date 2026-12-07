# 009 · Plan

## Estructura
```
src/modules/intent-router/{categorias,jev,enrutador,index}.ts
src/modules/trace/{redactar,decision-log,costos,trazador,index}.ts
src/modules/agent/{bucle,tipos,proveedores,herramientas}.ts     cableado mínimo (enrutador, trazador, eventos de modelo, activeTools)
scripts/mlflow.sh                                               up|down del servidor MLflow local (sin servicios globales)
evals/calibrar-jev.ts + evals/datasets/preguntas-padres.jsonl   calibración
tests/unit/{enrutador,ruteo-agente,trazas}.test.ts
tests/integration/jev-y-trazas.test.ts                          Postgres step_e_test + MLflow real en puerto libre + humo real opcional
```

## Decisiones de diseño
- Fronteras: `agent` no importa el interior de `trace` ni de `intent-router`; usa sus `index.ts`. `trace` importa solo tipos de `agent`
  (el contrato `EventoDecision` vive en `agent/tipos`) y `conContexto` de `db`. `intent-router` no importa nada del agente: el mapa
  intención -> herramientas vive en `agent`, que es quien conoce las herramientas.
- El enrutador corre ANTES del modelo y su decisión se registra siempre, también cuando cae al LLM.
- `modo` de `decision_log` (jev | modelo) es quien decidió el turno; el bucle lo estampa en cada evento del turno.
- El registro de trazas no usa el exportador global ni `registerTelemetry`: el AI SDK ya entrega `onLanguageModelCallStart/End` y
  `onToolExecutionStart/End` por llamada, y con eso armo los spans con la API de OpenTelemetry. Un proveedor propio (sin `register()`)
  evita pelear con el OpenTelemetry que ya instala Next. Ver evidencia para la desviación frente al encargo.
- El `trace_id` de la conversación se usa como trace id OTel (uuid sin guiones) con un `IdGenerator` propio: la traza se encuentra
  por id en MLflow (`tr-<hex>`) y por etiqueta.
- Anonimización en la app (D36): el servidor de MLflow no enmascara OTLP. `redactar()` cambia correos y nombres de los hijos/apoderado
  por marcadores antes de ponerlos en un atributo; el usuario va como HMAC.
