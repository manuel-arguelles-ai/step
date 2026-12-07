# 005 · Mensajes al hijo

## Qué
El apoderado deja un mensaje para su hijo y decide quién más puede verlo (D33).

## Reglas verificables
- R1: `POST /v1/students/:id/messages` solo con `x-role: apoderado`; cuerpo estricto `{ body, visibility? }`; visibilidad por defecto `solo_hijo`; valores válidos `solo_hijo` y `hijo_y_docentes`. Nace con `status: enviado` y el apoderado autor es el del alumno. Otros roles o ninguno: 403.
- R2: `GET /v1/students/:id/messages` con `x-role: apoderado` devuelve todos los mensajes del alumno (más recientes primero).
- R3: con `x-role: docente` y `x-teacher-id` de un docente que dicta algún curso al alumno, devuelve solo los `hijo_y_docentes`. Sin `x-teacher-id`, docente desconocido o que no enseña al alumno: 403.
- R4: `secretaria` no lee mensajes (403): son entre la familia y el hijo.
- R5: `x-guardian-id` ajeno: 403 en POST y GET. Alumno inexistente: 404.
