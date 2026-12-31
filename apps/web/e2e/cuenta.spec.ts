import { expect, test } from '@playwright/test';
import { apiDe, aceptar, boton, conCorreo, enlaceDe, entrar, foto, otraPersona, revisar } from './ayuda.ts';

conCorreo();

test('perfil, sesiones, cambio de correo, relevo y eliminar la cuenta', async ({ page, browser }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await entrar(page, 'rosa@ejemplo.es');
  const api = apiDe(page);
  const { id } = await api('POST', 'procesos', { nombre: 'Familia Vidal', miNombre: 'Rosa', herencia: { nombre: 'Herencia de Luis', fallecidoNombre: 'Luis', territorio: 'GALICIA' } });
  const { id: ivan } = await api('POST', `procesos/${id}/participantes`, { nombre: 'Iván', rol: 'HEREDERO', email: 'ivan@ejemplo.es' });
  await api('POST', `procesos/${id}/participantes/${ivan}/invitacion`);
  const otro = await otraPersona(browser);
  await aceptar(otro, 'ivan@ejemplo.es');

  await test.step('las páginas legales se leen sin sesión', async () => {
    const nadie = await otraPersona(browser);
    await nadie.goto('/entrar');
    await nadie.getByRole('link', { name: 'Privacidad' }).click();
    await expect(nadie.getByRole('heading', { name: 'Privacidad' })).toBeVisible();
    await revisar(nadie);
    await nadie.getByRole('link', { name: 'Condiciones de uso' }).click();
    await expect(nadie.getByRole('heading', { name: 'Condiciones de uso' })).toBeVisible();
    await revisar(nadie);
  });

  await test.step('cambia su nombre y su correo', async () => {
    await page.goto('/');
    await boton(page, 'Rosa').click();
    await page.getByRole('link', { name: 'Tu cuenta' }).click();
    await expect(page.getByRole('heading', { name: 'Tu cuenta' })).toBeFocused();
    await revisar(page);
    await page.getByLabel('Nombre').fill('Rosa Vidal');
    await boton(page, 'Guardar').click();
    await expect(page.getByText('Guardado')).toBeVisible();
    await boton(page, 'Cambiar correo').click();
    await page.getByLabel('Nuevo correo').fill('rosa.vidal@ejemplo.es');
    await boton(page, 'Enviar confirmación').click();
    await expect(page.getByText('Abre el enlace que hemos enviado a rosa.vidal@ejemplo.es')).toBeVisible();
    await page.goto(await enlaceDe('rosa.vidal@ejemplo.es', '/cuenta/correo'));
    await boton(page, 'Confirmar').click();
    await expect(page.getByRole('heading', { name: 'Correo cambiado' })).toBeVisible();
    await page.getByRole('link', { name: 'Ir a tu cuenta' }).click();
    await expect(page.getByText('rosa.vidal@ejemplo.es')).toBeVisible();
  });

  await test.step('pone su foto y la quita', async () => {
    await page.locator('input[type=file]').setInputFiles(foto);
    await expect(boton(page, 'Cambiar foto')).toBeVisible();
    await revisar(page);
    await expect.poll(() => page.locator('header button img').evaluate((x: HTMLImageElement) => x.naturalWidth)).toBeGreaterThan(0);
    await boton(page, 'Quitar foto').click();
    await expect(boton(page, 'Añadir foto')).toBeVisible();
    // Pesa más de lo que admite el servidor: se reduce antes de subirla
    const grande = await page.evaluate(() => {
      const l = document.createElement('canvas');
      l.width = l.height = 3000;
      const c = l.getContext('2d')!;
      const d = c.createImageData(3000, 3000);
      for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : (i * 7919) % 251 ^ (Math.random() * 64);
      c.putImageData(d, 0, 0);
      return l.toDataURL('image/png').split(',')[1];
    });
    const buffer = Buffer.from(grande, 'base64');
    expect(buffer.length).toBeGreaterThan(4 * 1024 * 1024);
    await page.locator('input[type=file]').setInputFiles({ name: 'grande.png', mimeType: 'image/png', buffer });
    await expect(boton(page, 'Cambiar foto')).toBeVisible();
    await boton(page, 'Quitar foto').click();
    await expect(boton(page, 'Añadir foto')).toBeVisible();
  });

  await test.step('en un dispositivo compartido la sesión no se queda, y se cierra desde otro', async () => {
    const tableta = await otraPersona(browser);
    await tableta.goto('/entrar');
    await tableta.getByLabel('Tu correo').fill('rosa.vidal@ejemplo.es');
    await boton(tableta, 'Recibir enlace').click();
    await expect(tableta.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
    await tableta.goto(await enlaceDe('rosa.vidal@ejemplo.es', '/entrar/confirmar'));
    await tableta.getByLabel('Es un dispositivo compartido').check();
    await revisar(tableta);
    await boton(tableta, 'Entrar').click();
    await expect(tableta).toHaveURL(/\/$/);
    expect((await tableta.context().cookies()).find((c) => c.name === 'sesion')?.expires).toBe(-1);
    await page.reload();
    await boton(page, /Cerrar la sesión de/).click();
    await expect(boton(page, /Cerrar la sesión de/)).toHaveCount(0);
    await tableta.reload();
    await expect(tableta.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  });

  await test.step('descarga sus datos', async () => {
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Descargar' }).click()]);
    expect(d.suggestedFilename()).toBe('mis-datos-coherencia.json');
  });

  await test.step('pasa la coordinación para poder irse', async () => {
    await boton(page, 'Eliminar la cuenta…').click();
    await expect(page.getByText('antes tiene que coordinarla otra persona')).toBeVisible();
    await expect(boton(page, 'Eliminar mi cuenta')).toHaveCount(0);
    await page.getByLabel(/Pasar la coordinación/).selectOption('Iván');
    await revisar(page);
    await boton(page, 'Ofrecer').click();
    await expect(page.getByText('falta que Iván acepte')).toBeVisible();
    await otro.goto('/cuenta');
    await expect(otro.getByText('Te ofrecen coordinar')).toBeVisible();
    await revisar(otro);
    await boton(otro, 'Aceptar').click();
    await expect(otro.getByText('Te ofrecen coordinar')).toHaveCount(0);
  });

  await test.step('elimina la cuenta desde el correo', async () => {
    // El cambio de correo de hace un momento la protege siete días: Iván sí puede
    await page.reload();
    await boton(page, 'Eliminar la cuenta…').click();
    await boton(page, 'Eliminar mi cuenta').click();
    await expect(page.getByRole('alert').filter({ hasText: 'Has cambiado de correo' })).toBeVisible();
    await otro.getByLabel(/Pasar la coordinación/).waitFor();
    const lucia = await otraPersona(browser);
    await entrar(lucia, 'lucia@ejemplo.es');
    await lucia.goto('/cuenta');
    await boton(lucia, 'Eliminar la cuenta…').click();
    await revisar(lucia);
    await boton(lucia, 'Eliminar mi cuenta').click();
    await lucia.goto(await enlaceDe('lucia@ejemplo.es', '/cuenta/eliminar'));
    await revisar(lucia);
    await boton(lucia, 'Eliminar definitivamente').click();
    await expect(lucia.getByRole('heading', { name: 'Tu cuenta se ha eliminado' })).toBeVisible();
    await lucia.goto('/');
    await expect(lucia.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  });
});
