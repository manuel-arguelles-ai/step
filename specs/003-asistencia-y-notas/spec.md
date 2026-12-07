# 003 · Asistencia y notas

## Qué
Consultas de solo lectura: asistencia por rango con resumen y notas con promedios calculados por el servidor.

## Reglas verificables
- R1: `GET /v1/students/:id/attendance?from=&to=` devuelve los registros del rango (fechas `YYYY-MM-DD`, ambos opcionales, inclusivos) y un `summary` con total, conteo por estado, `inasistencias` (falta + falta justificada) y `porcentajeAsistencia` = (presente + tardanza) / total, con un decimal.
- R2: fechas mal formadas o `from` posterior a `to`: 400.
- R3: `GET /v1/students/:id/grades?courseId=&bimester=` devuelve las notas (escala 0 a 20) con curso, tema del sílabo, tipo y fecha, filtradas por los parámetros opcionales.
- R4: el servidor calcula `averages`: `general`, `byCourseBimester`, `byCourse` y `byTopic` (promedio simple, 2 decimales). Así el modelo explica pero no calcula (regla del proyecto).
- R5: `bimester` fuera de 1 a 4: 400; `courseId` inexistente: 404.
- R6: `x-guardian-id` ajeno: 403 en ambas rutas.
- R7: respuestas validadas con Zod.
