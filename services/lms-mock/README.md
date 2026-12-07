# services/lms-mock

LMS simulado de STEP: servicio HTTP independiente (NestJS + Prisma + SQLite) con su propia base. **Todos los datos son ficticios**
(40 alumnos, 34 apoderados, 6 cursos, año 2026). Solo sirve datos y registra solicitudes; no decide por el modelo de IA.
Los esquemas viven en `../../contracts/lms.ts` (Zod, fuente única); el servicio valida con ellos lo que entra y lo que sale.

## Requisitos
Node 22 o superior y npm. Los comandos se corren desde `services/lms-mock/`.

## Instalar
```bash
cd ../../contracts && npm install     # zod, para las pruebas y el tipado de contracts/
cd ../services/lms-mock && npm install
npx prisma generate
```
npm reciente bloquea los scripts de instalación: `package.json` ya declara `allowScripts` para Prisma, esbuild y SWC.

## Variables de entorno (solo nombres)
| Variable | Para qué |
|---|---|
| `LMS_SERVICE_KEY` | Clave que el portal envía en la cabecera `x-service-key`. Obligatoria: sin ella el servicio no arranca. |
| `DATABASE_URL` | Base SQLite, por ejemplo `file:` seguido de una ruta absoluta. |
| `PORT` | Puerto HTTP (por defecto 3100). |
| `CUENTAS_PRUEBA_PATH` | Opcional: ruta del archivo local de cuentas de prueba (por defecto `../../data/cuentas-prueba.local.json`). |

## Sembrar
```bash
export DATABASE_URL="file:$PWD/dev.db"
npm run db:push        # crea las tablas
npm run seed           # compila y siembra; imprime un digest SHA-256 del contenido
```
La semilla es determinista (PRNG de semilla fija): sembrar dos veces, aunque sea en bases distintas, da el mismo digest
(`test/seed.spec.ts` fija el valor de la semilla pública). Desde la spec 015, la evaluación del día en que el alumno faltó queda sin nota,
y hay conducta por bimestre y comentarios del docente (generador propio por fila: lo anterior no se mueve).
Opcional: si existe `data/cuentas-prueba.local.json` (lista de `{ "guardianSlug": "apoderado-03", "email": "..." }`) se reemplazan
los correos de esos apoderados; si no existe se ignora. Ese archivo no se versiona y no se crea desde aquí.

## Pruebas
```bash
npm test               # Vitest + supertest; cada archivo usa su propia base temporal en .test/
```

## Arrancar
```bash
export LMS_SERVICE_KEY=...        # la defines tú
npm run build && npm start        # escucha en PORT
curl http://127.0.0.1:3100/v1/health
curl -H "x-service-key: $LMS_SERVICE_KEY" "http://127.0.0.1:3100/v1/guardians?email=padre01@step.test"
```

## Docker
Se construye desde la raíz del repositorio porque el contexto debe incluir `contracts/`:
```bash
docker build -f services/lms-mock/Dockerfile -t step-lms-mock .
docker run --rm -p 3100:3100 -e LMS_SERVICE_KEY=... step-lms-mock
```
Multi-etapa sobre `node:22-alpine`, corre como usuario sin privilegios y trae la base ya sembrada.

## API (`/v1`)
Todas las rutas, salvo `health`, exigen `x-service-key` (401 si falta o es incorrecta). `x-role` (`apoderado`, `docente`, `secretaria`) donde hace falta (403 si no corresponde).
`x-guardian-id` es opcional salvo con `x-role: apoderado`, donde es obligatorio (400 si falta). Vacío es inválido (400). Si llega y el alumno no es hijo de ese apoderado, 403 (defensa en profundidad; el portal es quien decide con RLS). Las consultas rechazan parámetros desconocidos (400) y los cuerpos de más de 100 KB dan 413.

| Ruta | Notas |
|---|---|
| `GET /v1/health` | Sin clave. |
| `GET /v1/guardians?email=` | Apoderado por correo. |
| `GET /v1/guardians/:id/students` | Hijos del apoderado. |
| `GET /v1/students/:id` | Alumno. |
| `GET /v1/students/:id/courses` | Cursos con docente, matrícula y sílabo. |
| `GET /v1/students/:id/attendance?from=&to=` | Registros y resumen. |
| `GET /v1/students/:id/grades?courseId=&bimester=` | Notas y promedios calculados por el servidor (general, por curso, por curso y bimestre, por tema). |
| `POST /v1/students/:id/absence-justifications` | Roles `apoderado` o `secretaria`; nace `pendiente`. |
| `GET /v1/students/:id/absence-justifications` | Solicitudes del alumno. |
| `PATCH /v1/absence-justifications/:id` | Solo `secretaria`: `aprobada` o `rechazada` con comentario. Aprobar marca la falta como `falta_justificada`. |
| `POST /v1/students/:id/messages` | Solo `apoderado`; visibilidad `solo_hijo` (defecto) o `hijo_y_docentes`. |
| `GET /v1/students/:id/messages` | `apoderado` ve todos; `docente` (con `x-teacher-id`) solo `hijo_y_docentes` de sus alumnos; `secretaria` no. |
| `GET /v1/students/:id/assessments` | Spec 015: todas las evaluaciones de sus cursos con `score` o `null` (no la rindió) y el promedio agregado de su sección por curso. |
| `GET /v1/students/:id/conduct` | Spec 015: conducta por bimestre (AD, A, B, C de MINEDU), comentario y tutor de la sección. |
| `GET /v1/students/:id/teacher-comments?bimester=` | Spec 015: comentario del docente por curso y bimestre (1 o 2 frases). |

Errores: `{ "error": { "code", "message" } }`. Especificaciones en `../../specs/001` a `005`; evidencia de rojo y verde en `../../docs/evidencia/lms-mock.md`.
