import { expect, type Page, test } from '@playwright/test';
import { apiDe, boton, conCorreo, irA, revisar } from './ayuda.ts';
import { CASO_4_7, preparar } from './familia.ts';

conCorreo();
const de = (page: Page, bien: string, para: string) => page.getByRole('group', { name: `Destinatario de ${bien}` }).getByRole('button', { name: para });
const cuentas = (page: Page, quien: string) => page.getByRole('list', { name: 'Cuentas de cada persona' }).getByRole('listitem').filter({ hasText: quien });
const centro = (page: Page) => page.getByRole('status').filter({ hasText: /repartir|equilibr/i });
/** Un punto de la rueda, en vueltas desde arriba. */
const enRueda = async (page: Page, vueltas: number) => {
  const r = (await page.locator('svg[viewBox="0 0 640 500"]').boundingBox())!;
  const [e, a] = [r.width / 640, 2 * Math.PI * vueltas];
  return [r.x + (320 + 170 * Math.sin(a)) * e, r.y + (250 - 170 * Math.cos(a)) * e] as const;
};

test('simular un reparto sin cambiar el de verdad', async ({ page, browser }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 850 });
  const { id, paginas: [ana] } = await preparar(page, browser, { familia: 'Familia Vidal', ...CASO_4_7([40_000, 0, 0]) });
  const enviado: string[] = [];
  for (const p of [page, ana]) p.on('request', (r) => { if (r.method() !== 'GET') enviado.push(r.url()); });

  await test.step('con botones, las cuentas cambian al momento', async () => {
    await irA(page, 'Reparto', 'Simulador');
    await expect(centro(page)).toContainText(/240\.000\s€\s*6 bienes/);
    await revisar(page);
    await de(page, 'Piso', 'Ana').click();
    await expect(cuentas(page, 'Ana')).toContainText(/Aporta\s*40\.000/);
    await expect(centro(page)).toContainText(/90\.000\s€\s*5 bienes/);
    await de(page, 'Finca', 'Bruno').press('Enter');
    await expect(de(page, 'Finca', 'Bruno')).toBeFocused();
    await expect(cuentas(page, 'Bruno')).toContainText(/Pendiente\s*50\.000/);
  });

  await test.step('arrastrando de la lista a la rueda, y de una persona a otra', async () => {
    const foto = (await page.getByRole('listitem').filter({ hasText: 'Coche' }).locator('img').boundingBox())!;
    await page.mouse.move(foto.x + 20, foto.y + 20);
    await page.mouse.down();
    await page.mouse.move(...(await enRueda(page, 0.8)), { steps: 5 });
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/arrastrando.png` });
    await page.mouse.up();
    await expect(de(page, 'Coche', 'Carla')).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(600);
    await page.mouse.move(...(await enRueda(page, 1 / 6)));
    await page.mouse.down();
    await page.mouse.move(...(await enRueda(page, 0.5)), { steps: 5 });
    await page.mouse.up();
    await expect(de(page, 'Piso', 'Bruno')).toHaveAttribute('aria-pressed', 'true');
    await boton(page, 'Deshacer').click();
    await expect(de(page, 'Piso', 'Ana')).toHaveAttribute('aria-pressed', 'true');
  });

  await test.step('completar cierra la rueda, y vender el piso evita aportar', async () => {
    await boton(page, 'Completar por valor').click();
    await expect(centro(page)).toContainText(/Para equilibrar\s*40\.000\s€\s*aporta Ana/);
    await revisar(page);
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/completo.png` });
    await de(page, 'Piso', 'Vender').click();
    await expect(centro(page)).toContainText('sin aportaciones');
    await expect(cuentas(page, 'Dinero')).toContainText(/240\.000/);
    // Sigue ahí al volver de otra pantalla
    await irA(page, 'Inventario');
    await irA(page, 'Reparto', 'Simulador');
    await expect(de(page, 'Piso', 'Vender')).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(centro(page)).toContainText('6 bienes');
  });
  expect(enviado).toEqual([]);

  await test.step('en el móvil, quien hereda parte de la propuesta publicada', async () => {
    const api = apiDe(page);
    await api('POST', `procesos/${id}/propuesta/calcular`, {});
    await api('POST', `procesos/${id}/propuesta/publicar`, { version: (await api('GET', `procesos/${id}/propuesta/taller`)).borrador.version });
    enviado.length = 0;
    await ana.goto(`/procesos/${id}`);
    await expect(boton(ana, 'Menú')).toBeVisible();
    await irA(ana, 'Reparto', 'Simulador');
    await boton(ana, 'Partir de la propuesta').click();
    await expect(centro(ana)).toContainText(/aporta Ana/);
    await expect(cuentas(ana, 'Bruno')).toContainText(/Recibe\s*44\.000/);
    await revisar(ana);
    await de(ana, 'Reloj', 'Bruno').scrollIntoViewIfNeeded();
    if (process.env.CAPTURAS) await ana.screenshot({ path: `${process.env.CAPTURAS}/movil.png` });
    expect(enviado).toEqual([]);
  });
});
