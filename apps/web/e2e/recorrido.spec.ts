import AxeBuilder from '@axe-core/playwright';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { SMTPServer } from 'smtp-server';
import { PUERTOS } from '../playwright.config.ts';

const correos: { para: string; texto: string }[] = [];
const smtp = new SMTPServer({
  authOptional: true,
  disabledCommands: ['STARTTLS'],
  onData(flujo, sesion, listo) {
    let texto = '';
    flujo.on('data', (d: Buffer) => (texto += d.toString()));
    flujo.on('end', () => {
      // Deshace los cortes de línea de quoted-printable
      correos.push({ para: sesion.envelope.rcptTo[0].address, texto: texto.replace(/=\r?\n/g, '').replace(/=3D/g, '=') });
      listo();
    });
  },
});
test.beforeAll(() => new Promise<void>((ok) => void smtp.listen(PUERTOS.smtp, ok)));
test.afterAll(() => new Promise<void>((ok) => smtp.close(() => ok())));

const enlaceDe = async (para: string, ruta: string) => {
  const buscar = () => correos.filter((c) => c.para === para).map((c) => new RegExp(`http://localhost:\\d+${ruta}#[\\w-]{43}`).exec(c.texto)?.[0]).filter(Boolean).at(-1);
  await expect.poll(buscar).toBeTruthy();
  return buscar()!;
};
/** Accesible según axe y sin desplazamiento horizontal. */
const revisar = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${String(++captura).padStart(2, '0')}.png`, fullPage: true });
};
let captura = 0;
const otraPersona = async (b: Browser) => (await b.newContext({ locale: 'es-ES', viewport: { width: 375, height: 812 } })).newPage();
const boton = (p: Page, name: string | RegExp) => p.getByRole('button', { name });

test('de crear una herencia a que alguien acepte la invitación', async ({ page, browser }) => {
  await test.step('Marta entra solo con el teclado', async () => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeFocused();
    await revisar(page);
    await page.keyboard.press('Tab');
    await page.keyboard.type('marta@ejemplo.es');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Mira tu correo' })).toBeVisible();
    await revisar(page);
    await page.goto(await enlaceDe('marta@ejemplo.es', '/entrar/confirmar'));
    await expect(page).toHaveURL(/confirmar$/);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Todavía no participas')).toBeVisible();
    await revisar(page);
  });

  await test.step('empieza una herencia', async () => {
    await page.getByRole('link', { name: 'Empezar una herencia' }).click();
    await page.getByLabel('Tu nombre').fill('Marta');
    await page.getByLabel('Nombre para este reparto').fill('Familia Vidal');
    await page.getByLabel('Nombre de la persona fallecida').fill('Rosa Vidal');
    await page.getByLabel(/Fecha de fallecimiento/).fill('2026-03-02');
    await page.getByLabel(/Territorio/).fill('Galicia');
    await page.getByLabel('Sí').check();
    await revisar(page);
    await boton(page, 'Continuar').click();
    await expect(page.getByRole('heading', { name: 'Quién participa' })).toBeVisible();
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
    await page.getByLabel(/Representa a alguien/).check();
    await page.getByLabel('¿A quién representa?').selectOption('Carla');
    await revisar(page);
    await boton(page, 'Guardar').click();
    await expect(page.getByText('Representa a Carla · Sin correo')).toBeVisible();
    await boton(page, 'Añadir a una persona').click();
    await page.getByLabel('Nombre').fill('Repetida');
    await page.getByLabel(/^Correo/).fill('ana@ejemplo.es');
    await boton(page, 'Guardar').click();
    await expect(page.getByText('Ya hay una persona con ese correo')).toBeVisible();
    await boton(page, 'Cancelar').click();
  });

  await test.step('reparte las cuotas', async () => {
    await page.getByRole('link', { name: 'Siguiente' }).click();
    await page.getByLabel('Cuota de Ana').fill('un tercio');
    await expect(page.getByText('No entendemos «un tercio»')).toBeVisible();
    await page.getByLabel('Cuota de Ana').fill('1/3');
    await page.getByLabel('Cuota de Bruno').fill('1/3');
    await expect(page.getByRole('status')).toContainText('Suman 2/3. Falta 1/3.');
    await revisar(page);
    await boton(page, /partes iguales/).click();
    await expect(page.getByRole('status')).toContainText('Está completo');
    await expect(page.getByRole('link', { name: 'Siguiente' })).toHaveCount(0);
    await boton(page, 'Guardar cuotas').click();
    await expect(page.getByRole('status')).toContainText('Guardado');
    await page.getByRole('link', { name: 'Siguiente' }).click();
    await expect(page.getByText('están completas')).toBeVisible();
    await revisar(page);
  });

  await test.step('un cambio hecho en otra ventana no se pisa', async () => {
    const otra = await page.context().newPage();
    await page.getByRole('link', { name: 'Cuotas' }).click();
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
    await page.getByRole('link', { name: 'Personas' }).click();
    await boton(page, 'Invitar a Ana').click();
    await expect(page.getByText(/Invitación enviada/)).toBeVisible();
    await revisar(page);
    await ana.goto(await enlaceDe('ana@ejemplo.es', '/invitacion'));
    await revisar(ana);
    await boton(ana, 'Continuar').click();
    await expect(ana.getByRole('heading', { name: 'Mira tu correo' })).toBeVisible();
    await ana.goto(await enlaceDe('ana@ejemplo.es', '/entrar/confirmar'));
    await boton(ana, 'Entrar').click();
    await expect(ana.getByRole('heading', { name: 'Se está preparando' })).toBeVisible();
    await expect(ana.getByText('Bruno')).toHaveCount(0);
    await revisar(ana);
  });

  await test.step('alguien ajeno no encuentra el proceso', async () => {
    await page.getByRole('link', { name: 'Familia Vidal' }).click();
    await expect(page.getByText('Hereda · Ya participa', { exact: true })).toBeVisible();
    await expect(page.getByText('Marta coordina y también hereda')).toBeVisible();
    await revisar(page);
    const url = page.url();
    await page.getByRole('link', { name: 'Ver toda la actividad' }).click();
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
    await boton(ana, 'Salir').click();
    await expect(ana).toHaveURL(/entrar$/);
    await ana.goto('/');
    await expect(ana).toHaveURL(/entrar$/);
  });
});
