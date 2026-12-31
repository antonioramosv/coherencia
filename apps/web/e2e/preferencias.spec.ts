import { expect, type Page, test } from '@playwright/test';
import { aceptar, apiDe, boton, conCorreo, entrar, otraPersona, revisar } from './ayuda.ts';

conCorreo();
/** Los avisos vacíos existen siempre para que el lector de pantalla los anuncie. */
const aviso = (p: Page) => p.getByRole('alert').filter({ hasText: /\S/ });
const guardada = (p: Page) => expect(p.getByText('Borrador guardado.')).toBeVisible();

test('de las condiciones del testamento a cerrar las preferencias', async ({ page, browser }) => {
  test.setTimeout(150_000);
  await entrar(page, 'marta4@ejemplo.es');
  const api = apiDe(page);
  const { id } = await api('POST', 'procesos', { nombre: 'Familia Soto', miNombre: 'Marta', herencia: { nombre: 'Herencia de Elena', fallecidoNombre: 'Elena Soto', territorio: 'GALICIA' } });
  const personas: string[] = [];
  for (const n of ['Ana', 'Bruno']) personas.push((await api('POST', `procesos/${id}/participantes`, { nombre: n, email: `${n.toLowerCase()}4@ejemplo.es`, rol: 'HEREDERO' })).id);
  const h = (await api('GET', `procesos/${id}`)).herencias[0];
  await api('PUT', `procesos/${id}/herencias/${h.id}/cuotas`, { version: h.version, cuotas: personas.map((participanteId) => ({ participanteId, num: 1, den: 2 })) });
  const bien = async (nombre: string, categoria: string, valorCent: number) => (await api('POST', `procesos/${id}/bienes`, { nombre, categoria, valorCent, origenValor: 'ESTIMACION_COORDINADOR', fechaValor: '2026-12-01', herencias: [{ herenciaId: h.id, num: 1, den: 1 }] })).id;
  for (const [n, c, v] of [['Piso de Vigo', 'INMUEBLE', 18_000_000], ['Reloj del abuelo', 'JOYA', 90_000], ['Coche', 'VEHICULO', 800_000], ['Enciclopedia', 'MUEBLE', 5_000]] as const) await bien(n, c, v);
  await bien('Cuenta del banco', 'DINERO', 4_000_000);

  await test.step('Marta añade una condición del testamento y una donación', async () => {
    await page.goto(`/procesos/${id}/preparar/voluntad`);
    await expect(page.getByText('No hay condiciones registradas.')).toBeVisible();
    await boton(page, 'Añadir una condición').click();
    await page.getByLabel('Tipo de condición').selectOption('Bien asignado a una persona');
    await page.getByLabel('Bien').selectOption('Reloj del abuelo');
    await page.getByLabel('Persona que lo recibe').selectOption('Bruno');
    await page.getByLabel('Se suma a su parte').check();
    await page.getByLabel('Referencia').fill('Cláusula tercera: lego el reloj a mi hijo Bruno.');
    await revisar(page);
    await boton(page, 'Guardar').click();
    await expect(page.getByRole('heading', { name: '«Reloj del abuelo» es para Bruno, además de su parte' })).toBeVisible();
    await boton(page, 'Añadir una condición').click();
    await page.getByLabel('Tipo de condición').selectOption('Donación en vida');
    await page.getByLabel('Persona que la recibió').selectOption('Ana');
    await page.getByLabel('Valor actual').fill('10.000');
    await page.getByLabel('Solo Elena Soto').check();
    await page.getByLabel('No, o sin confirmar').check();
    await page.getByLabel('Referencia').fill('Escritura de donación de 2015.');
    await revisar(page);
    await boton(page, 'Guardar').click();
    await expect(page.getByRole('heading', { name: /^Ana recibió en vida 10\.000/ })).toBeVisible();
  });

  await test.step('una condición que contradice a otra se avisa y se quita', async () => {
    await boton(page, 'Añadir una condición').click();
    await page.getByLabel('Tipo de condición').selectOption('Bien que no puede recibir una persona');
    await page.getByLabel('Bien').selectOption('Reloj del abuelo');
    await page.getByLabel('Persona que no puede recibirlo').selectOption('Bruno');
    await page.getByLabel('Referencia').fill('Error');
    await boton(page, 'Guardar').click();
    await expect(aviso(page)).toContainText('no se pueden cumplir a la vez');
    await revisar(page);
    await page.goto(`/procesos/${id}/preparar/revision`);
    await expect(boton(page, 'Abrir el inventario')).toHaveCount(0);
    await page.goto(`/procesos/${id}/preparar/voluntad`);
    await boton(page, /^Quitar la condición: .*no puede ser para Bruno/).click();
    await expect(aviso(page)).toHaveCount(0);
  });

  const ana = await otraPersona(browser);
  const bruno = await otraPersona(browser);
  await test.step('se abre el inventario y Ana puede cuestionar una condición', async () => {
    await api('POST', `procesos/${id}/fase`, { a: 'INVENTARIO' });
    await aceptar(ana, 'ana4@ejemplo.es');
    await aceptar(bruno, 'bruno4@ejemplo.es');
    await ana.goto(`/procesos/${id}/voluntad`);
    await expect(ana.getByText('Cláusula tercera')).toBeVisible();
    await expect(boton(ana, 'Añadir una condición')).toHaveCount(0);
    await revisar(ana);
    await ana.getByRole('link', { name: /^Alegar sobre esta condición: «Reloj/ }).click();
    await expect(ana.getByLabel('Asunto')).toHaveValue('TESTAMENTO');
  });

  await test.step('se cierra el inventario y Ana elige con el teclado', async () => {
    await api('POST', `procesos/${id}/fase`, { a: 'PREFERENCIAS', motivo: 'Lo han visto en casa.' });
    await ana.goto('/');
    await expect(ana.getByText('Indicar tus preferencias')).toBeVisible();
    await ana.goto(`/procesos/${id}`);
    await revisar(ana);
    await ana.getByRole('link', { name: 'Indicar mis preferencias', exact: true }).press('Enter');
    // El reloj ya tiene destinatario y el dinero no se elige
    await expect(ana.getByRole('group', { name: 'Piso de Vigo' })).toBeVisible();
    await expect(ana.getByRole('group', { name: 'Reloj del abuelo' })).toHaveCount(0);
    await expect(ana.getByRole('group', { name: 'Cuenta del banco' })).toHaveCount(0);
    const piso = ana.getByRole('group', { name: 'Piso de Vigo' });
    await piso.getByLabel('Me importa mucho').press('Space');
    await ana.getByRole('group', { name: 'Coche' }).getByLabel('Me importa mucho').click();
    await expect(aviso(ana)).toBeVisible();
    await ana.getByRole('group', { name: 'Coche' }).getByLabel('Me gustaría').check();
    await ana.getByRole('group', { name: 'Enciclopedia' }).getByLabel('Prefiero no recibirlo').check();
    await piso.getByText('Añadir un motivo').click();
    // El borrador se guarda varias veces: hay que esperar al que ya lleva el motivo
    const conMotivo = ana.waitForResponse((r) => r.request().method() !== 'GET' && !!r.request().postData()?.includes('Vivo al lado y cuidé allí de mamá.'));
    await piso.getByRole('textbox').fill('Vivo al lado y cuidé allí de mamá.');
    await conMotivo;
    await guardada(ana);
    await revisar(ana);
    await ana.reload();
    await expect(piso.getByLabel('Me importa mucho')).toBeChecked();
    await expect(piso.getByRole('textbox')).toHaveValue('Vivo al lado y cuidé allí de mamá.');
    await boton(ana, 'Continuar').click();
    await boton(ana, 'Aportar 1.000 € más').click();
    await revisar(ana);
    await boton(ana, 'Continuar').click();
    await revisar(ana);
    await boton(ana, 'Enviar mis preferencias').click();
    await expect(ana.getByText('Preferencias enviadas')).toBeVisible();
    await revisar(ana);
  });

  await test.step('Marta solo sabe quién ha respondido, y avisa a quien falta', async () => {
    await page.goto(`/procesos/${id}/preferencias/seguimiento`);
    await expect(page.getByText('Enviado', { exact: true })).toHaveCount(1);
    await expect(page.getByText('Vivo al lado')).toHaveCount(0);
    await expect(boton(page, 'Cerrar las preferencias')).toHaveCount(0);
    await boton(page, 'Enviar un recordatorio').click();
    await expect(page.getByText('Recordatorio enviado.')).toBeVisible();
    await expect(page.getByText(/^1 recordatorio/)).toBeVisible();
    await revisar(page);
  });

  await test.step('Bruno responde y Marta cierra la fase', async () => {
    await bruno.goto(`/procesos/${id}/preferencias`);
    await bruno.getByRole('group', { name: 'Coche' }).getByLabel('Me importa mucho').check();
    await bruno.getByRole('group', { name: 'Enciclopedia' }).getByLabel('Prefiero no recibirlo').check();
    await boton(bruno, 'Continuar').click();
    await boton(bruno, 'Continuar').click();
    await boton(bruno, 'Enviar mis preferencias').click();
    await expect(bruno.getByText('Preferencias enviadas')).toBeVisible();
    await bruno.goto(`/procesos/${id}/preferencias/seguimiento`);
    await expect(bruno.getByText('Enviado', { exact: true })).toHaveCount(2);
    await revisar(bruno);
    await page.reload();
    await boton(page, 'Cerrar las preferencias').click();
    await expect(page.getByRole('heading', { name: 'Propuesta', exact: true })).toBeVisible();
    await page.goto(`/procesos/${id}/preferencias/seguimiento`);
    await expect(page.getByText('Vivo al lado')).toBeVisible();
  });

  await test.step('Marta decide qué se hace con lo que nadie quiere', async () => {
    await page.goto(`/procesos/${id}/propuesta`);
    await expect(page.getByText('Se vende', { exact: true })).toBeVisible();
    await boton(page, 'Cambiar el destino de Enciclopedia').click();
    await page.getByLabel('Donar').check();
    await page.getByLabel('Motivo').fill('La biblioteca del barrio la acepta.');
    await revisar(page);
    await boton(page, 'Guardar la decisión').click();
    await expect(page.getByText('Se dona: La biblioteca')).toBeVisible();
    await ana.goto(`/procesos/${id}/preferencias`);
    await expect(ana.getByText('Fase cerrada')).toBeVisible();
    await expect(boton(ana, 'Cambiar mis preferencias')).toHaveCount(0);
    await ana.goto(`/procesos/${id}/preferencias/seguimiento`);
    await expect(ana.getByRole('heading', { name: 'Respuestas recibidas' })).toHaveCount(0);
  });
});

test('quien coordina hereda, y hay que resolver las reglas y la representación', async ({ page, browser }) => {
  await entrar(page, 'marta5@ejemplo.es');
  const api = apiDe(page);
  const { id } = await api('POST', 'procesos', { nombre: 'Familia Rey', miNombre: 'Marta', herencia: { nombre: 'Herencia de Juan', fallecidoNombre: 'Juan Rey', territorio: 'NO_LO_SE' } });
  const leo = (await api('POST', `procesos/${id}/participantes`, { nombre: 'Leo', rol: 'HEREDERO' })).id;
  await api('POST', `procesos/${id}/participantes`, { nombre: 'Eva', email: 'eva5@ejemplo.es', rol: 'REPRESENTANTE', representaAId: leo, interesPropio: true });
  const d = await api('GET', `procesos/${id}`);
  const h = d.herencias[0];
  const marta = d.participantes.find((x: { soyYo: boolean }) => x.soyYo).id;
  await api('PUT', `procesos/${id}/herencias/${h.id}/cuotas`, { version: h.version, cuotas: [marta, leo].map((participanteId) => ({ participanteId, num: 1, den: 2 })) });
  await api('POST', `procesos/${id}/bienes`, { nombre: 'Piano', categoria: 'MUEBLE', valorCent: 300_000, origenValor: 'ESTIMACION_COORDINADOR', fechaValor: '2026-12-01', herencias: [{ herenciaId: h.id, num: 1, den: 1 }] });
  await api('POST', `procesos/${id}/fase`, { a: 'INVENTARIO' });

  await test.step('lo que falta se resuelve desde el inventario', async () => {
    await page.goto(`/procesos/${id}/patrimonio?ver=cierre`);
    await expect(page.getByRole('heading', { name: 'Asuntos pendientes' })).toBeVisible();
    await revisar(page);
    await boton(page, 'Añadir a otro representante').click();
    await page.getByLabel('Nombre').fill('Nora');
    await page.getByLabel(/^Correo/).fill('nora5@ejemplo.es');
    await page.getByLabel('No', { exact: true }).check();
    await revisar(page);
    await boton(page, 'Guardar').click();
    // Mientras se guarda, el formulario sigue abierto
    await expect(boton(page, 'Guardar')).toHaveCount(0);
    await expect(boton(page, 'Añadir a otro representante')).toHaveCount(0);
    await boton(page, /Herencia de Juan/).click();
    await page.getByLabel(/Normativa aplicable/).selectOption('Galicia');
    await boton(page, 'Guardar').click();
    await expect(page.getByRole('heading', { name: 'Asuntos pendientes' })).toHaveCount(0);
  });

  await test.step('Nora responde por Leo y sabe que Marta nunca la leerá', async () => {
    await api('POST', `procesos/${id}/fase`, { a: 'PREFERENCIAS', motivo: 'Visto en casa.' });
    const nora = await otraPersona(browser);
    await aceptar(nora, 'nora5@ejemplo.es');
    await nora.goto(`/procesos/${id}/preferencias`);
    await expect(nora.getByText('Respondes en nombre de Leo.')).toBeVisible();
    await nora.getByLabel('Me importa mucho').check();
    await nora.getByText('Añadir un motivo').click();
    await expect(nora.getByText('No lo verá nadie')).toBeVisible();
    await nora.getByRole('textbox').fill('Estudia piano.');
    await revisar(nora);
    await boton(nora, 'Continuar').click();
    await boton(nora, 'Continuar').click();
    await boton(nora, 'Enviar mis preferencias').click();
    await expect(nora.getByText('Preferencias enviadas')).toBeVisible();
  });

  await test.step('Marta cierra la fase y no ve lo que marcó Leo', async () => {
    await page.goto(`/procesos/${id}/preferencias/seguimiento`);
    await page.getByRole('link', { name: 'Falta tu respuesta.' }).click();
    await page.getByLabel('Me gustaría').check();
    await boton(page, 'Continuar').click();
    await boton(page, 'Continuar').click();
    await boton(page, 'Enviar mis preferencias').click();
    await expect(page.getByText('Preferencias enviadas')).toBeVisible();
    await page.goto(`/procesos/${id}/preferencias/seguimiento`);
    await boton(page, 'Cerrar las preferencias').click();
    await expect(page.getByRole('heading', { name: 'Propuesta', exact: true })).toBeVisible();
    await page.goto(`/procesos/${id}/preferencias/seguimiento`);
    await expect(page.getByRole('heading', { name: 'Respuestas recibidas' })).toHaveCount(0);
    await expect(page.getByText('Estudia piano.')).toHaveCount(0);
    await revisar(page);
  });
});
