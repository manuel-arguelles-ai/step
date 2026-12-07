# 007 · Plan

## Estructura
```
src/app/                      página mínima (la interfaz real es de la etapa D)
src/modules/lms/index.ts      crearClienteLms, clienteLmsDesdeEntorno, ErrorLms
src/modules/db/index.ts       crearPool, conContexto, ContextoDb
src/modules/agent/index.ts    ejecutarAgente, crearHerramientas, resolverHijos, cálculos, proveedores, registro en memoria,
                              repositorio de solicitudes (Postgres + LMS), recuperador (Postgres + Ollama), enviarMensajeConfirmado
src/modules/agent/prompt/sistema.ts   system prompt versionado
tests/unit/*.test.ts          Vitest con dobles y MockLanguageModelV4
tests/integration/*.test.ts   lms-mock real (puerto libre, base SQLite temporal, clave aleatoria) + Postgres `step_c_test`
tests/integration/humo-deepseek.test.ts  opcional, se salta sin DEEPSEEK_API_KEY
```

## Decisiones de diseño
- Contexto del servidor: `{ apoderadoId (uuid en step), lmsApoderadoId, emailApoderado, hijos[{alumnoId, nombre, alias[]}], sesionTipo, traceId }`.
  Añado `lmsApoderadoId` porque el LMS identifica al apoderado con su propio id y lo necesito para `x-guardian-id`.
- Los hijos se inyectan en el system prompt (lo pide D17 tras el laboratorio: con un hijo el modelo preguntaba en vez de consultar).
- Respaldo por llamada al modelo: un `LanguageModelV4` propio que envuelve al principal y al de respaldo. Así un fallo a mitad del
  bucle no repite herramientas que ya escribieron.
- La solicitud de justificación vive en `solicitudes` de step (estado, RLS, cola de secretaría) y en el LMS (dueño de la asistencia). Orden:
  comprobar el vínculo bajo RLS, crear en el LMS, insertar en step con el id del LMS en `carga`, todo dentro de la misma transacción.
- Pruebas de integración: `globalSetup` siembra una base SQLite temporal con el `dist` ya compilado del lms-mock, lo arranca en un
  puerto libre con una clave aleatoria y migra `step_c_test` con `db/migrate.ts`. No toca el clúster (no ejecuta `up.sh`/`down.sh`).

## Versiones (verificadas con `npm view` el 27-nov)
next 16.4.6, react 19.3.1, next-auth 5.0.0-beta.32, ai 7.0.183 (fijada, D17), @ai-sdk/deepseek 3.0.91, @ai-sdk/groq 4.0.88, zod 4.6.7,
pg 8.23.1, OpenTelemetry línea 2.x con api 1.9.1, tailwindcss 4.3.5, vitest 5.1.2, typescript 5.9.3.
Modelos: `deepseek-flash` (principal) y `openai/gpt-oss-120b` en Groq (respaldo con herramientas).
