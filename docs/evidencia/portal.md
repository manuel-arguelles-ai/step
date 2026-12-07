# Evidencia · 008 autenticación y portal (etapa D)

Spec: `specs/008-autenticacion-y-portal/`. Salidas reales recortadas (solo líneas de resultado); horas de Lima. Ninguna clave ni correo
real aparece aquí (revisado con `grep` de `sk-`, `gsk_`, `GOCSPX` y dominios de correo: 0). Base de pruebas: `step_d_test` (se crea y se
borra en cada corrida; el clúster de 5433 no se apaga).

## 1. Rojo de la puerta D41 y la sesión (unitarias, con firmas vacías)
```
2026-11-27 03:16:29 -0500
$ npx vitest run --project unit tests/unit/puerta-y-sesion.test.ts
     × sin STEP_TEST_AUTH el proveedor no se registra y la ruta responde 404 2ms
     × STEP_TEST_AUTH distinto de 1 también la deja cerrada 0ms
     × con la variable pero desde otra IP responde 403 y authorize no deja entrar 0ms
     × con NODE_ENV=production queda cerrada aunque esté la variable 0ms
     × desde 127.0.0.1 o ::1 está abierta y lista personas simuladas sin correos 0ms
     × una cadena de proxies se evalúa por la primera IP declarada y no se abre por la última 8ms
     × Google con correo verificado y conocido entra; desconocido o sin verificar va a acceso denegado 0ms
     × el token y la sesión llevan apoderado, rol y tipo de sesión, y ningún id de alumno 0ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 8 ⎯⎯⎯⎯⎯⎯⎯
 Test Files  1 failed (1)
      Tests  8 failed (8)
```

## 2. Rojo del portal (integración)
Con `provisionarApoderados` vacío falló el setup global:
```
2026-11-27 03:16:29 -0500
$ npx vitest run --project portal
⎯⎯⎯⎯⎯⎯ Unhandled Errors ⎯⎯⎯⎯⎯⎯
⎯⎯⎯⎯⎯⎯ Unhandled Error ⎯⎯⎯⎯⎯⎯⎯
Error: pendiente
 Test Files  no tests
      Tests  no tests
     Errors  1 error
```
Con `auth` ya implementado y `portal` vacío, el rojo por prueba:
```
2026-11-27 03:18:42 -0500
$ npx vitest run --project portal
     × sin sesión: 401; secretaría no usa el chat del apoderado: 403; apoderado no entra al panel: 403 2ms
     × una petición de otro origen se rechaza (403) 0ms
     × sin confirmación explícita se rechaza y no se escribe nada 21ms
     × un hijo ajeno no se encuentra (404) y no llega al LMS ni a la base 1ms
     × con confirmación crea una sola solicitud pendiente aunque llegue el doble clic 3ms
     × sin confirmación se rechaza; con confirmación se envía con la visibilidad elegida, una sola vez 1ms
     × la visibilidad por defecto es solo_hijo 1ms
     × ve justificaciones pendientes con el nombre del alumno y nunca mensajes 0ms
     × aprueba con comentario: step queda aprobada y el LMS justifica la falta; no se re-decide 4ms
     × rechaza con comentario y el padre ve el estado y el comentario 4ms
     × una justificación pedida en el chat solo se PROPONE: no se escribe nada sin el clic 6ms
     × con dos hijos y sin nombre, la respuesta trae la aclaración con los dos nombres 1ms
     × un historial malformado se rechaza con 400 0ms
     × trae los hijos del LMS cruzados con los vínculos de step y un traceId nuevo por turno 2ms
     × rechaza una sesión cuyo apoderado de step no corresponde al apoderado del LMS 2ms
⎯⎯⎯⎯⎯⎯ Failed Tests 15 ⎯⎯⎯⎯⎯⎯⎯
Error: pendiente
AssertionError: expected Error: pendiente to be an instance of ErrorPortal
Error: pendiente
Error: pendiente
Error: pendiente
Error: pendiente
Error: pendiente
Error: pendiente
Error: pendiente
Error: pendiente
Error: pendiente
Error: pendiente
Error: pendiente
Error: pendiente
Error: pendiente
 Test Files  2 failed (2)
      Tests  15 failed | 5 passed (20)
```
Las 5 que ya pasaban son de identidad y provisión (módulo `auth`, implementado en el paso anterior).

## 3. Rojo del modo «proponer» del agente (D31)
```
2026-11-27 03:19:13 -0500
$ npx vitest run --project unit tests/unit/justificacion-propuesta.test.ts
     × no escribe nada: devuelve la propuesta para que el padre confirme 51ms
     × si ese día no figura una falta, lo dice sin proponer nada 10ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
 Test Files  1 failed (1)
      Tests  2 failed | 1 passed (3)
```
La tercera (modo por defecto «crear», como en C) pasa desde el inicio a propósito: protege que el cambio no altere la etapa C.

## 4. Rojo del e2e (Playwright, Chrome instalado)
```
2026-11-27 03:29:03 -0500
$ npx playwright test

Running 2 tests using 1 worker

  ✘  1 tests/e2e/recorrido.spec.ts:28:1 › el apoderado ve a sus hijos, pregunta, confirma una justificación y secretaría la aprueba (6.7s)
  -  2 tests/e2e/recorrido.spec.ts:91:1 › la puerta responde con personas solo desde esta máquina y sin correos


  1) tests/e2e/recorrido.spec.ts:28:1 › el apoderado ve a sus hijos, pregunta, confirma una justificación y secretaría la aprueba 

    Error: locator.click: Error: strict mode violation: getByRole('link', { name: 'Asistente' }) resolved to 2 elements:
        1) <a href="/chat" class="relative inline-flex min-h-11 items-center px-3 text-sm font-semibold transition-colors text-tinta-suave hover:text-step-700">Asistente</a> aka getByRole('link', { name: 'Asistente', exact: true })
        2) <a href="/chat" class="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl bg-oro-500 px-5 font-bold text-oro-tinta shadow-tarjeta hover:bg-oro-300 sm:self-auto">Hablar con el asistente</a> aka getByRole('link', { name: 'Hablar con el asistente' })

    Call log:
      - waiting for getByRole('link', { name: 'Asistente' })


      39 |
      40 |   // 2. Preguntar en el chat sin nombrar al hijo: con dos hijos, el asistente pide aclarar (D32).
    > 41 |   await page.getByRole('link', { name: 'Asistente' }).click();
         |                                                       ^
      42 |   await expect(page.getByRole('heading', { name: '¿En qué te ayudo hoy?' })).toBeVisible();
      43 |   await page.getByLabel('Escribe tu pregunta').fill('¿Cómo va la asistencia?');
      44 |   await page.getByRole('button', { name: 'Enviar', exact: true }).click();
        at <raíz>/tests/e2e/recorrido.spec.ts:41:55

    Error Context: test-results/recorrido-el-apoderado-ve--9bd1e-ión-y-secretaría-la-aprueba/error-context.md

    attachment #2: trace (application/zip) ─────────────────────────────────────────────────────────
    test-results/recorrido-el-apoderado-ve--9bd1e-ión-y-secretaría-la-aprueba/trace.zip
    Usage:

        npx playwright show-trace test-results/recorrido-el-apoderado-ve--9bd1e-ión-y-secretaría-la-aprueba/trace.zip

    ────────────────────────────────────────────────────────────────────────────────────────────────

  1 failed
    tests/e2e/recorrido.spec.ts:28:1 › el apoderado ve a sus hijos, pregunta, confirma una justificación y secretaría la aprueba 
  1 did not run
```
Luego falló en el chat por dos causas reales, ya corregidas: el chequeo de origen comparaba con `req.url` (Next lo reescribe a `localhost`) y
devolvía 403, y con Turbopack la página se recargaba en bucle porque MLflow (etapa E) escribe `infra/mlflow/mlflow.db-journal` dentro de la
raíz (medido con `fs.watch`: 12 cambios en 8 s). El e2e y `dev.sh` usan `next dev --webpack`.

## 5. Verde
Portal:
```
2026-11-27 03:31:16 -0500
$ npx vitest run --project portal
 Test Files  2 passed (2)
      Tests  20 passed (20)
```
e2e final (la prueba con DeepSeek se salta sin `STEP_E2E_REAL=1`):
```
2026-11-27 03:49:21 -0500
$ npx playwright test
  ✓  2 tests/e2e/recorrido.spec.ts:30:1 › el apoderado ve a sus hijos, pregunta, confirma una justificación y secretaría la aprueba (16.1s)
  ✓  3 tests/e2e/recorrido.spec.ts:94:1 › la puerta responde con personas solo desde esta máquina y sin correos (221ms)
  1 skipped
  2 passed (21.4s)
```
Todo `npm test` (unitarias de C, D y E; integración de C y E; portal de D):
```
2026-11-27 03:49:42 -0500
$ npm test
 Test Files  14 passed | 1 skipped (15)
      Tests  162 passed | 3 skipped (165)
```
De esas, 31 son de esta etapa: `tests/unit/puerta-y-sesion.test.ts` (8), `tests/unit/justificacion-propuesta.test.ts` (3),
`tests/portal/identidad.test.ts` (7) y `tests/portal/rutas.test.ts` (13). Más 2 e2e y 1 e2e real opcional.

## 6. Tipos y build
```
2026-11-27 03:43:10 -0500
$ npx tsc --noEmit
salida tsc: 0
$ npm run build

> step@0.1.0 build
> next build

▲ Next.js 16.4.6 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 12ms

  Creating an optimized production build ...
✓ Compiled successfully in 2.8s
  Running TypeScript ...
  Finished TypeScript in 1902ms ...
  Collecting page data using 9 workers ...
  Generating static pages using 9 workers (0/3) ...
✓ Generating static pages using 9 workers (3/3) in 48ms
  Finalizing page optimization ...
```
Después de los últimos cambios:
```
2026-11-27 03:50:13 -0500
$ npm run build
✓ Compiled successfully in 1317ms
  Finished TypeScript in 1172ms ...
```

## 7. La puerta, en vivo
Producción (`next start`, `NODE_ENV=production`) con `STEP_TEST_AUTH=1`:
```
2026-11-27 03:44:48 -0500
$ STEP_TEST_AUTH=1 next start (NODE_ENV=production), con loading.tsx solo en el grupo (inicio)
GET /api/prueba -> 404
GET /entrar/prueba -> 404
POST /api/auth/callback/prueba -> location: http://localhost:3290/entrar?error=Configuration
GET / sin sesión -> 200
```
El servidor registra `[auth][error] Error: Provider with id "prueba" not found. Available providers: [google].`: el proveedor no existe.
La primera medición dio `200` en `/entrar/prueba` aunque el contenido era la página 404: el `loading.tsx` raíz abría el streaming antes del
`notFound()`. Lo moví al grupo `(inicio)` y el estado pasó a 404 real.
Desarrollo con la puerta encendida (demo de `scripts/dev.sh`, Next enlazado a 127.0.0.1):
```
$ dev (STEP_TEST_AUTH=1) en 3000 con X-Forwarded-For ajeno
GET /api/prueba (XFF 203.0.113.9) -> 403
GET /api/prueba (local) -> 200
2026-11-27 03:44:20 -0500
$ STEP_TEST_AUTH=1 next start (NODE_ENV=production), tras mover loading.tsx al grupo (inicio)
GET /api/prueba -> 000
GET /entrar/prueba -> 000
POST /api/auth/callback/prueba ->
```

## 8. Corrida real con DeepSeek por la puerta (apoderado-01, demo de `scripts/dev.sh` con Jev encendido)
```
2026-11-27 03:41:10 -0500
$ STEP_E2E_REAL=1 STEP_E2E_BASE_URL=http://127.0.0.1:3000 npx playwright test real-deepseek
  ✓  1 tests/e2e/real-deepseek.spec.ts:10:1 › una pregunta real con DeepSeek, con cifras deterministas y rastro (10.7s)
  1 passed (11.5s)
```
Segunda corrida (tras añadir el render de Markdown), 27-nov 03:41, pregunta «¿Cómo va la asistencia de Luciano y cuál es su promedio?»,
`trace_id 17dfb2c5-3808-4394-94b3-87765ec88649`. Respuesta en pantalla:
```
✓ Consultando la asistencia
✓ Consultando las notas

Asistencia de Luciano

Total de clases registradas: 182
Presente: 169 · Tardanzas: 6 · Faltas: 6 (1 justificada)
Inasistencias: 7 → 96.2 % de asistencia (3.8 % de inasistencia)
Faltas sin justificar: 11/05, 12/06, 19/08, 11/09, 06/10 y 18/11 de 2026

Notas

Promedio general: 13.9 (escala 0 a 20, aprobatorio 11)
Por curso: Razonamiento Verbal 15.5 · Aritmética 15.0 · Geometría 14.2 · Trigonometría 14.1 · Álgebra 12.2 · Razonamiento Matemático 11.9
Tendencia: en mejora en todos los cursos; el cuarto bimestre es el más alto en cada uno.

¿Quieres que revise algún curso en detalle o que prepare una solicitud de justificación para alguna de las faltas?

Rastro 17dfb2c5 · deepseek.chat
```
Filas de `decision_log` con ese `trace_id` (consultadas como superusuario; `step_app` no puede leerlas):
```
capa|tipo|herramienta|sesion_tipo|modo|modelo_version
jev|ruteo|-|prueba|modelo|-
herramienta|herramienta|consultar_asistencia|prueba|modelo|-
herramienta|herramienta|consultar_notas|prueba|modelo|-
modelo|modelo|-|prueba|modelo|deepseek.chat/deepseek-flash
modelo|modelo|-|prueba|modelo|deepseek.chat/deepseek-flash
```
Las cifras salen de las herramientas (96,2 % del año; promedio 13,9, igual que la tarjeta del inicio). Jev decidió `modelo` (sin pista sobre
el umbral). Captura: `docs/evidencia/capturas/chat-deepseek-1440.png`. Desde ahora la prueba guarda la respuesta en `docs/evidencia/portal-deepseek.json`.

## 9. Mutaciones manuales (¿las pruebas fallan si se rompe el código?)
```
2026-11-27 03:50:17 -0500
Mutación 1: puertaHabilitada ignora NODE_ENV
0
     × con NODE_ENV=production queda cerrada aunque esté la variable 2ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
      Tests  1 failed | 7 passed (8)
Mutación 2: la ruta de justificación acepta confirmado ausente o false
     × sin confirmación explícita se rechaza y no se escribe nada 35ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
      Tests  1 failed | 12 passed (13)
Mutación 3: el chat crea la justificación (modo crear)
     × una justificación pedida en el chat solo se PROPONE: no se escribe nada sin el clic 24ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
      Tests  1 failed | 12 passed (13)
Restaurado:
idénticos
```

## 10. Capturas (Playwright `page.screenshot`, página completa)
`docs/evidencia/capturas/`: `inicio-390.png`, `inicio-1440.png`, `chat-390.png`, `chat-1440.png`, `solicitudes-390.png`, `solicitudes-1440.png`,
`secretaria-390.png`, `secretaria-1440.png` (modelo simulado) y `chat-deepseek-1440.png` (DeepSeek real).

## 11. Cierre de la inspección QA D (`docs/reviews/2026-11-27-qa-D.md`)
Hallazgos 1 a 9 y 11 a 12 (el 10, secretaría solo por la puerta, queda como decisión de Manu). Horas de Lima, salidas reales recortadas.
Cada hallazgo se cerró con prueba en rojo ejecutada contra el código anterior (o, el 4, con la mutación que la prueba mata), arreglo y verde.

### 11.1 Rojo, hallazgos 1 y 2 (puerta por `X-Forwarded-For`, sesión de prueba con la puerta cerrada)
Es el código anterior: el test de la ruta devolvió 200 donde debía ser 403, o sea, con `Host: 192.168.1.20:3000` y `X-Forwarded-For: 127.0.0.1` la puerta se abría.
```
$ npx vitest run --project unit tests/unit/puerta-y-sesion.test.ts
Fri Nov 27 04:08:59 -05 2026
     × abierta con host loopback (127.0.0.1, localhost, [::1]) y sin x-forwarded-for, o con uno loopback; lista personas sin correos 2ms
     × X-Forwarded-For NO es prueba de loopback: con un host de red la puerta sigue prohibida aunque declare 127.0.0.1 1ms
     × con host loopback, cualquier IP no loopback en x-forwarded-for o x-real-ip la prohíbe (primera, última o intermedia) 0ms
     × authorize aplica la misma regla: red con XFF falso no entra; la máquina propia sí 1ms
       × el JWT de la puerta no vale en modo Google (sin STEP_TEST_AUTH): ni el token ni la sesión entregan step 0ms
       × el JWT de la puerta no vale en producción aunque esté la variable: ni el token ni la sesión entregan step 0ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 6 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  |unit| tests/unit/puerta-y-sesion.test.ts > puerta de pruebas (D41) > abierta con host loopback (127.0.0.1, localhost, [::1]) y sin x-forwarded-for, o con uno loopback;
AssertionError: expected 'prohibida' to be 'abierta' // Object.is equality
 FAIL  |unit| tests/unit/puerta-y-sesion.test.ts > puerta de pruebas (D41) > X-Forwarded-For NO es prueba de loopback: con un host de red la puerta sigue prohibida aunque decl
AssertionError: expected 200 to be 403 // Object.is equality
 FAIL  |unit| tests/unit/puerta-y-sesion.test.ts > puerta de pruebas (D41) > con host loopback, cualquier IP no loopback en x-forwarded-for o x-real-ip la prohíbe (primera, úl
AssertionError: expected 200 to be 403 // Object.is equality
 FAIL  |unit| tests/unit/puerta-y-sesion.test.ts > puerta de pruebas (D41) > authorize aplica la misma regla: red con XFF falso no entra; la máquina propia sí
AssertionError: expected { …(3) } to be null
 FAIL  |unit| tests/unit/puerta-y-sesion.test.ts > sesión (D07, D32) > sesión de prueba con la puerta cerrada > el JWT de la puerta no vale en modo Google (sin STEP_TEST_AUTH)
 FAIL  |unit| tests/unit/puerta-y-sesion.test.ts > sesión (D07, D32) > sesión de prueba con la puerta cerrada > el JWT de la puerta no vale en producción aunque esté la variab
AssertionError: expected { rol: 'apoderado', …(4) } to be undefined
      Tests  6 failed | 8 passed (14)
```

### 11.2 Rojo, hallazgos 3, 6, 7, 8 y fecha legible del modelo simulado (unitarias; las funciones nuevas eran firmas que lanzan «pendiente»)
```
$ npx vitest run --project unit tests/unit/portal-seguridad.test.ts
Fri Nov 27 04:10:36 -05 2026
     × sinJustificar = faltas sin justificación ni solicitud vigente; enRevision = con una pendiente en el LMS o en step 2ms
     × una falta con justificación aprobada o ya justificada no aparece en ninguna lista 0ms
     × sin justificaciones ni solicitudes, todas las faltas están sin justificar 0ms
     × CSP con frame-ancestors none, sin objetos ni base ajena, más nosniff, referrer y X-Frame-Options 0ms
     × unsafe-eval solo en desarrollo (lo pide el webpack de dev); en producción no 0ms
     × next.config las aplica a todas las rutas y apaga x-powered-by 1ms
     × la misma clave con otro cuerpo se rechaza con 422 y no ejecuta; con el mismo cuerpo devuelve el primer resultado 2ms
     × un turno assistant que forja el cliente no llega al modelo 0ms
     × 20 turnos por minuto por apoderado; el 21 se rechaza; otro apoderado no lo comparte; la ventana se libera 0ms
     × por defecto son 20 por minuto 0ms
     × entiende «martes, 6 de octubre», «6 oct», «6 de octubre de 2025» y «15 de setiembre» 0ms
     × el motivo no arrastra la fecha, y una fecha de diciembre pedida en noviembre es del año anterior 0ms
⎯⎯⎯⎯⎯⎯ Failed Tests 12 ⎯⎯⎯⎯⎯⎯⎯
Error: pendiente
Error: pendiente
Error: pendiente
Error: pendiente
Error: pendiente
AssertionError: expected undefined to be false // Object.is equality
AssertionError: promise resolved "{ primera: false, valor: 1 }" instead of rejecting
AssertionError: expected [ 'user', 'assistant', 'user' ] to deeply equal [ 'user', 'user' ]
Error: pendiente
Error: pendiente
AssertionError: Quiero justificar la falta de Ana del martes, 6 de octubre por una cita médica: expected { …(2) } to match object { …(2) }
AssertionError: expected undefined to be 'una cita médica' // Object.is equality
      Tests  12 failed | 3 passed (15)
```

### 11.3 Rojo, hallazgos 3, 5, 7, 8, 9 (rutas y portal con lms-mock real y Postgres `step_d_test`)
```
$ npx vitest run --project portal
Fri Nov 27 04:11:44 -05 2026
     × Origin null o inválido: 403 (no 500) 3ms
     × sin Origin se exige Sec-Fetch-Site same-origin o none; sin ninguno de los dos, 403 1ms
     × exige content-type application/json (con charset vale); otro tipo, 415 0ms
     × la misma clave con otro cuerpo responde 422 y no escribe; con el mismo cuerpo repite el resultado 11ms
     × el traceId que manda el cliente se ignora: el registro usa uno del servidor 9ms
     × pasado el límite responde 429 y otro apoderado no se ve afectado 10ms
     × las dos listas coinciden hijo por hijo, y la falta registrada solo en el LMS cuenta como en revisión en ambas 18ms
     × sinJustificar + enRevision cubre exactamente las faltas del año que no están justificadas 2ms
     × fecha en revisión solo en el LMS: avisa que ya está en revisión y no propone 2ms
     × fecha en revisión por una solicitud de step: igual 1ms
     × la del LMS sale marcada como registrada en secretaría y la de step no se duplica 3ms
⎯⎯⎯⎯⎯⎯ Failed Tests 11 ⎯⎯⎯⎯⎯⎯⎯
 Test Files  2 failed | 1 passed (3)
      Tests  11 failed | 25 passed (36)
```

### 11.4 Hallazgo 4: la prueba ya pasaba (faltaba la prueba, no el código); la mutación que la mata
```
Fri Nov 27 04:11:51 -05 2026
Mutación H4: hijosDeSesion quita el cruce con vinculos.has
     × si el administrador borra el vínculo de un hijo en step, ese hijo desaparece del contexto aunque el LMS siga diciendo que es suyo 9ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ 'alu-01', 'alu-02' ] to deeply equal [ 'alu-01' ]
      Tests  1 failed | 8 passed (9)
```

### 11.5 Mutaciones (rompo el código y la prueba tiene que fallar; después restauro con `diff` idéntico)
```
Fri Nov 27 04:09:46 -05 2026
Mutación H1: evaluarPuerta ya no exige host loopback (XFF decide)
     × X-Forwarded-For NO es prueba de loopback: con un host de red la puerta sigue prohibida aunque declare 127.0.0.1 2ms
     × authorize aplica la misma regla: red con XFF falso no entra; la máquina propia sí 1ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
      Tests  2 failed | 12 passed (14)
Fri Nov 27 04:09:46 -05 2026
Mutación H2: jwt y session aceptan la sesión de prueba con la puerta cerrada
       × el JWT de la puerta no vale en modo Google (sin STEP_TEST_AUTH): ni el token ni la sesión entregan step 2ms
       × el JWT de la puerta no vale en producción aunque esté la variable: ni el token ni la sesión entregan step 0ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
      Tests  2 failed | 12 passed (14)
== Mutación H3a clasificarFaltas ignora las justificaciones del LMS
Fri Nov 27 04:14:46 -05 2026
     × las dos listas coinciden hijo por hijo, y la falta registrada solo en el LMS cuenta como en revisión en ambas 23ms
     × fecha en revisión solo en el LMS: avisa que ya está en revisión y no propone 3ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
      Tests  2 failed | 34 passed (36)
== Mutación H3b la herramienta vuelve a la definición vieja (sin justificaciones del LMS)
Fri Nov 27 04:14:49 -05 2026
     × las dos listas coinciden hijo por hijo, y la falta registrada solo en el LMS cuenta como en revisión en ambas 22ms
     × fecha en revisión solo en el LMS: avisa que ya está en revisión y no propone 2ms
     × rechaza con comentario y el padre ve el estado y el comentario 4ms
     × una justificación pedida en el chat solo se PROPONE: no se escribe nada sin el clic 2ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯
      Tests  4 failed | 32 passed (36)
== Mutación H3c el agente propone una fecha ya en revisión
Fri Nov 27 04:14:52 -05 2026
     × fecha en revisión solo en el LMS: avisa que ya está en revisión y no propone 4ms
     × fecha en revisión por una solicitud de step: igual 2ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
      Tests  2 failed | 34 passed (36)
== Mutación H5 sin Origin pasa cualquier petición
Fri Nov 27 04:14:54 -05 2026
     × sin Origin se exige Sec-Fetch-Site same-origin o none; sin ninguno de los dos, 403 3ms
     × rechaza con comentario y el padre ve el estado y el comentario 3ms
     × una justificación pedida en el chat solo se PROPONE: no se escribe nada sin el clic 2ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯
      Tests  3 failed | 33 passed (36)
== Mutación H5b no se exige content-type JSON
Fri Nov 27 04:14:57 -05 2026
     × exige content-type application/json (con charset vale); otro tipo, 415 3ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
      Tests  1 failed | 35 passed (36)
== Mutación H7 la idempotencia ignora la huella del cuerpo
Fri Nov 27 04:15:00 -05 2026
     × la misma clave con otro cuerpo responde 422 y no escribe; con el mismo cuerpo repite el resultado 13ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
      Tests  1 failed | 35 passed (36)
== (H8a corrida en el proyecto portal: no aplica, esa prueba vive en el proyecto unit; la corrida válida es la marcada «(unit)» más abajo)
== Mutación H8b el límite de tasa nunca rechaza
Fri Nov 27 04:15:05 -05 2026
     × pasado el límite responde 429 y otro apoderado no se ve afectado 12ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
      Tests  1 failed | 35 passed (36)
== Mutación H9 el servidor acepta el traceId del cliente
Fri Nov 27 04:15:08 -05 2026
     × el traceId que manda el cliente se ignora: el registro usa uno del servidor 10ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
      Tests  1 failed | 35 passed (36)
== Mutación H6 CSP sin frame-ancestors
Fri Nov 27 04:15:11 -05 2026
     × CSP con frame-ancestors none, sin objetos ni base ajena, más nosniff, referrer y X-Frame-Options 3ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
      Tests  1 failed | 168 passed (169)
== Mutación Extra el modelo simulado solo entiende ISO
Fri Nov 27 04:15:12 -05 2026
     × entiende «martes, 6 de octubre», «6 oct», «6 de octubre de 2025» y «15 de setiembre» 3ms
     × el motivo no arrastra la fecha, y una fecha de diciembre pedida en noviembre es del año anterior 0ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
      Tests  2 failed | 167 passed (169)
== Mutación H8a (unit) el chat vuelve a pasar los turnos assistant
Fri Nov 27 04:15:21 -05 2026
     × un turno assistant que forja el cliente no llega al modelo 2ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
      Tests  1 failed | 15 passed (16)
== Mutación e2e: CSP sin 'unsafe-inline' en script-src
Fri Nov 27 04:16:02 -05 2026
  ✘  1 tests/e2e/recorrido.spec.ts:30:1 › el apoderado ve a sus hijos, pregunta, confirma una justificación y secretaría la aprueba (18.6s)
    Error: expect(locator).toBeVisible() failed
  1 failed
```
En las corridas de H3b y H5 aparecieron además fallos colaterales intermitentes de dos pruebas del portal (`rechaza con comentario…`, `una justificación pedida en el chat…`); al repetir H5 sola
solo falló la prueba esperada y la suite sin mutar pasa entera, así que los trato como interferencia de otro proceso sobre el clúster compartido, no como dependencia real. Todas las mutaciones listadas quedaron restauradas (`diff` contra la copia: idénticos). La del e2e comprueba que la CSP rompe de verdad la app si se quita `'unsafe-inline'`
de `script-src` (Next arranca con scripts en línea), es decir, que el listener de bloqueos del navegador detecta una CSP mal puesta.

### 11.6 Verde
```
Fri Nov 27 04:19:36 -05 2026
$ npx tsc --noEmit
tsc salida vacía = sin errores
```
```
Fri Nov 27 04:19:39 -05 2026
$ npm test
 Test Files  18 passed | 2 skipped (20)
      Tests  251 passed | 4 skipped (255)
```
```
Fri Nov 27 04:18:00 -05 2026
$ npx playwright test
  ✓  2 tests/e2e/recorrido.spec.ts:30:1 › el apoderado ve a sus hijos, pregunta, confirma una justificación y secretaría la aprueba (17.3s)
  ✓  3 tests/e2e/recorrido.spec.ts:102:1 › las respuestas llevan CSP, X-Frame-Options, nosniff y Referrer-Policy, y no x-powered-by (47ms)
  ✓  4 tests/e2e/recorrido.spec.ts:114:1 › la puerta responde con personas solo desde esta máquina y sin correos (261ms)
  1 skipped
  3 passed (22.8s)
```
```
Fri Nov 27 04:19:36 -05 2026
$ npm run build
✓ Compiled successfully in 410ms
  Finished TypeScript in 893ms ...
  Generating static pages using 9 workers (0/3) ...
✓ Generating static pages using 9 workers (3/3) in 44ms
```
El e2e incluye: CSP sin bloqueos en el navegador durante todo el recorrido, cabeceras de seguridad (CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, sin `x-powered-by`),
el texto «N sin justificar · M en revisión» de la tarjeta, y la justificación enviada con la fecha tal como la muestra la interfaz («martes, 6 de octubre»), sin el parche que la traducía a ISO.

### 11.7 Verificación en producción (`next start -H 127.0.0.1`, puerto libre, con `STEP_TEST_AUTH=1` a propósito)
```
2026-11-27 04:16:55 -0500
CSP: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'
x-powered-by: (ausente)
/entrar/prueba en producción: 404
/api/prueba en producción: 404
  ✓  producción: /entrar y /acceso-denegado sin bloqueos de CSP y con cabeceras (812ms)
```
(Spec temporal de una sola corrida contra el build de producción; borrada después, igual que el servidor y la compilación aparte.) Esto también respalda la desviación de D41 anotada
en la spec 008: el código de la puerta está en el bundle y lo cierra `NODE_ENV`.

### 11.8 Qué no cubre
- La puerta sigue dependiendo del bind a loopback: desde un host de red con `Host: localhost` y `X-Forwarded-For: 127.0.0.1` falsos, Next no distingue al cliente. Se cerró lo evidente
  y se documentó; la barrera real es `-H 127.0.0.1` (`dev`, `start`, `scripts/dev.sh`, e2e).
- La CSP lleva `'unsafe-inline'` en `script-src` y `style-src` (Next no usa nonces sin proxy); `'unsafe-eval'` solo en desarrollo.
- El límite de tasa y la idempotencia viven en memoria del proceso (un servidor).

## 12. Ajustes de cierre del juez de diseño 2 (2026-11-27 07:01 Lima)
Spec: `specs/008-autenticacion-y-portal/spec.md` R13 a R15. Rojo y verde de las pruebas compartidas con el agente: `docs/evidencia/agente.md`, «Ajustes de cierre».
- Fechas: `fechaLarga`, `fechaCorta`, `fechaHora` y `numero` viven en `src/modules/formato` (los usa también el servidor); `src/components/formato.ts` los reexporta. El modelo simulado escribe «del martes 6 de octubre». La tarjeta de confirmación ya usaba `fechaLarga`.
- Faltas: «N faltas del año sin justificar · M en revisión» (singular «1 falta»). Rojo: `textoFaltas(5, 1)` devolvía «5 sin justificar · 1 en revisión».
- Botón «Enviar» deshabilitado: `disabled:bg-linea disabled:text-tinta-suave` (#5b6170 sobre #e8e1d5 = 4,77:1, AA). Textos informativos del chat de 12 a 13 px (ayuda inicial, aviso de cifras, pie). Sin prueba automática de estilos: verificado en la captura.
- No hecho: cabecera fija en los loading.
```
STEP_E2E_PUERTO=<libre> npx playwright test tests/e2e/recorrido.spec.ts tests/e2e/real-deepseek.spec.ts
  3 passed (recorrido completo, cabeceras, puerta) · 1 skipped (real-deepseek, sin STEP_E2E_REAL)
```
El e2e levanta su propio `next dev` en otro puerto con `distDir` `.next-e2e` y la base `step_d_test`; no toca el 3000. `tests/e2e/k` no se corrió.
Con DeepSeek real contra el 3000 quedó una captura local `chat-fecha-legible-390.png`, no versionada porque muestra los nombres de la demo.

## 13. Correcciones tras K (2026-11-27 07:22 a 07:33 Lima)
Spec: `specs/007-conector-y-agente/spec.md` R19 a R23. El detalle de los seis puntos, el humo con DeepSeek real y los límites están en `docs/evidencia/agente.md`, «Correcciones tras K».

### Decisión de secretaría en decision_log (R19, D28)
Antes: `decidirJustificacion` no registraba nada y abría el contexto de base de datos con `sesionTipo: 'prueba'` fijo.
Revisé `db/migrations/003` y `005`: `tipo` admite `ruteo | herramienta | modelo | escritura`, `sesion_tipo` `google | prueba` y el trigger de 005 exige que
coincida con `app.sesion_tipo`; la tabla es solo de añadir. Uso `tipo = escritura` (ya admitido): **sin migración nueva**.
- `confirmarJustificacion` (vía `repositorioSolicitudesPg`) guarda `traceId` en la carga de la solicitud.
- `decidirJustificacion(id, d, deps, sesion)` usa el `sesionTipo` de la sesión de secretaría y, tras el commit, registra `decision_secretaria` con el
  `trace_id` de la solicitud (uno nuevo si es anterior a este cambio), el apoderado dueño, `herramienta = decision_de_secretaria` y
  `{ solicitudId, alumnoId, decision, lmsJustificacionId, conComentario }`. El comentario no va al registro (D36). `registroDecisionesPg` abre el contexto
  con rol `secretaria` para este evento.
```
07:22  npx vitest run --project portal tests/portal/decision-secretaria.test.ts
     × aprobar deja una fila de escritura con actor secretaría y el trace_id de la confirmación del padre
     × el sesion_tipo es el de la sesión de secretaría, no un valor fijo (rechazo con sesión google)
AssertionError: expected [] to have a length of 1 but got +0
AssertionError: expected [] to deeply equal [ { sesion_tipo: 'google', …(1) } ]
      Tests  2 failed (2)
verde (mismo comando, entre 07:22 y 07:25; no anoté el minuto)  -> Tests 2 passed (2)
```
Las pruebas usan Postgres real (`step_d_test`, rol `step_app`) y su propio lms-mock; leen `decision_log` como dueño.

### Interfaz
- Tablas: `src/components/markdown.ts` + `texto-respuesta.tsx` (R21). La lista de mensajes de `chat.tsx` pasa a `grid-cols-[minmax(0,1fr)]`: sin eso una
  tabla ancha sacaba la burbuja de la pantalla en 390 px (hallado en el humo real; las capturas muestran los nombres de la demo y no se versionan).
- Tarjetas: `numero()` con coma decimal («15,8», antes «15.8»: CLDR da punto para es-PE).
```
STEP_E2E_PUERTO=<libre> npx playwright test tests/e2e/recorrido.spec.ts   (07:33)   -> 3 passed
```
Incidente propio durante el humo: un comentario JSX dentro del ternario de `chat.tsx` dejó `/entrar/prueba` sin compilar en el portal vivo durante
unos dos minutos (07:30 a 07:31); lo cambié por un comentario de JS y `next dev` recargó solo (200, `tsc` limpio). No reinicié nada.

## 14. Libreta de un vistazo (spec 015, 2026-11-27 08:59 a 09:40 Lima)
Spec: `specs/015-libreta/`. Datos nuevos del LMS: `docs/evidencia/lms-mock.md`, «Libreta de un vistazo». Pedido de Manu (08:45) con la síntesis de los tres jueces padres.

### Qué cambió
- `modules/lms`: `evaluaciones` (`/assessments`), `conducta` (`/conduct`), `comentariosDocentes` (`/teacher-comments`), validados con `contracts/lms.ts`.
- `modules/portal/libreta.ts`: `armarLibreta` (pura) y `libretaDeHijos` (trae LMS + solicitudes de step). Promedio y tendencia salen de `resumirNotas` y las faltas
  de `clasificarFaltas`, las mismas funciones del agente. Si el LMS no tiene `/assessments` (anterior a la spec), usa las notas rendidas; si conducta o
  comentarios fallan, la libreta sale sin ellos.
- Inicio (`app/(inicio)/page.tsx`, `components/libreta.tsx`, `leyenda-libreta.tsx`, `ficha-estilo.ts`): «Atender ahora» arriba con una frase por hijo y un solo
  enlace (la falta más reciente al asistente); selector de hijo en el celular (`?hijo=`, enlaces, sin JavaScript) y los dos lado a lado desde 1024 px; leyenda con
  palabras; fila por curso con promedio del año, tendencia en palabras y 5 fichas; al tocar el curso se despliegan el comentario del docente (nombre, fecha,
  «ver más»), el promedio por bimestre y el de la sección. Fuera: «Las cifras vienen directamente del sistema académico», «Ciclo anual 2026», «Buen nivel»,
  «Aprobatorio», la línea larga de asistencia y los tres botones de justificar por hijo. `tarjeta-hijo.tsx` se retiró (sin uso).
- Ficha → `<dialog>` nativo con título, tipo, fecha y nota. Falta sin justificar → «Justificar esta falta» → motivo → «Enviar solicitud a secretaría»
  (`POST /api/solicitudes/justificacion`, `confirmado: true` y clave de idempotencia por diálogo); luego `router.refresh()` y la ficha pasa a «en revisión».

### Regla final de fichas
| Caso | Ficha |
|---|---|
| Nota 0-10 / 11-13 / 14-16 / 17-20 | el número; fondo rojo claro / ámbar claro / verde claro / verde intenso con número blanco |
| No rindió, falta justificada | «–» gris |
| No rindió, justificación en revisión | «–» gris con borde punteado, y la fila dice «Justificación en revisión: 18 nov» |
| No rindió, práctica sin justificar (o rechazada) | «–» gris con borde ámbar |
| No rindió, examen sin justificar (o rechazado) | «X» roja sólida, letra blanca |
| Sin nota y sin falta registrada | «–» gris («sin nota registrada») |
Cursos: primero los urgentes (promedio < 11 o una «X», con etiqueta «Atender» y barra roja), luego 11-13, práctica sin justificar o a la baja (barra ámbar), luego el resto.

### Rojo (08:59, antes de `armarLibreta` y del conector)
```
$ npx vitest run --project unit tests/unit/libreta.test.ts
 FAIL  |unit| tests/unit/libreta.test.ts [ tests/unit/libreta.test.ts ]
TypeError: armarLibreta is not a function
      Tests  no tests
```
(El archivo entero falla al importar: ni el conector ni la libreta existían.)

### Verde
```
09:00  npx vitest run --project unit tests/unit/libreta.test.ts        -> Tests  14 passed (14)
09:22  npx vitest run tests/unit/libreta.test.ts tests/portal/faltas-unica.test.ts
 ✓ |unit| … R7-R8 libreta: fichas, orden y resumen > regla de fichas: nota por rangos con 11 como frontera; gris, en revisión, borde de alerta y X
 ✓ |unit| … faltas con la misma definición que el agente y frase de «Atender ahora»
 ✓ |portal| … la libreta del inicio usa la misma definición de faltas que la herramienta, y sus fichas también
 Test Files  2 passed (2)
      Tests  21 passed (21)
09:22  npx vitest run (raíz)
 Test Files  23 passed | 2 skipped (25)
      Tests  326 passed | 4 skipped (330)
       npx tsc --noEmit                                                  -> sin salida
09:21  STEP_E2E_BASE=step_d_libreta015 STEP_E2E_PUERTO=3218 npx playwright test tests/e2e/recorrido.spec.ts tests/e2e/real-deepseek.spec.ts
  ✓  2 tests/e2e/recorrido.spec.ts:30:1 › el apoderado ve a sus hijos, pregunta, confirma una justificación y secretaría la aprueba (21.7s)
  ✓  3 … CSP, X-Frame-Options, nosniff y Referrer-Policy   ✓  4 … la puerta responde con personas solo desde esta máquina
  1 skipped · 3 passed (29.2s)
```
La suite raíz pasó de 292 a 326: 15 son de esta spec (14 unitarias de `libreta.test.ts` y 1 de integración en `faltas-unica.test.ts`, escrita después de
implementar: no tuvo rojo propio); el resto llegó de otros encargos que trabajan en paralelo sobre el mismo borrador. El e2e comprueba «Atender ahora», la
leyenda, «Asistencia en el año», la conducta, el diálogo de una ficha con nota (tipo y «de 20») y la ficha «en revisión» del 18-nov; el paso de justificar
cambió de «Justificar el …» (tres botones por hijo) a «Justificar la falta del …» (un enlace por hijo).
`tests/e2e/servidor.ts` acepta `STEP_E2E_BASE` (debe empezar con `step_d_`): la primera corrida falló a mitad porque otro proceso borró `step_d_test`
(`3D000 database does not exist`) mientras corría; con base propia pasó.

### Verificación manual del camino de la «X» (instancia propia en 3217, base `step_d_libreta015`, no el demo)
Con la semilla pública ninguna persona de la puerta tiene una «X» entre sus 5 últimas fichas (la falta de examen del 18-nov de apoderado-01 nace pendiente
en la semilla de D31). En mi copia del LMS marqué esa justificación como rechazada (`sqlite3`, solo en el temporal) y recorrí el flujo en Chrome a 390 px:
```
atender: Luciano: 6 faltas por justificar | Justificar la falta del 18 nov | Manuel: 2 cursos por mejorar · 1 falta por justificar | …
fichas X: 5                       (las 5 de ese día, una por curso)
sin motivo: Escribe el motivo (por ejemplo, «cita médica»).
estado: Enviada. Queda en revisión hasta que secretaría la revise. Ver mis solicitudes      (doble clic a propósito)
X tras enviar: 0   en revisión: 5
solicitudes con el motivo: 1      (una sola pese al doble clic)
```
El mensaje de error quedaba visible al empezar a escribir; ahora se limpia al teclear. Instancia apagada, `.next-015` y la base borradas.

### Re-siembra del demo (09:23, una sola vez) y capturas
Procedimiento del encargo. En zsh `$(pgrep …)` no se separa por palabras (pgrep devolvió dos PID: dev.sh y su subshell), así que la primera orden falló y
la repetí con `bash -c` y el primer PID; luego `STEP_TEST_AUTH=1 nohup scripts/dev.sh --resembrar > .dev/portal.log 2>&1 &`. `/api/salud` 200.
Capturas con apoderado-01 contra el portal vivo (`inicio-1440.png` e `inicio-390.png`, sin desborde: `scrollWidth` 390). No se versionan: el demo usa la persona
local y muestran sus nombres; las del recorrido e2e con la semilla pública están en `docs/evidencia/capturas/`.
Primera captura a 390 tenía desborde (402 px): la columna implícita del grid tomaba el ancho mínimo del nombre largo «Razonamiento Matemático»; ahora las
columnas son `minmax(0,1fr)` y el nombre del curso se parte en dos líneas en vez de truncarse.

### Desviaciones y límites
- **Peso de la evaluación (jueces, punto 6):** el LMS no tiene pesos; el promedio es simple. El detalle dice el tipo («Examen, evaluación principal del
  bimestre» / «Práctica, evaluación corta») y «Todas las evaluaciones cuentan igual en el promedio del curso».
- **Asistencia del curso al desplegar (jueces, punto 8):** la asistencia es por día, no por curso; al desplegar se ven comentario, bimestres y sección.
  La conducta y la asistencia van una vez por hijo, arriba de los cursos.
- **D32:** el selector `?hijo=` solo elige qué tarjeta se ve en el celular; ningún identificador viaja desde el navegador (los datos ya los resolvió el servidor).
  La justificación desde la ficha manda el nombre del hijo y el servidor lo resuelve contra la sesión, igual que la tarjeta del chat (D31, sin ruta nueva).
- **Sin «X» en el demo de Manu:** con los datos de hoy, el hijo menor de apoderado-01 muestra cinco «–» en revisión (18-nov) y la hija mayor una (15-oct); la «X» aparece si secretaría
  rechaza una justificación de un día de examen. Las del 18-nov y 15-oct nacieron en el LMS (no en step), así que el panel de secretaría no las lista.
- Opcional no hecho: herramienta del agente para conducta y comentarios del docente.
- Lector de pantalla: no probé con VoiceOver ni TalkBack; las etiquetas se verificaron por el árbol de accesibilidad (Playwright `getByRole` con el nombre completo).

## 15. Correcciones de la libreta y verificación de derivación (27-nov, 09:34 a 10:17 Lima)
Datos: `docs/evidencia/lms-mock.md`, «Correcciones de la libreta». Pruebas nuevas: `tests/unit/libreta.test.ts` (R9 y R10, 5) y
`tests/unit/derivacion-verificada.test.ts` (17).

### Qué cambió
- Libreta (`modules/portal/libreta.ts`): cada ficha trae `reciente` y la última dice «Es la más reciente.» en su etiqueta; `conducta.comentariosCursos`
  (comentarios de los docentes del mismo bimestre). `LibretaDeHijo.grado`.
- `components/libreta-textos.ts` (solo presentación, sin dependencias de servidor): `etiquetaCurso` («Álgebra, curso para atender. Promedio del año: 13,6.
  Tendencia: sube. Ver detalle»; antes el lector leía «promedio del año13,6», «↑ , tendencia:sube») y `cabeceraHijo` («3.º de secundaria · Sección A»).
- `components/libreta.tsx`: aviso «más antigua → más reciente» sobre cada fila, fecha corta bajo cada ficha y la última con anillo y «última»;
  «ver más» solo si el texto se recorta de verdad (mido `scrollHeight` contra `clientHeight` del bloque con `line-clamp`); el del tutor abre el comentario
  completo y los comentarios por curso del último bimestre, y si el texto cabe pero hay comentarios de cursos dice «ver comentarios de los cursos».
- `components/leyenda-libreta.tsx`: compacta (fichas de 20 px, letra 13 px, una o dos líneas); en el celular se pliega en «Cómo leer las fichas» (`<details>`).
- Agente (`modules/agent/derivacion.ts`, `bucle.ts`): `verificarDerivacion`. Si el texto final afirma una derivación («derivé», «fue derivada», «derivo tu
  consulta a…», «envié … a secretaría», «te contactarán») y en el turno no hubo `escalar_a_persona` exitosa con `escalado: true`, quito esas frases y
  agrego «No pude derivar esta consulta desde aquí: para resolverla, comunícate directamente con secretaría de la academia.». Queda en decision_log como
  `derivacion_no_respaldada` (tipo `modelo`, sin texto: solo `accion` y número de frases). Ofertas y preguntas («si quieres, derivo…», «¿quieres que
  derive…?») no cuentan; tampoco «envié la solicitud» cuando `solicitar_justificacion` creó la solicitud. **Elegí corregir el texto y no forzar la derivación**:
  forzarla sería una acción con efecto decidida por el servidor adivinando área y motivo a partir del texto del modelo, y además ocultaría el fallo en la
  evaluación. Lo peor que pasa al corregir es que el padre vaya él mismo a secretaría. Prompt sin cambios (la .7 ya lo exige en la regla 5a).

### Rojo (09:34:15 -05)
```
$ npx vitest run tests/unit/libreta.test.ts tests/unit/derivacion-verificada.test.ts
     × sin escalar_a_persona exitosa, corrige: … (8)        TypeError: verificarDerivacion is not a function
     × p08: «derivé a secretaría» sin la herramienta → texto honesto y evento derivacion_no_respaldada
     × cada ficha trae su texto completo para lector de pantalla / solo la última ficha … / la etiqueta del curso … / comentarios por curso … / cabecera … / grado
 Test Files  2 failed (2)
      Tests  20 failed | 14 passed (34)
```
Segundo rojo (09:38:25), con el texto real de p08 de la corrida de las 09:38 («Derivo tu consulta a secretaría…», presente sin condición), que el primer
verde no detectaba: `Tests 3 failed | 14 passed (17)`. Verde a las 09:38:39 (`17 passed`).

### Verde
```
09:35:33  npx vitest run tests/unit/libreta.test.ts tests/unit/derivacion-verificada.test.ts  → Tests 34 passed (34)
09:39:28  npx vitest run → Test Files 25 passed | 2 skipped (27) · Tests 351 passed | 4 skipped (355)
10:15:14  npx vitest run → Test Files 29 passed | 3 skipped (32) · Tests 405 passed | 5 skipped (410)   (la suite creció con otros encargos en paralelo)
          npx tsc --noEmit → sin salida · npx tsc --noEmit -p evals/tsconfig.json → sin salida
```
Comprobación sin costo sobre las 5 corridas guardadas (200 respuestas reales): la verificación corrige exactamente los p08 que fallaron (.5 `14-12-14`,
.7 `14-14-39` y la de hoy `14-37-36`) y ninguna otra respuesta.

### Incidente: portal en 500 (09:36 a 10:14)
`libreta.tsx` (cliente) importaba valores del índice de `@/modules/portal`, que arrastra `pg` al navegador («Can't resolve 'fs'»): todas las rutas
respondían 500. Arreglo: las dos funciones pasaron a `components/libreta-textos.ts` y el componente solo hace `import type` de portal.
10:14:43: `/entrar 200`, `/api/salud 200`, `/entrar/prueba 200`.

### Re-siembra y capturas
09:39:51 procedimiento del encargo; la primera siembra falló por la columna `grade` sin default (ver lms-mock.md) y el portal no arrancó; con
`@default("")` la segunda arrancó (`/api/salud 200` a las 09:43:15). Capturas 10:16 con Chrome del sistema en modo headless (el MCP de Playwright no
respondía) por la puerta de pruebas como apoderado-01, esperando la hidratación: `inicio-1440.png` e `inicio-390.png` (no versionadas, por la persona local).
Medido en la página: `scrollWidth` 1440 y 390 (sin desborde); 2 fichas «X» (una por hijo, Aritmética 19-nov); cabeceras «3.º de secundaria · Sección A» y
«5.º de primaria · Sección B»; 12 fichas marcadas como la más reciente; botones del tutor «ver más» / «ver comentarios de los cursos».

### No verificado
- e2e (`tests/e2e/recorrido.spec.ts`): ajusté dos localizadores (leyenda duplicada, etiqueta «Es la más reciente.») pero no lo corrí: 1,3 GB libres en disco.
- Lector de pantalla real (VoiceOver/TalkBack): solo árbol de accesibilidad y etiquetas.
