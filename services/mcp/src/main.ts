// Arranque por stdio. D41: la identidad del apoderado sale de una variable de entorno de arranque, nunca del cliente MCP.
// Es una identidad SIMULADA, solo para la demo local; en producción iría con OAuth del MCP (siguiente fase, no implementada).
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { clienteLmsDesdeEntorno } from '../../../src/modules/lms/index';
import { crearServidorStep } from './servidor';

const apoderadoId = process.env.STEP_MCP_APODERADO?.trim();
if (!apoderadoId) {
  process.stderr.write('Falta STEP_MCP_APODERADO (id del apoderado en el LMS, p. ej. gua-01). Identidad simulada, solo para uso local.\n');
  process.exit(1);
}

const servidor = await crearServidorStep({ lms: clienteLmsDesdeEntorno(), apoderadoId });
await servidor.connect(new StdioServerTransport());
process.stderr.write(JSON.stringify({ evento: 'mcp_listo', apoderado: apoderadoId }) + '\n');
