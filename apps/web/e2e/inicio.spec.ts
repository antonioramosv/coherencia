import { expect, type Page, test } from '@playwright/test';
import { boton, conCorreo, entrar, revisar } from './ayuda.ts';

conCorreo();
const cuentas = (page: Page, quien: string) => page.getByRole('list', { name: 'Cuentas de cada persona' }).getByRole('listitem').filter({ hasText: quien });
const dar = (page: Page, bien: string, a: string) => page.getByRole('group', { name: `Destinatario de ${bien}` }).getByRole('button', { name: a }).click();

test('la página de inicio, sin sesión', async ({ page }) => {
  // No espera a la API: un arranque lento no la retrasa
  await page.route('**/api/yo', () => {});
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('banner').getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar');
  await expect(page.getByRole('banner').getByRole('link', { name: 'Registrarse' })).toHaveAttribute('href', '/registro');
  // La demo la facilita Antonio a quien se la pide
  await expect(page.locator('a[href*="demo"]')).toHaveCount(0);
  await revisar(page);

  await test.step('la rueda acompaña a cada fase', async () => {
    const centro = page.getByRole('status');
    for (const [fase, dice] of [['Inventario', '330.000'], ['Preferencias', 'Confidencial'], ['Propuesta', '40.000'], ['Acuerdo', '3 de 3']]) {
      await page.getByRole('heading', { name: fase, level: 3 }).evaluate((x) => x.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await expect(centro).toContainText(dice);
    }
  });

  await test.step('el simulador del ejemplo hace las cuentas', async () => {
    await page.getByRole('link', { name: 'Simulador' }).click();
    for (const [bien, a] of [['Piso', 'Ana'], ['Finca', 'Bruno'], ['Reloj', 'Bruno'], ['Coche', 'Carla'], ['Joyas', 'Carla'], ['Piano', 'Carla']]) await dar(page, bien, a);
    await expect(cuentas(page, 'Ana')).toContainText(/Aporta\s*40\.000/);
    await expect(cuentas(page, 'Bruno')).toContainText(/Recibe\s*44\.000/);
    await expect(cuentas(page, 'Carla')).toContainText(/Recibe\s*86\.000/);
    await revisar(page);
    await boton(page, 'Vaciar').click();
    await expect(page.getByRole('status')).toContainText('6 bienes');
  });
});

test('con sesión, el inicio son las herencias', async ({ page }) => {
  await entrar(page, 'inicio@ejemplo.es');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mis herencias' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Registrarse' })).toHaveCount(0);
});
