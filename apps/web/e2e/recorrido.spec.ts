import { expect, test } from '@playwright/test';
import { boton, conCorreo, enlaceDe, irA, otraPersona, revisar } from './ayuda.ts';

conCorreo();

test('de crear una herencia a que alguien acepte la invitación', async ({ page, browser }) => {
  await test.step('Marta entra solo con el teclado', async () => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Entrar' }).press('Enter');
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeFocused();
    await revisar(page);
    await page.keyboard.press('Tab');
    await page.keyboard.type('marta@ejemplo.es');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
    await revisar(page);
    await page.goto(await enlaceDe('marta@ejemplo.es', '/entrar/confirmar'));
    await expect(page).toHaveURL(/confirmar$/);
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Es un dispositivo compartido')).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Todavía no participas')).toBeVisible();
    await revisar(page);
  });

  await test.step('empieza una herencia', async () => {
    await page.getByRole('link', { name: 'Preparar una herencia' }).click();
    await page.getByLabel('Tu nombre').fill('Marta');
    await page.getByLabel('Nombre del reparto').fill('Familia Vidal');
    await page.getByLabel('Nombre de la persona fallecida').fill('Rosa Vidal');
    await page.getByLabel(/Fecha de fallecimiento/).fill('2026-03-02');
    await page.getByLabel('Normativa aplicable').selectOption({ label: 'Galicia' });
    await page.getByLabel('Sí').check();
    await revisar(page);
    await boton(page, 'Continuar').click();
    await expect(page.getByRole('heading', { name: 'Participantes' })).toBeVisible();
  });

  await test.step('añade personas', async () => {
    for (const nombre of ['Ana', 'Bruno', 'Carla']) {
      await boton(page, 'Añadir a una persona').click();
      await page.getByLabel('Nombre').fill(nombre);
      if (nombre !== 'Carla') await page.getByLabel(/^Correo/).fill(`${nombre.toLowerCase()}@ejemplo.es`);
      await boton(page, 'Guardar').click();
      await expect(page.getByRole('heading', { name: nombre })).toBeVisible();
    }
    await boton(page, 'Añadir a una persona').click();
    await page.getByLabel('Nombre').fill('Luis');
    await page.getByLabel(/Representa a otra persona/).check();
    await page.getByLabel('Persona representada').selectOption('Carla');
    await revisar(page);
    await page.getByLabel('No', { exact: true }).check();
    await boton(page, 'Guardar').click();
    await expect(page.getByText('Representa a Carla · Sin correo')).toBeVisible();
    await boton(page, 'Añadir a una persona').click();
    await page.getByLabel('Nombre').fill('Repetida');
    await page.getByLabel(/^Correo/).fill('ana@ejemplo.es');
    await boton(page, 'Guardar').click();
    await expect(page.getByText('Ese correo ya pertenece a otra persona')).toBeVisible();
    await boton(page, 'Cancelar').click();
  });

  await test.step('reparte las cuotas', async () => {
    await page.getByRole('link', { name: 'Siguiente' }).click();
    await page.getByLabel('Cuota de Ana').fill('un tercio');
    await expect(page.getByText('«un tercio» no es válido')).toBeVisible();
    await page.getByLabel('Cuota de Ana').fill('1/3');
    await page.getByLabel('Cuota de Bruno').fill('1/3');
    await expect(page.getByRole('status')).toContainText('Suman 2/3. Falta 1/3.');
    await revisar(page);
    await boton(page, /partes iguales/).click();
    await expect(page.getByRole('status')).toContainText('Las cuotas suman 1.');
    await expect(page.getByRole('link', { name: 'Siguiente' })).toHaveCount(0);
    await boton(page, 'Guardar cuotas').click();
    await expect(page.getByRole('status')).toContainText('Guardado');
    await page.getByRole('link', { name: 'Siguiente' }).click();
    await expect(page.getByRole('heading', { name: 'Bienes', level: 1 })).toBeVisible();
    await page.getByRole('link', { name: 'Siguiente' }).click();
    await expect(page.getByRole('heading', { name: 'Testamento', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Siguiente' }).click();
    await expect(page.getByRole('link', { name: 'El inventario está vacío.' })).toBeVisible();
    await revisar(page);
  });

  await test.step('un cambio hecho en otra ventana no se pisa', async () => {
    const otra = await page.context().newPage();
    await irA(page, 'Cuotas');
    await otra.goto(page.url());
    await otra.getByLabel('Cuota de Ana').fill('1/6');
    await otra.getByLabel('Cuota de Marta').fill('1/6');
    await page.getByLabel('Cuota de Ana').fill('1/2');
    await boton(otra, 'Guardar cuotas').click();
    await expect(otra.getByRole('status')).toContainText('Guardado');
    await boton(page, 'Guardar cuotas').click();
    await expect(page.getByRole('alert')).not.toBeEmpty();
    await expect(page.getByLabel('Cuota de Ana')).toHaveValue('1/6');
    await otra.close();
  });

  const ana = await otraPersona(browser);
  await test.step('Ana recibe la invitación y la acepta', async () => {
    await irA(page, 'Participantes');
    await boton(page, 'Invitar a Ana').click();
    await expect(page.getByText(/Invitación enviada/)).toBeVisible();
    await revisar(page);
    await ana.goto(await enlaceDe('ana@ejemplo.es', '/invitacion'));
    await revisar(ana);
    await boton(ana, 'Continuar').click();
    await expect(ana.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
    await ana.goto(await enlaceDe('ana@ejemplo.es', '/entrar/confirmar'));
    await boton(ana, 'Entrar').click();
    await expect(ana.getByRole('heading', { name: 'Herencia en preparación' })).toBeVisible();
    await expect(ana.getByText('Bruno')).toHaveCount(0);
    await revisar(ana);
  });

  await test.step('alguien ajeno no encuentra el proceso', async () => {
    await irA(page, 'Resumen');
    await expect(page).toHaveURL(/\/procesos\/[^/]+$/);
    await expect(page.getByText('Hereda', { exact: true })).toBeVisible();
    await expect(page.getByText('Coordina · Hereda', { exact: true })).toBeVisible();
    await revisar(page);
    const url = page.url();
    await page.goto(`${url}/actividad`);
    await expect(page.getByText('Ana aceptó la invitación')).toBeVisible();
    await revisar(page);
    const ajena = await otraPersona(browser);
    await ajena.goto('/entrar');
    await ajena.getByLabel('Tu correo').fill('ajena@ejemplo.es');
    await boton(ajena, 'Recibir enlace').click();
    await ajena.goto(await enlaceDe('ajena@ejemplo.es', '/entrar/confirmar'));
    await boton(ajena, 'Entrar').click();
    await expect(ajena.getByText('Todavía no participas')).toBeVisible();
    await ajena.goto(url);
    await expect(ajena.getByText('Esta página no existe')).toBeVisible();
  });

  await test.step('salir cierra la sesión', async () => {
    await boton(ana, 'Ana').click();
    await boton(ana, 'Salir').click();
    await expect(ana).toHaveURL(/entrar$/);
    await ana.goto('/nueva');
    await expect(ana).toHaveURL(/entrar$/);
    await ana.goto('/');
    await expect(ana.getByRole('heading', { name: 'Una herencia, repartida de común acuerdo' })).toBeVisible();
  });
});
