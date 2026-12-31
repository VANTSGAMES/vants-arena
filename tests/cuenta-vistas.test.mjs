import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';
import { iniciar } from './helpers/cuenta.mjs';

test('las vistas consumen datos de la cuenta y escapan el texto externo', async (t) => {
  const { e, cookie } = await iniciar(t);
  const { browser, page } = await abrir(e, '/#configuracion/conexiones', { cookie });
  t.after(() => browser.close());
  page.setDefaultTimeout(5000);
  const panel = page.locator('#va-page');
  await panel.getByText('CanalPrueba', { exact: false }).waitFor();
  for (const [url, texto] of [
    ['configuracion/plan', 'Pase de copa'],
    ['perfil/historial', 'Sin partidas'],
    ['cs2/clips/manage', 'Ronda final'],
  ]) {
    await page.goto(baseNavegador(e) + '/#' + url);
    await panel.getByText(texto, { exact: true }).first().waitFor();
  }
  assert.equal(await panel.locator('a[href^="javascript:"]').count(), 0);
  await page.getByRole('button', { name: 'Abrir notificaciones' }).click();
  await page.locator('#va-social').getByText('Tu equipo juega hoy').waitFor();
  assert.equal(await page.locator('#va-social img[src=x]').count(), 0);
  assert.equal(e.int.refreshes, 1);
});

test('el menú incluye rango, FACEIT y estado de correo sin divulgar la dirección', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  const cookie = e.int.crearSesion({
    sub: 'google-oauth2|111',
    name: 'Jhoan',
    email: 'privado@example.test',
    email_verified: true,
  });
  const { browser, page } = await abrir(e, '/', { cookie });
  t.after(() => browser.close());
  page.setDefaultTimeout(6000);
  await page.locator('header button.profile').filter({ hasText: 'Jhoan' }).click();
  const menu = page.locator('dialog.drawer');
  await menu.getByText('Correo verificado').waitFor();
  assert.doesNotMatch(await menu.innerText(), /privado@example/);
  await menu.getByRole('link', { name: 'Importar rango de FACEIT' }).click();
  await page.waitForFunction(() => document.activeElement?.dataset.red === 'faceit' || document.activeElement?.closest('[data-red="faceit"]'));
});
