// R5: registro de idempotencia. Un archivo JSONL local (ignorado por git) en vez de una columna nueva: db/ no se toca en esta etapa.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

export interface Registro {
  ya(clave: string): boolean;
  marcar(clave: string): void;
}

export function registroEnMemoria(): Registro {
  const hechas = new Set<string>();
  return { ya: (k) => hechas.has(k), marcar: (k) => { hechas.add(k); } };
}

/** Marco cada clave APENAS el canal respondió bien (no al final de la corrida): si el correo falla, el reintento no duplica el ticket. */
export function registroEnArchivo(archivo: string, ahora: () => Date = () => new Date()): Registro {
  const hechas = new Set<string>();
  if (existsSync(archivo)) {
    for (const linea of readFileSync(archivo, 'utf8').split('\n')) {
      if (!linea.trim()) continue;
      try { hechas.add((JSON.parse(linea) as { clave: string }).clave); } catch { /* una línea rota no debe tumbar la corrida */ }
    }
  }
  return {
    ya: (k) => hechas.has(k),
    marcar: (k) => {
      if (hechas.has(k)) return;
      mkdirSync(dirname(archivo), { recursive: true });
      appendFileSync(archivo, `${JSON.stringify({ clave: k, en: ahora().toISOString() })}\n`);
      hechas.add(k);
    },
  };
}
