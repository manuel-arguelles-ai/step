// Golden del system prompt 2026-11-27.4 tomado con sistema.ts ANTES de sacarlo del código (016 T1). No se regenera: es la referencia del texto histórico.
import { writeFileSync } from 'node:fs';
import { construirPromptSistema, PROMPT_SISTEMA_VERSION } from '../../../src/modules/agent';
import { CONTEXTOS_GOLDEN } from './contextos-golden';

const salida: Record<string, string> = {};
for (const [nombre, ctx] of Object.entries(CONTEXTOS_GOLDEN)) {
  for (const modo of ['crear', 'proponer'] as const) salida[`${nombre}/${modo}`] = construirPromptSistema(ctx, '2026-11-27', modo);
}
writeFileSync(new URL('./prompt-2026-11-27.4.golden.json', import.meta.url), `${JSON.stringify({ version: PROMPT_SISTEMA_VERSION, hoy: '2026-11-27', textos: salida }, null, 2)}\n`);
