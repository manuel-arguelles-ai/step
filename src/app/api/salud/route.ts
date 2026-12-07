// Salud mínima del servidor: también comprueba que el módulo del agente se empaqueta en Next (la etapa D monta aquí el chat).
// 016: muestra la versión activa del system prompt, de dónde salió (activa.json o STEP_PROMPT_VERSION) y el id de cada variante.
import { ejecutarAgente, renderizarPromptSistema, versionActivaPrompt } from '@/modules/agent';

export const dynamic = 'force-dynamic';

export function GET() {
  const activa = versionActivaPrompt();
  // Sin datos de nadie: el id depende solo de la plantilla de la variante.
  const variante = (modo: 'crear' | 'proponer') => renderizarPromptSistema({ hijos: [] }, '2026-01-01', modo, { version: activa.version }).id;
  return Response.json({
    ok: true, promptVersion: activa.version,
    prompt: { version: activa.version, origen: activa.origen, variantes: { crear: variante('crear'), proponer: variante('proponer') } },
    agente: typeof ejecutarAgente === 'function',
  });
}
