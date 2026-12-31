import AxeBuilder from '@axe-core/playwright';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { SMTPServer } from 'smtp-server';
import { PUERTOS } from '../playwright.config.ts';

const correos: { para: string; texto: string }[] = [];
const servidor = () => new SMTPServer({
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
/** Recibe los correos de la API mientras dura el archivo de pruebas. */
export const conCorreo = () => {
  let smtp: SMTPServer;
  test.beforeAll(() => new Promise<void>((ok) => { smtp = servidor(); smtp.listen(PUERTOS.smtp, ok); }));
  test.afterAll(() => new Promise<void>((ok) => smtp.close(() => ok())));
};

export const enlaceDe = async (para: string, ruta: string) => {
  const buscar = () => correos.filter((c) => c.para === para).map((c) => new RegExp(`http://localhost:\\d+${ruta}#[\\w-]{43}`).exec(c.texto)?.[0]).filter(Boolean).at(-1);
  await expect.poll(buscar).toBeTruthy();
  return buscar()!;
};
/** Accesible según axe y sin desplazamiento horizontal, también en otros anchos. */
export const revisar = async (page: Page) => {
  // Arriba del todo: a media página, axe da por pequeño lo que la cabecera fija tapa en ese momento
  await page.evaluate(() => scrollTo(0, 0));
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
  const vista = page.viewportSize()!;
  for (const width of [320, 768, vista.width]) {
    await page.setViewportSize({ ...vista, width });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `se desborda a ${width} px`).toBeLessThanOrEqual(0);
  }
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${String(++captura).padStart(2, '0')}.png`, fullPage: true });
};
let captura = 0;
/** El menú de una herencia y, dentro del módulo, sus pantallas. En el móvil hay que desplegar el menú. */
export const irA = async (page: Page, modulo: string, pantalla?: string) => {
  const menu = boton(page, 'Menú');
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('navigation', { name: /^Familia/ }).getByRole('link', { name: new RegExp(`^${modulo}`) }).click();
  if (pantalla) await secciones(page).getByRole('link', { name: new RegExp(`^${pantalla}`) }).click();
};
export const secciones = (page: Page) => page.getByRole('navigation', { name: /^Secciones de/ });
/** Cada persona entra desde su propia dirección: el límite de enlaces por IP sigue activo en las pruebas. */
let ip = 0;
const cabeceras = () => ({ 'X-Forwarded-For': `10.0.0.${++ip}` });
/** En las pruebas, quien coordina usa el ordenador; los demás, el móvil. */
export const otraPersona = async (b: Browser) => (await b.newContext({ extraHTTPHeaders: cabeceras(), locale: 'es-ES', viewport: { width: 375, height: 812 } })).newPage();
export const boton = (p: Page, name: string | RegExp) => p.getByRole('button', { name });
export const entrar = async (page: Page, correo: string) => {
  await page.context().setExtraHTTPHeaders(cabeceras());
  await page.goto('/entrar');
  await page.getByLabel('Tu correo').fill(correo);
  await boton(page, 'Recibir enlace').click();
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
  await page.goto(await enlaceDe(correo, '/entrar/confirmar'));
  await boton(page, 'Entrar').click();
  await expect(page).toHaveURL(/\/$/);
};
/** Llama a la API con la sesión de esa página. */
export const apiDe = (page: Page) => async (metodo: 'GET' | 'POST' | 'PUT', ruta: string, data?: object) => {
  const r = await page.evaluate(async ([m, u, d]) => {
    const x = await fetch(`/api/${u}`, { method: m, ...(d ? { headers: { 'Content-Type': 'application/json' }, body: d } : {}) });
    return { estado: x.status, texto: await x.text() };
  }, [metodo, ruta, data && JSON.stringify(data)] as const);
  expect(r.estado, r.texto).toBeLessThan(300);
  return r.texto ? JSON.parse(r.texto) : null;
};
/** Acepta la invitación que le llegó por correo y entra. */
export const aceptar = async (page: Page, correo: string) => {
  await page.goto(await enlaceDe(correo, '/invitacion'));
  await boton(page, 'Continuar').click();
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
  await page.goto(await enlaceDe(correo, '/entrar/confirmar'));
  await boton(page, 'Entrar').click();
  await expect(page).not.toHaveURL(/entrar|invitacion/);
};
/** Un PNG liso de 64 × 48. */
export const foto = { name: 'casa.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAARElEQVR42u3PQQkAAAgEsOufwR5msJUV/AqDFVim67UICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICFwtl9RReHcm0HsAAAAASUVORK5CYII=', 'base64') };
