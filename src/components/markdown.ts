// Markdown mínimo de las respuestas del asistente, separado en bloques. Función pura (sin React) para poder probarla sin navegador.
export type Bloque =
  | { tipo: 'parrafo' | 'titulo'; texto: string }
  | { tipo: 'lista'; ordenada: boolean; items: string[] }
  | { tipo: 'tabla'; cabecera: string[]; filas: string[][] };

const SEPARADOR = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const celdas = (l: string) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

/**
 * K mostró las tablas del modelo con los «|» y «|---|» crudos. Las reconozco aquí (cabecera, separador y filas, como en GFM) en vez de
 * instalar una librería de markdown: el formato que usa el modelo es chico y así el texto nunca se inyecta como HTML.
 * Una tabla necesita la línea separadora debajo de la cabecera; una barra suelta en una frase sigue siendo texto.
 */
export function bloquesMarkdown(texto: string): Bloque[] {
  const bloques: Bloque[] = [];
  const lineas = texto.split('\n').map((l) => l.trimEnd());
  let lista: { ordenada: boolean; items: string[] } | null = null;
  const cerrarLista = () => { if (lista) bloques.push({ tipo: 'lista', ...lista }); lista = null; };
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i]!;
    if (l.includes('|') && SEPARADOR.test(lineas[i + 1] ?? '') && !SEPARADOR.test(l)) {
      cerrarLista();
      const cabecera = celdas(l);
      const filas: string[][] = [];
      i += 2;
      while (i < lineas.length && lineas[i]!.includes('|') && lineas[i]!.trim()) {
        const f = celdas(lineas[i]!);
        filas.push(cabecera.map((_, k) => f[k] ?? ''));
        i++;
      }
      i--;
      bloques.push({ tipo: 'tabla', cabecera, filas });
      continue;
    }
    const vin = l.match(/^\s*[-*•]\s+(.*)$/);
    const num = l.match(/^\s*\d+[.)]\s+(.*)$/);
    if (vin || num) {
      const ordenada = !!num;
      if (lista && lista.ordenada !== ordenada) cerrarLista();
      lista ??= { ordenada, items: [] };
      lista.items.push((vin ?? num)![1]!);
      continue;
    }
    cerrarLista();
    if (!l.trim()) continue;
    const titulo = l.match(/^#{1,4}\s+(.*)$/);
    bloques.push(titulo ? { tipo: 'titulo', texto: titulo[1]! } : { tipo: 'parrafo', texto: l });
  }
  cerrarLista();
  return bloques;
}
