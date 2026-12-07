# 012 · Automatización propia y correo (etapa H)

## Qué
Un módulo `src/modules/automatizacion/` y un script `scripts/automatizacion.ts` (D20, D37, D40) que hacen dos cosas:
1. **Aviso a secretaría** cuando hay justificaciones pendientes nuevas: un «ticket» en un adaptador Freshdesk SIMULADO, un aviso en un
   adaptador WhatsApp SIMULADO y un correo real (Resend) a secretaría.
2. **Resumen semanal por apoderado**: asistencia y notas de sus hijos de los últimos 7 días, con cifras deterministas del LMS, por correo.

## Por qué
D20: construyo mis propias automatizaciones (sin n8n). D37: Freshdesk y WhatsApp son canales de la institución a los que no tengo acceso,
así que son adaptadores simulados y lo dicen de frente en cada ticket y aviso. D40: el correo sale del dominio `analizodatos.com`, ya
verificado en Resend, con `Reply-To` a la cuenta principal.

## Reglas verificables
- R1 (modo simulado por defecto): con `STEP_CORREO_MODO` ausente o `simulado` no se llama a la red; el correo renderizado queda en
  `.automatizacion/salida/` como `.html`, con su `.txt` alterno y un `.json` de metadatos. Solo `real` llama a Resend.
- R2: el envío real usa `fetch` contra la API HTTP de Resend (sin SDK), con `from` en `analizodatos.com`, `reply_to` desde `STEP_REPLY_TO` y
  `Idempotency-Key`. Sin clave o sin `Reply-To`, el modo real falla antes de enviar.
- R3 (D37): todo ticket y todo aviso del WhatsApp simulado lleva la marca `SIMULADO` en el registro y en el texto visible.
- R4: la plantilla es HTML accesible (`lang`, tablas de presentación, contraste de `docs/diseno.md`) con texto alterno plano y la leyenda
  «Datos simulados». No contiene correos electrónicos y el resumen de un apoderado solo contiene a sus hijos.
- R5 (idempotencia): una solicitud no se avisa dos veces por el mismo canal; un resumen semanal no se envía dos veces al mismo apoderado
  en la misma semana ISO. Si un canal falla, el reintento repite solo ese canal. Registro local `.automatizacion/registro.jsonl`; no se
  cambia `db/`.
- R6 (D38): las lecturas de Postgres van con el rol `step_app` y el contexto `secretaria`; las cifras vienen del LMS con la identidad del
  apoderado dueño de los hijos.
- R7: `STEP_CORREO_DESTINO` (solo para pruebas) redirige TODO correo a esa dirección y marca el asunto; `--max-envios N` limita los correos.
- R8 (ronda QA): la clave de idempotencia del correo incluye el ámbito (`simulado`, `real`, `real-redirigido`); una prueba en simulado no consume el envío real.
- R9: el modo real exige `STEP_CORREO_MODO=real` **y** `--confirmar-envio-real`; sin la bandera el script termina antes de tocar la base o la red.
- R10: un canal que falla (ticket, WhatsApp, correo o un apoderado) se registra y no corta a los demás ni al resumen semanal; el script sale con código 2 si hubo fallos.
- R11: un archivo `automatizacion.lock` (con el pid) impide dos corridas simultáneas; un bloqueo de un proceso muerto se retoma.
- R12 (plantilla): franja «Datos simulados · demostración» arriba; saludo «Hola, familia de …»; primero «Esta semana» (asistencia sin filas en 0, evaluaciones nuevas) y luego «Promedio acumulado del año»;
  un solo mensaje «Para reforzar» sin cifras; botón «Ver el detalle en el portal» (tabla, alto 48 px) hacia `STEP_URL_PORTAL` (por defecto `http://localhost:3000`); tabla contenedora de 600 px (atributo y estilo) con media query para móvil.
