# step-mcp · servidor MCP de STEP

Servidor MCP (stdio, SDK oficial) para un apoderado: **lectura** de hijos, asistencia, notas y sílabo, y **solicitudes con estado** (D19, D33). Datos simulados. Spec: `specs/011-mcp/`.

## Herramientas
| Herramienta | Tipo | Qué hace |
|---|---|---|
| `listar_hijos` | lectura | Hijos del apoderado |
| `consultar_asistencia` | lectura | Resumen y faltas/tardanzas; `desde`/`hasta` opcionales |
| `consultar_notas` | lectura | Notas y promedios del LMS; `bimestre` opcional |
| `consultar_silabo` | lectura | Cursos, docente y temas por bimestre |
| `solicitar_justificacion` | solicitud | Crea la justificación en estado `pendiente`; la decide secretaría |
| `preparar_mensaje_al_hijo` | borrador | No envía nada. Devuelve el texto, la visibilidad (`solo_hijo` por defecto) y un `tokenConfirmacion` |
| `enviar_mensaje_confirmado` | solicitud | Exige el token (un solo uso, 10 min, ligado al apoderado) y `confirmadoPorPadre: true`; el texto sale del borrador guardado |

El cliente da un nombre o alias del hijo, nunca un id. Un alumno que no es hijo del apoderado responde «no encontrado entre tus hijos» sin llamar al LMS.

## Confirmación: de quién depende
`enviar_mensaje_confirmado` pide `confirmadoPorPadre: true` y el token, pero ambos los envía el mismo cliente MCP: el servidor **no puede verificar que un humano confirmó**. La garantía real exige que el cliente MCP **pida aprobación humana de esa herramienta** (no la pongas en la lista de herramientas autoaprobadas). Elicitation de MCP (que el servidor pregunte al humano) es la siguiente fase, no implementada.
Los esquemas de entrada son estrictos: un argumento no previsto devuelve error. Los borradores vencidos (10 min) se purgan al crear uno nuevo.

## Identidad (demo)
El apoderado lo fija el arranque con `STEP_MCP_APODERADO` (id del LMS, p. ej. `gua-01`); el cliente MCP no puede cambiarlo. Es una identidad **simulada, solo para uso local**.
En producción iría con OAuth del MCP (siguiente fase, no implementada). Sin la variable el servidor no arranca.

## Variables de entorno (solo nombres)
`STEP_MCP_APODERADO`, `LMS_BASE_URL`, `LMS_SERVICE_KEY` (y opcional `LMS_TIMEOUT_MS`). La clave del LMS la pones tú en el entorno del cliente; no va en este repo.

## Registrarlo en un cliente MCP
Con el lms-mock sembrado y arriba (`scripts/dev.sh` en la raíz lo deja en el puerto que imprime), en el JSON de configuración del cliente MCP (por ejemplo, un `.mcp.json`):
```json
{
  "mcpServers": {
    "step": {
      "command": "npx",
      "args": ["tsx", "src/main.ts"],
      "cwd": "/ruta/al/repo/services/mcp",
      "env": {
        "STEP_MCP_APODERADO": "gua-01",
        "LMS_BASE_URL": "http://127.0.0.1:PUERTO_DEL_LMS",
        "LMS_SERVICE_KEY": "<la clave de servicio de tu lms-mock local>"
      }
    }
  }
}
```
Si el cliente registra servidores por línea de comandos, el comando es `npx --prefix /ruta/al/repo/services/mcp tsx /ruta/al/repo/services/mcp/src/main.ts` con esas tres variables de entorno.

## Trazas
Cada llamada escribe una línea JSON con `trace_id` a **stderr** (stdout es del protocolo): herramienta, apoderado, resultado, latencia y, si falla, el motivo. Nunca el texto de los mensajes ni la clave.
Conectar `decision_log` queda como siguiente fase: exige el uuid de `step` del apoderado, que este servidor no tiene (solo conoce el id del LMS).

## Pruebas
```bash
cd services/mcp && npm install && npm test      # 12 pruebas; levanta su propio lms-mock en un puerto libre con SQLite temporal
npm run typecheck
```
