# Módulo `cola` (spec 019)

Ritmo de las peticiones a los proveedores del modelo: DeepSeek (principal), Groq (respaldo) y Jev (enrutador). Solo `index.ts` es público.

- `crearLimitador({ concurrencia, rpm, tpm, esperaMaxMs, ventanaMs })`: cola FIFO estricta; admite cuando hay lugar de concurrencia y la
  ventana deslizante (60 s) tiene peticiones y tokens libres. Si la espera supera `esperaMaxMs`, `ErrorCola` («Hay mucha demanda; vuelve a
  intentar en N segundos.»). Una señal abortada saca la petición. `pausar(ms)` congela las admisiones tras un 429/503.
- `envolverFetch(base, { proveedor, limitador, turno })`: estima tokens (caracteres/3 + `max_tokens`), espera turno, llama; ante 429/503 lee
  `retry-after`, `retry-after-ms` o `x-ratelimit-reset-*`, espera (tope `reintentoMaxMs`) y reintenta UNA vez. Un segundo 429, o una espera
  pedida mayor que el tope, es `ErrorCola`. Con respuesta JSON corrige la ventana con el `usage` real.
- `fetchConCola(proveedor, base?, entorno?, turno?)`: lo que reciben `createDeepSeek`/`createGroq` (`agent/proveedores.ts`) y el cliente de Jev
  del entorno (`intent-router/jev.ts`). Un limitador por proveedor y por proceso (en `globalThis`, sobrevive a la recarga de `next dev`).
- `entrarTurnoCola` / `conTurnoCola`: el turno (trace_id, `alEsperar`, `avisar`) en `AsyncLocalStorage`, para que Jev lo vea sin cambiar su firma.

Eventos: una espera ≥ `COLA_UMBRAL_REGISTRO_MS`, un reintento o una rendición llegan a `alEsperar`; el agente los lleva a `decision_log`
(`tipo='cola'` → fila `modelo/modelo`, o `ruteo/jev` si el proveedor es Jev) y a un span `cola.<proveedor>` con atributos `step.cola.*`.
El chat recibe `data-cola` (`en_cola` a los 1,5 s, `listo`, `saturado` con segundos).

Límites y variables: `src/README.md` (sección de variables de entorno). Evidencia: `docs/evidencia/cola-modelo.md`.

**Limitación (siguiente fase):** la cola vive en la memoria de un proceso. Con varias réplicas cada una lleva su ventana y entre todas pueden
pasarse del límite del proveedor; hace falta un limitador compartido (Redis con ventana deslizante o una tabla en Postgres con
`pg_advisory_xact_lock`). Lo mismo para la concurrencia.
