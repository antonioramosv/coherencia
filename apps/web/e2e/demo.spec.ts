import { expect, test } from '@playwright/test';
import { webDemo } from '../playwright.config.ts';
import { boton, irA, revisar } from './ayuda.ts';

test.use({ baseURL: webDemo });

test('la demo: entrar sin registro, ver la herencia como otra persona y restablecerla', async ({ page, browser }) => {
  const fallos: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('401')) fallos.push(m.text()); });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('El reparto de una herencia, del inventario al acuerdo');
  await expect(page.getByLabel('Tu correo')).toHaveCount(0);
  await revisar(page);
  await boton(page, 'Ver demo').click();
  await expect(page.getByRole('heading', { name: 'Mis herencias' })).toBeVisible();
  await revisar(page);

  // La misma herencia, con otra persona
  await page.getByRole('link', { name: 'Familia Vidal · Alegaciones' }).click();
  await expect(page).toHaveURL(/procesos/);
  const url = page.url();
  await page.getByLabel('Personaje').selectOption('Ana');
  await expect(page.getByRole('button', { name: 'Ana', exact: true })).toBeVisible();
  await expect(page).toHaveURL(url);
  await irA(page, 'Reparto');
  await expect(page.getByText('Piso').first()).toBeVisible();
  await revisar(page);

  // Otra visita no puede abrirla
  const otra = await (await browser.newContext({ baseURL: webDemo })).newPage();
  await otra.goto('/');
  await boton(otra, 'Ver demo').click();
  await expect(otra.getByRole('heading', { name: 'Mis herencias' })).toBeVisible();
  await otra.goto(url);
  await expect(otra.getByText('Esta página no existe').or(otra.getByText('no tienes acceso')).first()).toBeVisible();

  await boton(page, 'Restablecer').click();
  await expect(page).toHaveURL(`${webDemo}/`);
  await expect(page.getByRole('link', { name: 'Familia Vidal · Alegaciones' })).toBeVisible();
  await page.goto(url);
  await expect(page.getByText('Esta página no existe').or(page.getByText('no tienes acceso')).first()).toBeVisible();

  await page.goto('/privacidad');
  await expect(page.getByText('Esta versión es una demo.')).toBeVisible();
  await revisar(page);
  expect(fallos.filter((f) => !f.includes('404'))).toEqual([]);
});
