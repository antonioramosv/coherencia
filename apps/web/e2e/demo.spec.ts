import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import pg from 'pg';
import { DATOS } from '../playwright.config.ts';
import { boton, conCorreo, entrar, irA, revisar } from './ayuda.ts';

conCorreo();
const SECRETO = 'x'.repeat(43);
const ENLACE = `/demo#${SECRETO}`;
// Desde el panel lo crea administracion.spec.ts
test.beforeAll(async () => {
  const db = new pg.Client({ connectionString: DATOS.DATABASE_URL });
  await db.connect();
  await db.query("INSERT INTO enlace_demo (id, nota, hash, secreto, caduca_en) VALUES (gen_random_uuid(), '', $1, '', now() + interval '1 hour')", [createHash('sha256').update(SECRETO).digest('hex')]);
  await db.end();
});

test('la demo: entrar sin registro, ver la herencia como otra persona y restablecerla', async ({ page, browser }) => {
  const fallos: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('401')) fallos.push(m.text()); });
  await page.goto('/demo');
  await expect(page.getByRole('heading', { name: 'Este enlace ya no sirve' })).toBeVisible();
  await revisar(page);
  await page.goto('/privacidad');
  await page.goto(ENLACE);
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

  // Un enlace al acuerdo de un reparto que aún no ha llegado a él lleva al resumen
  await page.goto('/');
  const inventario = await page.getByRole('link', { name: 'Familia Vidal · Inventario' }).getAttribute('href');
  await page.goto(`${inventario}/acuerdo`);
  await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${inventario}$`));

  // Otra visita no puede abrirla
  const otra = await (await browser.newContext()).newPage();
  await otra.goto(ENLACE);
  await expect(otra.getByRole('heading', { name: 'Mis herencias' })).toBeVisible();
  await otra.goto(url);
  await expect(otra.getByText('Esta página no existe').or(otra.getByText('no tienes acceso')).first()).toBeVisible();

  await boton(page, 'Restablecer').click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.getByRole('link', { name: 'Familia Vidal · Alegaciones' })).toBeVisible();
  await page.goto(url);
  await expect(page.getByText('Esta página no existe').or(page.getByText('no tienes acceso')).first()).toBeVisible();

  await page.goto('/privacidad');
  await expect(page.getByText('En la demo no pedimos nombre ni correo')).toBeVisible();
  await revisar(page);

  // Con una cuenta normal abierta, no la cierra sin preguntar
  await page.context().clearCookies();
  await entrar(page, 'demo-real@ejemplo.es');
  await page.goto(ENLACE);
  await expect(page.getByText('Para ver la demo hay que cerrar la sesión de demo-real@ejemplo.es.')).toBeVisible();
  await revisar(page);
  await boton(page, 'Cerrar sesión y ver la demo').click();
  await expect(page.getByLabel('Personaje')).toHaveValue('Marta');
  expect(fallos.filter((f) => !f.includes('404'))).toEqual([]);
});
