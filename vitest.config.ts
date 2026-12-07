import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const raiz = fileURLToPath(new URL('./', import.meta.url));

export default defineConfig({
  resolve: { alias: { '@/': `${raiz}src/` } },
  test: {
    projects: [
      {
        extends: true,
        test: { name: 'unit', include: ['tests/unit/**/*.test.ts'], environment: 'node' },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts'],
          environment: 'node',
          // Levanta el lms-mock real en un puerto libre y migra la base step_c_test (ver el archivo).
          globalSetup: ['tests/integration/global-setup.ts'],
          // Comparten la base step_c_test y un solo lms-mock: en serie para no pisarse.
          fileParallelism: false,
          testTimeout: 30000,
          hookTimeout: 180000,
        },
      },
      {
        extends: true,
        test: {
          name: 'portal',
          include: ['tests/portal/**/*.test.ts'],
          environment: 'node',
          // Etapa D: lms-mock real propio y la base step_d_test, provisionada con los apoderados de la puerta de pruebas.
          globalSetup: ['tests/portal/global-setup.ts'],
          fileParallelism: false,
          testTimeout: 30000,
          hookTimeout: 180000,
        },
      },
    ],
  },
});
