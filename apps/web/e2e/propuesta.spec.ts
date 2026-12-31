import { readFileSync } from 'node:fs';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { aceptar, apiDe, boton, conCorreo, entrar, irA, otraPersona, revisar } from './ayuda.ts';

conCorreo();
type Bien = [nombre: string, categoria: string, euros: number, herencia?: number, foto?: string];
type Elige = Record<string, 'MUCHO' | 'GUSTARIA' | 'NO'>;
const columna = (p: Page, nombre: string) => p.getByRole('region', { name: nombre, exact: true });
let serie = 0;

/** Una familia con las preferencias enviadas y la fase cerrada, como en los casos de la especificación. */
const preparar = async (page: Page, browser: Browser, d: { familia: string; herencias?: string[]; bienes: Bien[]; personas: { nombre: string; aporta: number; elige: Elige }[] }) => {
  const n = ++serie;
  await entrar(page, `coordina.p${n}@ejemplo.es`);
  const api = apiDe(page);
  const [primera, ...otras] = d.herencias ?? ['Herencia'];
  const { id } = await api('POST', 'procesos', { nombre: d.familia, miNombre: 'Marta', herencia: { nombre: primera, fallecidoNombre: 'Rosa', territorio: 'GALICIA' } });
  for (const nombre of otras) await api('POST', `procesos/${id}/herencias`, { nombre, fallecidoNombre: 'Luis', territorio: 'GALICIA' });
  const correo = (nombre: string) => `${nombre.toLowerCase()}.p${n}@ejemplo.es`;
  const ids: string[] = [];
  for (const x of d.personas) ids.push((await api('POST', `procesos/${id}/participantes`, { nombre: x.nombre, email: correo(x.nombre), rol: 'HEREDERO' })).id);
  const { herencias } = await api('GET', `procesos/${id}`);
  for (const h of herencias) await api('PUT', `procesos/${id}/herencias/${h.id}/cuotas`, { version: h.version, cuotas: ids.map((participanteId) => ({ participanteId, num: 1, den: ids.length })) });
  const bienes: Record<string, string> = {};
  for (const [nombre, categoria, euros, h = 0, foto] of d.bienes) {
    const herenciaId = herencias.find((x: { nombre: string }) => x.nombre === [primera, ...otras][h]).id;
    bienes[nombre] = (await api('POST', `procesos/${id}/bienes`, { nombre, categoria, valorCent: euros * 100, origenValor: 'ESTIMACION_COORDINADOR', fechaValor: '2026-12-01', herencias: [{ herenciaId, num: 1, den: 1 }] })).id;
    if (foto) {
      const r = await page.request.post(`/api/procesos/${id}/bienes/${bienes[nombre]}/adjuntos`, { multipart: { tipo: 'FOTO', paraTodos: 'true', archivo: { name: foto, mimeType: 'image/jpeg', buffer: readFileSync(new URL(`../../../packages/ui/demo/fotos/${foto}`, import.meta.url)) } } });
      expect(r.ok()).toBe(true);
    }
  }
  await api('POST', `procesos/${id}/fase`, { a: 'INVENTARIO' });
  const paginas: Page[] = [];
  for (const x of d.personas) {
    const p = await otraPersona(browser);
    await aceptar(p, correo(x.nombre));
    paginas.push(p);
  }
  await api('POST', `procesos/${id}/fase`, { a: 'PREFERENCIAS', motivo: 'Lo han visto en casa.' });
  for (const [i, x] of d.personas.entries())
    await apiDe(paginas[i])('PUT', `procesos/${id}/preferencias`, { version: null, enviar: true, aportacionMaxCent: x.aporta * 100, bienes: Object.entries(x.elige).map(([b, nivel]) => ({ bienId: bienes[b], nivel })) });
  await api('POST', `procesos/${id}/fase`, { a: 'PROPUESTA' });
  await page.goto(`/procesos/${id}`);
  return { id, paginas };
};
const CASO_4_7 = (aportan: [number, number, number]) => ({
  bienes: [['Piso', 'INMUEBLE', 150_000, 0, 'piso.jpg'], ['Finca', 'INMUEBLE', 60_000, 0, 'finca.jpg'], ['Coche', 'VEHICULO', 12_000, 0, 'coche.jpg'], ['Joyas', 'JOYA', 9_000, 0, 'joyas.jpg'], ['Piano', 'MUEBLE', 3_000, 0, 'piano.jpg'], ['Reloj', 'JOYA', 6_000, 0, 'reloj.jpg'], ['Cuenta', 'DINERO', 90_000]] as Bien[],
  personas: [
    { nombre: 'Ana', aporta: aportan[0], elige: { Piso: 'MUCHO', Joyas: 'GUSTARIA' } as Elige },
    { nombre: 'Bruno', aporta: aportan[1], elige: { Finca: 'MUCHO', Reloj: 'MUCHO', Piso: 'GUSTARIA' } as Elige },
    { nombre: 'Carla', aporta: aportan[2], elige: { Coche: 'MUCHO', Joyas: 'MUCHO', Piano: 'GUSTARIA' } as Elige },
  ],
});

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
    await expect(ana.getByText('Te avisaremos cuando haya una propuesta.')).toBeVisible();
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
    await page.getByLabel('¿Por qué lo has ajustado?').fill('Bruno prefiere que el reloj lo tenga Carla.');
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
    await expect(ana.getByText('Ya hay una propuesta de reparto')).toBeVisible();
    await irA(ana, 'Propuesta');
    await expect(ana.getByRole('heading', { name: /^Recibes Piso y aportas 40\.000/ })).toBeVisible();
    await revisar(ana);
    await boton(ana, 'Versión 1').press('Enter');
    await expect(ana.getByText('Esta versión ya no es la vigente.')).toBeVisible();
    await expect(ana.getByText(/Bruno prefiere que el reloj/)).toBeVisible();
    await revisar(ana);
    await bruno.setViewportSize({ width: 1280, height: 800 });
    await bruno.goto(`/procesos/${id}/propuesta`);
    await expect(bruno.getByRole('heading', { name: /^Recibes (Finca y Reloj|Reloj y Finca) y 44\.000/ })).toBeVisible();
    await revisar(bruno);
  });
});

test('caso B: faltan 20.000 €, y hay salida', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const { id, paginas: [ana] } = await preparar(page, browser, { familia: 'Familia Soto', ...CASO_4_7([20_000, 20_000, 20_000]) });
  await page.goto(`/procesos/${id}/propuesta`);
  await boton(page, 'Calcular el reparto').click();
  await expect(page.getByRole('heading', { name: 'No hay ningún reparto posible' })).toBeVisible();
  await expect(page.getByText(/^Faltan 20\.000\s€$/)).toBeVisible();
  await revisar(page);
  await boton(page, 'Pedir que revisen su aportación').click();
  await expect(page.getByText(/^Pregunta enviada/)).toBeVisible();

  await ana.goto(`/procesos/${id}`);
  await ana.getByRole('link', { name: 'Responder' }).click();
  await ana.getByLabel('Hasta cuánto podrías aportar').fill('40.000');
  await revisar(ana);
  await boton(ana, 'Guardar').click();
  await expect(ana.getByText('Guardado.')).toBeVisible();

  await page.reload();
  await expect(page.getByText(/^Algo ha cambiado/)).toBeVisible();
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
