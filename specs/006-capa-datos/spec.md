# 006 · Capa de datos del portal `step`

## Qué
Esquema Postgres 17 + pgvector para el portal de padres: identidad de apoderados, solicitudes
(justificación, mensaje, feedback), historial de chat, registro de decisiones solo de añadir y tablas
del RAG con búsqueda híbrida. Datos 100 % simulados.

## Por qué
La seguridad vive en Postgres (D38, D05): filas por RLS, columnas por CLS, roles separados. Así un
error de la aplicación no filtra datos de otro apoderado.

## Requisitos verificables
- R1 Un apoderado solo ve y crea sus solicitudes y su chat; no puede insertar con el id de otro.
- R2 Sin contexto de sesión (`app.*`), `step_app` ve cero filas en toda tabla con RLS (falla cerrado).
- R3 `decision_log` solo admite INSERT: sin UPDATE, DELETE ni TRUNCATE (permisos y trigger).
- R4 `step_ingesta` no lee `solicitudes`; `step_app` no escribe en `fragmentos`.
- R5 Docente: ve mensajes `hijo_y_docentes` enviados de sus alumnos asignados; nada más.
- R6 Secretaría: ve y decide justificaciones (aprobada/rechazada); no ve mensajes `solo_hijo`.
- R7 CLS: `step_audit` no lee `apoderados.email`.
- R8 `FORCE ROW LEVEL SECURITY` impide que el dueño se salte la política (demostración con tabla de prueba).
- R9 `buscar_hibrido` fusiona vector + texto con RRF, filtra por vigencia y devuelve versión y vigencia (D23).
- R10 Las migraciones son idempotentes.
- R11 (H3, migración 005) Secretaría decide una justificación una sola vez: solo `pendiente`→`aprobada`/`rechazada`; no re-decide, no la devuelve a
  `pendiente`, no edita la `carga`. `decidida_por`/`decidida_en` los fija el servidor desde el contexto; ningún rol de la aplicación puede escribirlos.
- R12 (H4) Mensaje/feedback: solo `pendiente`→`enviada`. Una vez enviado no se reabre ni se edita (solo cambia la visibilidad). El padre no escribe `decidida_por`/`decidida_en`.
- R13 (H5) Las políticas de `apoderados` (INSERT/UPDATE) están probadas: A no cambia el nombre de B ni inserta un apoderado con id ajeno; secretaría y docente no los modifican.
- R14 (H6) `decision_log.sesion_tipo` debe coincidir con `app.sesion_tipo` del contexto; sin contexto no se inserta.
- R15 (H7) `step_ingesta` solo actualiza `documentos.vigente_hasta`; nada en `fragmentos`.
- R16 (H8) Un rol sin GRANT explícito no puede conectarse a la base de la aplicación.

## Límites documentados (en `db/README.md`)
H1 contexto fijable por la propia aplicación (RLS no protege contra aplicación comprometida o inyección SQL); dueño que apaga el trigger de `decision_log`;
errores de unicidad que revelan existencia; CONNECT de PUBLIC sobre las demás bases del clúster.

## Fuera de alcance
Aprovisionamiento de apoderados desde el LMS, contraseñas de producción, el modelo de embeddings.
