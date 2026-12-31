import { execFileSync } from 'node:child_process';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { boton, conCorreo, enlaceDe, otraPersona, revisar } from './ayuda.ts';
import { DATOS } from '../playwright.config.ts';

conCorreo();
/** Los mismos datos que `pnpm seed`. */
test.beforeAll(() => void execFileSync(process.execPath, ['dist/demo/seed.js'], { cwd: '../api', env: { ...process.env, ...DATOS } }));

/** Avanza con el tabulador hasta llegar, como quien no usa el ratón. Lo enfocado tiene que verse. */
const llegar = async (page: Page, a: Locator) => {
  await expect(a).toBeVisible();
  const enfocado = () => a.evaluate((x) => x === document.activeElement);
  for (let i = 0; i < 150 && !(await enfocado()); i++) await page.keyboard.press('Tab');
  expect(await enfocado(), `no se llega con el tabulador a ${a}`).toBe(true);
  const { seVe, dentro } = await a.evaluate((x) => {
    const etiqueta = x.closest('label') ?? x;
    const r = etiqueta.getBoundingClientRect();
    const contorno = (y: Element, pseudo?: string) => { const e = getComputedStyle(y, pseudo); return e.outlineStyle !== 'none' && parseFloat(e.outlineWidth) >= 2; };
    return { seVe: contorno(x) || contorno(etiqueta) || contorno(x, '::after'), dentro: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth };
  });
  expect(seVe, `no se ve el foco en ${a}`).toBe(true);
  expect(dentro, `el foco queda fuera de la pantalla en ${a}`).toBe(true);
};
const pulsar = async (page: Page, a: Locator) => {
  await llegar(page, a);
  await page.keyboard.press('Enter');
};
const marcar = async (page: Page, a: Locator) => {
  await llegar(page, a);
  await page.keyboard.press('Space');
  await expect(a).toBeChecked();
};
const escribir = async (page: Page, a: Locator, texto: string) => {
  await llegar(page, a);
  await page.keyboard.type(texto);
};
/** En un grupo de opciones, el tabulador entra y las flechas eligen. */
const elegir = async (page: Page, grupo: Locator, opcion: string) => {
  const radios = grupo.getByRole('radio');
  const entrada = (await grupo.getByRole('radio', { checked: true }).count()) ? grupo.getByRole('radio', { checked: true }) : radios.first();
  await llegar(page, entrada);
  const buscada = grupo.getByLabel(opcion);
  if (!(await buscada.isChecked())) await page.keyboard.press('Space');
  for (let i = 0; i < (await radios.count()) && !(await buscada.isChecked()); i++) await page.keyboard.press('ArrowDown');
  await expect(buscada).toBeChecked();
};
/** Desde la lista de herencias. */
const abrir = async (page: Page, nombre: string) => {
  await page.goto('/');
  await pulsar(page, page.getByRole('link', { name: nombre }));
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
};

test('las tareas de quien hereda, en un móvil de 375 px y solo con teclado', async ({ browser }) => {
  test.setTimeout(150_000);
  const carla = await otraPersona(browser);

  await test.step('entra desde el correo', async () => {
    await carla.goto('/entrar');
    await escribir(carla, carla.getByLabel('Tu correo'), 'carla@vidal.example');
    await carla.keyboard.press('Enter');
    await expect(carla.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
    await carla.goto(await enlaceDe('carla@vidal.example', '/entrar/confirmar'));
    await pulsar(carla, boton(carla, 'Entrar'));
    await expect(carla.getByRole('heading', { name: 'Mis herencias' })).toBeVisible();
    await revisar(carla);
  });

  await test.step('mira un bien, alega que falta otro y confirma el inventario', async () => {
    await abrir(carla, 'Familia Vidal · Inventario');
    await pulsar(carla, carla.getByRole('link', { name: 'Ver el inventario' }));
    await pulsar(carla, boton(carla, 'Piso').first());
    await expect(carla.getByRole('dialog')).toBeVisible();
    await carla.keyboard.press('Escape');
    await expect(carla.getByRole('dialog')).toHaveCount(0);
    await pulsar(carla, carla.getByRole('link', { name: 'Presentar una alegación' }));
    const asunto = carla.getByLabel('Asunto');
    await llegar(carla, asunto);
    await carla.keyboard.type('Falta');
    await expect(asunto).toHaveValue('BIEN_QUE_FALTA');
    await escribir(carla, carla.getByLabel('Descripción'), 'Falta la barca.');
    await pulsar(carla, boton(carla, 'Enviar la alegación'));
    await expect(carla.getByText('Alegación enviada')).toBeVisible();
    await pulsar(carla, boton(carla, 'Menú'));
    await pulsar(carla, carla.getByRole('navigation', { name: /^Familia/ }).getByRole('link', { name: /^Inventario/ }));
    await pulsar(carla, boton(carla, 'Confirmar la revisión'));
    await expect(carla.getByText('Revisión del inventario confirmada')).toBeVisible();
  });

  await test.step('elige lo que le importa y lo envía', async () => {
    await abrir(carla, 'Familia Vidal · Preferencias');
    await pulsar(carla, carla.getByRole('link', { name: 'Indicar mis preferencias', exact: true }));
    await elegir(carla, carla.getByRole('group', { name: 'Coche' }), 'Me importa mucho');
    await elegir(carla, carla.getByRole('group', { name: 'Piano' }), 'Me gustaría');
    await elegir(carla, carla.getByRole('group', { name: 'Finca' }), 'Prefiero no recibirlo');
    await pulsar(carla, boton(carla, 'Continuar'));
    await pulsar(carla, boton(carla, 'Aportar 1.000 € más'));
    await pulsar(carla, boton(carla, 'Continuar'));
    await pulsar(carla, boton(carla, 'Enviar mis preferencias'));
    await expect(carla.getByText('Preferencias enviadas')).toBeVisible();
  });

  await test.step('responde a un intercambio desde los avisos', async () => {
    await abrir(carla, 'Familia Vidal · Alegaciones');
    await pulsar(carla, boton(carla, /^Avisos/));
    await pulsar(carla, carla.getByRole('link', { name: 'Responder a un intercambio' }).first());
    await expect(carla.getByRole('heading', { name: 'Bruno entrega Reloj y Carla entrega Piano' })).toBeVisible();
    await pulsar(carla, carla.getByRole('button', { name: 'Aceptar', exact: true }));
    await expect(carla.getByText('Acordado')).toBeVisible();
  });

  await test.step('lee la propuesta y la acepta', async () => {
    await abrir(carla, 'Familia Vidal · Aceptación');
    await pulsar(carla, carla.getByRole('link', { name: 'Responder' }));
    await pulsar(carla, boton(carla, 'Aceptar la propuesta'));
    await marcar(carla, carla.getByLabel('Acepto esta propuesta como base para formalizarla'));
    await pulsar(carla, boton(carla, /^Confirmar$/));
    await expect(carla.getByText('Has aceptado esta propuesta.')).toBeVisible();
  });

  await test.step('en una cerrada, sabe cuándo se borra y puede descargarla', async () => {
    await abrir(carla, 'Familia Vidal · Cerrado');
    await expect(carla.getByRole('heading', { name: /^Se eliminará el \d+ de \w+ de \d{4}$/ })).toBeVisible();
    await expect(carla.getByRole('button', { name: 'Cambiar', exact: true })).toHaveCount(0);
    await llegar(carla, carla.getByRole('link', { name: 'Descargar el documento' }));
    await revisar(carla);
  });
});

test('quien coordina cambia cuánto se guarda un reparto cerrado', async ({ page }) => {
  await page.goto('/entrar');
  await page.getByLabel('Tu correo').fill('marta@vidal.example');
  await boton(page, 'Recibir enlace').click();
  await page.goto(await enlaceDe('marta@vidal.example', '/entrar/confirmar'));
  await boton(page, 'Entrar').click();
  await expect(page.getByRole('link', { name: 'Familia Vidal · Preparación' })).toBeVisible();
  await revisar(page);
  await page.getByRole('link', { name: 'Familia Vidal · Cerrado' }).click();
  await page.getByRole('button', { name: 'Cambiar', exact: true }).click();
  await page.getByLabel('Conservación tras el cierre').selectOption('Siempre');
  await revisar(page);
  await boton(page, 'Guardar').click();
  await expect(page.getByRole('heading', { name: 'Conservación tras el cierre: Siempre' })).toBeVisible();
  await page.goto('/nueva');
  await expect(page.getByLabel('Conservación tras el cierre')).toHaveValue('12');
  await revisar(page);
});
