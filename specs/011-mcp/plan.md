# 011 · Plan

- Paquete propio `services/mcp/` (SDK oficial `@modelcontextprotocol/sdk`, Zod 4, Vitest). No se instala nada en la raíz.
- D01: reutilizo el conector `src/modules/lms` (importación relativa, sin alias `@/`) y `resolverHijos` de `src/modules/agent/hijos` (solo tipos, sin dependencias de runtime). Cero lógica duplicada.
- `src/servidor.ts`: `crearServidorStep({ lms, apoderadoId, traza })` devuelve el `McpServer`; `src/main.ts` lo conecta a stdio con el entorno.
- `src/confirmaciones.ts`: almacén en memoria de borradores con token aleatorio, un solo uso y vencimiento de 10 min.
- Pruebas: cliente MCP en memoria (`InMemoryTransport`) contra un lms-mock propio (compilado en un temporal, puerto libre, SQLite temporal, clave aleatoria).
