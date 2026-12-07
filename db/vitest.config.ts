import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/global-setup.ts"],
    // Todas las pruebas comparten la base step_test: las corro en serie para no pisar datos.
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
