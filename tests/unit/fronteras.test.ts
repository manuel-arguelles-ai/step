// Fronteras entre módulos (AGENTS.md): cada src/modules/<modulo> expone solo su index.ts. La prueba recorre el código real y falla
// si alguien importa la carpeta interna de otro módulo; los casos sintéticos fijan qué cuenta como violación.
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cruzaFrontera, violacionesDeFrontera } from '../apoyo/fronteras';

const RAIZ = resolve(import.meta.dirname, '../..');
const en = (ruta: string) => resolve(RAIZ, ruta);

describe('cruzaFrontera', () => {
  it('rechaza importar la carpeta interna de otro módulo, con alias o con ruta relativa', () => {
    expect(cruzaFrontera(en('src/app/page.tsx'), '@/modules/agent/bucle', RAIZ)).toBe(true);
    expect(cruzaFrontera(en('src/modules/portal/vista.ts'), '../agent/bucle', RAIZ)).toBe(true);
    expect(cruzaFrontera(en('tests/unit/x.test.ts'), '../../src/modules/lms/cliente', RAIZ)).toBe(true);
  });

  it('acepta el index del otro módulo y los archivos internos del propio', () => {
    expect(cruzaFrontera(en('src/app/page.tsx'), '@/modules/agent', RAIZ)).toBe(false);
    expect(cruzaFrontera(en('src/app/page.tsx'), '@/modules/agent/index', RAIZ)).toBe(false);
    expect(cruzaFrontera(en('src/modules/agent/bucle.ts'), './herramientas', RAIZ)).toBe(false);
    expect(cruzaFrontera(en('src/modules/lms/index.ts'), '../../../contracts/lms', RAIZ)).toBe(false);
    expect(cruzaFrontera(en('src/app/page.tsx'), 'zod', RAIZ)).toBe(false);
  });
});

describe('código del repositorio', () => {
  it('ningún archivo importa la carpeta interna de otro módulo', () => {
    expect(violacionesDeFrontera(RAIZ, ['src', 'tests', 'scripts', 'evals'])).toEqual([]);
  });
});
