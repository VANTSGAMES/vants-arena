// Canjear códigos VANTS en Recompensas sin salir de Arena (/api/arena/canje).
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { montarCanje } from './helpers/canje-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan' };

async function preparar(t, { sesion = true, ruta = '/#recompensas', cuenta = {}, movil = false } = {}) {
  const int = crearIntFalso();
  const estado = montarCanje(int);
  Object.assign(estado.cuenta, cuenta);
  const e = await crearEntorno({ int });
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/ui/vants-emblema-v.png', { cookie: sesion ? int.crearSesion(JHOAN) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + ruta);
  const vista = page.locator('#va-page[data-route="recompensas"]');
  await vista.locator('ul.va-rc-lista > li').first().waitFor();
  await page.waitForFunction(() => [...document.styleSheets].some((s) => s.href?.endsWith('/arena/interfaz.css')));
  return { e, page, vista, estado, errores, canje: vista.locator('.va-rc-seccion', { has: page.getByRole('heading', { name: 'Canjea un código' }) }) };
}

test('un código VANTS suma sus créditos; si no vale, dice por qué y se puede corregir', async (t) => {
  const { page, vista, estado, errores, canje } = await preparar(t);
  estado.codigos.set('VANTS-AB12-CD34', { tipo: 'creditos', valor: 250 });
  estado.codigos.set('VANTS-OTRO-0001', { tipo: 'insignia', valor: 'CHAMPION' });
  await canje.getByRole('button', { name: 'Canjear código' }).click();
  let d = page.getByRole('dialog', { name: 'Canjear un código VANTS' });
  const campo = d.getByRole('textbox', { name: 'Código' });
  assert.equal(await campo.evaluate((c) => c === document.activeElement), true);
  const enviar = d.getByRole('button', { name: 'Canjear', exact: true });
  assert.equal(await enviar.isDisabled(), true, 'sin código no se puede enviar');
  await campo.fill('vants-ab12-cd35');
  await enviar.click();
  await d.getByRole('alert').filter({ hasText: 'Ese código no existe' }).waitFor();
  assert.equal(await campo.inputValue(), 'vants-ab12-cd35', 'el texto sigue ahí para corregirlo');
  await campo.fill('vants-ab12-cd34');
  await campo.press('Enter');
  await d.waitFor({ state: 'detached' });
  await canje.getByRole('status').filter({ hasText: 'Código canjeado: +250 créditos.' }).waitFor();
  await vista.locator('.va-rc-saldo').getByText('370').waitFor();
  // El menú de la cuenta también enseña el saldo nuevo, sin recargar.
  await page.locator('button.profile, button.feiss').first().click();
  await page.locator('#va-account .va-balance').getByText('370', { exact: true }).waitFor();
  await page.keyboard.press('Escape');

  await canje.getByRole('button', { name: 'Canjear código' }).click();
  d = page.getByRole('dialog', { name: 'Canjear un código VANTS' });
  await d.getByRole('textbox', { name: 'Código' }).fill('VANTS-OTRO-0001');
  await d.getByRole('button', { name: 'Canjear', exact: true }).click();
  await canje.getByRole('status').filter({ hasText: 'Código canjeado. Recompensa añadida a tu cuenta.' }).waitFor();
  assert.doesNotMatch(await vista.innerText(), /CHAMPION|insignia/i);
  assert.deepEqual(errores, []);
});

test('se llega directo al código desde el aviso de VANTS y desde el menú, y a tus premios', async (t) => {
  // Los avisos con un código mandan a /canjear; el código puede venir ya escrito.
  const { e, page, vista } = await preparar(t, { ruta: '/canjear' });
  const d = page.getByRole('dialog', { name: 'Canjear un código VANTS' });
  await d.waitFor();
  assert.equal(new URL(page.url()).hash, '#recompensas', 'al recargar no se vuelve a abrir');
  await page.keyboard.press('Escape');
  await d.waitFor({ state: 'detached' });

  await page.goto(baseNavegador(e) + '/#recompensas?codigo=VANTS-AB12-CD34');
  await d.waitFor();
  assert.equal(await d.getByRole('textbox', { name: 'Código' }).inputValue(), 'VANTS-AB12-CD34');
  await page.keyboard.press('Escape');

  const menu = async () => {
    await page.locator('button.profile, button.feiss').first().click();
    return page.locator('#va-account');
  };
  await (await menu()).getByRole('link', { name: 'Ingresar código' }).click();
  await d.waitFor();
  await page.keyboard.press('Escape');
  await d.waitFor({ state: 'detached' });
  await (await menu()).getByRole('link', { name: 'Ingresar código' }).click();
  await d.waitFor(); // también la segunda vez
  await page.keyboard.press('Escape');
  await d.waitFor({ state: 'detached' });
  await (await menu()).getByRole('link', { name: 'Mis premios' }).click();
  await vista.getByRole('tab', { name: 'Historial', selected: true }).waitFor();
});

test('las direcciones de la demo con premios, equipos y billetera de ejemplo llevan a lo de verdad', async (t) => {
  const { page } = await preparar(t);
  for (const [vieja, nueva, comprobar] of [
    ['premios', '#recompensas', () => page.getByRole('tab', { name: 'Historial', selected: true })],
    ['equipos/crear', '#equipos?crear', () => page.getByRole('dialog', { name: 'Crear equipo' })],
    ['billetera', '#perfil?movimientos', () => page.locator('#va-pf-movimientos')],
    ['perfil/rango', '#perfil/analisis', () => page.locator('.va-fi-analisis')],
    ['premios/codigo', '#recompensas', () => page.getByRole('dialog', { name: 'Canjear un código VANTS' })],
  ]) {
    await page.evaluate((h) => (location.hash = h), vieja);
    await comprobar().waitFor();
    assert.equal(new URL(page.url()).hash, nueva, vieja);
    await page.keyboard.press('Escape');
  }
});

test('sin sesión se entra primero y se vuelve al canje', async (t) => {
  const { page, canje } = await preparar(t, { sesion: false, ruta: '/#recompensas?codigo' });
  const hrefs = await canje.getByRole('link', { name: 'Entra para canjear' }).evaluateAll((l) => l.map((a) => a.getAttribute('href')));
  assert.deepEqual(hrefs, ['/entrar?volver=%2F%23recompensas%3Fcodigo']);
  assert.equal(await page.getByRole('dialog').count(), 0);
  await page.waitForFunction(() => {
    const h = [...document.querySelectorAll('#va-page h2')].find((x) => x.textContent === 'Canjea un código');
    const { top } = h.getBoundingClientRect();
    return top >= 0 && top < innerHeight;
  });
});

test('en el móvil el diálogo cabe en la pantalla', async (t) => {
  const { page, canje } = await preparar(t, { movil: true });
  await canje.getByRole('button', { name: 'Canjear código' }).click();
  const caja = await page.getByRole('dialog', { name: 'Canjear un código VANTS' }).boundingBox();
  assert.ok(caja.x >= 0 && caja.x + caja.width <= 390 && caja.y >= 0 && caja.y + caja.height <= 844, JSON.stringify(caja));
});
