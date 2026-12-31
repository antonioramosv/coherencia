import { expect, test } from '@playwright/test';
import { aceptar, apiDe, boton, conCorreo, entrar, otraPersona, revisar } from './ayuda.ts';

conCorreo();
const ASUNTO = 'Valor: Piso de América';

test('de cuestionar una tasación a un acuerdo de todas las personas', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await entrar(page, 'marta.alega@ejemplo.es');
  const api = apiDe(page);
  const { id } = await api('POST', 'procesos', { nombre: 'Familia Vidal', miNombre: 'Marta', herencia: { nombre: 'Herencia de Rosa', fallecidoNombre: 'Rosa Vidal', territorio: 'GALICIA' } });
  const cuotas = [];
  for (const n of ['Ana', 'Bruno']) cuotas.push({ participanteId: (await api('POST', `procesos/${id}/participantes`, { nombre: n, email: `${n.toLowerCase()}.alega@ejemplo.es`, rol: 'HEREDERO' })).id, num: 1, den: 2 });
  const h = (await api('GET', `procesos/${id}`)).herencias[0];
  await api('PUT', `procesos/${id}/herencias/${h.id}/cuotas`, { version: h.version, cuotas });
  await api('POST', `procesos/${id}/bienes/importacion`, { bienes: [{ nombre: 'Piso de América', categoria: 'INMUEBLE', valorCent: 15_000_000, origenValor: 'ESTIMACION_COORDINADOR', fechaValor: '2026-12-01', destino: 'REPARTIR', herencias: [{ herenciaId: h.id, num: 1, den: 1 }] }] });
  await api('POST', `procesos/${id}/fase`, { a: 'INVENTARIO', plazoDias: 14 });
  const [ana, bruno] = [await otraPersona(browser), await otraPersona(browser)];
  await aceptar(ana, 'ana.alega@ejemplo.es');
  await aceptar(bruno, 'bruno.alega@ejemplo.es');
  const lista = `/procesos/${id}/alegaciones`;

  await test.step('Ana alega sobre el valor desde el propio bien, y sabe quién la leerá', async () => {
    await ana.goto(`/procesos/${id}/patrimonio`);
    await boton(ana, 'Piso de América').first().click();
    await revisar(ana);
    await ana.getByRole('link', { name: 'Alegar sobre este bien' }).click();
    await ana.getByLabel('¿Sobre qué quieres alegar?').selectOption('Valor');
    await ana.getByLabel('Explica qué ocurre').fill('Es el valor de hace años. Pisos iguales en la misma calle se venden por más.');
    await ana.getByLabel(/^¿Cuánto crees que vale\?/).fill('190.000');
    await expect(ana.getByLabel(/^De momento, solo tú y Marta/)).toBeChecked();
    await revisar(ana);
    await boton(ana, 'Enviar la alegación').click();
    await expect(ana.getByText('La ven: Marta y Ana.')).toBeVisible();
    await ana.getByLabel(/^Añadir un documento/).setInputFiles({ name: 'tasacion.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 prueba') });
    await expect(ana.getByRole('link', { name: 'tasacion.pdf' })).toBeVisible();
    await revisar(ana);
  });

  await test.step('Bruno todavía no sabe nada', async () => {
    await bruno.goto(lista);
    await expect(bruno.getByText('No hay ninguna alegación que puedas ver.')).toBeVisible();
    await boton(bruno, /^Avisos/).click();
    const avisos = bruno.getByRole('region', { name: 'Avisos' });
    await expect(avisos.getByRole('link', { name: /^Revisar y confirmar el inventario/ })).toBeVisible();
    await expect(avisos.getByText(/alegación/)).toHaveCount(0);
    await revisar(bruno);
    await bruno.keyboard.press('Escape');
    await expect(avisos).toBeHidden();
    await expect(boton(bruno, /^Avisos/)).toBeFocused();
  });

  await test.step('Marta no la acepta y Ana no está conforme', async () => {
    await page.goto(`/procesos/${id}`);
    await expect(page.getByText('Tienes 1 pendiente')).toBeVisible();
    await revisar(page);
    // La campana lleva directamente al asunto
    await boton(page, /^Avisos · Esperan tu decisión: 1/).click();
    await revisar(page);
    await page.getByRole('link', { name: `Responder a una alegación ${ASUNTO}` }).click();
    await expect(page.getByRole('region', { name: 'Avisos' })).toBeHidden();
    await page.getByLabel('No aceptarla').check();
    await page.getByLabel('Explica los motivos').fill('La estimación es del mes pasado.');
    await revisar(page);
    await boton(page, 'Enviar la respuesta').click();
    await expect(page.getByText('Marta respondió: no aceptada')).toBeVisible();
    await ana.reload();
    await ana.getByLabel('No, no estoy conforme').check();
    await ana.getByLabel('¿Por qué no?').fill('No se ha visto la tasación que he subido.');
    await revisar(ana);
    await boton(ana, 'Enviar', ).click();
    await expect(ana.getByText('Ana no está conforme con la respuesta')).toBeVisible();
  });

  await test.step('Ana pide un acuerdo y se abre a todas las personas', async () => {
    await ana.getByText('Pedir un acuerdo').click();
    await ana.getByLabel('¿Qué propones exactamente?').fill('Usar el valor de la tasación: 190.000 €.');
    await boton(ana, 'Pedir el acuerdo').click();
    await expect(ana.getByText('Han respondido 1 de 2.')).toBeVisible();
    await bruno.goto(`/procesos/${id}`);
    await bruno.getByRole('link', { name: 'Ver alegaciones' }).click();
    await revisar(bruno);
    await bruno.getByRole('link', { name: ASUNTO }).click();
    await expect(bruno.getByRole('link', { name: 'tasacion.pdf' })).toBeVisible();
    // Lo que se dijeron en reserva sigue reservado, y se avisa de que existió
    await expect(bruno.getByText('Hubo mensajes entre')).toBeVisible();
    await expect(bruno.getByText('La estimación es del mes pasado.')).toHaveCount(0);
    await bruno.getByLabel('Sí, estoy conforme').check();
    await revisar(bruno);
    await boton(bruno, 'Enviar').click();
    await expect(bruno.getByText('Hay acuerdo')).toBeVisible();
  });

  await test.step('Marta hace el cambio y ya se puede cerrar el inventario', async () => {
    await page.goto(`/procesos/${id}/patrimonio?ver=cierre`);
    await expect(page.getByText('Antes hay que resolver lo pendiente.')).toBeVisible();
    await page.getByRole('link', { name: ASUNTO }).click();
    await page.getByRole('link', { name: 'Ir a Piso de América' }).click();
    await page.getByLabel(/^Valor en euros/).fill('190.000');
    await boton(page, 'Guardar').click();
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: ASUNTO }).click();
    await page.getByLabel('¿Qué has cambiado?').fill('He puesto el valor de la tasación.');
    await boton(page, 'Ya está hecho').click();
    await expect(page.getByText(/El valor quedó en 190\.000/)).toBeVisible();
    await revisar(page);
    await page.goto(`/procesos/${id}/patrimonio?ver=cierre`);
    await expect(boton(page, 'Cerrar el inventario')).toBeVisible();
    await page.goto(`/procesos/${id}/actividad`);
    await expect(page.getByText('Hubo acuerdo sobre «Piso de América»')).toBeVisible();
  });

  await test.step('cualquiera de ellas se lleva el historial', async () => {
    await ana.goto(lista);
    await revisar(ana);
    const [d] = await Promise.all([ana.waitForEvent('download'), ana.getByRole('link', { name: 'Descargar el historial en PDF' }).click()]);
    expect(d.suggestedFilename()).toBe('historial.pdf');
    if (process.env.CAPTURAS) await d.saveAs(`${process.env.CAPTURAS}/historial.pdf`);
  });
});
