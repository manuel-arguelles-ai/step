// 016 · Formato de un archivo de prompt: frontmatter YAML mínimo, bloques por modo y variables. Funciones puras, sin sistema de archivos.
import { z } from 'zod';

export const MODOS = ['crear', 'proponer'] as const;
export type ModoJustificacion = (typeof MODOS)[number];

/** Secciones obligatorias de un prompt con estructura de 9 componentes, en este orden. Delimitadores (8) son las propias etiquetas; iteración (9) es el proceso. */
export const SECCIONES_PROMPT = ['rol', 'objetivo', 'contexto', 'fuente', 'formato', 'instrucciones', 'ejemplos'] as const;
/** Variables que el servidor sabe resolver. Una variable fuera de esta lista es un error al leer el archivo, no un hueco en producción. */
export const VARIABLES_PROMPT = ['hoy', 'hoy_frase', 'anio', 'hijos', 'modo'] as const;
export type VariablesPrompt = Record<(typeof VARIABLES_PROMPT)[number], string>;

const fechaIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const MetaPrompt = z.object({
  version: z.string().regex(/^\d{4}-\d{2}-\d{2}\.\d+$/, 'version debe ser AAAA-MM-DD.N'),
  fecha: fechaIso,
  autor: z.string().min(1),
  estado: z.enum(['activa', 'retirada']),
  // `heredada` solo para reconstruir versiones anteriores a la estructura (la .4): se renderizan igual, sin exigir secciones.
  estructura: z.enum(['9-componentes', 'heredada']),
  cambios: z.array(z.string()).default([]),
  eval_run: z.union([z.string(), z.record(z.string(), z.string())]).optional(),
});
export type MetaPrompt = z.infer<typeof MetaPrompt>;

export interface DocumentoPrompt { meta: MetaPrompt; cuerpo: string }

const quitarComillas = (v: string) => v.trim().replace(/^(['"])(.*)\1$/, '$2');

/**
 * D16 aplicado al prompt: valido con Zod lo que entra. No hay un parser YAML en las dependencias y no instalo uno para esto:
 * leo el subconjunto que uso (clave: valor, listas con «- » y un mapa de un nivel) y cualquier otra cosa es un error visible.
 */
export function parsearFrontmatter(texto: string): { datos: Record<string, unknown>; cuerpo: string } {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(texto.replace(/\r\n/g, '\n'));
  if (!m) throw new Error('prompt sin frontmatter (--- ... ---)');
  const datos: Record<string, unknown> = {};
  let clave: string | undefined;
  for (const linea of m[1]!.split('\n')) {
    if (!linea.trim() || linea.trim().startsWith('#')) continue;
    const item = /^\s+-\s+(.*)$/.exec(linea);
    const anidado = /^\s+([\w-]+):\s*(.*)$/.exec(linea);
    const raiz = /^([\w-]+):\s*(.*)$/.exec(linea);
    if (item && clave) {
      const actual = datos[clave];
      datos[clave] = [...(Array.isArray(actual) ? actual : []), quitarComillas(item[1]!)];
    } else if (anidado && clave) {
      const actual = datos[clave];
      datos[clave] = { ...(actual && typeof actual === 'object' && !Array.isArray(actual) ? actual : {}), [anidado[1]!]: quitarComillas(anidado[2]!) };
    } else if (raiz) {
      clave = raiz[1]!;
      if (raiz[2]!.trim()) datos[clave] = quitarComillas(raiz[2]!);
    } else throw new Error(`frontmatter: línea no reconocida «${linea.trim()}»`);
  }
  return { datos, cuerpo: m[2]!.replace(/^\n+/, '').trimEnd() };
}

const BLOQUE = /\{\{#modo (\w+)\}\}([\s\S]*?)\{\{\/modo\}\}/g;

/** Resuelve los bloques {{#modo x}}…{{/modo}}: deja el del modo pedido y quita los demás. Las variables quedan sin tocar (la plantilla de la variante). */
export function renderizarPlantilla(cuerpo: string, modo: ModoJustificacion): string {
  return cuerpo.replace(BLOQUE, (_, m: string, contenido: string) => (m === modo ? contenido : ''));
}

/** Sustituye {{variable}}. Si queda una llave sin resolver, falla: un prompt con huecos no llega al modelo. */
export function interpolar(plantilla: string, variables: VariablesPrompt): string {
  const texto = plantilla.replace(/\{\{(\w+)\}\}/g, (todo, nombre: string) => (nombre in variables ? variables[nombre as keyof VariablesPrompt] : todo));
  const resto = /\{\{[^}]*\}\}/.exec(texto);
  if (resto) throw new Error(`prompt con variable sin resolver: ${resto[0]}`);
  return texto;
}

function validarCuerpo(meta: MetaPrompt, cuerpo: string): void {
  const modos = [...cuerpo.matchAll(BLOQUE)].map((b) => b[1]!);
  const desconocido = modos.find((m) => !(MODOS as readonly string[]).includes(m));
  if (desconocido) throw new Error(`${meta.version}: modo desconocido «${desconocido}» (válidos: ${MODOS.join(', ')})`);
  const sinBloques = cuerpo.replace(BLOQUE, '');
  if (/\{\{[#/]/.test(sinBloques)) throw new Error(`${meta.version}: bloque {{#modo …}} sin cerrar o mal formado`);
  for (const v of sinBloques.matchAll(/\{\{([^}]*)\}\}/g)) {
    if (!(VARIABLES_PROMPT as readonly string[]).includes(v[1]!)) throw new Error(`${meta.version}: variable desconocida {{${v[1]}}}`);
  }
  for (const b of cuerpo.matchAll(BLOQUE)) {
    for (const v of b[2]!.matchAll(/\{\{([^}]*)\}\}/g)) {
      if (!(VARIABLES_PROMPT as readonly string[]).includes(v[1]!)) throw new Error(`${meta.version}: variable desconocida {{${v[1]}}}`);
    }
  }
  if (meta.estructura !== '9-componentes') return;
  const posiciones = SECCIONES_PROMPT.map((s) => {
    const i = cuerpo.indexOf(`<${s}>`);
    if (i < 0 || !cuerpo.includes(`</${s}>`)) throw new Error(`${meta.version}: falta la sección <${s}>…</${s}>`);
    return i;
  });
  if (posiciones.some((p, i) => i > 0 && p < posiciones[i - 1]!)) throw new Error(`${meta.version}: secciones fuera de orden (${SECCIONES_PROMPT.join(', ')})`);
}

/** Lee y valida un archivo de prompt completo. */
export function parsearDocumentoPrompt(texto: string): DocumentoPrompt {
  const { datos, cuerpo } = parsearFrontmatter(texto);
  const r = MetaPrompt.safeParse(datos);
  if (!r.success) throw new Error(`frontmatter inválido: ${r.error.issues.map((i) => `${i.path.join('.') || '(raíz)'}: ${i.message}`).join('; ')}`);
  validarCuerpo(r.data, cuerpo);
  return { meta: r.data, cuerpo };
}
