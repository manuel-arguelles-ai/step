# Evidencia · etapa H · automatización propia y correo (spec 012)

Fecha: 2026-11-27, hora de Lima (ver cada bloque). Datos 100 % simulados.

## Rojo (corrección de la ronda de cierre)
**El «Rojo» original de esta sección era una copia del rojo del MCP** (salida de `services/mcp`, módulo `../src/servidor`) y no probaba nada de H: se pegó
por error. El rojo real de la primera implementación de H no quedó registrado correctamente y no se puede reconstruir. Lo que sí consta de entonces es solo
lo que dice la nota del verde (una prueba falló en la primera pasada por el texto alterno en mayúsculas). Como el código ya existe, lo que sigue son **mutaciones
reales** sobre H y, para los cambios nuevos, rojo ejecutado de verdad.

### Mutaciones sobre el código existente (20 pruebas originales) · 27-nov 04:16 Lima
Cada mutación se aplicó con `sed`, se corrió `npx vitest run --project unit tests/unit/automatizacion` y se restauró el archivo.
| Mutación | Resultado |
|---|---|
| H1 `real` = modo distinto de `simulado` (correo.ts) | DETECTADA (2 pruebas) |
| H2 sin `reply_to` en el cuerpo (correo.ts) | DETECTADA (1) |
| H3 el registro nunca marca (registro.ts) | DETECTADA (3) |
| H4 ventana semanal de 8 días en vez de 7 (semanal.ts) | **SOBREVIVIÓ** (ninguna prueba tocaba el borde) |
| H5 `esc` no escapa `<` (plantillas.ts) | DETECTADA (1) |
| H6 el aviso no marca el ticket (avisos.ts) | DETECTADA (3) |
| H7 un fallo de apoderado cuenta como enviado (semanal.ts) | DETECTADA (1) |
| H8 envío real sin chequeo de clave (correo.ts) | DETECTADA (1) |

### Rojo de las pruebas nuevas (escritas antes del arreglo)
```
Fri Nov 27 04:17:53 -05 2026
     × resumen semanal: leyenda, texto alterno, accesibilidad y marca 9ms
     × el pie no trae la errata «Datos simulados. esta» y la leyenda empieza con mayúscula 1ms
     × saludo «Hola, familia de …» con los nombres de los hijos 1ms
     × primero lo de la semana (faltas y evaluaciones nuevas) y después el promedio rotulado como acumulado del año 0ms
     × oculta las filas en 0 1ms
     × «Para reforzar»: un solo mensaje cálido, sin listar notas bajas ni la nota aprobatoria 0ms
     × botón «Ver el detalle en el portal» en tabla, alto >= 44 px, con la URL del portal (escapada) 1ms
     × franja «Datos simulados · demostración» visible arriba del título 0ms
     × ancho fijo de 600 px en tabla contenedora (Outlook lee el atributo, no max-width) 0ms
     × si el correo falla, queda registrado, no se marca y el reintento repite solo el correo (no duplica ticket ni WhatsApp) 1ms
     × H4 si falla el ticket de una solicitud, WhatsApp y correo salen igual y la fallida se reintenta sola 0ms
     × H1 el registro de correo de un ámbito no bloquea al otro (simulado, real, real redirigido) 1ms
     × ambitoDeEnvio distingue simulado, real y real redirigido 0ms
     × el resumen semanal de un ámbito no bloquea al otro, y la clave de Resend cambia 0ms
     × H4 el error de un apoderado queda registrado (sin su correo) y no corta a los demás 1ms
     × una segunda corrida simultánea se rechaza; al liberar, se puede de nuevo 0ms
     × un bloqueo de un proceso que ya no existe se toma sin intervención 0ms
     × sin la bandera falla; con ella pasa; en simulado no hace falta 1ms
     × valida modo y --max-envios 0ms
     × el script real se niega antes de tocar la base o la red 509ms
⎯⎯⎯⎯⎯⎯ Failed Tests 20 ⎯⎯⎯⎯⎯⎯⎯
 Test Files  1 failed (1)
      Tests  20 failed | 19 passed (39)
```
(20 de 39 en rojo. La prueba del borde de la ventana de 7 días pasó en verde porque el código ya era correcto; sirve para matar la mutación que sobrevivió, ver abajo.)

## Verde
```
Fri Nov 27 04:10:01 -05 2026

 RUN  v5.1.2 <raíz>


 Test Files  1 passed (1)
      Tests  20 passed (20)
   Start at  04:10:01
   Duration  236ms (import 61%, transform 21%, tests 18%, worker 1%)

```
20 pruebas: correo (6), plantillas (4), adaptadores simulados (2), aviso a secretaría (5), resumen semanal (3). `npx tsc --noEmit` sin errores en los archivos nuevos.

## Corrida simulada de punta a punta (LMS real propio + Postgres propio, rol `step_app` con contexto secretaría)
Arnés temporal fuera del repositorio: levanta el lms-mock sembrado, migra una base propia (borrada al terminar), provisiona los apoderados de la puerta de
pruebas, crea una justificación pendiente y ejecuta `scripts/automatizacion.ts todo` dos veces con `STEP_HOY=2026-05-15`.
```
1.ª corrida: {"modoCorreo":"simulado","avisos":{"nuevas":1,"tickets":1,"whatsapp":true,"correo":true},"semanal":{"enviados":3,"omitidos":0,"errores":0,"porTope":0}}
2.ª corrida: {"modoCorreo":"simulado","avisos":{"nuevas":0,"tickets":0,"whatsapp":false,"correo":false},"semanal":{"enviados":0,"omitidos":3,"errores":0,"porTope":0}}
```
Idempotencia comprobada con base y LMS reales. Salida: 4 `.html` + `.txt` + `.json` en `.automatizacion/salida/`; `freshdesk.jsonl` y `whatsapp.jsonl` con
`"marca":"SIMULADO"` y texto que empieza por `[SIMULADO]`.

## Envío real de prueba (uno solo)
Fecha y hora: 2026-11-27 04:11 (Lima). Comando: `scripts/automatizacion.ts semanal --max-envios 1` con `STEP_CORREO_MODO=real`, la clave leída de
`~/.ssh/RESEND_STEP_KEY` en memoria, y `STEP_CORREO_DESTINO`, `STEP_REPLY_TO` y `STEP_SECRETARIA_EMAIL` apuntando a la cuenta principal de Manu (solo en el
entorno de la ejecución; ningún archivo la contiene). `STEP_CORREO_DESTINO` redirigió el resumen de un apoderado de prueba a esa cuenta con el asunto marcado `[Prueba]`.
```
{"modoCorreo":"real","semanal":{"enviados":1,"omitidos":0,"errores":0,"porTope":2,"ids":["01a21c46-3354-7bce-92fb-11c69e2ee636"]}}
```
- Resend: HTTP 200 con id `01a21c46-3354-7bce-92fb-11c69e2ee636`. Estado: **aceptado por Resend**.
- **No verificado:** la entrega en la bandeja ni cómo se ve en Gmail; la clave está restringida a envío (`GET /emails/{id}` responde `restricted_api_key`), así que no pude
  consultar el último evento. Manu debe abrirlo para confirmar entrega, que el Reply-To responda a su cuenta y la lectura en móvil.
- Se enviaron 0 correos más: el tope dejó 2 apoderados sin enviar (`porTope: 2`).

## Ronda de cierre de la inspección QA (27-nov): arreglo y verde
Hallazgo -> cambio -> prueba que lo cierra (todas en `tests/unit/automatizacion.test.ts`):
- H1 clave de idempotencia por ámbito (`simulado` / `real` / `real-redirigido`, `ambitoDeEnvio`; ticket y WhatsApp siguen siendo una vez por solicitud porque son siempre simulados) -> «H1 el registro de correo de un ámbito no bloquea al otro», «el resumen semanal de un ámbito no bloquea al otro, y la clave de Resend cambia», «ambitoDeEnvio distingue…».
- H3 `--confirmar-envio-real` (`cli.ts`, usado por el script) -> «sin la bandera falla…», «el script real se niega antes de tocar la base o la red» (ejecuta el script de verdad).
- H4 try/catch por canal y por apoderado, con registro del error (`errores` en avisos, `fallos` en semanal, código de salida 2, y el resumen semanal corre aunque los avisos revienten) -> «si el correo falla, queda registrado…», «H4 si falla el ticket…», «H4 el error de un apoderado queda registrado (sin su correo)…».
- H5 bloqueo de archivo `automatizacion.lock` con pid (`bloqueo.ts`; toma el bloqueo de un proceso muerto) -> «una segunda corrida simultánea se rechaza…», «un bloqueo de un proceso que ya no existe…».
- H6 plantilla (errata, saludo, orden semana/acumulado, filas en 0, un solo «Para reforzar», botón ≥ 44 px, franja, 600 px + media query para móvil) -> bloque «plantilla del resumen: diseño», 8 pruebas.
- Borde de la ventana de 7 días -> «el borde: 9 de mayo entra; 8 de mayo no».

### Mutaciones sobre el código nuevo · 27-nov 04:19 Lima (todas DETECTADAS)
H4w ventana de 8 días (la que sobrevivía antes: ahora muere) · ámbito sin prefijo en semanal · ámbito sin prefijo en avisos · bloqueo sin `wx` · bloqueo que no
reconoce al dueño vivo · CLI sin exigir la bandera (2 pruebas) · quitar el catch de ticket · quitar el registro de `fallos` · filas en 0 visibles · botón de 40 px ·
sin franja · tabla de 100 % en vez de 600 · errata restaurada. Cada una hizo fallar exactamente la prueba que la cubre (13/13).

### Verde
```
Fri Nov 27 04:20:32 -05 2026
 Test Files  1 passed (1)
      Tests  39 passed (39)
   Start at  04:20:32
   Duration  655ms (tests 78%, import 16%, transform 6%)
```
`npx tsc --noEmit` sin errores en `src/modules/automatizacion`, `scripts/automatizacion.ts` ni la prueba.

### Capturas
Correos regenerados con el enviador simulado y capturados con Playwright (`channel: 'chrome'`) servidos por un `python3 -m http.server` temporal (nunca `file://`) a 390 y 640 px:
resumen de 2 hijos, resumen de 1 hijo con refuerzo y aviso a secretaría (PNG y HTML, locales; la del resumen de 2 hijos a 390 px está en
`docs/reviews/capturas/qa-G-H-correo-resumen-390.png`). Primera pasada: a 390 px la tabla de 600 px
desbordaba (`scrollWidth` 624); se añadió la media query `.ct` y la segunda pasada mide `scrollWidth` 390 en las seis capturas (prueba nueva: la media query existe).
**No se envió ningún correo real** en esta ronda (todo en modo simulado). Sin verificar: render en Outlook/Gmail reales.

## Desviaciones y límites
- D40: la decisión elige «la dirección de coordinación académica» sin fijarla. Usé `Coordinación académica STEP <coordinacion@analizodatos.com>` (dominio verificado, sin DNS nuevo;
  descarté `step@send.analizodatos.com` porque D40 descartó el subdominio). Cambia con `STEP_REMITENTE`. El reenvío de las respuestas en Namecheap sigue pendiente (D40), por eso `Reply-To` apunta a la cuenta principal.
- D38: la automatización corre con `sesion_tipo = 'prueba'` y rol `secretaria` (no es una persona con sesión). Lee `apoderados.email` por la política de secretaría; el correo de cada apoderado solo se usa para enviarle SU resumen.
- Idempotencia en archivo local (`.automatizacion/registro.jsonl`), no en la base: `db/` no se tocó. Si se borra el archivo, se vuelve a avisar.
- Sin programación: el script se ejecuta a mano (o desde un cron del servicio, D20); no armé el temporizador.
- No hay captura visual de la plantilla en clientes de correo reales; contrastes tomados de `docs/diseno.md`.
