import { defineConfig } from '@playwright/test';

const PUERTO = Number(process.env.STEP_E2E_PUERTO ?? 3210);
// Con STEP_E2E_BASE_URL (por ejemplo, el demo de scripts/dev.sh en localhost:3000) no levanto servidor propio.
const externo = process.env.STEP_E2E_BASE_URL;

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: externo ?? `http://127.0.0.1:${PUERTO}`,
    // Chrome instalado en la máquina: no descargo navegadores.
    channel: 'chrome',
    headless: true,
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    trace: 'retain-on-failure',
  },
  webServer: externo ? undefined : {
    command: 'node --import tsx tests/e2e/servidor.ts',
    url: `http://127.0.0.1:${PUERTO}/api/salud`,
    timeout: 240_000,
    reuseExistingServer: false,
    env: { STEP_E2E_PUERTO: String(PUERTO) },
    // SIGTERM (no SIGKILL): el servidor del e2e borra su base, su compilación y restaura next-env.d.ts al cerrar.
    gracefulShutdown: { signal: 'SIGTERM', timeout: 20_000 },
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
