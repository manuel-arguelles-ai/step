# Plan · 015 libreta

## LMS
- `prisma/schema.prisma`: modelos `Conduct` (alumno, bimestre, nota, comentario, tutor) y `TeacherComment` (alumno, curso, bimestre, docente, fecha, texto).
- `prisma/dataset.ts`: después de la asistencia, filtro `results` (R1). Conducta y comentarios con `rnd3 = prng(SEED ^ 0xc0d0c7)`, que no toca ni `rnd` ni `rnd2`.
  Tutor: el docente de Aritmética para la sección A y el de Razonamiento Verbal para la B. `seed.ts` escribe las tablas nuevas y el digest las incluye.
- `src/libreta.controller.ts`: tres rutas GET bajo `v1/students/:id`, con `AccessService.student` y `parseIn`/`out` de `contracts/lms.ts`.

## Portal
- `modules/lms`: `evaluaciones`, `conducta`, `comentariosDocentes`.
- `modules/portal/libreta.ts`: `armarLibreta` (función pura, sin red) y `libretaDeHijos` (trae los datos del LMS y de step y llama a la pura).
  Si conducta o comentarios fallan, la libreta sale sin ellos (el resto no depende de esas rutas).
- `components/libreta.tsx` (cliente: fila desplegable, diálogo de ficha y justificación) y `components/leyenda-libreta.tsx`; `app/(inicio)/page.tsx`
  arma «Atender ahora», el selector de hijo (`?hijo=`) y la libreta. `tarjeta-hijo.tsx` queda sin uso en el inicio y se borra.
- La justificación desde la ficha reutiliza `POST /api/solicitudes/justificacion` (confirmado + clave de idempotencia), sin ruta nueva.

## Decisiones citadas
D31 (la falta se justifica con solicitud pendiente), D32 (un hijo a la vez; el servidor resuelve al alumno), D34/D36 (datos simulados, persona local
intacta), D16 (contrato Zod único).
