// Contratos de navegación, agenda local y salida voluntaria de VANTS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir } from './helpers/navegador.mjs';
import { montarTorneos } from './helpers/torneo-falso.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';

test('Circuito y Connect son independientes de cualquier sesión externa', async (t) => {
  const int = crearIntFalso();
  const { vants } = montarTorneos(int, {});
  const e = await crearEntorno({ int, bindings: { PLATAFORMA: vants } });
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/#inicio');
  t.after(() => browser.close());
  page.setDefaultTimeout(5500);
  const errores = [], externas = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('request', (r) => { if (new URL(r.url()).hostname.endsWith('overskill.gg')) externas.push(r.url()); });
  const nav = page.locator('#va-circuito');
  await nav.getByRole('link', { name: 'Connect' }).click();
  const vista = page.locator('#va-page[data-route="connect"]');
  await vista.waitFor();
  assert.match(await vista.innerText(), /sin alianza confirmada/i);
  assert.equal(await vista.locator('iframe, form, [href*="overskill.gg"]').count(), 0);
  for (const [nombre, url] of [
    ['Ver competiciones', 'https://app.overskill.gg/es/cs2/tournaments'],
    ['Cómo registrarme', 'https://overskill.gg/'],
  ]) {
    await vista.getByRole('button', { name: nombre }).click();
    const d = page.getByRole('dialog', { name: 'Salir de VANTS' });
    const seguir = d.getByRole('link');
    assert.equal(await seguir.getAttribute('href'), url);
    assert.equal(await seguir.getAttribute('target'), '_blank');
    assert.equal(await seguir.getAttribute('rel'), 'noopener noreferrer');
    assert.equal(await seguir.getAttribute('referrerpolicy'), 'no-referrer');
    await d.getByRole('button', { name: 'Quedarme aquí' }).click();
    assert.equal(new URL(page.url()).hash, '#connect');
  }
  assert.deepEqual(externas, []);
  await page.setViewportSize({width: 375, height: 812});
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('#va-barra button').click();
  assert.equal(await page.locator('#va-menu a[href="#connect"]').count(), 1);
  await page.keyboard.press('Escape');
  await page.goto(e.url.replace('127.0.0.1', 'localhost') + '/#torneos?copa-cs2-enero');
  const calendario = page.locator('[data-calendario]');
  await calendario.waitFor();
  const [archivo] = await Promise.all([page.waitForEvent('download'), calendario.click()]);
  assert.equal(archivo.suggestedFilename(), 'vants-copa-cs2-enero.ics');
  const trozos = [];
  for await (const trozo of await archivo.createReadStream()) trozos.push(trozo);
  const contenido = Buffer.concat(trozos).toString();
  assert.match(contenido, /DTSTART:20270116T200000Z/);
  assert.match(contenido, /UID:copa-cs2-enero@vants.cc/);
  assert.doesNotMatch(contenido, /ATTENDEE|ORGANIZER|overskill|google-oauth2/i);
  assert.deepEqual(errores, []);
});

test('La navegación, la cuenta y la columna social conservan su espacio con sesión', async t => {
  const int = crearIntFalso();
  const e = await crearEntorno({ int });
  t.after(() => e.dispose());
  const cookie = int.crearSesion({ sub: 'google-oauth2|222', name: 'Jugador de prueba' });
  const { page, browser } = await abrir(e, '/#inicio', { cookie });
  t.after(() => browser.close());
  await page.locator('html[data-va-sesion="si"] #va-circuito').waitFor({ timeout: 6000 });
  for (const width of [1024, 1241, 1440]) {
    await page.setViewportSize({ width, height: 880 });
    const orden = await page.evaluate(() => {
      const caja = q => document.querySelector(q).getBoundingClientRect();
      const pc = caja('#va-circuito .vc-pc');
      const cuenta = caja('.rail .identity.dock');
      const nav = caja('#va-circuito nav');
      const buscar = caja('#va-circuito [data-buscar]');
      return caja('#va-circuito .vc-marca').height < 50 && nav.right <= buscar.left &&
        (pc.right || buscar.right) <= caja('.rail .purse').left &&
        cuenta.right <= caja('#va-rail').left;
    });
    assert.ok(orden, 'Sin solapamiento a ' + width + ' px');
  }
});
