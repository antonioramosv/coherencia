import { expect, test } from '@playwright/test';
import { aceptar, apiDe, boton, conCorreo, entrar, irA, otraPersona, revisar } from './ayuda.ts';

conCorreo();

test('mensajes en grupo e individuales, con bloqueo y paso a una alegación', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await entrar(page, 'marta.mensajes@ejemplo.es');
  const api = apiDe(page);
  const { id } = await api('POST', 'procesos', { nombre: 'Familia Vidal', miNombre: 'Marta', herencia: { nombre: 'Herencia de Rosa', fallecidoNombre: 'Rosa Vidal', territorio: 'GALICIA' } });
  const cuotas = [];
  for (const n of ['Ana', 'Bruno']) cuotas.push({ participanteId: (await api('POST', `procesos/${id}/participantes`, { nombre: n, email: `${n.toLowerCase()}.mensajes@ejemplo.es`, rol: 'HEREDERO' })).id, num: 1, den: 2 });
  const h = (await api('GET', `procesos/${id}`)).herencias[0];
  await api('PUT', `procesos/${id}/herencias/${h.id}/cuotas`, { version: h.version, cuotas });
  await api('POST', `procesos/${id}/bienes/importacion`, { bienes: [{ nombre: 'Piso de América', categoria: 'INMUEBLE', valorCent: 15_000_000, origenValor: 'ESTIMACION_COORDINADOR', fechaValor: '2026-12-01', destino: 'REPARTIR', herencias: [{ herenciaId: h.id, num: 1, den: 1 }] }] });
  await api('POST', `procesos/${id}/fase`, { a: 'INVENTARIO', plazoDias: 14 });
  const [ana, bruno] = [await otraPersona(browser), await otraPersona(browser)];
  await aceptar(ana, 'ana.mensajes@ejemplo.es');
  await aceptar(bruno, 'bruno.mensajes@ejemplo.es');

  await test.step('Marta escribe al grupo', async () => {
    await page.goto(`/procesos/${id}`);
    await irA(page, 'Mensajes');
    await revisar(page);
    await page.getByRole('link', { name: 'Todas las personas' }).click();
    await expect(page.getByText('También la leen: Ana y Bruno.')).toBeVisible();
    await page.getByLabel('Escribe al grupo').fill('He subido las escrituras del piso. Si falta algún papel, decídmelo por aquí.');
    await boton(page, 'Enviar').click();
    await expect(page.getByRole('log')).toContainText('He subido las escrituras');
    await expect(page.getByLabel('Escribe al grupo')).toHaveValue('');
  });

  await test.step('Ana ve que tiene uno sin leer, y al abrirlo deja de contar', async () => {
    await ana.goto(`/procesos/${id}`);
    await boton(ana, /^Avisos.*Mensajes sin leer: 1/).click();
    await revisar(ana);
    await ana.getByRole('region', { name: 'Avisos' }).getByRole('link', { name: 'Sin leer: 1' }).click();
    await expect(ana.getByRole('link', { name: /Todas las personas.*1 sin leer/ })).toBeVisible();
    await revisar(ana);
    await ana.getByRole('link', { name: /Todas las personas/ }).click();
    await expect(ana.getByRole('log')).toContainText('He subido las escrituras');
    await ana.getByLabel('Escribe al grupo').fill('Gracias, Marta. Las miro esta tarde.');
    await boton(ana, 'Enviar').click();
    await expect(ana.getByRole('log')).toContainText('Las miro esta tarde');
    await revisar(ana);
    await ana.getByRole('link', { name: 'Volver a los mensajes' }).click();
    await expect(ana.getByRole('link', { name: /sin leer/ })).toHaveCount(0);
    await expect(boton(ana, /Mensajes sin leer/)).toHaveCount(0);
  });

  await test.step('a Marta le llega sin recargar', async () => {
    await expect(page.getByRole('log')).toContainText('Las miro esta tarde', { timeout: 15_000 });
    await revisar(page);
  });

  await test.step('Ana escribe a Bruno, y Bruno la bloquea', async () => {
    await ana.getByRole('link', { name: /^Bruno/ }).click();
    await expect(ana.getByText('Solo la leéis Bruno y tú.')).toBeVisible();
    await ana.getByLabel('Escribe a Bruno').fill('El piso vale más de lo que pone.');
    await boton(ana, 'Enviar').click();
    await expect(ana.getByRole('log')).toContainText('vale más');
    await bruno.goto(`/procesos/${id}/mensajes`);
    await bruno.getByRole('link', { name: /^Ana/ }).click();
    await boton(bruno, 'Bloquear').click();
    await expect(bruno.getByText('Has bloqueado esta conversación')).toBeVisible();
    await revisar(bruno);
    await ana.reload();
    await expect(ana.getByText('Bruno no recibe mensajes individuales tuyos.')).toBeVisible();
  });

  await test.step('Ana lo convierte en una alegación', async () => {
    await ana.getByRole('link', { name: 'Convertir en alegación' }).click();
    await expect(ana.getByLabel('Explica qué ocurre')).toHaveValue('El piso vale más de lo que pone.');
  });

  await test.step('y se descarga la conversación', async () => {
    await ana.goBack();
    const [d] = await Promise.all([ana.waitForEvent('download'), ana.getByRole('link', { name: 'Descargar en PDF' }).click()]);
    expect(d.suggestedFilename()).toBe('mensajes.pdf');
    if (process.env.CAPTURAS) await d.saveAs(`${process.env.CAPTURAS}/mensajes.pdf`);
  });
});
