import { expect, test } from '@playwright/test';
import { conCorreo, entrar, enlaceDe, boton, otraPersona } from './ayuda.ts';

conCorreo();

test('el navegador solo ejecuta lo de la propia web, y nadie puede meterla en la suya', async ({ page, request }) => {
  const h = (await request.get('/')).headers();
  expect(h['content-security-policy']).toContain("script-src 'self'");
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  await page.goto('/entrar');
  // Aunque alguien consiguiera colar código en la página, no se ejecutaría ni podría enviar nada fuera
  const r = await page.evaluate(async () => {
    const s = document.createElement('script');
    s.textContent = 'window.colado = true';
    document.body.append(s);
    const parado = new Promise((ok) => document.addEventListener('securitypolicyviolation', (v) => v.effectiveDirective === 'connect-src' && ok(v.blockedURI)));
    await fetch('https://malo.example/').catch(() => {});
    return { colado: 'colado' in window, parado: await parado };
  });
  expect(r).toEqual({ colado: false, parado: 'https://malo.example/' });
});

test('confirmar un cambio de correo exige la sesión de quien lo pidió', async ({ page, browser }) => {
  await entrar(page, 'lola@ejemplo.es');
  await page.goto('/cuenta');
  await boton(page, 'Cambiar correo').click();
  await page.getByLabel('Nuevo correo').fill('lola2@ejemplo.es');
  await boton(page, 'Enviar confirmación').click();
  await expect(page.getByText('Abre el enlace que hemos enviado')).toBeVisible();
  const enlace = await enlaceDe('lola2@ejemplo.es', '/cuenta/correo');
  const otra = await otraPersona(browser);
  await otra.goto(enlace);
  await expect(otra.getByText('Para confirmarlo hace falta tu sesión')).toBeVisible();
  await page.goto(enlace);
  await boton(page, 'Confirmar').click();
  await expect(page.getByRole('heading', { name: 'Correo cambiado' })).toBeVisible();
});
