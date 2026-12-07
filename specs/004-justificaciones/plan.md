# Plan 004
- `JustificationsController` (rutas de alumno y ruta `/v1/absence-justifications/:id`), `AccessService.requireRole`.
- Aprobación y cambio de asistencia en una transacción de Prisma.
- Contratos: `CreateJustificationBody` (strict), `DecideJustificationBody`, `JustificationListResponse`.
- Prueba: `test/justifications.spec.ts`.
