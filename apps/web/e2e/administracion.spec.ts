import { expect, test } from '@playwright/test';
import { LIMITADA } from '../playwright.config.ts';
import { aceptar, apiDe, boton, conCorreo, enlaceDe, entrar, otraPersona, revisar } from './ayuda.ts';

conCorreo();
test.use({ baseURL: LIMITADA.web });
const vista = (page: import('@playwright/test').Page, name: string) => page.getByRole('navigation', { name: 'Administración' }).getByRole('link', { name }).click();

test('registro solo por invitación y administración', async ({ page, browser }) => {
  const persona = () => otraPersona(browser);

  await test.step('sin permiso, la pantalla es la misma y no llega ningún enlace', async () => {
    const nadie = await persona();
    await nadie.goto(`${LIMITADA.web}/registro`);
    await expect(nadie.getByText('el registro es solo por invitación')).toBeVisible();
    await revisar(nadie);
    await nadie.getByLabel('Tu correo').fill('nadie@ejemplo.es');
    await boton(nadie, 'Recibir enlace').click();
    await expect(nadie.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
    await revisar(nadie);
    await nadie.getByRole('link', { name: 'Solicitar una invitación' }).click();
    await expect(nadie.getByLabel('Motivo')).toHaveValue('INVITACION');
    await expect(nadie.getByLabel('Tu correo')).toHaveValue('nadie@ejemplo.es');
    await nadie.getByLabel('Tu nombre').fill('Nadia');
    await revisar(nadie);
    await boton(nadie, 'Enviar').click();
    await expect(nadie.getByText('La respuesta llegará a nadie@ejemplo.es.')).toBeVisible();
    await revisar(nadie);
  });

  await test.step('quien administra confirma desde su correo antes de ver nada', async () => {
    await entrar(page, LIMITADA.admin);
    await boton(page, 'Tu cuenta').click();
    await page.getByRole('link', { name: 'Administración' }).click();
    await expect(page.getByText('confirma tu identidad')).toBeVisible();
    await revisar(page);
    await boton(page, 'Recibir enlace').click();
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
    await page.goto(await enlaceDe(LIMITADA.admin, '/admin/confirmar'));
    await boton(page, 'Abrir la administración').click();
    await expect(page.getByRole('heading', { name: 'Cuentas (1)' })).toBeVisible();
  });

  await test.step('autoriza e invita', async () => {
    await vista(page, 'Invitaciones');
    await page.getByLabel('Correos').fill('rosa.adm@ejemplo.es, mal');
    await boton(page, 'Autorizar e invitar').click();
    await expect(page.getByText('Revisa: mal')).toBeVisible();
    await page.getByLabel('Correos').fill('rosa.adm@ejemplo.es\nvicente.adm@ejemplo.es');
    await boton(page, 'Autorizar e invitar').click();
    await expect(page.getByText('2 correos autorizados.')).toBeVisible();
    await boton(page, 'Retirar: vicente.adm@ejemplo.es').click();
    await expect(page.getByText('vicente.adm@ejemplo.es')).toHaveCount(0);
  });

  await test.step('crea un enlace a la demo, lo copia y lo anula', async () => {
    await vista(page, 'Demostración');
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: LIMITADA.web });
    await page.getByLabel('Para quién es').fill('Jurado del concurso');
    await boton(page, 'Crear enlace').click();
    await boton(page, 'Copiar: Jurado del concurso').click();
    await expect(page.getByText('Copiado')).toBeVisible();
    const enlace = await page.evaluate(() => navigator.clipboard.readText());
    expect(enlace).toMatch(/\/demo#[\w-]{43}$/);
    await revisar(page);
    const visita = await persona();
    await visita.goto(enlace);
    await expect(visita.getByLabel('Personaje')).toHaveValue('Marta');
    // Sus personajes no cuentan como cuentas
    await vista(page, 'Cuentas');
    await expect(page.getByRole('heading', { name: 'Cuentas (1)' })).toBeVisible();
    await vista(page, 'Demostración');
    await expect(page.getByText(/· 1 uso/)).toBeVisible();
    await boton(page, 'Anular: Jurado del concurso').click();
    await expect(page.getByText('No hay enlaces.')).toBeVisible();
    const tarde = await persona();
    await tarde.goto(enlace);
    await expect(tarde.getByRole('heading', { name: 'Este enlace ya no sirve' })).toBeVisible();
  });

  const rosa = await persona();
  await test.step('la persona invitada se registra, crea una herencia e invita a un heredero', async () => {
    await rosa.goto(`${LIMITADA.web}/registro`);
    await rosa.getByLabel('Tu correo').fill('rosa.adm@ejemplo.es');
    await boton(rosa, 'Recibir enlace').click();
    await rosa.goto(await enlaceDe('rosa.adm@ejemplo.es', '/entrar/confirmar'));
    await boton(rosa, 'Entrar').click();
    await expect(rosa.getByRole('link', { name: 'Preparar una herencia' })).toBeVisible();
    const api = apiDe(rosa);
    const { id } = await api('POST', 'procesos', { nombre: 'Familia Vidal', miNombre: 'Rosa', herencia: { nombre: 'Herencia de Luis', fallecidoNombre: 'Luis', territorio: 'GALICIA' } });
    for (const nombre of ['Iván', 'Lara']) {
      const { id: quien } = await api('POST', `procesos/${id}/participantes`, { nombre, rol: 'HEREDERO', email: nombre === 'Iván' ? 'ivan.adm@ejemplo.es' : 'lara.adm@ejemplo.es' });
      await api('POST', `procesos/${id}/participantes/${quien}/invitacion`);
    }
    await aceptar(await persona(), 'ivan.adm@ejemplo.es');
    await rosa.goto(`${LIMITADA.web}/admin`);
    await expect(rosa.getByRole('heading', { name: 'Esta página no existe' })).toBeVisible();
  });

  await test.step('gestiona las cuentas', async () => {
    await vista(page, 'Invitaciones');
    await expect(page.getByText('lara.adm@ejemplo.es')).toBeVisible();
    await revisar(page);
    await vista(page, 'Cuentas');
    await expect(page.getByRole('heading', { name: 'Cuentas (3)' })).toBeVisible();
    await expect(page.getByText('Coordina 1 herencia')).toBeVisible();
    await expect(page.getByText('Familia Vidal')).toHaveCount(0);
    await boton(page, 'Gestionar la cuenta de Iván').click();
    await boton(page, 'Impedir que cree herencias').click();
    await expect(page.getByText('No crea herencias')).toBeVisible();
    await boton(page, 'Gestionar la cuenta de Rosa').click();
    const deRosa = page.getByRole('group', { name: 'Gestionar la cuenta de Rosa' });
    await deRosa.getByRole('button', { name: 'Eliminar la cuenta' }).click();
    await expect(page.getByText('¿Eliminar la cuenta de Rosa?')).toBeVisible();
    await revisar(page);
    await boton(page, 'Eliminar definitivamente').click();
    await expect(page.getByText('Coordina una herencia compartida')).toBeVisible();
    await boton(page, 'Cancelar').click();
    await deRosa.getByRole('button', { name: 'Suspender' }).click();
    await expect(page.getByText('Suspendida', { exact: true })).toBeVisible();
    await rosa.goto(`${LIMITADA.web}/`);
    await expect(rosa.getByRole('heading', { name: 'Mis herencias' })).toHaveCount(0);
    await vista(page, 'Registro de cambios');
    await expect(page.getByText('Cuenta suspendida: rosa.adm@ejemplo.es')).toBeVisible();
    await revisar(page);
  });
});
