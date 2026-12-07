# 008 · Autenticación (Google + puerta de pruebas) y portal con chat

## Qué
El apoderado entra con Google (Auth.js v5) o, solo en desarrollo, por la puerta de pruebas (D41). El portal muestra a sus hijos con cifras
deterministas, un chat con el agente, sus solicitudes y, para secretaría, la cola de justificaciones.
Decisiones: D02, D07, D08, D17, D19, D28, D31, D32, D33, D36, D38, D41.

## Reglas verificables
- R1 (D07): con Google, el servidor busca el correo verificado en el LMS (`/v1/guardians?email=`) y en `apoderados` de step. Si no coincide
  en los dos (mismo correo y misma referencia `lms_apoderado_ref`), la sesión no se crea y se muestra «acceso denegado».
- R2 (D32): la sesión guarda `rol`, `apoderadoId`, `lmsApoderadoId`, `nombre` y `sesionTipo`. Nunca un id de alumno.
- R3 (D41): la puerta de pruebas existe solo si `STEP_TEST_AUTH=1` y `NODE_ENV !== 'production'`, y solo atiende la propia máquina.
  Sin la variable el proveedor no se registra y la ruta responde 404; desde otro host, 403; con `NODE_ENV=production`, 404 aunque esté la variable.
  Toda sesión de la puerta queda `sesionTipo: 'prueba'` (etiqueta «Sesión de prueba» en la interfaz y en cada evento del registro).
  **La barrera real es el bind a loopback** (`next dev -H 127.0.0.1`, también en `start` y en `scripts/dev.sh`): Next no entrega la IP del socket a las
  rutas y solo rellena `x-forwarded-for` si el cliente no la trae, así que ninguna cabecera prueba el origen. Como segunda barrera, la puerta pide que el
  `host` sea 127.0.0.1, localhost o [::1] y que ninguna IP declarada (`x-forwarded-for`, `x-real-ip`) ni `x-forwarded-host` sea de otra parte;
  `X-Forwarded-For: 127.0.0.1` NO la abre (hallazgo 1 de la inspección QA D).
- R3b (hallazgo 2 QA D): una sesión de la puerta (`sesionTipo: 'prueba'`) no vale si la puerta no está habilitada en ese proceso: los callbacks `jwt` y
  `session` la descartan (el usuario queda sin sesión de portal), por ejemplo tras pasar el mismo servidor a modo Google o a producción.
- R4 (D32, D38): el contexto del agente lo arma el servidor en cada turno: apoderado de step (RLS), verificación de que su `lms_apoderado_ref`
  es el de la sesión, hijos del LMS cruzados con los vínculos de `apoderado_alumno`, `traceId` nuevo por turno.
- R5 (D31, D19): en el chat, `solicitar_justificacion` solo PROPONE. La solicitud se crea cuando el padre pulsa «Enviar solicitud a secretaría»
  (ruta propia con `confirmado: true` y clave de idempotencia). Sin confirmación, la ruta rechaza (400). Un hijo ajeno, 404.
  Las rutas que escriben exigen `Origin` igual al host propio o `Sec-Fetch-Site: same-origin|none` (`Origin: null` o inválido, 403), `content-type: application/json`
  (415) y la clave de idempotencia queda atada a un hash del cuerpo (misma clave con otro cuerpo, 422). El `traceId` que mande el navegador se ignora.
- R6 (D33): el mensaje al hijo se envía solo con la confirmación del padre, con el texto que él dejó y la visibilidad elegida
  (`solo_hijo` por defecto). Doble clic: una sola escritura (idempotencia).
- R7 (D31, D38): secretaría (rol `secretaria`, solo por la puerta en el demo) ve justificaciones pendientes y las aprueba o rechaza con comentario;
  la decisión se registra en step (RLS + máquina de estados) y en el LMS. Secretaría no ve mensajes.
- R8 (D17): si el texto del agente trae cifras no respaldadas, la interfaz lo dice con un aviso y remite a las cifras de las tarjetas.
- R9: provisión idempotente de apoderados y vínculos en step desde el LMS (rol administrativo; `step_app` no puede, D38). No imprime correos.
- R10: interfaz responsive (390 px y 1440 px), contraste AA, foco visible, etiquetas; estados vacío, carga y error.

- R11 (hallazgo 3 QA D): una sola definición de faltas, `clasificarFaltas` (`modules/agent/calculos.ts`): `sinJustificar` = falta sin justificación ni solicitud
  vigente (una rechazada no cuenta); `enRevision` = falta con justificación pendiente en el LMS o solicitud pendiente en step. La tarjeta del hijo muestra
  «N sin justificar · M en revisión», `consultar_asistencia` devuelve las mismas listas y `solicitar_justificacion` (modo proponer) responde `en_revision` en vez de proponer
  una fecha que ya está en revisión. «Mis solicitudes» incluye las pendientes que solo viven en el LMS, marcadas «Registrada en secretaría».
- R12 (hallazgos 6 y 8 QA D): cabeceras de seguridad en todas las rutas (CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`) y sin `x-powered-by`; el chat solo toma
  del navegador los turnos `user` y limita a 20 turnos por minuto y apoderado (429).

## Ajustes de cierre (27-nov, juez de diseño 2)
- R13 (bloqueante): el texto del chat no muestra fechas ISO; el modelo simulado arma la propuesta con «martes 6 de octubre» (`fechaEnFrase`) y la
  tarjeta de confirmación ya usa `fechaLarga`. `fechaLarga`, `fechaCorta`, `fechaHora` viven en `modules/formato` y `components/formato` las reexporta.
- R14 (D32): el contexto del chat pasa `nacimiento` y `sexo` de cada hijo (`hijoContexto`), y el modelo simulado reconoce «el mayor», «la menor»,
  «mi hija», «mi hijo» como referencia al hijo.
- R15 (opcionales del juez 2): la tarjeta del hijo dice «N faltas del año sin justificar · M en revisión»; el botón «Enviar» deshabilitado usa
  `disabled:bg-linea disabled:text-tinta-suave` (contraste AA del texto) y los textos informativos del chat pasan de 12 px a 13 px.

## Desviaciones y decisiones abiertas
- **D41 (hallazgo 11 QA D):** la puerta de pruebas ofrece también la persona «secretaría» simulada. D08 dice que secretaría entra solo con Google; en el demo no hay
  cuenta de secretaría en Google, así que la puerta la cubre. Ese código existe en el bundle de producción (la lista de personas y el proveedor `prueba`) y se cierra solo
  por `NODE_ENV === 'production'` (`puertaHabilitada`): en producción el proveedor no se registra, `/api/prueba` y `/entrar/prueba` responden 404 (verificado con `next start`).
  No hay una segunda barrera de compilación que lo quite del bundle.
- **Hallazgo 10 (QA D), pendiente de decisión de Manu:** secretaría solo entra por la puerta de pruebas (D08 dice solo Google); no hay forma de que exista en producción.
- **Chat sin turnos assistant del cliente:** el modelo no ve sus respuestas previas (no hay historial persistido); lo documenta `modules/portal/chat.ts`.

## Fuera de alcance
Persistir el historial del chat en `mensajes_chat` (las tablas existen; queda para la siguiente fase). Panel de docentes.
