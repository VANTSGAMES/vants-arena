// La sección Ranking de Arena muestra el ranking real de la comunidad (GET /api/arena/ranking)
// con filtros locales para explorar la comunidad.
// El día y la semana cuentan los puntos de las partidas de Jugar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { sembrarCarrera, sembrarPremio } from './helpers/carrera.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const jugador = { sub: 'google-oauth2|222', name: 'Nombre de acceso' };
const STEAM = '/auth/steam/start?returnTo=%2Fes%2Fcs2%2Fplay';

const fuentes = () => ({
  ranking: {
    ok: true,
    xp: [{ pos: 1, nick: 'NoDebeSalir', xp: 99999 }],
    faceit: [
      { vants: null, nick: 'kira_cs', pais: 'co', nivel: 10, elo: 2300, partidas: 812, winrate: 58, kd: 1.31,
        url: 'https://www.faceit.com/es/players/kira_cs', avatar: 'https://distribution.faceit-cdn.net/k.jpg',
        actualizado: '2026-12-21 04:02:51' },
      { vants: '<b>Feis</b>', nick: 'feis_faceit', pais: 've', nivel: 4, elo: 1234, partidas: 49, winrate: 33,
        kd: 0.26, url: 'https://www.faceit.com/es/players/feis_faceit', actualizado: '2026-12-21 04:00:00' },
    ],
  },
  valo: {
    ok: true,
    jugadores: [
      { pid: 'a501bcf3d4e67890', cuenta: true, nick: 'Lumen', tier: 'Ascendente', region: 'latam', tier_id: 21, actualizado: '2026-12-21T03:58:50.988Z',
        icono: 'https://media.valorant-api.com/competitivetiers/x/21/largeicon.png' },
      { pid: '5924bf0c30a8d688', cuenta: false, nick: '<i>Sombra</i>', tier: 'Plata', region: null, tier_id: 9, actualizado: '2026-12-21T03:58:50.988Z' },
    ],
  },
  fallan: false,
});

async function preparar(t, { sesion = false, movil = false } = {}) {
  const datos = fuentes();
  const int = crearIntFalso();
  const original = int.fetch;
  int.fetch = async (request) => {
    const ruta = new URL(request.url).pathname;
    if (ruta === '/ranking' || ruta === '/valorant/ranking') {
      if (datos.fallan) return new Response('caído', { status: 500 });
      return Response.json(ruta === '/ranking' ? datos.ranking : datos.valo);
    }
    return original(request);
  };
  const e = await crearEntorno({ int });
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/', { cookie: sesion ? e.int.crearSesion(jugador) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  const pedidas = [];
  page.on('request', (r) => r.url().includes('/api/arena/ranking') && pedidas.push(r.url()));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + '/#ranking');
  await page.locator(`html[data-va-sesion="${sesion ? 'si' : 'no'}"]`).waitFor({ state: 'attached' });
  // Lo que se comprueba depende de interfaz.css: se espera a que esté cargada.
  await page.waitForFunction(() => [...document.styleSheets].some((s) => s.href?.endsWith('/arena/interfaz.css')));
  const vista = page.locator('#va-page[data-route="ranking"]');
  await vista.waitFor();
  return { e, page, vista, datos, errores, pedidas };
}

const oculto = async (loc) => (await loc.count()) === 0 || !(await loc.first().isVisible());

test('Ranking muestra el ranking real de FACEIT y VALORANT con las pestañas del circuito', async (t) => {
  const { page, vista, errores, pedidas } = await preparar(t);
  assert.ok(await oculto(page.locator('#root > main:not(#va-page)')), 'la tabla de ejemplo de la demo no se ve');

  const pestanas = vista.getByRole('tab');
  assert.deepEqual(await pestanas.allTextContents().then((x) => x.map((s) => s.trim())), [
    'CS2 · FACEIT', 'VALORANT', 'Día', 'Semana', 'Rivales', 'Rachas', 'Campeones', 'Salón de la fama',
  ]);
  assert.equal(await pestanas.first().getAttribute('aria-selected'), 'true');
  assert.equal((await vista.locator('h1').textContent()).trim(), 'Ranking FACEIT de VANTS');
  assert.equal(await page.title(), 'VANTS · Ranking FACEIT de VANTS');

  const panel = vista.getByRole('tabpanel');
  const filas = panel.locator('ol.va-rk-lista > li');
  await filas.first().waitFor();
  assert.equal(await filas.count(), 2);
  const primera = filas.nth(0);
  assert.match(await primera.innerText(), /1[\s\S]*kira_cs[\s\S]*CO[\s\S]*10[\s\S]*2300/);
  const enlace = primera.locator('a');
  assert.equal(await enlace.getAttribute('href'), 'https://www.faceit.com/es/players/kira_cs');
  assert.equal(await enlace.getAttribute('target'), '_blank');
  assert.match(await enlace.getAttribute('rel'), /noopener/);
  // Los nombres de los jugadores se muestran como texto, nunca como HTML.
  const segunda = filas.nth(1);
  assert.match(await segunda.innerText(), /<b>Feis<\/b>[\s\S]*feis_faceit/);
  assert.equal(await segunda.locator('b', { hasText: /^Feis$/ }).count(), 0);

  const datos = panel.locator('dl.va-rk-datos');
  assert.match(await datos.innerText(), /2\s*jugadores/i);
  assert.match(await datos.innerText(), /kira_cs/);
  const texto = await page.locator('#va-page').innerText();
  assert.doesNotMatch(texto, /DEMO|NoDebeSalir|Nexo|USDC|overskill/i);

  // Sin sesión: entrar con Steam para salir en la tabla.
  const lado = panel.locator('aside');
  assert.equal(await lado.getByRole('link', { name: 'Conecta con Steam' }).getAttribute('href'), STEAM);

  await pestanas.nth(1).click();
  assert.equal(await pestanas.nth(1).getAttribute('aria-selected'), 'true');
  assert.equal(await pestanas.first().getAttribute('aria-selected'), 'false');
  assert.equal((await vista.locator('h1').textContent()).trim(), 'Ranking VALORANT de VANTS');
  await panel.locator('ol.va-rk-lista > li').first().waitFor();
  const deValorant = panel.locator('ol.va-rk-lista > li');
  assert.equal(await deValorant.count(), 2);
  assert.match(await deValorant.first().innerText(), /Lumen[\s\S]*Ascendente[\s\S]*LATAM/);
  assert.doesNotMatch(await deValorant.first().innerText(), /Discord/);
  assert.equal(await deValorant.first().locator('a').getAttribute('href'), '#u/a501bcf3d4e67890');
  // Quien solo está en Discord tiene una ficha de comunidad.
  assert.match(await deValorant.nth(1).innerText(), /2[\s\S]*<i>Sombra<\/i>[\s\S]*Miembro del Discord[\s\S]*Plata/);
  assert.equal(await deValorant.nth(1).locator('a').getAttribute('href'), '#u/valorant-5924bf0c30a8d688');
  // Para salir ya no hace falta vincular nada.
  assert.match(await panel.locator('aside').innerText(), /No hace falta tener cuenta VANTS/);

  await pestanas.nth(2).click();
  assert.equal((await vista.locator('h1').textContent()).trim(), 'Ranking del día');
  assert.equal(await panel.locator('ol.va-rk-lista > li').count(), 0);
  assert.match(await panel.innerText(), /buscador de VANTS/i);

  // Las pestañas no vuelven a pedir los datos.
  assert.equal(pedidas.length, 1);
  assert.deepEqual(errores, []);
});

test('en VALORANT, pasar el ratón por la fila abre la tarjeta del jugador y su perfil', async t => {
  const { page, vista, errores } = await preparar(t);
  const pid = 'a501bcf3d4e67890';
  await page.route('**/api/arena/tarjeta/' + pid, r => r.fulfill({
    json: { ok: true, jugador: { pid, alias: 'lumen', nick: 'Lumen' } },
  }));
  await vista.getByRole('tab', { name: 'VALORANT' }).click();
  const fila = vista.locator('.va-rk-fila', { hasText: 'Lumen' });
  assert.equal(await fila.getAttribute('href'), '#u/' + pid);
  await fila.locator('.va-rk-nombre').hover();
  const tarjeta = page.getByRole('dialog', { name: 'Lumen' });
  await tarjeta.waitFor();
  assert.equal(await tarjeta.getByRole('link', { name: 'Ver perfil' }).getAttribute('href'), '#u/lumen');
  assert.deepEqual(errores, []);
});

test('el día y la semana enseñan los puntos de Jugar, y se entra directo a la semana', async (t) => {
  const { e, page, vista, errores } = await preparar(t);
  const panel = vista.getByRole('tabpanel');
  await vista.getByRole('tab', { name: 'Día' }).click();
  await panel.getByText('Nadie ha jugado hoy todavía').waitFor();
  assert.equal(await panel.locator('.va-rk-tabla').getByRole('link', { name: 'Jugar' }).getAttribute('href'), '#cs2/play');

  await sembrarCarrera(e);
  await page.goto('about:blank');
  await page.goto(baseNavegador(e) + '/#ranking?semana');
  await vista.waitFor();
  assert.equal(await vista.getByRole('tab', { name: 'Semana' }).getAttribute('aria-selected'), 'true');
  const filas = panel.locator('ol.va-rk-lista > li');
  await filas.first().waitFor();
  assert.equal(await filas.count(), 2);
  assert.match(await filas.nth(0).innerText(), /1[\s\S]*<b>Kira<\/b>[\s\S]*1 partida · 1 ganada · le faltan 2 rivales[\s\S]*3\s*pts/i);
  assert.equal(await filas.nth(0).locator('a').getAttribute('href'), '#u/' + 'a'.repeat(16));
  assert.match(await filas.nth(1).innerText(), /2[\s\S]*Runa[\s\S]*1 partida · 0 ganadas[\s\S]*1\s*pt/i);
  assert.equal(await filas.nth(1).locator('a').count(), 0);
  const datos = await panel.locator('dl.va-rk-datos').innerText();
  assert.match(datos, /2 jugadores/);
  assert.match(datos, /Cierra en\s*\d+ (día|h|min)/i);
  assert.match(await panel.locator('aside').innerText(), /ganar, 3[\s\S]*15, 10 y 5 créditos VANTS[\s\S]*3 rivales distintos/);
  assert.equal(await panel.getByText('+15 créditos').count(), 0);
  await vista.getByRole('tab', {name:'Rivales'}).click();
  assert.match(await panel.innerText(), /Kira.*Runa|Runa.*Kira/is);
  await vista.getByRole('tab', {name:'Rachas'}).click();
  assert.match(await panel.innerText(), /1 victoria/i);
  for (const name of ['Campeones','Salón de la fama']) {
    await vista.getByRole('tab', {name}).click();
    assert.match(await panel.innerText(), /sin resultados/i);
  }
  await sembrarPremio(e);
  await page.reload();
  assert.match(await filas.filter({ hasText: '+15 créditos' }).innerText(), /Kira[\s\S]*3 partidas · 3 ganadas · \+15 créditos/);
  await vista.getByRole('tab', { name: 'Día' }).click();
  assert.doesNotMatch(await panel.innerText(), /créditos/, 'el día no da premios');
  assert.deepEqual(errores, []);
});

test('con sesión, el panel lateral lleva a vincular FACEIT', async (t) => {
  const { vista, errores } = await preparar(t, { sesion: true });
  const lado = vista.getByRole('tabpanel').locator('aside');
  const vincular = lado.getByRole('link', { name: 'Vincular FACEIT' });
  await vincular.waitFor();
  assert.equal(await vincular.getAttribute('href'), '#configuracion/conexiones?faceit');
  assert.ok(await oculto(lado.getByRole('link', { name: 'Conecta con Steam' })));
  assert.deepEqual(errores, []);
});

test('sin jugadores se dice que la tabla está vacía; si falla, se puede reintentar', async (t) => {
  const { page, vista, datos } = await preparar(t);
  const panel = vista.getByRole('tabpanel');
  await panel.locator('ol.va-rk-lista > li').first().waitFor();

  datos.ranking.faceit = [];
  datos.fallan = true;
  await page.reload();
  await page.locator('#va-page[data-route="ranking"]').waitFor();
  const aviso = panel.getByRole('alert');
  await aviso.waitFor();
  assert.match(await aviso.innerText(), /No se pudo cargar el ranking/i);

  datos.fallan = false;
  await panel.getByRole('button', { name: 'Reintentar' }).click();
  await panel.getByText(/Nadie en la tabla todavía/i).waitFor();
  assert.equal(await panel.locator('ol.va-rk-lista > li').count(), 0);
});

test('en el móvil la tabla cabe sin desplazarse de lado', async (t) => {
  const { page, vista, errores } = await preparar(t, { movil: true });
  await vista.locator('ol.va-rk-lista > li').first().waitFor();
  const ancho = await page.evaluate(() => document.scrollingElement.scrollWidth);
  assert.ok(ancho <= 390, 'ancho de la página: ' + ancho);
  assert.ok(await vista.locator('ol.va-rk-lista > li').first().isVisible());
  assert.deepEqual(errores, []);
});

test('las ocho pestañas caben sin desplazamiento horizontal en portátil, tableta y móvil', async t => {
  const { page, vista } = await preparar(t);
  await page.evaluate(() => document.fonts.ready);
  const tabs = vista.getByRole('tablist');
  for (const width of [1440,1280,1080,900,768,390,320]) {
    await page.setViewportSize({width, height:900});
    assert.ok(await tabs.evaluate(el => el.scrollWidth <= el.clientWidth), 'pestañas visibles a ' + width);
  }
});

test('la ficha de comunidad de VALORANT se abre al pasar el ratón y en móvil sin crear una cuenta', async t => {
  const { page, vista, errores } = await preparar(t);
  await vista.getByRole('tab', { name: 'VALORANT' }).click();
  const fila = vista.locator('.va-rk-fila', { hasText: 'Sombra' });
  await fila.hover();
  const tarjeta = page.locator('#va-tarjeta');
  await tarjeta.waitFor();
  assert.match(await tarjeta.innerText(), /Plata/);
  assert.equal(await tarjeta.getByRole('button').count(), 0);
  await tarjeta.getByRole('link', { name: 'Ver perfil' }).click();
  await page.locator('.va-fi-nombre h1').waitFor();
  assert.equal(await page.locator('.va-fi-nombre h1').textContent(), '<i>Sombra</i>');
  assert.match(await page.locator('#va-page').innerText(), /Plata/);
  assert.equal(await page.locator('#va-page .va-fi-nombre i').count(), 0);
  assert.ok(await page.locator('#va-page a[href^="/entrar"]').count());
  await page.setViewportSize({ width: 360, height: 800 });
  await page.reload();
  await page.locator('.va-fi-nombre h1').waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errores, []);
});

test('Filtrar el ranking global mantiene el puesto y no vuelve a pedir los datos', async (t) => {
  const { vista, pedidas } = await preparar(t);
  await vista.locator('.va-rk-lista li').first().waitFor();
  const filtro = vista.getByRole('searchbox', { name: 'Buscar jugador' });
  assert.equal(await filtro.count(), 1);
  const visibles = vista.locator('.va-rk-lista li:visible');
  await vista.getByRole('combobox', { name: 'País' }).selectOption('VE');
  assert.equal(await visibles.count(), 1);
  assert.equal(await visibles.getAttribute('data-pos'), '2');
  await filtro.fill('kira');
  assert.equal(await visibles.count(), 0);
  await vista.getByRole('combobox').selectOption('');
  assert.equal(await visibles.getAttribute('data-pos'), '1');
  await vista.getByRole('tab', { name: 'VALORANT' }).click();
  await vista.getByRole('combobox', { name: 'Región' }).selectOption('LATAM');
  assert.equal(await visibles.count(), 1);
  assert.match(await visibles.innerText(), /Lumen/);
  assert.equal(pedidas.length, 1);
});
