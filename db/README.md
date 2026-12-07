# db · capa de datos del portal `step`

Postgres 17 + pgvector, SQL directo (D05), migraciones versionadas, RLS y CLS (D38). Datos simulados.
Especificación: `specs/006-capa-datos/`. Evidencia rojo→verde: `docs/evidencia/db.md`.

## Levantar
```bash
cd db && npm install
./dev/up.sh      # clúster propio en ../.pgdata, 127.0.0.1:5433 (idempotente)
npm run migrate  # roles, base `step`, extensión y migraciones (idempotente)
npm test         # recrea `step_test`, migra y corre las pruebas con los roles reales
./dev/down.sh    # apaga el clúster
```
**Solo desarrollo:** el clúster usa autenticación `trust` y solo escucha en 127.0.0.1. Los roles se crean sin
contraseña; en un entorno real las credenciales se fijan fuera del repositorio.

## Variables (solo nombres)
`STEP_DB_HOST`, `STEP_DB_PORT` (5433), `STEP_DB_NAME` (`step`), `STEP_DB_ADMIN_USER` (`postgres`, solo para roles/extensión),
`STEP_DB_PASSWORD` (vacía en desarrollo). La aplicación usará `DATABASE_URL` con el rol `step_app`.

## Piezas
- `roles.sql`: `step_owner` (migraciones), `step_app`, `step_ingesta`, `step_audit`; ninguno superusuario ni BYPASSRLS.
- `migrations/NNN_*.sql`: solo de añadir; el ejecutor `migrate.ts` guarda checksum en `schema_migrations` y rechaza
  migraciones editadas. `--repetir` vuelve a ejecutar todo el SQL (las migraciones también son re-ejecutables).
- `migrations/005_endurecimiento.sql`: máquina de estados de `solicitudes` (trigger), `decision_log.sesion_tipo` validado contra
  el contexto (trigger) y `UPDATE` mínimo de `step_ingesta` (solo `documentos.vigente_hasta`). Cierra H3, H4, H6 y H7 de la inspección QA.
- Contexto por transacción: `SET LOCAL app.rol | app.apoderado_id | app.docente_id | app.sesion_tipo`
  (roles de contexto: `apoderado`, `docente`, `secretaria`). Sin contexto, `step_app` no ve filas.

## Esquema
| Tabla | Notas |
|---|---|
| `apoderados` | CLS: `step_audit` no lee `email` |
| `apoderado_alumno` | clave (apoderado, alumno); `permisos jsonb` para ampliar |
| `docente_alumno` | asignación para la regla de visibilidad |
| `solicitudes` | tipo justificacion/mensaje/feedback; visibilidad por defecto `solo_hijo` (solo mensaje/feedback). Estados: secretaría decide una vez (`pendiente`→`aprobada`/`rechazada`, sin editar la carga); el padre pasa `pendiente`→`enviada` y luego solo cambia la visibilidad. `decidida_por`/`decidida_en` los fija un trigger desde el rol del contexto (`secretaria`/`apoderado`); la aplicación no tiene permiso de escribirlos |
| `conversaciones`, `mensajes_chat` | historial del chat, RLS por apoderado |
| `decision_log` | solo INSERT: permisos + trigger (UPDATE/DELETE/TRUNCATE); `sesion_tipo` debe coincidir con `app.sesion_tipo` del contexto (la aplicación tiene que fijarlo con `SET LOCAL` antes de registrar) |
| `documentos`, `fragmentos` | RAG; `vector(1024)` HNSW coseno, `tsvector` español + GIN |
| `buscar_hibrido(consulta, embedding, k)` | RRF (k=60), filtra vigencia (fecha de Lima), devuelve título, versión y vigencia |

## Decisiones de diseño a revisar
- Un docente ve solo mensajes/feedback ya **enviados** (no borradores) con `hijo_y_docentes`.
- `step_app` no lee `decision_log` (solo escribe); la lectura es de `step_audit`.
- Los vínculos apoderado-alumno y docente-alumno los provisiona un proceso fuera de `step_app` (sin INSERT para la aplicación).
- RAG sin RLS: son documentos institucionales sin datos personales.
- `step_ingesta` solo actualiza `documentos.vigente_hasta` (cierra la versión vieja de una política); nada en `fragmentos`. Una versión nueva es otra fila con otro `sha256`.
- `decidida_por` guarda el rol (`secretaria`/`apoderado`), no la persona: el contexto todavía no trae una identidad individual de secretaría.

## Límites conocidos (no los cierra esta capa)
- **H1 · el contexto lo fija la propia aplicación.** `step_app` puede ejecutar `SET LOCAL app.rol = ...` con cualquier valor, así que
  RLS protege contra errores de la aplicación (olvidar un filtro, un bug de ruteo), no contra una aplicación comprometida ni contra una
  inyección SQL que pueda ejecutar `SET`. Mitigación futura, a elegir: (a) contexto firmado (la capa de autenticación firma
  `rol|id|expira` y una función `SECURITY DEFINER` lo verifica antes de fijarlo, de modo que `app_rol()` lea solo lo verificado) o (b) un rol de
  login por tipo de usuario (`step_apoderado`, `step_docente`, `step_secretaria`) con `SET ROLE` y políticas por rol de Postgres. Hoy no hace falta
  para la demo; sí antes de datos reales.
- **H6 · el dueño puede apagar el trigger de `decision_log`** (`ALTER TABLE ... DISABLE TRIGGER`) y el superusuario también; igual que puede
  quitar el trigger de solo-añadir. La defensa es que la aplicación no es dueña ni superusuaria. No añadí un event trigger porque quien es dueño
  también podría quitarlo. `actor` sigue siendo texto libre de la aplicación (no hay identidad de actor en el contexto que contrastar).
- **H8 · unicidad que revela existencia.** `apoderados.email` y `lms_apoderado_ref` son `unique`: un `INSERT` duplicado devuelve `duplicate key`,
  que confirma que ese correo o referencia existe. Aceptado en desarrollo; en producción la aplicación debe traducir el error a un mensaje neutro
  y el alta de apoderados no debe estar al alcance de quien no es el propio apoderado.
- **H8 · CONNECT.** La migración 001 ya revoca `CONNECT` a `PUBLIC` sobre la base de la aplicación (`step`, y `step_test` en pruebas; lo comprueba la
  prueba 16). Siguen abiertas con el valor por defecto de Postgres las demás bases del clúster (`postgres`, `template1` y las de pruebas de otros
  agentes): no las toco desde una migración porque la migración corre dentro de una sola base y no debe tocar bases ajenas. Es del clúster de
  desarrollo con `trust`; en un entorno real se cierra a nivel de clúster (`pg_hba.conf`) y con autenticación por contraseña.
