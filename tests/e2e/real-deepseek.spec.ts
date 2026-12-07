// Corrida real con DeepSeek por la puerta de pruebas, contra el demo de scripts/dev.sh (STEP_TEST_AUTH=1).
// Solo corre con STEP_E2E_REAL=1 y STEP_E2E_BASE_URL; no forma parte del verde automático (cuesta tokens y depende de la red).
//   STEP_E2E_REAL=1 STEP_E2E_BASE_URL=http://127.0.0.1:3000 npx playwright test real-deepseek
import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

test.skip(process.env.STEP_E2E_REAL !== '1', 'solo con STEP_E2E_REAL=1');

test('una pregunta real con DeepSeek, con cifras deterministas y rastro', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/entrar/prueba');
  await page.locator('[data-persona="apoderado-01"]').click();
  await expect(page.getByRole('heading', { level: 1, name: /^Hola,/ })).toBeVisible();
  const nombre = (await page.locator('article h2').first().innerText()).split(/\s+/)[0]!;

  await page.goto('/chat');
  const pregunta = `¿Cómo va la asistencia de ${nombre} y cuál es su promedio?`;
  await page.getByLabel('Escribe tu pregunta').fill(pregunta);
  await page.getByLabel('Escribe tu pregunta').press('Enter');
  const rastro = page.getByText(/^Ref\. [0-9a-f]{8}/);
  await expect(rastro).toBeVisible({ timeout: 150_000 });
  const respuesta = await page.locator('main ol > li').last().innerText();
  const traza = await rastro.getAttribute('title');
  await page.screenshot({ path: join(process.cwd(), 'docs/evidencia/capturas/chat-deepseek-1440.png'), fullPage: true });
  writeFileSync(join(process.cwd(), 'docs/evidencia/portal-deepseek.json'), JSON.stringify({ pregunta, respuesta, traza, fecha: new Date().toISOString() }, null, 2));
  expect(respuesta).toMatch(/%/);
  expect(respuesta).not.toMatch(/No pude responder/);
});
