# 011 · Servidor MCP

## Qué
Servidor MCP en TypeScript (`services/mcp/`, transporte stdio) que deja a un cliente MCP consultar al apoderado lo que el LMS sabe de sus hijos
(hijos, asistencia, notas, sílabo) y crear solicitudes con estado. Decisiones: D16, D19, D31, D33, D38, D41.

## Reglas verificables
- R1 (D41): la identidad del apoderado la fija el servidor al arrancar desde `STEP_MCP_APODERADO` (id del LMS). Ninguna herramienta recibe un id de apoderado.
  Sin la variable, el servidor no arranca. Es una identidad simulada para la demo local; en producción iría con OAuth del MCP (siguiente fase, no hecha).
- R2 (D32): el cliente da un nombre o alias del hijo, nunca un identificador de otro. Un alumno que no es hijo del apoderado responde «no encontrado entre tus hijos» (error de herramienta) sin llamar al LMS.
- R3 (D19): lectura: `listar_hijos`, `consultar_asistencia`, `consultar_notas`, `consultar_silabo`. Salen del conector del LMS tipado con `contracts/lms.ts`; no hay lógica duplicada.
- R4 (D31): `solicitar_justificacion` crea una justificación en estado `pendiente` en el LMS; ninguna herramienta la aprueba (eso es de secretaría).
- R5 (D33): `preparar_mensaje_al_hijo` solo guarda un borrador (visibilidad `solo_hijo` por defecto) y devuelve un token de confirmación; no escribe en el LMS.
  `enviar_mensaje_confirmado` exige ese token: de un solo uso, ligado al apoderado, con vencimiento y con el texto exacto del borrador. Sin token válido no se envía nada.
- R6: cada llamada escribe un evento JSON con `trace_id` a stderr (stdout es del protocolo). Conectar `decision_log` queda como siguiente fase: exige el uuid de `step` del apoderado, que el MCP no tiene.
- R7: todos los esquemas de entrada son `.strict()`: un argumento no previsto (p. ej. `apoderadoId`) es un error de herramienta, no se ignora.
- R8 (D33): los borradores vencidos se purgan al crear uno nuevo; vigencia 10 min (a +10 min exactos aún vale, a +1 ms no).

## Límite conocido: quién confirma
La «confirmación del padre» (`confirmadoPorPadre: true` + token) la produce el mismo cliente MCP que llama a la herramienta: el servidor no puede comprobar que un humano la dio.
La garantía real depende de que el cliente MCP **pida aprobación humana de la herramienta** `enviar_mensaje_confirmado` (que NO esté en la lista de herramientas que el cliente permite automáticamente).
Siguiente fase: elicitation del protocolo MCP, para que el servidor pida la confirmación al humano directamente. No implementado.
