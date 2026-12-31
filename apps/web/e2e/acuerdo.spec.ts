import { type Browser, expect, type Page, test } from '@playwright/test';
import { apiDe, boton, conCorreo, entrar, irA, revisar } from './ayuda.ts';
import { CASO_4_7, preparar } from './familia.ts';

conCorreo();
const pestana = (p: Page, name: string) => p.getByRole('navigation', { name: /^Secciones de/ }).getByRole('link', { name: new RegExp(`^${name}`) });
const publicada = async (page: Page, browser: Browser, familia: string, regla?: object) => {
  const f = await preparar(page, browser, { familia, regla, ...CASO_4_7([40_000, 0, 0]) });
  const api = apiDe(page);
  await api('POST', `procesos/${f.id}/propuesta/calcular`, {});
  const { borrador } = await api('GET', `procesos/${f.id}/propuesta/taller`);
  await api('POST', `procesos/${f.id}/propuesta/publicar`, { version: borrador.version });
  await page.goto(`/procesos/${f.id}`);
  return f;
};

test('intercambio, puesta en común, respuestas y cierre', async ({ page, browser }) => {
  test.setTimeout(240_000);
  const { id, paginas: [ana, bruno, carla] } = await publicada(page, browser, 'Familia Lago');
  const acuerdo = `/procesos/${id}/acuerdo`;

  await test.step('mientras se alega, cada persona ve qué toca', async () => {
    await ana.goto(`/procesos/${id}`);
    await expect(ana.getByRole('heading', { name: 'Propuesta publicada, en plazo de alegaciones' })).toBeVisible();
    await revisar(ana);
    await irA(ana, 'Reparto', 'Acuerdo');
    await expect(ana.getByRole('heading', { name: /^Recibes Piso y aportas 40\.000/ })).toBeVisible();
    await expect(boton(ana, 'Aceptar la propuesta')).toHaveCount(0);
    await revisar(ana);
  });

  await test.step('Bruno propone un intercambio a Carla y ella acepta', async () => {
    await bruno.setViewportSize({ width: 1280, height: 800 });
    await bruno.goto(acuerdo);
    await pestana(bruno, 'Intercambios').click();
    await bruno.getByLabel('Persona').selectOption('Carla');
    await bruno.getByLabel(/^Reloj/).check();
    await bruno.getByLabel(/^Joyas/).check();
    await expect(bruno.getByRole('heading', { name: 'Resultado' })).toBeVisible();
    await expect(bruno.getByRole('status')).toContainText(/Recibe\s41\.000/);
    await revisar(bruno);
    await boton(bruno, 'Enviar la propuesta').click();
    await expect(bruno.getByText('Pendiente de respuesta')).toBeVisible();
    await ana.goto(`${acuerdo}?ver=intercambios`);
    await expect(ana.getByText('No hay intercambios.')).toBeVisible();

    await carla.goto(`/procesos/${id}`);
    await boton(carla, /^Avisos/).click();
    await carla.getByRole('link', { name: 'Responder a un intercambio' }).click();
    await expect(carla.getByRole('heading', { name: 'Bruno entrega Reloj y Carla entrega Joyas' })).toBeVisible();
    await revisar(carla);
    await carla.getByRole('button', { name: 'Aceptar', exact: true }).click();
    await expect(carla.getByText('Acordado')).toBeVisible();
  });

  await test.step('Marta lo incorpora y convoca una puesta en común', async () => {
    await page.goto(`${acuerdo}?ver=intercambios`);
    await revisar(page);
    await boton(page, 'Publicar con los cambios').click();
    await expect(boton(page, 'Publicar con los cambios')).toHaveCount(0);
    await page.goto(`${acuerdo}?ver=encuentro`);
    await page.getByLabel('Día y hora').fill('2027-01-15T18:00');
    await page.getByLabel('Lugar').fill('En casa de Ana');
    await revisar(page);
    await boton(page, 'Convocar').click();
    await expect(page.getByText('En casa de Ana')).toBeVisible();
    await ana.goto(`${acuerdo}?ver=encuentro`);
    await expect(ana.getByRole('heading', { name: /viernes, 15 de enero, 18:00/i })).toBeVisible();
    await revisar(ana);
  });

  await test.step('en ella se mueve un bien, se ven las cuentas y queda un resumen', async () => {
    await boton(page, 'Iniciar').click();
    const columna = (n: string) => page.getByRole('region', { name: n, exact: true });
    await page.getByLabel('Destinatario de Piano').selectOption('Ana');
    await expect(columna('Ana').getByText('Piano', { exact: true })).toBeVisible();
    await expect(columna('Ana')).toContainText(/Aporta\s43\.000/);
    await page.getByRole('checkbox', { name: 'Ana', exact: true }).check();
    await page.getByRole('checkbox', { name: 'Bruno', exact: true }).check();
    await page.getByLabel('Acta').fill('Ana toca el piano y todos preferimos que siga sonando.');
    await revisar(page);
    await boton(page, 'Guardar y publicar los cambios').click();
    await expect(page.getByText('Asistieron Ana y Bruno')).toBeVisible();
    await ana.reload();
    await expect(ana.getByText(/Ana toca el piano/)).toBeVisible();
    await ana.getByRole('link', { name: /^Ver la versión 3/ }).click();
    await expect(ana.getByRole('heading', { name: /^Recibes Piso y Piano y aportas 43\.000/ })).toBeVisible();
  });

  await test.step('se pide la aceptación; Ana acepta y Bruno alega', async () => {
    await pestana(page, 'Acuerdo').click();
    await revisar(page);
    await boton(page, 'Solicitar la aceptación').click();
    await expect(page.getByRole('heading', { name: 'Respuestas' })).toBeVisible();
    await ana.goto(`/procesos/${id}`);
    await ana.getByRole('link', { name: 'Responder' }).click();
    await revisar(ana);
    await boton(ana, 'Aceptar la propuesta').click();
    await expect(ana.getByRole('heading', { name: 'Aceptar la versión 3' })).toBeVisible();
    await revisar(ana);
    await ana.getByLabel('Acepto esta propuesta como base para formalizarla').check();
    await boton(ana, /^Confirmar$/).click();
    await expect(ana.getByText('Has aceptado esta propuesta.')).toBeVisible();
    await expect(ana.getByText('Ha aceptado 1 persona de 3')).toBeVisible();
    await revisar(ana);

    await bruno.goto(acuerdo);
    await boton(bruno, 'Alegar').click();
    await bruno.getByLabel('Cambio que propones y motivo').fill('La finca vale menos.');
    await bruno.getByLabel('Piso, para Ana').check();
    await revisar(bruno);
    await boton(bruno, 'Enviar la alegación').click();
    await expect(bruno.getByText('Has alegado sobre esta propuesta.')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('link', { name: 'Hay 1 alegación sin resolver' })).toBeVisible();
    await revisar(page);
  });

  await test.step('Bruno la retira y acepta, Carla también, y se cierra', async () => {
    await bruno.getByRole('link', { name: 'Ver tu alegación' }).click();
    await boton(bruno, 'Retirar la alegación').or(bruno.getByText('Retirar la alegación')).first().click();
    await bruno.getByLabel('Motivo de la retirada').fill('Ya lo hemos hablado.');
    await boton(bruno, 'Retirar').click();
    await bruno.goto(acuerdo);
    for (const x of [bruno, carla]) {
      await x.goto(acuerdo);
      await boton(x, x === bruno ? 'Cambiar y aceptar' : 'Aceptar la propuesta').click();
      await x.getByLabel('Acepto esta propuesta como base para formalizarla').check();
      await boton(x, /^Confirmar$/).click();
      await expect(x.getByText('Has aceptado esta propuesta.')).toBeVisible();
    }
    await page.reload();
    await revisar(page);
    await boton(page, 'Cerrar el reparto').click();
    await expect(page.getByRole('heading', { name: 'El reparto está cerrado' })).toBeVisible();
    await revisar(page);
    await ana.goto(`/procesos/${id}`);
    await revisar(ana);
    const [archivo] = await Promise.all([ana.waitForEvent('download'), ana.getByRole('link', { name: 'Descargar el documento' }).click()]);
    expect(archivo.suggestedFilename()).toBe('reparto.pdf');
    if (process.env.CAPTURAS) await archivo.saveAs(`${process.env.CAPTURAS}/reparto.pdf`);
    await irA(page, 'Resumen', 'Actividad');
    await expect(page.getByText('Marta cerró el reparto')).toBeVisible();
  });
});

test('pausa, sin acuerdo y contador-partidor', async ({ page, browser }) => {
  test.setTimeout(150_000);
  const { id, paginas: [ana] } = await publicada(page, browser, 'Familia Pena', { hayTestamento: true, regla: 'CONTADOR_PARTIDOR', reglaDecide: 'Luisa Pérez' });
  await boton(page, 'Poner en pausa').click();
  await page.getByLabel('Motivo').fill('Esperamos una tasación.');
  await revisar(page);
  await boton(page, 'Poner en pausa').click();
  await expect(page.getByRole('heading', { name: 'El reparto está en pausa' })).toBeVisible();
  await revisar(page);
  await ana.goto(`/procesos/${id}`);
  await expect(ana.getByText('Esperamos una tasación.')).toBeVisible();
  await expect(boton(ana, 'Retomar el reparto')).toHaveCount(0);
  await boton(page, 'Retomar el reparto').click();

  await irA(page, 'Reparto', 'Acuerdo');
  await expect(page.getByText('Decide Luisa Pérez')).toBeVisible();
  await boton(page, 'Solicitar la aceptación').click();
  await expect(page.getByText('Todavía no se cumple la regla de cierre.')).toBeVisible();
  await irA(page, 'Resumen');
  await boton(page, 'Terminar sin acuerdo').click();
  await page.getByLabel('Motivo').fill('Seguiremos por otra vía.');
  await boton(page, 'Terminar sin acuerdo').click();
  await expect(page.getByRole('heading', { name: 'El reparto terminó sin acuerdo' })).toBeVisible();
  await revisar(page);
  await ana.reload();
  await expect(ana.getByRole('link', { name: 'Descargar el documento' })).toBeVisible();
});

test('la regla de cierre y quien no tiene cuota', async ({ page }) => {
  await entrar(page, 'marta.regla@ejemplo.es');
  await page.goto('/nueva');
  await page.getByLabel('Tu nombre').fill('Marta');
  await page.getByLabel('Nombre del reparto').fill('Familia Seoane');
  await page.getByLabel('Nombre de la persona fallecida').fill('Rosa');
  const regla = page.getByLabel('Regla de cierre');
  await expect(regla).toHaveValue('ACUERDO_DE_TODOS');
  await expect(regla.getByRole('option', { name: 'Mayoría ante notario' })).toHaveCount(0);
  await page.getByLabel('Normativa aplicable').selectOption({ label: 'Galicia' });
  await regla.selectOption('Mayoría ante notario');
  await page.getByLabel('Sí', { exact: true }).check();
  await regla.selectOption('Contador-partidor del testamento');
  await page.getByLabel('Persona que decide').fill('Luisa Pérez');
  await revisar(page);
  // Sin testamento, ya no vale
  await page.getByLabel('No', { exact: true }).check();
  await expect(regla).toHaveValue('ACUERDO_DE_TODOS');
  await boton(page, 'Continuar').click();
  await expect(page).toHaveURL(/preparar\/personas/);
  const id = /procesos\/([^/]+)/.exec(page.url())![1];
  const api = apiDe(page);
  const ids: string[] = [];
  for (const nombre of ['Ana', 'Bruno', 'Pilar']) ids.push((await api('POST', `procesos/${id}/participantes`, { nombre, email: null, rol: 'HEREDERO' })).id);
  const { herencias: [h] } = await api('GET', `procesos/${id}`);
  await api('PUT', `procesos/${id}/herencias/${h.id}/cuotas`, { version: h.version, cuotas: ids.slice(0, 2).map((participanteId) => ({ participanteId, num: 1, den: 2 })) });
  await page.goto(`/procesos/${id}/preparar/cuotas`);
  await page.getByRole('checkbox', { name: 'Pilar' }).click();
  await expect(page.getByRole('checkbox', { name: 'Pilar' })).toBeChecked();
  await revisar(page);
  await irA(page, 'Resumen');
  await expect(page.getByText('Requiere también el acuerdo de Pilar.')).toBeVisible();
  await revisar(page);
});
