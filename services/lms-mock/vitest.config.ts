import { defineConfig } from 'vitest/config';
import swc from 'unplugin-swc';

export default defineConfig({
  // D10: Vitest con SWC porque NestJS necesita metadata de decoradores y esbuild no la emite
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['test/**/*.spec.ts'],
    globalSetup: ['test/global-setup.ts'],
    testTimeout: 30000,
    hookTimeout: 60000,
    env: { LMS_SERVICE_KEY: 'clave-solo-para-pruebas' }, // la clave nunca tiene valor por defecto en el código; aquí se inyecta
  },
});
