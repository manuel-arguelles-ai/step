# 008 · Plan

## Estructura
```
src/auth.ts                              NextAuth(crearConfigAuth(process.env)) → handlers, auth, signIn, signOut
src/modules/auth/                        puerta (D41), personas de prueba, identidad (Google y puerta), provisión, config de Auth.js
src/modules/portal/                      servicios del servidor, contexto del agente desde la sesión, resumen por hijo, solicitudes,
                                         secretaría, chat (UI message stream), modelo simulado, idempotencia, rutas como fábricas
src/app/(portal)/…                       inicio, chat, solicitudes, secretaría (RSC + componentes cliente)
src/app/entrar, src/app/entrar/prueba    acceso con Google y puerta de pruebas
src/app/api/…                            auth, chat, solicitudes, mensajes, secretaría, prueba
scripts/dev.sh                           claves en memoria, lms-mock sembrado, migración + provisión, Next en localhost:3000
scripts/provisionar.ts                   provisión idempotente (LMS → apoderados y apoderado_alumno)
tests/portal/*.test.ts                   Vitest: puerta, sesión, rutas (lms-mock real + Postgres step_d_test)
tests/e2e/*.spec.ts                      Playwright (channel chrome) con la puerta y el modelo simulado
```

## Decisiones de diseño
- Id de step derivado del LMS: `apoderadoId = uuidv5(lms_apoderado_ref)`. `step_app` no puede buscar apoderados por correo (RLS por id), así
  que el servidor calcula el id y lo lee bajo la RLS de ese mismo apoderado; luego compara correo y referencia. La provisión usa la misma función.
- Provisión con el usuario administrativo del clúster (`STEP_DB_ADMIN_USER`): `step_owner` está sujeto a FORCE RLS sin políticas propias y
  `step_app` no tiene INSERT en `apoderado_alumno` (D38). Igual que las pruebas de `db/`.
- Chat: reutilizo `ejecutarAgente` (donde la etapa E cablea Jev, `decision_log` y trazas) dentro de un `createUIMessageStream`. Un registro
  decorador emite en vivo un paso por herramienta (data part) y reenvía al registro real. El texto final llega completo al terminar el bucle.
- Justificación en el chat en modo «proponer» (opción nueva y opcional de `crearHerramientas`/`ejecutarAgente`, por defecto «crear» como en C).
- Modelo simulado (guion determinista sobre `MockLanguageModelV4`) solo si `STEP_MODELO_SIMULADO=1` y la puerta está abierta.
- Puerta: Next no da la IP del socket a las rutas y `x-forwarded-for` solo lo rellena si no viene, así que es falsificable y NO se usa como prueba de loopback
  (hallazgo 1 QA D). La barrera real es el bind (`next dev|start -H 127.0.0.1`, `dev.sh`); la comprobación pide host loopback y ninguna IP declarada ajena.
- Una sola definición de faltas (`clasificarFaltas`) para tarjeta y agente; el puerto `RepositorioSolicitudes` ganó `justificacionesDe` (solo lectura) para que la herramienta vea las de step.
- Rutas que escriben: Origin propio o Sec-Fetch-Site, JSON, idempotencia con hash del cuerpo, `traceId` del servidor y límite de 20 turnos por minuto en el chat (`LimiteTasa`, en memoria).
- Diseño: ver `docs/diseno.md` (paleta con contrastes medidos, Plus Jakarta Sans con `next/font`, tuteo).
