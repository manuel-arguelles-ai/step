# Plan 003
- `AttendanceService` y `GradesService` con los cálculos; funciones puras `summarize()` y `average()` en `src/common/stats.ts`.
- Controlador de alumnos amplía las rutas; esquemas `AttendanceResponse` y `GradesResponse` en `contracts/lms.ts`.
- Prueba: `test/attendance-grades.spec.ts` compara contra cálculos independientes hechos directo sobre la base.
