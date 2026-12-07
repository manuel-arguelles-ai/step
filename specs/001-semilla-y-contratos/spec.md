# 001 · Semilla determinista y contratos Zod

## Qué
Datos 100 % simulados del LMS de STEP y los esquemas Zod (`contracts/lms.ts`) que describen las entidades que el servicio sirve.

## Reglas verificables
- R1: 40 alumnos de 15 a 17 años al 1-mar-2026, 2 secciones (A y B) de 20.
- R2: 34 apoderados, 17 padres y 17 madres exactos; 6 apoderados con dos hijos; un solo apoderado por alumno.
- R3: dos apellidos por persona. Alumno con apoderado padre: paterno del padre. Con apoderado madre: el paterno del alumno viene de un padre ausente generado y el materno es el paterno de la madre. Hermanos comparten ambos apellidos.
- R4: cerca de 5 % de las personas con nombre o apellido del bloque `extranjeros`.
- R5: 6 cursos (Aritmética, Álgebra, Geometría, Trigonometría, Razonamiento Matemático, Razonamiento Verbal), sílabo de 8 a 10 temas, un docente por curso para ambas secciones.
- R6: año 2026 (marzo a noviembre), 4 bimestres, solo lunes a viernes sin feriados. Asistencia ≈ 93 % presente, 4 % tardanza, 3 % falta; algunas faltas con justificación aprobada (`falta_justificada`) y otras sin ninguna.
- R6b (D31, D34): la semilla trae justificaciones en los tres estados: mayoría `aprobada`, algunas `pendiente` (sin decisión) y algunas `rechazada` (con comentario de secretaría). Pendiente y rechazada dejan la falta como `falta`. `apoderado-01` (dos hijos) y `apoderado-02` tienen al menos una de cada una. Generador propio de semilla distinta, para no alterar asistencia ni notas.
- R7: por curso y bimestre al menos 5 evaluaciones, cada una ligada a un tema del sílabo; notas enteras 0 a 20; cada alumno tiene nivel base y tendencia (mejora, baja, estable).
- R8: correos ficticios `padreNN@step.test` / `madreNN@step.test`; si existe `data/cuentas-prueba.local.json` se reemplazan los de los apoderados indicados; ningún correo real en archivos del servicio.
- R9: determinismo: dos corridas dan el mismo contenido (mismo digest SHA-256 de la base).

## Fuera de alcance
API HTTP (bloque 002 en adelante).
