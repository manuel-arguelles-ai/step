// Config propia de las pruebas de evals/: la raíz solo incluye tests/**. Misma resolución de «@/» que el resto del proyecto.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const raiz = fileURLToPath(new URL('../', import.meta.url));

export default defineConfig({
  root: raiz,
  resolve: { alias: { '@/': `${raiz}src/` } },
  test: { include: ['evals/tests/**/*.test.ts'], environment: 'node' },
});
