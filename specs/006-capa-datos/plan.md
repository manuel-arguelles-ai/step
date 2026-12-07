# Plan · 001 capa de datos

- Clúster propio `borrador/.pgdata`, puerto 5433, solo 127.0.0.1, `trust` solo para desarrollo (`db/dev/up.sh`).
- `db/roles.sql` (superusuario, idempotente) crea roles; `db/migrate.ts` crea la base, la extensión y aplica
  `db/migrations/NNN_*.sql` como `step_owner`, con tabla `schema_migrations` (checksum). Solo de añadir.
- Contexto por transacción con `SET LOCAL app.rol|apoderado_id|docente_id|sesion_tipo`; políticas con `current_setting(..., true)`.
- Pruebas Vitest conectadas como cada rol real; base `step_test` recreada en `globalSetup`.
- Decisión de estructura: sin ORM (D05); un solo esquema `public` con `REVOKE CREATE` a PUBLIC.
- Revisión contra la constitución: SDD (esta spec), TDD (tasks), trazabilidad (`decision_log`), secretos (solo nombres de variables).
