# 019 · Cola de peticiones al modelo

## Problema
Las llamadas del agente a DeepSeek (principal), Groq (respaldo, D15/D16) y Jev (enrutador, D26) salen sin control de ritmo. Con varios padres
a la vez, una ráfaga choca con el límite del proveedor (`429`) o con su sobrecarga (`503`), y el padre ve «No pude responder».

## Qué se pide
1. Módulo `src/modules/cola` (solo `index.ts` público) con un limitador por proveedor: concurrencia máxima, ventana deslizante de 60 s de
   peticiones (RPM) y de tokens estimados (TPM), valores por variable de entorno con defectos prudentes; cola FIFO con espera máxima.
2. Si la espera supera el máximo: error amable para el padre («Hay mucha demanda; vuelve a intentar en N segundos»), sin tecnicismos.
3. Ante `429`/`503`: leer `retry-after`, `retry-after-ms` o `x-ratelimit-reset-*`, esperar eso (con tope) y reintentar **una** vez. Un segundo
   `429` es el error amable. Si el proveedor pide esperar más que el tope, no reintento: error amable directo.
4. La ventana de tokens se corrige con el `usage` real de la respuesta cuando viene.
5. Integración con el menor cambio: un `fetch` envuelto que reciben `createDeepSeek`, `createGroq` y el cliente de Jev.
6. Trazabilidad (D28): espera mayor al umbral o reintento → evento `cola` en decision_log (tipos ya admitidos por el CHECK de 003) con
   trace_id, proveedor, espera en ms y motivo; y un span `cola.<proveedor>` con atributos en MLflow.
7. Chat: si el turno espera más de ~1,5 s, «En cola, enseguida te respondo…»; si se satura, el mensaje amable con los segundos.

## Criterios de aceptación (pruebas)
- Ráfaga de N peticiones: nunca más de `concurrencia` en vuelo ni más de `rpm` admitidas por ventana.
- TPM: una petición que no cabe en la ventana de tokens espera a que se libere; el `usage` real ajusta la ventana.
- 429 con `retry-after` → espera lo indicado y reintenta una vez; segundo 429 → `ErrorCola` con el mensaje amable.
- Espera en cola mayor al máximo → `ErrorCola` amable; una señal abortada saca la petición de la cola.
- Carga local contra un servidor que devuelve 429 por encima de X peticiones por ventana: con cola, 0 errores; sin cola, errores.

## Fuera de alcance (siguiente fase)
La cola vive en la memoria de un proceso. Con varias réplicas cada una tendría su ventana y entre todas podrían pasarse del límite:
haría falta un limitador compartido (Redis o una tabla en Postgres con `pg_advisory_lock`/token bucket).
