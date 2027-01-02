// Los enlaces guardados de las zonas retiradas llevan a la Guía o a Torneos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

async function preparar(t, ruta, { sesion = false } = {}) {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  const { page, browser, context } = await abrir(e, '/', { cookie: sesion ? e.int.crearSesion({ sub: 'google-oauth2|111', name: 'Jhoan' }) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + '/#' + ruta);
  const vista = page.locator(`#va-page[data-route="${ruta}"]`);
  await vista.waitFor();
  return { e, page, context, vista, errores };
}

test('los enlaces antiguos a herramientas llevan a la Guía, sin una cuarta zona', async (t) => {
  const { page, errores } = await preparar(t, 'plantilla');
  await page.evaluate(() => { location.hash = 'ecosistema'; });
  await page.locator('#va-page[data-route="guia"]').waitFor();
  assert.equal(new URL(page.url()).hash, '#guia');
  assert.equal(await page.locator('a[href$="#ecosistema"]').count(), 0);
  assert.equal(await page.locator('#va-page a[href="/descargas"]').first().isVisible(), true);
  assert.deepEqual(errores, []);
});

test('los enlaces a partidas abren Torneos sin ofrecer PvP, incluso con sesión', async (t) => {
  const { page, errores } = await preparar(t, 'inicio', { sesion: true });
  for (const ruta of ['sala', 'sala?prueba', 'pvp', 'plataformas', 'cs2/play?modo=duelo']) {
    await page.evaluate(r => { location.hash = r; }, ruta);
    await page.waitForURL(url => url.hash === '#torneos');
    await page.locator('#va-page[data-route="torneos"]').waitFor();
    assert.equal(await page.locator('[data-jugador-sala], [data-salida], [href="#sala"]').count(), 0);
    await page.evaluate(() => { location.hash = 'plantilla'; });
    await page.locator('#va-page[data-route="plantilla"]').waitFor();
  }
  assert.deepEqual(errores, []);
});
