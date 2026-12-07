# Plan 001
- `prisma/dataset.ts`: función pura `buildDataset()` con PRNG mulberry32 y semilla fija; no toca la base.
- `prisma/seed.ts`: `seed(prisma)` escribe el dataset en SQLite con `createMany`; `digestDb()` calcula el SHA-256 del contenido.
- `prisma/seed-cli.ts`: entrada de línea de comandos (`npm run seed`) que imprime el digest.
- `prisma/schema.prisma`: modelos Guardian, Student, Teacher, Course, Topic, Enrollment, LineItem, Result, Attendance, AbsenceJustification, Message. Fechas como texto `YYYY-MM-DD` (SQLite no tiene tipo fecha y así no hay desfases de zona horaria).
- `contracts/lms.ts`: esquemas Zod de entidades y respuestas.
- Pruebas: `test/dataset.spec.ts` (puro) y `test/seed.spec.ts` (con base temporal).
