// Formatos de fecha y número en español de Perú, compartidos por las páginas y por los textos que arma el servidor.
// Las fechas AAAA-MM-DD se leen a mediodía UTC para que la zona horaria no cambie el día.
const aFecha = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);

export const fechaLarga = (iso: string) =>
  new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: iso.length === 10 ? 'UTC' : 'America/Lima' }).format(aFecha(iso));

export const fechaCorta = (iso: string) =>
  new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', timeZone: iso.length === 10 ? 'UTC' : 'America/Lima' }).format(aFecha(iso)).replace('.', '');

export const fechaHora = (iso: string) =>
  new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' }).format(aFecha(iso)).replace('.', '');

// CLDR da punto decimal para es-PE (Node y Chrome muestran «15.8»); en el portal uso coma en todo lo que ve el padre (ver decimalesConComa).
export const numero = (x: number) => new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1, useGrouping: false }).format(x).replace('.', ',');

/** «martes 6 de octubre»: la forma que va dentro de una frase del chat (la de las tarjetas lleva coma: «martes, 6 de octubre»). */
export const fechaEnFrase = (iso: string) => fechaLarga(iso).replace(',', '');

const ISO = /(?<![\d-])(\d{4})-(\d{2})-(\d{2})(?![\d-])/g;
const esFechaValida = (a: number, m: number, d: number) => {
  const x = new Date(Date.UTC(a, m - 1, d));
  return x.getUTCFullYear() === a && x.getUTCMonth() === m - 1 && x.getUTCDate() === d;
};

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const sinTildes = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const DIA_ESCRITO = /\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo),?\s+(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(\s+(?:de|del)\s+(\d{4}))?/giu;

/**
 * Juez de diseño 2: el padre nunca lee AAAA-MM-DD. Le pedí al modelo que copiara la fecha ISO y la convierto yo, porque cuando le pedí
 * escribirla legible inventó el día de la semana (DeepSeek: «lunes 15 de octubre de 2026», que es jueves). Por eso aquí hago dos cosas
 * sobre el texto final: cada fecha ISO válida pasa a «jueves 15 de octubre», y un día de la semana escrito por el modelo que no
 * coincide con su fecha se corrige. Sin año, tomo el de `hoy` (Lima) y, si así quedara en el futuro, el anterior.
 * Descarté quitar las fechas ISO de las salidas de las herramientas: el modelo las necesita exactas para volver a llamarlas.
 */
export function fechasLegibles(texto: string, hoy?: string): string {
  const conMayuscula = (f: string, previo: string) => (/(^|[.!?¿¡\n]\s*)$/.test(previo) ? f[0]!.toUpperCase() + f.slice(1) : f);
  // Un día de la semana que el modelo puso delante de la fecha ISO («el martes 2026-10-06») lo quito: lo escribo yo, bien.
  const conIso = texto.replace(new RegExp(`(?:\\b(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo),?\\s+)?${ISO.source}`, 'giu'),
    (todo: string, a: string, m: string, d: string, pos: number) => {
      if (!esFechaValida(+a, +m, +d)) return todo;
      const iso = `${a}-${m}-${d}`;
      const anio = hoy && a !== hoy.slice(0, 4) ? ` de ${a}` : '';
      return conMayuscula(fechaEnFrase(iso) + anio, texto.slice(0, pos));
    });
  if (!hoy) return conIso;
  return conIso.replace(DIA_ESCRITO, (todo: string, dia: string, n: string, mes: string, _resto: string | undefined, anioTxt: string | undefined) => {
    const m = sinTildes(mes) === 'setiembre' ? 9 : MESES.indexOf(sinTildes(mes)) + 1;
    const d = Number(n);
    let anio = anioTxt ? Number(anioTxt) : Number(hoy.slice(0, 4));
    const iso = (a: number) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (!anioTxt && iso(anio) > hoy) anio -= 1;
    if (!esFechaValida(anio, m, d)) return todo;
    const correcto = DIAS[new Date(Date.UTC(anio, m - 1, d)).getUTCDay()]!;
    if (sinTildes(dia) === sinTildes(correcto)) return todo;
    const nuevo = dia[0] === dia[0]!.toUpperCase() ? correcto[0]!.toUpperCase() + correcto.slice(1) : correcto;
    return nuevo + todo.slice(dia.length);
  });
}

/**
 * K mostró «96.2 %» en el chat y «15.8» en las tarjetas mientras el resto del texto usa coma («90,0 %»). Lo que ve el padre va con coma decimal.
 * Cambio solo un punto entre dígitos con una o dos cifras decimales: «1.500» (miles), «v2.1» (versión) y las fechas no se tocan.
 * También separo el «%» del número, como en las tarjetas.
 */
export function decimalesConComa(texto: string): string {
  return texto
    .replace(/(?<![\p{L}\d.,])(\d{1,3})\.(\d{1,2})(?![\d]|\.\d)/gu, '$1,$2')
    .replace(/(\d)%/g, '$1 %');
}
