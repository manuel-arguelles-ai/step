# 004 · Justificación de inasistencias

## Qué
Solicitudes con estado (D31) para justificar una falta. El LMS solo registra y sirve; la decisión es de secretaría (D19).

## Reglas verificables
- R1: `POST /v1/students/:id/absence-justifications` (roles `apoderado` o `secretaria`) crea una solicitud `pendiente`. Cuerpo estricto `{ date, reason }`: si trae `status` u otro campo, 400 (nadie nace aprobado).
- R2: la fecha debe corresponder a una `falta` del alumno: sin registro o con otro estado, 422; ya `falta_justificada`, 409; ya hay una solicitud `pendiente` o `aprobada` para ese día, 409. Una `rechazada` permite volver a solicitar.
- R3: crear la solicitud no cambia la asistencia (sigue `falta`).
- R4: `GET /v1/students/:id/absence-justifications` lista las solicitudes (más recientes primero), incluidas las de la semilla en cualquier estado (aprobada, pendiente o rechazada).
- R5: `PATCH /v1/absence-justifications/:id` solo con `x-role: secretaria`; cualquier otro rol o ninguno: 403. Cuerpo `{ status: aprobada|rechazada, comment }` con comentario obligatorio.
- R6: aprobar marca la asistencia de ese día como `falta_justificada`; rechazar la deja en `falta`. Una solicitud ya resuelta no se vuelve a decidir (409). Id inexistente: 404.
- R7: `docente` no puede crear ni decidir (403). `x-guardian-id` ajeno: 403 en POST y GET.
