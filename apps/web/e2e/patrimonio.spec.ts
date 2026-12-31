import { expect, test } from '@playwright/test';
import { apiDe, boton, conCorreo, enlaceDe, entrar, foto, irA, otraPersona, revisar } from './ayuda.ts';

conCorreo();
const pdf = (name: string) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 prueba') });

test('de reunir el patrimonio a cerrar el inventario', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await entrar(page, 'coordina@ejemplo.es');
  const api = apiDe(page);
  const { id } = await api('POST', 'procesos', { nombre: 'Familia Vidal', miNombre: 'Marta', herencia: { nombre: 'Herencia de Rosa', fallecidoNombre: 'Rosa Vidal', territorio: 'GALICIA' } });
  const personas: Record<string, string> = {};
  for (const n of ['Ana', 'Bruno']) personas[n] = (await api('POST', `procesos/${id}/participantes`, { nombre: n, email: `${n.toLowerCase()}2@ejemplo.es`, rol: 'HEREDERO' })).id;
  const detalle = await page.evaluate(async (u) => (await fetch(u)).json(), `/api/procesos/${id}`);
  const h = detalle.herencias[0];
  await api('PUT', `procesos/${id}/herencias/${h.id}/cuotas`, { version: h.version, cuotas: Object.values(personas).map((participanteId) => ({ participanteId, num: 1, den: 2 })) });

  await test.step('identifica un inmueble desde su dirección', async () => {
    await page.goto(`/procesos/${id}/preparar/bienes`);
    await expect(page.getByText('El inventario está vacío.')).toBeVisible();
    await revisar(page);
    await page.getByRole('link', { name: 'Añadir un inmueble' }).click();
    await page.getByLabel('Provincia').selectOption('Madrid');
    await page.getByLabel('Municipio').fill('Madrid');
    await page.getByLabel('Calle').fill('América');
    await page.getByLabel('Número').fill('37');
    await revisar(page);
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await page.getByLabel('Filtrar por planta o puerta').fill('02');
    await revisar(page);
    await page.getByRole('listitem').getByRole('button').first().click();
    await expect(page.getByLabel(/^Referencia catastral/)).toHaveValue(/^3170603VK4737A/);
    await page.getByLabel(/^Nombre/).fill('Piso de América');
    await page.getByLabel(/^Valor en euros/).fill('150.000');
    await page.getByLabel(/^Foto/).setInputFiles(foto);
    await revisar(page);
    await boton(page, 'Guardar').click();
    await expect(page.getByRole('heading', { name: 'Piso de América' })).toBeVisible();
    await expect(page.getByText('Año de construcción:')).toBeVisible();
    await expect(page.getByAltText('Foto 1 de Piso de América')).toBeVisible();
    await revisar(page);
  });

  await test.step('añade un mueble que está en ese piso', async () => {
    await page.getByRole('link', { name: 'Volver al inventario' }).click();
    await page.getByRole('link', { name: 'Añadir otro bien' }).click();
    await page.getByLabel('Tipo de bien').selectOption('Mueble');
    await page.getByLabel(/^Nombre/).fill('Escritorio de nogal');
    await page.getByLabel('Situado en').selectOption('Piso de América');
    await expect(page.getByText('Está en «Piso de América».')).toBeVisible();
    await boton(page, 'Guardar').click();
    await expect(page.getByRole('heading', { name: 'Escritorio de nogal' })).toBeVisible();
    // Lo cambia y no se pierde nada
    await page.getByLabel(/^Valor en euros/).fill('800');
    await boton(page, 'Guardar').click();
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Volver al inventario' }).click();
  });

  await test.step('importa una lista', async () => {
    await boton(page, 'Importar una lista').click();
    await page.getByLabel(/^Archivo CSV/).setInputFiles({ name: 'b.csv', mimeType: 'text/csv', buffer: Buffer.from('nombre;categoría;valor\nCuenta del banco;dinero;30.000,50\nAnillo;joya;1.200\n', 'latin1') });
    await expect(page.getByText('Se añadirán 2 bienes')).toBeVisible();
    await boton(page, 'Añadir los bienes').click();
    await expect(page.getByRole('link', { name: 'Anillo', exact: true })).toBeVisible();
    await expect(page.getByText('182.000,50')).toBeVisible();
  });

  await test.step('las chinchetas juntas se agrupan y dan acceso a los bienes', async () => {
    await page.getByRole('link', { name: 'Mapa' }).click();
    await boton(page, /^2 bienes aquí/).press('Enter');
    await expect(page.getByRole('link', { name: 'Abrir Piso de América' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Abrir Escritorio de nogal' })).toBeVisible();
    await page.getByText('Sin ubicación en el mapa (1)').click();
    await expect(page.getByRole('link', { name: 'Abrir Anillo' })).toBeVisible();
  });

  await test.step('busca un bien sin tildes y va a su ficha', async () => {
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('option', { name: 'Bienes Inventario' })).toBeVisible();
    await page.keyboard.type('america');
    await expect(page.getByRole('option')).toHaveCount(1);
    await revisar(page);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Piso de América' })).toBeVisible();
  });

  await test.step('guarda documentos de la herencia, reservados o para todos', async () => {
    await irA(page, 'Inventario', 'Documentos');
    const docs = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Herencia de Rosa' }) });
    await docs.getByLabel(/^Añadir un documento/).setInputFiles(pdf('testamento.pdf'));
    await expect(docs.getByRole('link', { name: 'testamento.pdf' })).toBeVisible();
    await expect(docs.getByText('Visible solo para ti')).toBeVisible();
    await docs.getByLabel(/^Añadir un documento/).setInputFiles(pdf('defuncion.pdf'));
    await boton(page, 'Compartir con todos: defuncion.pdf').click();
    await expect(boton(page, 'Reservar para quien coordina: defuncion.pdf')).toBeVisible();
    await revisar(page);
  });

  await test.step('abre el inventario', async () => {
    await page.goto(`/procesos/${id}/preparar/revision`);
    await expect(page.getByText('Listo para abrir el inventario')).toBeVisible();
    await revisar(page);
    await boton(page, 'Abrir el inventario').click();
    await expect(page.getByRole('link', { name: 'Gestionar el inventario' })).toBeVisible();
    await revisar(page);
  });

  const ana = await otraPersona(browser);
  await test.step('Ana ve lo que hay, alega y confirma', async () => {
    await ana.goto(await enlaceDe('ana2@ejemplo.es', '/invitacion'));
    await boton(ana, 'Continuar').click();
    await expect(ana.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
    await ana.goto(await enlaceDe('ana2@ejemplo.es', '/entrar/confirmar'));
    await boton(ana, 'Entrar').click();
    await ana.getByRole('link', { name: 'Ver el inventario' }).click();
    await expect(ana.getByText('182.000,50').first()).toBeVisible();
    await expect(ana.getByText('91.000,25').first()).toBeVisible();
    await revisar(ana);
    await irA(ana, 'Inventario', 'Documentos');
    await expect(ana.getByRole('link', { name: 'defuncion.pdf' })).toBeVisible();
    await expect(ana.getByText('testamento.pdf')).toHaveCount(0);
    await revisar(ana);
    await irA(ana, 'Inventario');
    await ana.getByRole('link', { name: 'Mapa' }).click();
    await boton(ana, /^2 bienes aquí/).click();
    await boton(ana, 'Abrir Escritorio de nogal').click();
    const ficha = ana.getByRole('dialog');
    await ficha.getByLabel('Añadir un recuerdo').fill('Aquí hacía los deberes.');
    await revisar(ana);
    await boton(ana, 'Guardar recuerdo').click();
    await expect(ficha.getByText('Aquí hacía los deberes.').first()).toBeVisible();
    await ana.keyboard.press('Escape');
    await ana.getByRole('link', { name: 'Bienes' }).click();
    await ana.getByRole('link', { name: 'Presentar una alegación' }).click();
    await ana.getByLabel('Asunto').selectOption('Falta un bien');
    await ana.getByLabel('Descripción').fill('El coche de mamá');
    await boton(ana, 'Enviar la alegación').click();
    await expect(ana.getByText('Alegación enviada')).toBeVisible();
    await ana.goto(`/procesos/${id}/patrimonio`);
    await expect(ana.getByRole('link', { name: 'Falta un bien: Herencia de Rosa' })).toBeVisible();
    await boton(ana, 'Confirmar la revisión').click();
    await expect(ana.getByText('Revisión del inventario confirmada')).toBeVisible();
  });

  await test.step('no se puede cerrar con una alegación pendiente; al responder, sí', async () => {
    await page.getByRole('link', { name: 'Gestionar el inventario' }).click();
    await page.getByRole('link', { name: /^Cierre/ }).click();
    await expect(boton(page, 'Cerrar el inventario')).toHaveCount(0);
    await expect(page.getByText('Hay asuntos pendientes de resolver.')).toBeVisible();
    await revisar(page);
    await page.getByRole('link', { name: 'Falta un bien: Herencia de Rosa' }).click();
    await page.getByLabel('No aceptarla').check();
    await page.getByLabel('Motivos').fill('Se vendió en 2024. Subo el justificante.');
    await boton(page, 'Enviar la respuesta').click();
    await expect(page.getByText('Marta respondió: no aceptada')).toBeVisible();
    await page.goto(`/procesos/${id}/patrimonio?ver=cierre`);
    await expect(page.getByText('No hay alegaciones pendientes.')).toBeVisible();
    await expect(page.getByText('Falta Bruno')).toBeVisible();
    await expect(page.getByText('Falta Ana')).toHaveCount(0);
    await page.getByLabel('Motivo para cerrar sin esas confirmaciones').fill('Bruno está de viaje y lo hemos hablado.');
    await boton(page, 'Cerrar el inventario').click();
    await expect(page.getByText('El inventario está cerrado (versión 1).')).toBeVisible();
    await page.getByRole('link', { name: 'Bienes' }).click();
    await expect(page.getByRole('link', { name: 'Escritorio de nogal' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Añadir un inmueble' })).toHaveCount(0);
    await revisar(page);
    await ana.goto(`/procesos/${id}/alegaciones`);
    await ana.getByRole('link', { name: 'Falta un bien: Herencia de Rosa' }).click();
    await expect(ana.getByText('Se vendió en 2024. Subo el justificante.').first()).toBeVisible();
    await revisar(ana);
  });

  await test.step('el PDF se descarga', async () => {
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Descargar en PDF' }).click()]);
    expect(d.suggestedFilename()).toBe('inventario.pdf');
  });
});
