import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

async function preparar(t, ruta, { sesion = false } = {}) {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/', { cookie: sesion ? e.int.crearSesion({ sub: 'google-oauth2|111', name: 'Jhoan' }) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + '/#' + ruta);
  const vista = page.locator(`#va-page[data-route="${ruta}"]`);
  await vista.waitFor();
  return { page, vista, errores };
}

test('los enlaces antiguos a herramientas llevan a la Guía, sin una cuarta zona', async (t) => {
  const { page, errores } = await preparar(t, 'plataformas');
  await page.evaluate(() => { location.hash = 'ecosistema'; });
  await page.locator('#va-page[data-route="guia"]').waitFor();
  assert.equal(new URL(page.url()).hash, '#guia');
  assert.equal(await page.locator('a[href$="#ecosistema"]').count(), 0);
  assert.equal(await page.locator('#va-page a[href="/descargas"]').first().isVisible(), true);
  assert.doesNotMatch(await page.locator('#va-page').innerHTML(), /overskill/i);
  assert.deepEqual(errores, []);
});

for (const sesion of [false, true]) {
  test(`Dónde jugar ofrece solo torneos de VANTS ${sesion ? 'con sesión' : 'como invitado'}`, async (t) => {
    const { page, vista, errores } = await preparar(t, 'plataformas', { sesion });
    assert.equal(await page.title(), 'VANTS · Dónde jugar');
    assert.equal(await vista.locator('h1').textContent(), 'Juega torneos en VANTS');
    assert.doesNotMatch(await vista.innerHTML(), /overskill|data-salida|cómo queremos colaborar|con un acuerdo/i);
    const portada = vista.locator('.va-portadilla');
    assert.deepEqual(await portada.getByRole('link').evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute('href')])),
      [['Ver torneos', '#torneos'], ['Crear un torneo', '#torneos?crear']]);
    const enlaces = await vista.locator('.va-ps a').evaluateAll(as => as.map(a => a.getAttribute('href')));
    assert.ok(enlaces.every(href => /^(#|\/(?!\/))/.test(href)), enlaces.join());
    assert.deepEqual(await vista.locator('.va-ps-camino h3').allTextContents(),
      ['Arma tu equipo', 'Entra a un torneo', 'Guarda la jugada', 'Que se vea']);
    assert.match((await vista.innerText()).replace(/\s+/g, ' '), /CS2.*VALORANT.*1v1.*eliminación directa.*créditos/i);
    assert.deepEqual(errores, []);
  });
}
