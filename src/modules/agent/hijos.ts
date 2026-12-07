import type { ContextoAgente, HijoContexto } from './tipos';

export type ResolucionHijos =
  | { tipo: 'ok'; hijos: HijoContexto[] }
  | { tipo: 'aclaracion'; opciones: string[] }
  | { tipo: 'no_encontrado' };

export const normalizar = (s: string) =>
  s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9ñ\s]/g, ' ').replace(/\s+/g, ' ').trim();

const TODOS = new Set(['ambos', 'ambas', 'los dos', 'las dos', 'los 2', 'todos', 'todas', 'mis hijos', 'mis hijas', 'todos mis hijos', 'ambos hijos', 'mis dos hijos']);

function tokens(h: HijoContexto): Set<string> {
  return new Set([h.nombre, ...(h.alias ?? [])].flatMap((x) => normalizar(x).split(' ')).filter(Boolean));
}

// «el mayor», «la menor», «mi hija», «mi hijo mayor», «el menor de mis hijos».
const DESCRIPCION = /^(?:(el|la|mi)\s+)?(?:(hijo|hija)\s*)?(mayor|menor)?(?:\s+de\s+(?:mis\s+hij[oa]s|los\s+dos|las\s+dos|ambos|ambas))?$/;

/**
 * D32: «el mayor», «la menor», «mi hija», «mi hijo» los resuelvo en el servidor con la fecha de nacimiento y el sexo del LMS. Devuelvo los
 * candidatos (uno si no es ambiguo; varios si hay mellizos, dos hijas o falta un dato) o undefined si la frase no es una descripción.
 * «la …» o «hija» se queda con las hijas; «mi hijo» a secas, con los hijos varones; «el mayor» compara entre todos (masculino genérico).
 */
function describe(p: string, hijos: HijoContexto[]): HijoContexto[] | undefined {
  const m = DESCRIPCION.exec(p);
  if (!m || (!m[2] && !m[3])) return undefined;
  const [, articulo, sustantivo, orden] = m;
  if (hijos.length === 1) return [...hijos];
  const femenino = articulo === 'la' || sustantivo === 'hija';
  const masculino = !orden && sustantivo === 'hijo';
  let grupo = femenino ? hijos.filter((h) => h.sexo === 'F') : masculino ? hijos.filter((h) => h.sexo === 'M') : hijos;
  // Si falta el sexo de alguno no puedo filtrar con seguridad: pregunto entre todos.
  if ((femenino || masculino) && hijos.some((h) => !h.sexo)) grupo = hijos;
  if (!orden || grupo.length <= 1) return grupo.length ? grupo : [...hijos];
  if (grupo.some((h) => !h.nacimiento)) return grupo;
  const extremo = grupo.map((h) => h.nacimiento!).sort()[orden === 'mayor' ? 0 : grupo.length - 1];
  return grupo.filter((h) => h.nacimiento === extremo);
}

/**
 * D32: el servidor resuelve el nombre o alias que dijo el padre contra SUS hijos de la sesión.
 * Prefiero una pregunta de más que mezclar a dos alumnos: si no queda claro, devuelvo aclaración; si no es su hijo, no encontrado.
 * Nunca recibo ni devuelvo un id que venga del modelo.
 */
export function resolverHijos(ctx: Pick<ContextoAgente, 'hijos'>, consulta?: string | null): ResolucionHijos {
  const hijos = ctx.hijos;
  const q = normalizar(consulta ?? '');
  if (!q) {
    if (hijos.length === 1) return { tipo: 'ok', hijos: [hijos[0]!] };
    if (hijos.length === 0) return { tipo: 'no_encontrado' };
    return { tipo: 'aclaracion', opciones: hijos.map((h) => h.nombre) };
  }
  if (TODOS.has(q)) return hijos.length ? { tipo: 'ok', hijos: [...hijos] } : { tipo: 'no_encontrado' };

  // «Ana y Luis», «Ana, Luis»: cada parte debe resolver a un solo hijo.
  const partes = (consulta ?? '').split(/,|\s+y\s+|\s+e\s+/i).map(normalizar).filter(Boolean);
  const elegidos = new Set<HijoContexto>();
  let ambiguas: HijoContexto[] | null = null;
  for (const p of partes) {
    const tp = p.split(' ');
    const porDescripcion = describe(p, hijos);
    const candidatos = porDescripcion ?? hijos.filter((h) => { const th = tokens(h); return tp.every((t) => th.has(t)); });
    if (candidatos.length === 0) return { tipo: 'no_encontrado' };
    if (candidatos.length > 1) { ambiguas = candidatos; continue; }
    elegidos.add(candidatos[0]!);
  }
  if (ambiguas) return { tipo: 'aclaracion', opciones: ambiguas.map((h) => h.nombre) };
  return { tipo: 'ok', hijos: hijos.filter((h) => elegidos.has(h)) };
}

/**
 * D32: cómo se nombra a cada hijo por su edad entre los hermanos («la mayor», «el menor»), calculado en el servidor. Al modelo le llega esta
 * etiqueta, no la fecha de nacimiento. Sin sexo, sin fecha, con mellizos en el extremo o con un solo hijo no hay etiqueta.
 */
export function etiquetasDeHijos(hijos: readonly HijoContexto[]): Map<HijoContexto, { genero?: 'hijo' | 'hija'; orden?: string }> {
  const out = new Map<HijoContexto, { genero?: 'hijo' | 'hija'; orden?: string }>();
  const fechas = hijos.map((h) => h.nacimiento).filter((f): f is string => !!f).sort();
  const completo = hijos.length > 1 && fechas.length === hijos.length;
  for (const h of hijos) {
    const genero = h.sexo === 'F' ? 'hija' as const : h.sexo === 'M' ? 'hijo' as const : undefined;
    let orden: string | undefined;
    if (completo && genero) {
      const unico = (f: string) => fechas.filter((x) => x === f).length === 1;
      const art = genero === 'hija' ? 'la' : 'el';
      if (h.nacimiento === fechas[0] && unico(fechas[0]!)) orden = `${art} mayor`;
      else if (h.nacimiento === fechas[fechas.length - 1] && unico(fechas[fechas.length - 1]!)) orden = `${art} menor`;
    }
    out.set(h, { genero, orden });
  }
  return out;
}

const escaparRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * D32: K mostró «<nombre de la hija> (el mayor)»: el modelo repite la forma que escribió el padre. Además de decirle en el prompt cómo nombrar a cada
 * hijo, corrijo en el servidor el artículo que va pegado al nombre («Nombre (el mayor)», «Nombre, la menor,»). No toco «el mayor» suelto:
 * sin el nombre al lado no sé de quién habla, y «el mayor de tus hijos» es masculino genérico correcto.
 */
export function concordarGenero(texto: string, hijos: readonly HijoContexto[]): string {
  let r = texto;
  for (const h of hijos) {
    if (!h.sexo) continue;
    const art = h.sexo === 'F' ? 'la' : 'el';
    const nombres = [...new Set([h.nombre, h.nombre.split(/\s+/)[0]!, ...(h.alias ?? [])])].filter((n) => n.length >= 2).sort((a, b) => b.length - a.length);
    const re = new RegExp(`((?<![\\p{L}])(?:${nombres.map(escaparRe).join('|')})(?:\\*\\*)?\\s*[(,]\\s*)(el|la)(\\s+(?:mayor|menor)\\b)`, 'giu');
    r = r.replace(re, (_t, antes: string, a: string, despues: string) => antes + (a[0] === a[0]!.toUpperCase() ? art[0]!.toUpperCase() + art.slice(1) : art) + despues);
  }
  return r;
}
