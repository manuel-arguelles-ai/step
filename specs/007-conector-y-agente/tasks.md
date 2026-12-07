# 007 · Tareas (cada tarea de código va precedida de su prueba)

- [x] T1 Andamiaje: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, página mínima.
- [x] T2 Prueba (rojo): conector valida con Zod, rechaza respuestas malformadas, errores tipados, tiempo máximo, cabeceras (R1, R2).
- [x] T3 Implementación del conector `src/modules/lms`.
- [x] T4 Prueba (rojo): resolución de hijos: ambiguo, alias, ajeno, «ambos» en paralelo (R3, R4).
- [x] T5 Prueba (rojo): cálculos deterministas de asistencia, notas, fortalezas y verificación de cifras (R5).
- [x] T6 Prueba (rojo): bucle con modelo simulado: justificación pendiente, borrador sin envío, abstención, inyección, respaldo a Groq, eventos (R6 a R11).
- [x] T7 Implementación de `src/modules/agent` (herramientas, cálculos, bucle, proveedores, registro en memoria, prompt).
- [x] T8 Prueba (rojo) e implementación de `src/modules/db` y del repositorio de solicitudes (R12).
- [x] T9 Integración: conector y herramientas contra el lms-mock real; solicitudes contra Postgres `step_c_test`.
- [x] T10 Humo opcional con DeepSeek real.
- [x] T11 `npx tsc --noEmit`, `npm run build`, README de la app, evidencia.

Nota: en T8 el código de `db` y del repositorio de solicitudes se escribió antes que sus pruebas de integración; el rojo se demostró con
mutaciones manuales (ver `docs/evidencia/agente.md`, sección 3).

## Ajustes de cierre (27-nov, juez de diseño 2 y K)
- [x] T12 Pruebas en rojo de R16 a R18 (`tests/unit/ajustes-cierre.test.ts`), ejecutadas antes del código; salida en `docs/evidencia/agente.md` §«Ajustes de cierre».
- [x] T13 `modules/formato` (`fechaEnFrase`, `fechasLegibles` con corrección del día de la semana) y su uso en `ejecutarAgente`; prompt `2026-11-27.3`.
- [x] T14 Abstención honesta: `abstencion.ts` (`temaDeLaAcademia`, dos mensajes) y `escalar_a_persona` con `fuera_de_la_academia`; prueba de ruteo R2 actualizada.
- [x] T15 D32: `nacimiento` y `sexo` en `HijoContexto`; `resolverHijos` entiende «el mayor», «la menor», «mi hija», «mi hijo».
