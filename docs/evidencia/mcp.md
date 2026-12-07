# Evidencia · etapa G (servidor MCP)

Spec: `specs/011-mcp/`. Comando: `cd services/mcp && npx vitest run`.

## Rojo (antes de implementar)
```
Fri Nov 27 04:09:17 -05 2026
 RUN  v5.1.2 <raíz>/services/mcp
 ❯ test/mcp.test.ts (0 test)
⎯⎯⎯⎯⎯⎯ Failed Suites 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  test/mcp.test.ts [ test/mcp.test.ts ]
Error: Cannot find module '../src/servidor' imported from <raíz>/services/mcp/test/mcp.test.ts
 ❯ test/mcp.test.ts:7:1
      5| import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.…
      6| import { crearClienteLms, type ClienteLms } from '../../../src/modules…
      7| import { crearServidorStep, type EventoMcp } from '../src/servidor';
       | ^
      8|
      9| let lms: ClienteLms;
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯
 Test Files  1 failed (1)
```
(el servidor no existía; el lms-mock del setup sí arrancó)

## Verde
```
Fri Nov 27 04:09:18 -05 2026
 RUN  v5.1.2 <raíz>/services/mcp
 ✓ test/mcp.test.ts > servidor MCP de STEP > T1 lista las herramientas de lectura y de solicitud 9ms
 ✓ test/mcp.test.ts > servidor MCP de STEP > T2 lee la asistencia de un hijo propio con las cifras del LMS 10ms
 ✓ test/mcp.test.ts > servidor MCP de STEP > T3 rechaza un alumno ajeno sin llamar al LMS 3ms
 ✓ test/mcp.test.ts > servidor MCP de STEP > T4 crea una justificación pendiente, nunca aprobada 12ms
 ✓ test/mcp.test.ts > servidor MCP de STEP > T5 un mensaje sin token de confirmación no se envía; con token se envía una sola vez 7ms
 ✓ test/mcp.test.ts > servidor MCP de STEP > T5b el token de un apoderado no sirve en la sesión de otro 2ms
 ✓ test/mcp.test.ts > servidor MCP de STEP > T6 cada llamada deja un evento con trace_id 2ms
 ✓ test/mcp.test.ts > arranque real por stdio > T7 el proceso toma la identidad del entorno y escribe el evento en stderr 171ms
 Test Files  1 passed (1)
      Tests  8 passed (8)
   Start at  04:09:19
   Duration  1.72s (tests 78%, import 20%, transform 2%)
```
`npx tsc --noEmit` sin errores. Ejecutado dos veces seguidas: 8/8 ambas.

## Notas
- T3 comprueba además que no hubo ninguna petición al LMS con el id del alumno ajeno.
- T7 arranca el proceso real por stdio (`src/main.ts`), comprueba la identidad tomada de `STEP_MCP_APODERADO`, el evento con `trace_id` en stderr y que la clave del LMS no aparece.
- Sin `STEP_MCP_APODERADO` el proceso sale con código 1 (verificado a mano).
- No verificado: conexión con un cliente MCP real de escritorio; solo el cliente del SDK.

## Ronda de cierre de la inspección QA (27-nov, G)
Hallazgos: T5b con almacenes separados, sin prueba de vencimiento, sin purga, argumentos extra ignorados, confirmación dependiente del cliente.

### Rojo / mutaciones (sobre el código existente, con las pruebas nuevas)
Pruebas nuevas: T5b (un almacén compartido), T5c (+10 min +1 ms, reloj falso), T5d (límite exacto), T5e (purga), T5f (.strict()).
```
Fri Nov 27 04:15:45 -05 2026
 RUN  v5.1.2 <raíz>/services/mcp
 ❯ test/mcp.test.ts (12 tests | 2 failed) 285ms
   ❯ servidor MCP de STEP (11)
     × T5e crear purga los borradores vencidos (no se acumulan) 2ms
     × T5f argumentos extra se rechazan (.strict()), también en herramientas sin argumentos 2ms
   (T5e y T5f en rojo: faltaban `tamano`/purga y `.strict()`)
```
Mutaciones ejecutadas (04:15 Lima, Tests = fallidas de 12; T5e/T5f fallaban además por estar aún en rojo):
```
G2 quitar el chequeo de apoderado en confirmaciones.ts  -> MUERE: × T5b ...(un solo almacén compartido)
G1 quitar el vencimiento (return b)                      -> MUERE: × T5c ...(reloj falso)
G1b >= por > en el vencimiento                           -> MUERE: × T5d ...en el límite exacto
G3 quitar la purga al crear (tras el arreglo)            -> MUERE: × T5e
```
(antes: G1 y G2 sobrevivían, 8/8 verdes con ambas.)

### Verde tras el arreglo
```
Fri Nov 27 04:16:25 -05 2026
      Tests  12 passed (12)
   Start at  04:16:25
```
`npx tsc --noEmit` sin errores. README y `specs/011-mcp/spec.md` (R7, R8 y «Límite conocido: quién confirma») documentan que la confirmación depende de la aprobación humana de la herramienta en el cliente; elicitation = siguiente fase.
