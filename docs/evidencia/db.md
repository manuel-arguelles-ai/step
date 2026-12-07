# Evidencia · capa de datos (specs/006-capa-datos)

Salidas reales, copiadas de las corridas del 27-nov-2026. Clúster Postgres 17 propio (127.0.0.1:5433).

## 1. ROJO (pruebas escritas antes que las migraciones)
Estado: `db/roles.sql` solo con un comentario y `db/migrations/` vacío. Comando: `cd db && npx vitest run`

```
 RUN  v2.1.9 <raíz>/db
 FAIL  tests/01-aislamiento.test.ts > 1 · aislamiento entre apoderados
 FAIL  tests/01-aislamiento.test.ts > 2 · sin contexto, step_app ve cero filas (falla cerrado)
 FAIL  tests/03-privilegios.test.ts > 4 · separación entre ingesta y aplicación
 FAIL  tests/04-docente-secretaria.test.ts [ tests/04-docente-secretaria.test.ts ]
 FAIL  tests/05-cls-force.test.ts > 7 · CLS en apoderados
 FAIL  tests/06-busqueda-hibrida.test.ts [ tests/06-busqueda-hibrida.test.ts ]
error: database "step_test" does not exist
 FAIL  tests/02-decision-log.test.ts > 3 · decision_log solo de añadir > step_app puede insertar
 FAIL  tests/02-decision-log.test.ts > 3 · decision_log solo de añadir > step_app no puede UPDATE, DELETE ni TRUNCATE (permisos)
 FAIL  tests/02-decision-log.test.ts > 3 · decision_log solo de añadir > step_app no puede leer el registro (solo escribe)
 FAIL  tests/02-decision-log.test.ts > 3 · decision_log solo de añadir > restricciones de dominio: sesion_tipo, tipo y modo
error: role "step_app" does not exist
 FAIL  tests/02-decision-log.test.ts > 3 · decision_log solo de añadir > step_audit solo puede SELECT
error: role "step_audit" does not exist
 FAIL  tests/02-decision-log.test.ts > 3 · decision_log solo de añadir > el trigger lo impide incluso a quien sí tiene el permiso (dueño y superusuario)
 FAIL  tests/05-cls-force.test.ts > 8 · por qué importa FORCE ROW LEVEL SECURITY > sin FORCE el dueño se salta la política; con FORCE no
error: role "step_owner" does not exist
 FAIL  tests/02-decision-log.test.ts > 3 · decision_log solo de añadir > rol con GRANT explícito de UPDATE/DELETE/TRUNCATE sigue bloqueado por el trigger
 FAIL  tests/05-cls-force.test.ts > 8 · por qué importa FORCE ROW LEVEL SECURITY > todas las tablas con RLS de step tienen FORCE y la aplicación nunca usa al dueño
 FAIL  tests/07-idempotencia.test.ts > 10 · idempotencia de las migraciones > correr el ejecutor dos veces no falla, no reaplica y no duplica
 FAIL  tests/07-idempotencia.test.ts > 10 · idempotencia de las migraciones > re-ejecutar el SQL de todas las migraciones (--repetir) tampoco falla ni duplica ni borra datos
error: database "step_test" does not exist
 FAIL  tests/07-idempotencia.test.ts > 10 · idempotencia de las migraciones > hay migraciones numeradas
 Test Files  7 failed (7)
      Tests  12 failed | 35 skipped (47)
```
Nota: tras esta corrida ajusté dos pruebas antes del verde (sembrar un mensaje de chat y una fecha de vigencia de -3 días); el rojo es el mismo por las causas de abajo.
Causas del rojo: `role "step_app" does not exist`, `database "step_test" does not exist`, y 0 migraciones (esperadas >= 4).
Las pruebas `skipped` fallaron en su `beforeAll` por lo mismo.

## 2. VERDE (tras roles.sql y migraciones 001-004)
Primera corrida verde tuvo 2 fallos de las PRUEBAS (no del esquema): mi prueba esperaba que DELETE devolviera 0 filas
cuando en realidad el rol no tiene el permiso (`permission denied`, lo correcto), y el rol de sonda no tenía CONNECT
porque la migración 001 revoca CONNECT a PUBLIC (lo correcto). Corregí las pruebas, no el esquema.

Corrida 1 (`npx vitest run`):
```
 RUN  v2.1.9 <raíz>/db
127.0.0.1:5433 - accepting connections
 ✓ tests/04-docente-secretaria.test.ts (8 tests) 47ms
 ✓ tests/01-aislamiento.test.ts (13 tests) 80ms
 ✓ tests/06-busqueda-hibrida.test.ts (6 tests) 37ms
 ✓ tests/02-decision-log.test.ts (7 tests) 31ms
 ✓ tests/03-privilegios.test.ts (5 tests) 40ms
 ✓ tests/05-cls-force.test.ts (5 tests) 29ms
 ✓ tests/07-idempotencia.test.ts (3 tests) 58ms
 Test Files  7 passed (7)
      Tests  47 passed (47)
   Start at  02:32:30
   Duration  1.19s (transform 37ms, setup 0ms, collect 78ms, tests 322ms, environment 0ms, prepare 124ms)
```
Corrida 2 inmediata (base `step_test` recreada desde cero):
```
 RUN  v2.1.9 <raíz>/db
127.0.0.1:5433 - accepting connections
 ✓ tests/04-docente-secretaria.test.ts (8 tests) 49ms
 ✓ tests/01-aislamiento.test.ts (13 tests) 77ms
 ✓ tests/06-busqueda-hibrida.test.ts (6 tests) 37ms
 ✓ tests/02-decision-log.test.ts (7 tests) 28ms
 ✓ tests/03-privilegios.test.ts (5 tests) 74ms
 ✓ tests/05-cls-force.test.ts (5 tests) 27ms
 ✓ tests/07-idempotencia.test.ts (3 tests) 59ms
 Test Files  7 passed (7)
      Tests  47 passed (47)
   Start at  02:32:31
   Duration  1.24s (transform 38ms, setup 0ms, collect 77ms, tests 351ms, environment 0ms, prepare 122ms)
```

## 3. Idempotencia con el ejecutor real (base `step`)
`npx tsx migrate.ts` (1.ª), `npx tsx migrate.ts` (2.ª), `npx tsx migrate.ts --repetir`:
```
{"aplicadas":["001_base_contexto.sql","002_identidad_solicitudes_chat.sql","003_decision_log.sql","004_rag.sql"],"omitidas":[]}
{"aplicadas":[],"omitidas":["001_base_contexto.sql","002_identidad_solicitudes_chat.sql","003_decision_log.sql","004_rag.sql"]}
{"aplicadas":["001_base_contexto.sql","002_identidad_solicitudes_chat.sql","003_decision_log.sql","004_rag.sql"],"omitidas":[]}
```
`npx tsc -p .` sin errores.

## 4. Mapa requisito -> prueba
1 aislamiento: `01-aislamiento` · 2 sin contexto: `01-aislamiento` (describe 2, 6 tablas) · 3 decision_log: `02-decision-log` ·
4 ingesta/app: `03-privilegios` · 5 docente y 6 secretaría: `04-docente-secretaria` · 7 CLS y 8 FORCE: `05-cls-force` ·
9 búsqueda híbrida: `06-busqueda-hibrida` · 10 idempotencia: `07-idempotencia`.

---

# 5. Endurecimiento (inspección QA, H3-H8) · 27-nov-2026
Fecha de la sesión: `TZ=America/Lima date` → `Fri Nov 27 02:56:13 -05 2026` (primer rojo) a `02:57:52` (migración sobre `step`).
Línea base antes: **47** pruebas en verde. Después: **70** (47 + 23 nuevas en `tests/08-endurecimiento.test.ts`).

## 5.1 ROJO (02:56:13, migración 005 todavía inexistente; `cd db && npm test`)
```
 ❯ tests/08-endurecimiento.test.ts (23 tests | 15 failed)
   × 11 · H3 ... > decide una justificación pendiente y la huella sale del contexto → expected null to be 'secretaria'
   × 11 · H3 ... > no puede cambiar una justificación ya decidida (aprobada→rechazada ni rechazada→aprobada) → promise resolved ... instead of rejecting
   × 11 · H3 ... > no reescribe la carga, ni al decidir ni después de decidida → promise resolved ... instead of rejecting
   × 11 · H3 ... > no puede falsear decidida_por ni decidida_en (sin permiso sobre esas columnas) → promise resolved ... instead of rejecting
   × 12 · H4 ... > mensaje: pasa de pendiente a enviada y la huella sale del contexto → expected null to be 'apoderado'
   × 12 · H4 ... > feedback: pasa de pendiente a enviada y la huella sale del contexto → expected null to be 'apoderado'
   × 12 · H4 ... > mensaje: no vuelve de enviada a pendiente → promise resolved ... instead of rejecting
   × 12 · H4 ... > feedback: no vuelve de enviada a pendiente → promise resolved ... instead of rejecting
   × 12 · H4 ... > mensaje: no edita la carga de uno ya enviado → promise resolved ... instead of rejecting
   × 12 · H4 ... > feedback: no edita la carga de uno ya enviado → promise resolved ... instead of rejecting
   × 12 · H4 ... > no puede escribir decidida_por ni decidida_en → promise resolved ... instead of rejecting
   × 14 · H6 ... > rechaza una sesion_tipo distinta de la del contexto (forjada) → promise resolved ... instead of rejecting
   × 14 · H6 ... > rechaza insertar sin contexto de sesión (falla cerrado) → promise resolved ... instead of rejecting
   × 15 · H7 ... > solo puede actualizar documentos.vigente_hasta (cierra versiones viejas) → promise resolved ... instead of rejecting
   × 15 · H7 ... > no puede actualizar nada de fragmentos (un fragmento se inserta, no se reescribe) → promise resolved ... instead of rejecting
 Test Files  1 failed | 7 passed (8)
      Tests  15 failed | 55 passed (70)
```
Las 8 nuevas que pasan en rojo son a propósito: H5 (políticas de `apoderados` y «secretaría no devuelve a pendiente», que antes solo frenaba el
WITH CHECK y nadie lo probaba), la aceptación de H6 con contexto correcto, la visibilidad retirable y H8 (el `REVOKE CONNECT` ya lo hacía la 001).
Segunda corrida en rojo idéntica a las 02:56:47 (un `&&` encadenado saltó la creación de la migración la primera vez; el resultado fue el mismo).

## 5.2 Arreglo y pruebas antiguas que cambiaron de comportamiento
Con `005_endurecimiento.sql` (02:57:02): las 23 nuevas pasan, y 8 pruebas **antiguas** fallan porque probaban el comportamiento ya cerrado:
```
 × 02 step_app puede insertar / step_audit solo puede SELECT / el trigger lo impide... / rol con GRANT explícito... / restricciones de dominio
     (insertaban en decision_log sin app.sesion_tipo; las 3 intermedias fallaban en cascada porque la tabla quedó vacía)
 × 03 step_ingesta inserta y actualiza documentos y fragmentos (actualizaba fragmentos.texto y documentos.titulo)
 × 04 secretaría aprueba y rechaza (escribía decidida_por/decidida_en) · no puede mover una justificación (el mensaje de error ahora lo da el trigger)
```
Ajusté esas pruebas (no el esquema): el contexto trae `sesion_tipo`; la ingesta solo actualiza `vigente_hasta`; `decidida_por` lo comprueba el trigger.

## 5.3 VERDE (02:57:48, base `step_test` recreada, `cd db && npm test`)
```
 ✓ tests/08-endurecimiento.test.ts (23 tests)
 ✓ tests/04-docente-secretaria.test.ts (8 tests)
 ✓ tests/01-aislamiento.test.ts (13 tests)
 ✓ tests/06-busqueda-hibrida.test.ts (6 tests)
 ✓ tests/02-decision-log.test.ts (7 tests)
 ✓ tests/03-privilegios.test.ts (5 tests)
 ✓ tests/05-cls-force.test.ts (5 tests)
 ✓ tests/07-idempotencia.test.ts (3 tests)   (n de migraciones = 5; correr dos veces y --repetir sin duplicar)
 Test Files  8 passed (8)
      Tests  70 passed (70)
```
`npx tsc -p .` sin errores.

## 5.4 Mutaciones manuales (sobre `step_test`, restauradas después; 70/70 verde tras restaurar)
| Mutación | Resultado |
|---|---|
| `apoderados_ins` sin `id = app_apoderado_id()` | detectada (prueba 13, insert con id ajeno) |
| trigger de `sesion_tipo` desactivado | detectada (2 pruebas H6) |
| trigger de estados desactivado | detectada (9 pruebas H3/H4) |
| `step_ingesta` con UPDATE total sobre `documentos` | detectada (prueba 15) |
| `apoderados_upd` con `using(true)` | detectada (secretaría/docente actualizan apoderados) |
| `apoderados_upd` sin `id = app_apoderado_id()` | **sobrevive**: la política SELECT ya limita al apoderado a su fila y UPDATE exige verla; es redundancia, no hueco |
| WITH CHECK de secretaría sin `estado in (...)` | **sobrevive**: el trigger de la 005 cubre lo mismo (defensa en profundidad, dos capas) |

## 5.5 Mapa hallazgo -> prueba (`tests/08-endurecimiento.test.ts`)
- **H3**: describe 11 (5 pruebas): máquina de estados de secretaría, carga inmutable, `decidida_por/en` desde el contexto y sin permiso de columna.
- **H4**: describe 12 (8 pruebas con `it.each` mensaje/feedback): no reabre, no edita, solo `pendiente→enviada`, sin escribir `decidida_*`.
- **H5**: describe 13 (4 pruebas): `apoderados_ins`/`apoderados_upd`; «secretaría no devuelve a pendiente» está en el describe 11.
- **H6**: describe 14 (3 pruebas): `sesion_tipo` forjada o sin contexto rechazada.
- **H7**: describe 15 (2 pruebas): `step_ingesta` solo `vigente_hasta`; nada en `fragmentos`.
- **H8** (parte trivial): describe 16 (1 prueba): sin GRANT no hay CONNECT. Ya estaba cubierto por 001; la prueba lo fija.
- **H1 y resto de H8**: solo documentados (`db/README.md`, «Límites conocidos»).

## 5.6 Base `step` e ingesta
`cd db && npm run migrate` (02:57:52): `{"aplicadas":["005_endurecimiento.sql"],"omitidas":["001...","002...","003...","004..."]}`
`cd services/ingesta && uv run pytest -q`: `31 passed` (la ingesta solo hace `update documentos set vigente_hasta`, que sigue permitido).
