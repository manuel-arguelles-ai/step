# 002 · API base, autenticación y aislamiento

## Qué
Servicio NestJS `/v1` con salud, apoderados, alumnos y cursos con sílabo. Solo sirve datos; no decide por el modelo de IA.

## Reglas verificables
- R1: `GET /v1/health` responde 200 sin clave (liveness) y no devuelve datos.
- R2: toda otra ruta exige `x-service-key` igual a `LMS_SERVICE_KEY`; sin clave o con clave errónea: 401. Sin `LMS_SERVICE_KEY` el servicio no arranca (no hay valor por defecto).
- R3: `GET /v1/guardians?email=` devuelve el apoderado (404 si no existe, 400 si falta el correo; búsqueda sin distinguir mayúsculas).
- R4: `GET /v1/guardians/:id/students` devuelve sus hijos. Si llega `x-guardian-id` distinto de `:id`: 403.
- R5: `GET /v1/students/:id` y `GET /v1/students/:id/courses` (curso, docente, matrícula y sílabo ordenado). Si llega `x-guardian-id` y el alumno no es su hijo: 403 (defensa en profundidad; el portal es quien decide con RLS).
- R6: alumno o apoderado inexistente: 404. Errores con forma `{ error: { code, message } }`.
- R8 (endurecimiento, hallazgos H9-H12): `x-guardian-id` vacío es presente e inválido (400); con `x-role: apoderado` la cabecera es obligatoria (400) en todas las rutas de alumno. Cuerpo de más de 10 MB: 413 y JSON roto: 400 (nunca 500). Consultas estrictas (parámetros desconocidos, `courseId[]` y `bimester` no decimal 1-4: 400); `IsoDate` exige un día real del calendario. El 404 no refleja el id recibido. `HEAD /v1/health` es libre como `GET`. Clave errónea de la misma longitud: 401.
- R7: las respuestas se validan con los esquemas de `contracts/lms.ts` antes de enviarse.

## Fuera de alcance
Asistencia, notas, justificaciones y mensajes (bloques 003 a 005).
