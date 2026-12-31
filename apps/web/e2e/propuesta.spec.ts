import { expect, type Page, test } from '@playwright/test';
import { boton, conCorreo, irA, revisar } from './ayuda.ts';
import { CASO_4_7, preparar } from './familia.ts';

conCorreo();
const columna = (p: Page, nombre: string) => p.getByRole('region', { name: nombre, exact: true });

test('caso A: calcular, ajustar, publicar y verlo', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const { id, paginas: [ana, bruno] } = await preparar(page, browser, { familia: 'Familia Vidal', ...CASO_4_7([40_000, 0, 0]) });
  const CASO_A = { Ana: [['Piso'], /Aporta\s*40\.000/], Bruno: [['Finca', 'Reloj'], /Recibe\s*44\.000/], Carla: [['Coche', 'Joyas', 'Piano'], /Recibe\s*86\.000/] } as const;

  await test.step('Marta calcula el reparto', async () => {
    await revisar(page);
    await page.getByRole('link', { name: 'Preparar la propuesta' }).click();
    await revisar(page);
    await boton(page, 'Calcular el reparto').click();
    for (const [n, [bienes, dinero]] of Object.entries(CASO_A)) {
      const c = columna(page, n);
      await expect(c.getByRole('listitem')).toHaveCount(bienes.length);
      for (const b of bienes) await expect(c.getByText(b, { exact: true })).toBeVisible();
      await expect(c.locator('dl')).toContainText(dinero);
    }
    await revisar(page);
    await ana.goto(`/procesos/${id}/propuesta`);
    await expect(ana.getByText('Recibirás un aviso cuando se publique la propuesta.')).toBeVisible();
  });

  await test.step('mueve bienes con el ratón y con el teclado, y las cuentas cambian', async () => {
    await columna(page, 'Ana').getByText('Piso', { exact: true }).dragTo(columna(page, 'Bruno'));
    await expect(columna(page, 'Bruno').getByText('Piso', { exact: true })).toBeVisible();
    await expect(page.getByText('Bruno aportaría más de lo que indicó.')).toBeVisible();
    await revisar(page);
    await boton(page, 'Mover Piso').press('Enter');
    await boton(page, 'Para Ana').press('Enter');
    await expect(columna(page, 'Ana').getByText('Piso', { exact: true })).toBeVisible();
    await expect(boton(page, 'Mover Piso')).toBeFocused();
    await boton(page, 'Mover Reloj').click();
    await boton(page, 'Para Carla').click();
    await expect(columna(page, 'Carla').locator('dl')).toContainText(/Recibe\s*80\.000/);
    await page.getByLabel('Motivo del ajuste').fill('Bruno prefiere que el reloj lo tenga Carla.');
    await revisar(page);
    await boton(page, 'Publicar la propuesta').click();
    await expect(page.getByText('Calcula de nuevo para preparar otra versión.')).toBeVisible();
  });

  await test.step('segunda versión, la del cálculo', async () => {
    await boton(page, 'Calcular el reparto').click();
    await expect(columna(page, 'Bruno').getByText('Reloj', { exact: true })).toBeVisible();
    await boton(page, 'Publicar la propuesta').click();
    await page.getByRole('link', { name: 'Publicada' }).click();
    await expect(page.getByRole('heading', { name: 'La propuesta', exact: true })).toBeVisible();
    await revisar(page);
  });

  await test.step('Ana ve lo que recibe y por qué, y puede mirar la versión anterior', async () => {
    await ana.goto(`/procesos/${id}`);
    await expect(ana.getByText('Propuesta publicada, en plazo de alegaciones')).toBeVisible();
    await irA(ana, 'Reparto', 'Propuesta');
    await expect(ana.getByRole('heading', { name: /^Recibes Piso y aportas 40\.000/ })).toBeVisible();
    await revisar(ana);
    await boton(ana, 'Versión 1').press('Enter');
    await expect(ana.getByText('Versión sustituida por otra posterior.')).toBeVisible();
    await expect(ana.getByText(/Bruno prefiere que el reloj/)).toBeVisible();
    await revisar(ana);
    await bruno.setViewportSize({ width: 1280, height: 800 });
    await bruno.goto(`/procesos/${id}/propuesta`);
    await expect(bruno.getByRole('heading', { name: /^Recibes Finca y Reloj y 44\.000/ })).toBeVisible();
    await revisar(bruno);
  });
});

test('caso B: faltan 20.000 €, y hay salida', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const { id, paginas: [ana] } = await preparar(page, browser, { familia: 'Familia Soto', ...CASO_4_7([20_000, 20_000, 20_000]) });
  await page.goto(`/procesos/${id}/propuesta`);
  await boton(page, 'Calcular el reparto').click();
  await expect(page.getByRole('heading', { name: 'Todavía no hay un reparto posible' })).toBeVisible();
  await expect(page.getByText(/^Faltan 20\.000\s€$/)).toBeVisible();
  await revisar(page);
  await boton(page, 'Solicitar que revisen su aportación').click();
  await expect(page.getByText(/^Consulta enviada/)).toBeVisible();

  await ana.goto(`/procesos/${id}`);
  await ana.getByRole('link', { name: 'Responder' }).click();
  await ana.getByLabel('Nueva aportación máxima').fill('40.000');
  await revisar(ana);
  await boton(ana, 'Guardar').click();
  await expect(ana.getByText(/^Respuesta registrada/)).toBeVisible();

  await page.reload();
  await expect(page.getByText(/^Los datos han cambiado/)).toBeVisible();
  await boton(page, 'Volver a calcular').click();
  await expect(columna(page, 'Ana').locator('dl')).toContainText(/Aporta\s*40\.000/);
});

test('caso C: dos herencias que solo cuadran juntas', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const { id, paginas: [ana, bruno] } = await preparar(page, browser, {
    familia: 'Familia Rey', herencias: ['Herencia del padre', 'Herencia de la madre'],
    bienes: [['Piso', 'INMUEBLE', 200_000, 0, 'piso.jpg'], ['Casa', 'INMUEBLE', 180_000, 1, 'casa.jpg'], ['Cuenta', 'DINERO', 20_000, 1]],
    personas: [{ nombre: 'Ana', aporta: 0, elige: { Piso: 'MUCHO', Casa: 'GUSTARIA' } }, { nombre: 'Bruno', aporta: 0, elige: { Piso: 'GUSTARIA', Casa: 'MUCHO' } }],
  });
  await page.goto(`/procesos/${id}/propuesta`);
  await boton(page, 'Calcular el reparto').click();
  await expect(columna(page, 'Ana').getByText('Piso', { exact: true })).toBeVisible();
  await expect(columna(page, 'Ana').locator('dl')).toContainText(/Recibe\s*0/);
  await expect(columna(page, 'Bruno').getByText('Casa', { exact: true })).toBeVisible();
  await expect(columna(page, 'Bruno').locator('dl')).toContainText(/Recibe\s*20\.000/);
  await revisar(page);
  await boton(page, 'Publicar la propuesta').click();
  await expect(page.getByText('Calcula de nuevo')).toBeVisible();
  await ana.goto(`/procesos/${id}/propuesta`);
  await expect(ana.getByRole('heading', { name: 'Compensación entre herencias' })).toBeVisible();
  await expect(ana.getByText('Mínimo del grupo')).toHaveCount(0);
  await revisar(ana);
  await bruno.goto(`/procesos/${id}/propuesta`);
  await expect(bruno.getByRole('heading', { name: /^Recibes Casa y 20\.000/ })).toBeVisible();
});
