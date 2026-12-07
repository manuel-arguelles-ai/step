# Plan · 019 cola del modelo

- `src/modules/cola/limitador.ts`: `crearLimitador({ concurrencia, rpm, tpm, esperaMaxMs, ventanaMs })` → `adquirir(tokens, signal)` devuelve un
  permiso (`liberar(tokensReales?)`, `contarOtra()`), `pausar(ms)` tras un 429. FIFO estricto: la cabeza bloquea a las demás (sin colarse).
  Reloj real (`Date.now`/`setTimeout`), que las pruebas falsean con los temporizadores de vitest.
- `src/modules/cola/reintento.ts`: lectura de `retry-after` (segundos o fecha), `retry-after-ms` y `x-ratelimit-reset-*` (`1s`, `6m0s`, `120ms`).
- `src/modules/cola/fetch.ts`: `envolverFetch(base, { proveedor, limitador, turno })`. Estima tokens del cuerpo (caracteres/3 + `max_tokens`),
  espera turno, llama, maneja 429/503 con un solo reintento, lee `usage` del JSON (clon) y libera. Con `text/event-stream` libera al cerrar el flujo.
- `src/modules/cola/turno.ts`: contexto del turno en `AsyncLocalStorage` (traceId, apoderado, sesión, `alEsperar`, `avisar`) para que Jev, creado
  una vez por proceso, vea el turno en curso sin cambiar su firma.
- `src/modules/cola/config.ts`: límites por proveedor desde `COLA_<PROVEEDOR>_*` y registro de limitadores por proceso en `globalThis`
  (sobrevive a la recarga de `next dev`).
- `agent/proveedores.ts`: `modelosDesdeEntorno(env, turno?)` pasa `fetch` con cola a DeepSeek y Groq y convierte los eventos de la cola en
  `EventoDecision` tipo `cola` + span `cola.<proveedor>` (vía `turnoAbierto`).
- `agent/tipos.ts` y `trace/decision-log.ts`: tipo `cola` → tipo/capa `modelo` (o `ruteo`/`jev` si el proveedor es Jev). Sin migración.
- `intent-router/jev.ts`: `clienteJevDesdeEntorno` usa el fetch con cola por defecto.
- `portal/chat.ts`: UNA línea (la creación de los modelos) para pasar el turno y el aviso `data-cola` al stream.
- `components/chat.tsx`: muestra el aviso de cola y el error amable.
