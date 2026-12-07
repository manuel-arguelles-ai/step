// Recorrido del demo con la puerta de pruebas (D41) y el modelo simulado: apoderado-01 ve a sus dos hijos, pregunta, confirma una
// justificación y la ve pendiente; secretaría la aprueba y el padre la ve aprobada. Deja capturas de 390 y 1440 px.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const CAPTURAS = join(process.cwd(), 'docs/evidencia/capturas');
mkdirSync(CAPTURAS, { recursive: true });

async function capturar(page: Page, nombre: string) {
  for (const [ancho, alto] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width: ancho, height: alto });
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(CAPTURAS, `${nombre}-${ancho}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function entrarComo(page: Page, persona: string) {
  await page.goto('/entrar');
  await page.getByRole('link', { name: 'Entrar con una persona simulada' }).click();
  await expect(page.getByRole('heading', { name: 'Entrar con una persona simulada' })).toBeVisible();
  await page.locator(`[data-persona="${persona}"]`).click();
}

test.describe.configure({ mode: 'serial' });
// Motivo único por corrida: así la prueba no se confunde con solicitudes de corridas anteriores sobre el mismo servidor.
const MOTIVO = `una cita médica en la posta ${Date.now().toString(36)}`;

test('el apoderado ve a sus hijos, pregunta, confirma una justificación y secretaría la aprueba', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Hallazgo 6 de QA D: la CSP no puede romper la app. Cualquier bloqueo del navegador sale en consola como «Content Security Policy».
  const bloqueos: string[] = [];
  page.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) bloqueos.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => { if (/Content Security Policy/i.test(e.message)) bloqueos.push(e.message.slice(0, 200)); });

  // 1. Entrar como apoderado-01 (dos hijos) por la puerta de pruebas.
  await entrarComo(page, 'apoderado-01');
  await expect(page.getByRole('heading', { level: 1, name: /^Hola,/ })).toBeVisible();
  await expect(page.getByText('Sesión de prueba').first()).toBeVisible();
  const hijos = page.locator('article');
  await expect(hijos).toHaveCount(2);
  // Spec 015: la libreta. «Atender ahora» con una frase por hijo (misma definición de faltas que el agente), leyenda con palabras y fichas.
  await expect(page.getByRole('heading', { name: 'Atender ahora' })).toBeVisible();
  // R13: frase simple por hijo y la cuenta de faltas del año desglosada en la tarjeta (las partes suman el total).
  await expect(page.getByText(/^.+ aprueba (sus? \d* ?cursos?|\d+ de \d+ cursos)[ .]/).first()).toBeVisible();
  await expect(page.getByText(/^(\d+ faltas? en el año: .+|Sin faltas en el año)$/).first()).toBeVisible();
  // Corrección 27-nov: la leyenda existe dos veces (plegable en el celular, fija desde 1024 px); solo una se ve.
  await expect(page.getByText('Faltó a examen sin justificar').locator('visible=true')).toBeVisible();
  await expect(page.getByText('Asistencia en el año').first()).toBeVisible();
  await expect(page.getByText(/^Conducta/).first()).toBeVisible();
  // Cada ficha es un botón con su texto completo; tocarla abre el detalle con tipo y fecha.
  const ficha = hijos.first().getByRole('button', { name: /: \d+ de 20$/ }).first();
  await ficha.click();
  const detalle = page.getByRole('dialog');
  await expect(detalle).toBeVisible();
  await expect(detalle.getByText(/^(Práctica|Examen) \(/)).toBeVisible();
  await expect(detalle.getByText(/de 20 · /)).toBeVisible();
  await detalle.getByRole('button', { name: 'Cerrar' }).click();
  await expect(detalle).toBeHidden();
  // La falta del examen del 18 de noviembre ya está en revisión en la semilla (D31): ficha gris con su etiqueta, no una X.
  await expect(hijos.first().getByRole('button', { name: /justificación en revisión(\. Es la más reciente\.)?$/ }).first()).toBeVisible();
  await capturar(page, 'inicio');

  // 2. Preguntar en el chat sin nombrar al hijo: con dos hijos, el asistente pide aclarar (D32).
  await page.getByRole('link', { name: 'Asistente', exact: true }).click();
  await expect(page.getByRole('heading', { name: '¿En qué te ayudo hoy?' })).toBeVisible();
  await page.getByLabel('Escribe tu pregunta').fill('¿Cómo va la asistencia?');
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(page.getByText(/¿De quién quieres consultar\?/)).toBeVisible();
  await page.getByRole('button', { name: 'Ambos' }).click();
  await expect(page.getByText(/La asistencia de .+ es de [\d.,]+ %/).first()).toBeVisible();

  // 3. Justificar una falta desde la tarjeta del hijo: el chat solo PROPONE; se envía con el clic del padre.
  await page.getByRole('link', { name: 'Inicio', exact: true }).click();
  // R13: «Justificar faltas (N)» lista cada falta con lo que perdió ese día; tomo la más reciente y la pido por el chat.
  await page.getByRole('button', { name: /^Justificar faltas \(\d+\)$/ }).first().click();
  const lista = page.getByRole('dialog').filter({ hasText: 'sin justificar' });
  await expect(lista).toBeVisible();
  const nombre = (await lista.getByRole('heading').first().innerText()).replace(/^Faltas de (.+) sin justificar$/, '$1');
  const fecha = (await lista.getByRole('listitem').first().locator('p').first().innerText()).toLowerCase();
  await expect(lista.getByRole('button', { name: 'Justificar', exact: true }).first()).toBeVisible();
  await lista.getByRole('button', { name: 'Cerrar' }).click();
  await page.getByRole('link', { name: 'Asistente', exact: true }).click();
  const campo = page.getByLabel('Escribe tu pregunta');
  // El modelo simulado entiende la fecha tal como la muestra la interfaz («martes, 6 de octubre»): se envía sin traducirla a ISO.
  await campo.fill(`Quiero justificar la falta de ${nombre} del ${fecha} por ${MOTIVO}`);
  await campo.press('Enter');
  const enviar = page.getByRole('button', { name: 'Enviar solicitud a secretaría' });
  await expect(enviar).toBeVisible();
  await expect(page.getByText('Solicitud de justificación · por confirmar')).toBeVisible();
  await capturar(page, 'chat');
  await enviar.dblclick(); // doble clic a propósito: una sola solicitud
  await expect(page.getByRole('status').filter({ hasText: 'pendiente' })).toBeVisible();

  // 4. Verla pendiente en «Mis solicitudes» (una sola, pese al doble clic).
  await page.getByRole('link', { name: 'Mis solicitudes', exact: true }).click();
  const item = page.getByRole('listitem').filter({ hasText: MOTIVO });
  await expect(item).toHaveCount(1);
  await expect(item.getByText('Pendiente')).toBeVisible();
  await capturar(page, 'solicitudes');

  // 5. Secretaría la aprueba con comentario.
  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page.getByRole('heading', { name: 'Ingresa al portal' })).toBeVisible();
  await entrarComo(page, 'secretaria');
  await expect(page.getByRole('heading', { name: 'Justificaciones por revisar' })).toBeVisible();
  const tarjeta = page.getByRole('listitem').filter({ hasText: MOTIVO });
  await expect(tarjeta).toHaveCount(1);
  await capturar(page, 'secretaria');
  await tarjeta.getByLabel('Comentario para el apoderado').fill('Constancia de la posta recibida. Falta justificada.');
  await tarjeta.getByRole('button', { name: 'Aprobar' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: MOTIVO })).toHaveCount(0);

  // 6. El padre la ve aprobada, con el comentario de secretaría.
  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page.getByRole('heading', { name: 'Ingresa al portal' })).toBeVisible();
  await entrarComo(page, 'apoderado-01');
  await page.getByRole('link', { name: 'Mis solicitudes', exact: true }).click();
  const aprobada = page.getByRole('listitem').filter({ hasText: MOTIVO });
  await expect(aprobada.getByText('Aprobada')).toBeVisible();
  await expect(aprobada.getByText(/Constancia de la posta recibida/)).toBeVisible();
  expect(bloqueos, 'bloqueos de la CSP en el navegador').toEqual([]);
});

test('las respuestas llevan CSP, X-Frame-Options, nosniff y Referrer-Policy, y no x-powered-by', async ({ request }) => {
  for (const ruta of ['/entrar', '/api/salud']) {
    const r = await request.get(ruta);
    const h = r.headers();
    expect(h['content-security-policy'], ruta).toContain("frame-ancestors 'none'");
    expect(h['x-frame-options'], ruta).toBe('DENY');
    expect(h['x-content-type-options'], ruta).toBe('nosniff');
    expect(h['referrer-policy'], ruta).toBe('strict-origin-when-cross-origin');
    expect(h['x-powered-by'], ruta).toBeUndefined();
  }
});

test('la puerta responde con personas solo desde esta máquina y sin correos', async ({ request }) => {
  const r = await request.get('/api/prueba');
  expect(r.status()).toBe(200);
  expect(await r.text()).not.toContain('@');
});
