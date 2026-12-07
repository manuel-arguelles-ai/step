// System prompt del agente. El texto vive en prompts/agente-padres/<versión>.md (016); aquí solo calculo las variables que el servidor conoce.
import { fechaEnFrase } from '@/modules/formato';
import type { ContextoAgente } from '../tipos';
import { etiquetasDeHijos } from '../hijos';
import { renderizarVersion, versionActivaPrompt, type OpcionesPrompt, type PromptRenderizado } from './cargador';
import type { ModoJustificacion } from './plantilla';

/** Versión activa al cargar el módulo (STEP_PROMPT_VERSION o activa.json). El id completo de cada turno lo da renderizarPromptSistema. */
export const PROMPT_SISTEMA_VERSION = versionActivaPrompt().version;

function lineasDeHijos(ctx: Pick<ContextoAgente, 'hijos'>): string {
  // D17: el laboratorio mostró que con un solo hijo el modelo preguntaba el nombre en vez de consultar;
  // por eso inyecto la lista de hijos desde el servidor. Solo nombres y alias: los identificadores nunca llegan al modelo.
  // D32: le doy cómo nombrar a cada uno («hija, la mayor») para que concuerde el género; la fecha de nacimiento se queda en el servidor.
  const etiquetas = etiquetasDeHijos(ctx.hijos);
  return ctx.hijos.length
    ? ctx.hijos.map((h) => {
      const e = etiquetas.get(h);
      const quien = [e?.genero, e?.orden].filter(Boolean).join(', ');
      return `- ${h.nombre}${quien ? ` (${quien})` : ''}${h.alias?.length ? ` (también: ${h.alias.join(', ')})` : ''}`;
    }).join('\n')
    : '- (no hay hijos vinculados a esta cuenta)';
}

/**
 * D28 y D31: cada modo de justificación es una variante con su propio id y hash, así decision_log dice qué texto exacto se usó
 * (antes los dos modos compartían la versión aunque la regla 5 cambiara).
 */
export function renderizarPromptSistema(
  ctx: Pick<ContextoAgente, 'hijos'>, hoy: string, justificacion: ModoJustificacion = 'crear', op: OpcionesPrompt = {},
): PromptRenderizado {
  return renderizarVersion({ hoy, hoy_frase: fechaEnFrase(hoy), anio: hoy.slice(0, 4), hijos: lineasDeHijos(ctx) }, justificacion, op);
}

/** Compatibilidad: solo el texto. */
export function construirPromptSistema(ctx: Pick<ContextoAgente, 'hijos'>, hoy: string, justificacion: ModoJustificacion = 'crear'): string {
  return renderizarPromptSistema(ctx, hoy, justificacion).texto;
}
