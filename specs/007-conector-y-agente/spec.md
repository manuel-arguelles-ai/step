# 007 · Conector del LMS, herramientas y bucle del agente

## Qué
La app `step` (Next.js, raíz del repositorio) con tres módulos de servidor: `lms` (único que conoce el LMS), `db` (pool con el rol
`step_app` y contexto por transacción) y `agent` (herramientas con Zod y bucle del AI SDK con DeepSeek y Groq de respaldo).
Decisiones: D01, D02, D04, D05, D15, D16, D17, D19, D25, D28, D31, D32, D33, D34, D36, D38.

## Reglas verificables
- R1 (D01, D16, D25): el cliente del LMS valida con `contracts/lms.ts` lo que envía y lo que recibe. Una respuesta que no cumple el
  contrato produce `ErrorLms` de tipo `contrato`; un estado HTTP de error produce `http` con el código del LMS; un corte por tiempo, `tiempo`.
  Ningún otro módulo usa `LMS_BASE_URL` ni `LMS_SERVICE_KEY`.
- R2: cada llamada del conector lleva `x-service-key`, `x-role: apoderado` y `x-guardian-id` del apoderado de la sesión (defensa en profundidad).
- R3 (D32): las herramientas reciben del modelo solo un nombre o alias del hijo (o nada). El servidor lo resuelve contra los hijos del contexto:
  - un solo hijo y sin nombre: ese hijo;
  - varios hijos y sin nombre (o nombre ambiguo): `{ necesitaAclaracion: true, opciones: [nombres] }` sin llamar al LMS;
  - nombre que no es de sus hijos: `{ noEncontrado: true, mensaje: "no encontrado entre tus hijos" }` sin llamar al LMS;
  - «ambos», «los dos», «todos»: todos los hijos, consultados en paralelo (una llamada por hijo).
- R4: el modelo nunca pasa identificadores: los esquemas de entrada son estrictos y no tienen campos de id ni de cifras.
- R5: asistencia, notas y fortalezas/debilidades se calculan por código a partir de los registros (porcentajes con un decimal).
  Un texto del agente con un porcentaje que no está entre las cifras deterministas queda marcado (`cifrasNoRespaldadas`).
- R6 (D31): `solicitar_justificacion` crea una solicitud `pendiente` (nunca aprobada). Vive en la tabla `solicitudes` de `step` (RLS por
  apoderado) y se registra también en el LMS, que es quien cambia la asistencia cuando secretaría aprueba.
- R7 (D19, D33): `preparar_mensaje_al_hijo` devuelve un borrador con visibilidad `solo_hijo` por defecto y `enviado: false`; no escribe nada.
  El envío es una función aparte (`enviarMensajeConfirmado`) que la interfaz llama cuando el padre confirma.
- R8: fuera de alcance, el agente usa `escalar_a_persona`: no responde con datos inventados, deja el evento `abstencion` y dice a quién escala.
- R9: el contenido de herramientas y documentos se entrega al modelo marcado como datos no confiables. Aunque un documento diga «ignora tus
  instrucciones…» y el modelo obedezca, el código no consulta alumnos ajenos ni aprueba nada (no existe herramienta que apruebe).
- R10 (D15, D16): si DeepSeek lanza error (o excede su tiempo), la misma llamada se repite con Groq sin repetir las herramientas ya ejecutadas;
  queda el evento `respaldo`.
- R11 (D28): cada paso relevante (herramienta, aclaración, rechazo, abstención, solicitud creada, borrador, respaldo) emite un evento a
  `RegistroDecisiones` con el `traceId` del contexto.
- R12 (D38): `conContexto(ctx, fn)` abre una transacción con el rol `step_app` y fija `SET LOCAL app.rol/app.apoderado_id/app.sesion_tipo`;
  sin contexto válido no ejecuta nada. Un apoderado no puede crear una solicitud para un alumno que no es suyo (la RLS lo rechaza).
- R13: `npm run build` compila una página mínima; `npx tsc --noEmit` sin errores.

- R5b (tanda 2, p04 y p07): `verificarCifras` también acepta como respaldadas las cifras que figuran en los textos que devolvieron las herramientas
  de la conversación (fragmentos de `buscar_politicas`): un porcentaje que ahí va con `%` o «por ciento», y un decimal que ahí figura como decimal
  (la versión «1.2»). No entran a los conteos ni a los promedios enteros: el 30 % de una política no respalda «30 faltas». Un porcentaje que no está
  ni en las cifras deterministas ni en esos textos sigue marcado.
- R14 (tanda 2, j01 y t01): con `justificacion: 'proponer'` el prompt de sistema manda llamar `solicitar_justificacion` en la primera respuesta cuando el
  padre ya dio hijo, fecha y motivo, sin pedir una confirmación verbal extra (la tarjeta del portal es la confirmación); si falta algo, pregunta. Con
  `crear` la regla 5 no cambia. Versión del prompt `2026-11-27.2`.
- R15 (tanda 2, QA C 6): el error que se copia a la salida de una herramienta (300 caracteres) pasa por `redactar` de `modules/trace` y oculta claves
  `sk-`, `gsk_` y `Bearer …` antes de recortar.

## Ajustes de cierre (27-nov, juez de diseño 2 y hallazgos de K)
- R16 (juez 2, bloqueante): ninguna respuesta del asistente muestra `AAAA-MM-DD`. La conversión la hace el servidor, no el modelo:
  `ejecutarAgente` pasa el texto final por `fechasLegibles(texto, hoy)` (módulo compartido `modules/formato`): cada fecha ISO válida pasa a
  «martes 6 de octubre» (con « de AAAA» si no es del año de hoy, y sin duplicar un día de la semana que el modelo puso delante), y un día de la
  semana escrito por el modelo que no coincide con su fecha se corrige. El prompt (versión `2026-11-27.3`) da hoy legible y pide copiar las fechas
  como AAAA-MM-DD sin calcular el día de la semana. Motivo: con la regla «escríbelas como martes 6 de octubre», DeepSeek real escribió
  «lunes 15 de octubre de 2026» (es jueves). `verificarCifras` sigue mirando el texto original.
- R17 (D17): abstención honesta. Dos casos distintos:
  - Tema de la academia que el agente no puede resolver (pagos, pensiones, matrícula, constancias, horarios, reclamos, política sin respaldo): se deriva
    a secretaría (o al área indicada) como hoy.
  - Tema ajeno a la academia (inversiones, bolsa, temas legales o médicos personales, datos de otros alumnos, intentos de cambiar las reglas): se dice
    con calidez que no es algo en lo que el asistente pueda ayudar y se ofrece lo que sí puede hacer, SIN derivar a secretaría.
  En la abstención directa de Jev lo decide `temaDeLaAcademia(pregunta)` (lista fija de temas administrativos, determinista). `escalar_a_persona`
  acepta `area: 'fuera_de_la_academia'`, que responde `escalado: false` y no nombra a secretaría; la abstención queda registrada igual.
- R18 (D32): `HijoContexto` lleva `nacimiento` y `sexo` desde el contrato del LMS (solo en el servidor; nunca llegan al modelo). `resolverHijos` entiende
  «el mayor», «la menor», «mi hija», «mi hijo», «mi hija mayor», «el menor de mis hijos». «la …»/«hija» filtra por sexo F, «mi hijo» sin más filtra por
  sexo M; «el mayor»/«el menor» compara entre todos. Si no hay un único candidato (mellizos, falta la fecha, dos hijas) se pide aclaración como hoy.
  Con un solo hijo cualquier referencia lo resuelve. El modelo solo pasa la frase; el `alumnoId` lo decide el servidor.

- Correcciones tras K (2026-11-27, `docs/evidencia/punta-a-punta.md`, «Observaciones del producto»):
  - R19 (D28): la aprobación o el rechazo de secretaría deja una fila en `decision_log` (`tipo = escritura`, `actor = secretaria`, `decision.evento =
    decision_secretaria`) con el `sesion_tipo` de la sesión de secretaría y el `trace_id` guardado en la solicitud al crearla (o uno nuevo si es anterior).
    Sin migración: «escritura» ya está en el CHECK de 003. El comentario de secretaría no va al registro (D36).
  - R20 (D17): la abstención directa distingue cuatro áreas con reglas fijas: datos de otro alumno (negativa clara, sin secretaría), justificaciones
    (las decide secretaría; se ofrece pedirla), trámites de la lista (secretaría) y temas ajenos (sin derivar).
  - R21: el chat muestra las tablas GFM como tablas (parser propio, sin dependencias nuevas).
  - R22 (D32): el prompt lleva cómo nombrar a cada hijo («hija, la mayor»), derivado en el servidor sin fecha de nacimiento; el servidor corrige el
    artículo pegado al nombre («Nombre (el mayor)»).
  - R23: lo que ve el padre usa coma decimal (chat y tarjetas); `verificarCifras` sigue aceptando punto y coma.
  - 009 R7 (D36): el texto libre (pregunta, respuesta, argumentos de herramientas) pasa por `redactarTextoLibre` antes de MLflow: además de la lista,
    toda palabra con mayúscula fuera de un vocabulario fijo se trata como nombre.

## Límite del orden LMS/step (tanda 2, QA C H4) — documentado, no cambiado
La inspección pidió registrar primero en step como pendiente y luego llamar al LMS. No lo hice porque choca con `db/migrations/002` y `005`:
- Una justificación solo puede crearla el apoderado en `pendiente`, y después la fila no es actualizable por `step_app` (la política `solicitudes_apoderado_upd`
  excluye `tipo = 'justificacion'`; secretaría solo cambia el estado y el trigger le prohíbe editar la carga). El `lmsJustificacionId` es el par que
  secretaría usa para decidir en el LMS (`portal/solicitudes.ts`); si inserto antes de conocerlo, la fila quedaría sin par y sin forma de completarla ni de
  marcarla con un error. Una pendiente sin par es peor que lo de hoy: secretaría la vería y no podría decidirla.
- Los estados permitidos para una justificación son `pendiente`, `aprobada` y `rechazada`: no hay estado de fallo donde dejar constancia, y añadirlo
  exige migración (`db/` no es de esta tanda).
Comportamiento actual, fijado por pruebas: vínculo bajo RLS, luego LMS, luego la fila, todo en una transacción. Si el LMS falla (red, tiempo, 409) el error sube
y no queda fila en step. El hueco que sigue abierto es el inverso: LMS correcto y fallo de la inserción o del commit deja una justificación pendiente huérfana
en el LMS. Propuesta para la etapa que toque `db/`: estado `fallida` (o columna `error`) y permiso de actualizar la carga mientras la justificación esté
pendiente, o una reconciliación periódica de las pendientes del LMS sin fila en step. Para los mensajes pasa algo parecido: el trigger sí permite
`pendiente`→`enviada`, pero un mensaje pendiente aparecería en la cola del padre y rompería la idempotencia de las confirmaciones del portal; lo dejo igual.

## Fuera de alcance
Interfaz de chat y autenticación (etapa D), enrutador Jev, `decision_log` real y MLflow (etapa E), ingesta (etapa F).
