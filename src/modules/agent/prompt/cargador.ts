// 016 · Cargador del system prompt: lee la versión del sistema de archivos, la valida, la renderiza y la identifica (versión, variante y hash).
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { interpolar, parsearDocumentoPrompt, renderizarPlantilla, type DocumentoPrompt, type ModoJustificacion, type VariablesPrompt } from './plantilla';

export interface PromptRenderizado {
  texto: string;
  version: string;
  variante: ModoJustificacion;
  /** SHA-256 de la plantilla de la variante (sin los datos del padre). */
  hash: string;
  /** Lo que guarda decision_log.prompts_version: `version/variante#hash8`. */
  id: string;
}
export interface OpcionesPrompt { version?: string; dir?: string }

/**
 * D28: el prompt vive fuera del código para poder versionarlo, compararlo y volver atrás sin desplegar otra cosa que un archivo.
 * La carpeta por defecto es la del repositorio (relativa al proceso: la raíz en dev y en pruebas, `.next/standalone` en la imagen, adonde
 * next.config la copia). STEP_PROMPTS_DIR existe para pruebas o para montar otra carpeta en el contenedor.
 */
export const dirPrompts = (op: OpcionesPrompt = {}) => op.dir ?? process.env.STEP_PROMPTS_DIR ?? join(process.cwd(), 'prompts', 'agente-padres');

const cache = new Map<string, { mtime: number; doc: DocumentoPrompt }>();
function leerCacheado(ruta: string): DocumentoPrompt {
  // Releo si el archivo cambió (next dev recarga el prompt sin reiniciar); si no, uso lo ya validado.
  const mtime = statSync(ruta).mtimeMs;
  const c = cache.get(ruta);
  if (c && c.mtime === mtime) return c.doc;
  const doc = parsearDocumentoPrompt(readFileSync(ruta, 'utf8'));
  cache.set(ruta, { mtime, doc });
  return doc;
}

export function leerVersionPrompt(version: string, op: OpcionesPrompt = {}): DocumentoPrompt {
  if (!/^\d{4}-\d{2}-\d{2}\.\d+$/.test(version)) throw new Error(`versión de prompt inválida: «${version}»`);
  const ruta = join(dirPrompts(op), `${version}.md`);
  let doc: DocumentoPrompt;
  try { doc = leerCacheado(ruta); } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw new Error(`no existe la versión de prompt ${version} en ${dirPrompts(op)}`);
    throw e;
  }
  if (doc.meta.version !== version) throw new Error(`el archivo ${version}.md declara version ${doc.meta.version}`);
  return doc;
}

/**
 * Versión que se usa: STEP_PROMPT_VERSION si está (rollback o prueba de una versión sin tocar código); si no, la de activa.json,
 * que debe estar marcada `activa` en su frontmatter para que el archivo y el puntero no se contradigan.
 */
export function versionActivaPrompt(op: OpcionesPrompt = {}): { version: string; origen: 'STEP_PROMPT_VERSION' | 'activa.json' } {
  const fijada = process.env.STEP_PROMPT_VERSION?.trim();
  if (fijada) return { version: fijada, origen: 'STEP_PROMPT_VERSION' };
  const activa = JSON.parse(readFileSync(join(dirPrompts(op), 'activa.json'), 'utf8')) as { version?: unknown };
  if (typeof activa.version !== 'string') throw new Error('prompts/agente-padres/activa.json sin "version"');
  if (leerVersionPrompt(activa.version, op).meta.estado !== 'activa') throw new Error(`activa.json apunta a ${activa.version}, que está retirada`);
  return { version: activa.version, origen: 'activa.json' };
}

const sha256 = (t: string) => createHash('sha256').update(t).digest('hex');

export function renderizarVersion(variables: Omit<VariablesPrompt, 'modo'>, modo: ModoJustificacion, op: OpcionesPrompt = {}): PromptRenderizado {
  const version = op.version ?? versionActivaPrompt(op).version;
  const { cuerpo } = leerVersionPrompt(version, op);
  const plantilla = renderizarPlantilla(cuerpo, modo);
  const hash = sha256(plantilla);
  return { texto: interpolar(plantilla, { ...variables, modo }), version, variante: modo, hash, id: `${version}/${modo}#${hash.slice(0, 8)}` };
}
