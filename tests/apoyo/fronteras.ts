// Verificación de fronteras entre módulos: un importe cruza la frontera si apunta a algo dentro de src/modules/<otro>/ que no sea su index.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const IMPORTE = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|\bvi\.mock\(\s*)['"]([^'"]+)['"]/g;
const EXTENSIONES = /\.(ts|tsx|mts|cts)$/;

function moduloDe(ruta: string, raiz: string): { modulo: string; resto: string } | undefined {
  const partes = relative(raiz, ruta).split(sep);
  if (partes[0] !== 'src' || partes[1] !== 'modules' || !partes[2]) return undefined;
  return { modulo: partes[2], resto: partes.slice(3).join('/') };
}

/** true si `especificador`, importado desde `archivo`, entra en la carpeta interna de un módulo ajeno. */
export function cruzaFrontera(archivo: string, especificador: string, raiz: string): boolean {
  let destino: string;
  if (especificador.startsWith('@/')) destino = join(raiz, 'src', especificador.slice(2));
  else if (especificador.startsWith('.')) destino = resolve(dirname(archivo), especificador);
  else return false; // paquetes de node_modules
  const dst = moduloDe(destino, raiz);
  if (!dst) return false;
  if (moduloDe(archivo, raiz)?.modulo === dst.modulo) return false;
  return !['', 'index', 'index.ts', 'index.tsx'].includes(dst.resto);
}

function archivos(dir: string): string[] {
  let salida: string[] = [];
  let entradas: string[];
  try { entradas = readdirSync(dir); } catch { return []; }
  for (const e of entradas) {
    if (e === 'node_modules' || e.startsWith('.')) continue;
    const p = join(dir, e);
    if (statSync(p).isDirectory()) salida = salida.concat(archivos(p));
    else if (EXTENSIONES.test(e)) salida.push(p);
  }
  return salida;
}

/** Lista `archivo -> especificador` de cada importe que cruza una frontera en las carpetas dadas. */
export function violacionesDeFrontera(raiz: string, carpetas: string[]): string[] {
  const malas: string[] = [];
  for (const c of carpetas) {
    for (const archivo of archivos(join(raiz, c))) {
      for (const m of readFileSync(archivo, 'utf8').matchAll(IMPORTE)) {
        if (cruzaFrontera(archivo, m[1], raiz)) malas.push(`${relative(raiz, archivo)} -> ${m[1]}`);
      }
    }
  }
  return malas;
}
