// La vista sin sesión y el pie siguen a la web de referencia (app.overskill.gg/es/cs2/play):
// sin cuenta, Jugar pide conectar Steam, la barra lateral solo ofrece entrar y no hay columna
// de comunidad; el pie (para todos) lleva marca, redes, enlaces y textos legales de VANTS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const jugador = { sub: 'google-oauth2|111', name: 'Nombre de acceso' };
const STEAM = '/auth/steam/start?returnTo=%2Fes%2Fcs2%2Fplay';
const REDES = [
  ['Discord de VANTS', 'https://discord.gg/7HdrQffZUj'],
  ['VANTS en X', 'https://x.com/vantsgg'],
  ['VANTS en Instagram', 'https://www.instagram.com/vantsgames'],
  ['VANTS en TikTok', 'https://www.tiktok.com/@vantsgg'],
  ['VANTS en YouTube', 'https://www.youtube.com/@vantsgg'],
  ['VANTS en Twitch', 'https://www.twitch.tv/vantsgg'],
];
const ENLACES = [
  ['Jugar', '/es/cs2/play'],
  ['Ranking', '/es/cs2/rankings'],
  ['VANTS PC', '/descargas'],
  ['Soporte', '/#soporte'],
  ['Marcas', '/marcas'],
  ['Términos', '/terminos'],
  ['Privacidad', '/privacidad'],
  ['Licencia', '/eula'],
  ['Riot Games', '/riot'],
];

async function preparar(t, { sesion = false, ruta = '/', movil = false } = {}) {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/', { cookie: sesion ? e.int.crearSesion(jugador) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + ruta);
  await page.locator(`html[data-va-sesion="${sesion ? 'si' : 'no'}"]`).waitFor({ state: 'attached' });
  // Lo que se comprueba depende de interfaz.css: se espera a que esté cargada.
  await page.waitForFunction(() => [...document.styleSheets].some((s) => s.href?.endsWith('/arena/interfaz.css')));
  return { e, page, errores };
}

const oculto = async (loc) => (await loc.count()) === 0 || !(await loc.first().isVisible());

test('sin sesión, Jugar pide conectar Steam y la barra lateral solo ofrece entrar', async (t) => {
  const { e, page, errores } = await preparar(t, { ruta: '/#cs2/play' });
  const panel = page.locator('#va-page[data-route="cs2/play"]');
  await panel.waitFor();
  assert.equal((await panel.locator('h1').innerText()).trim(), 'Conecta Steam para jugar');
  const steam = panel.getByRole('link', { name: 'Conecta con Steam', exact: true });
  assert.equal(await steam.getAttribute('href'), STEAM);
  assert.ok(await oculto(page.locator('#root > main:not(#va-page)')), 'la sala de la demo no se ve sin sesión');

  for (const sel of ['.railmore', '.identity .passes', '.identity .purse', '#va-rail', 'button.feiss .avatar']) {
    assert.ok(await oculto(page.locator(sel)), sel + ' no se ve sin sesión');
  }
  const entrar = page.locator('aside.rail button.feiss');
  assert.ok(await entrar.isVisible());
  assert.match(await entrar.innerText(), /^\s*Entrar\s*$/);

  // La portada es propia (datos reales): la de ejemplo de la demo tampoco se ve.
  await page.goto(baseNavegador(e) + '/#inicio');
  await page.locator('#va-page section.va-in').waitFor();
  assert.ok(await oculto(page.locator('#root > main:not(#va-page)')));
  assert.deepEqual(errores, []);
});

test('el pie tiene marca, enlaces, redes y textos legales de VANTS, uno solo en cada sección', async (t) => {
  const { e, page, errores } = await preparar(t);
  const pie = page.locator('footer#va-pie');
  await pie.waitFor();
  assert.ok(await oculto(page.locator('#root > footer:not(#va-pie)')), 'el pie de la demo no se ve');
  for (const [nombre, href] of ENLACES) {
    assert.equal(await pie.getByRole('link', { name: nombre, exact: true }).getAttribute('href'), href, nombre);
  }
  for (const [nombre, href] of REDES) {
    const red = pie.getByRole('link', { name: nombre, exact: true });
    assert.equal(await red.getAttribute('href'), href, nombre);
    assert.equal(await red.getAttribute('target'), '_blank', nombre);
    assert.match(await red.getAttribute('rel'), /noopener/, nombre);
  }
  const texto = await pie.innerText();
  assert.match(texto, new RegExp('© ' + new Date().getFullYear() + ' VANTS\\. Todos los derechos reservados\\.'));
  assert.doesNotMatch(texto, /overskill|USDC|de ejemplo|vista previa/i);
  for (const ruta of ['cs2/play', 'configuracion', 'torneos', 'inicio']) {
    await page.goto(baseNavegador(e) + '/#' + ruta);
    await page.waitForTimeout(150);
    assert.equal(await page.locator('footer#va-pie').count(), 1, ruta);
    assert.ok(await page.locator('footer#va-pie').isVisible(), ruta);
  }
  assert.deepEqual(errores, []);
});

test('con sesión Jugar es la cola de VANTS y siguen la columna de comunidad y la billetera', async (t) => {
  const { page, errores } = await preparar(t, { sesion: true, ruta: '/#cs2/play' });
  await page.locator('#va-page[data-route="cs2/play"] .va-jg').waitFor();
  assert.ok(await oculto(page.locator('#root > main:not(#va-page)')));
  assert.ok(await page.locator('#va-rail').isVisible());
  assert.ok(await page.locator('.identity .purse').isVisible());
  assert.ok(await page.locator('footer#va-pie').isVisible());
  assert.deepEqual(errores, []);
});

test('en el móvil sin sesión la cabecera ofrece entrar y el pie no queda tapado', async (t) => {
  const { page, errores } = await preparar(t, { movil: true });
  for (const sel of ['#va-mobile', 'header .bag', 'header button.mobile', 'nav.bottom', 'header button.profile img']) {
    assert.ok(await oculto(page.locator(sel)), sel + ' no se ve sin sesión');
  }
  const entrar = page.locator('header button.profile');
  assert.ok(await entrar.isVisible());
  assert.equal(await entrar.getAttribute('aria-label'), 'Entrar');
  assert.equal(await entrar.evaluate((b) => getComputedStyle(b, '::after').content), '"Entrar"');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(200);
  const ultimo = await page.locator('footer#va-pie a').last().boundingBox();
  const barra = page.locator('#va-barra');
  assert.ok(ultimo.y + ultimo.height <= (await barra.boundingBox()).y, 'la barra inferior no tapa el pie');
  // La barra y su menú, como en la referencia: cuatro secciones y, en «Menú», el resto y el buscador.
  assert.deepEqual(await barra.getByRole('link').evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('aria-current')])), [
    ['Inicio', '#inicio', 'page'], ['Torneos', '#torneos', null], ['Highlights', '#cs2/clips', null], ['Ranking', '#ranking', null],
  ]);
  const menu = page.getByRole('dialog', { name: 'Menú' });
  await barra.getByRole('button', { name: 'Menú' }).click();
  assert.equal(await menu.getByRole('link', { name: 'Continuar con Steam' }).getAttribute('href'), STEAM);
  assert.deepEqual(await menu.getByRole('navigation').getByRole('link').allTextContents(), ['Jugar', 'Equipos', 'Recompensas', 'Novedades', 'Planes']);
  await menu.getByRole('button', { name: 'Buscar…' }).click();
  await page.getByRole('dialog', { name: 'Buscar en VANTS' }).waitFor();
  assert.equal(await menu.count(), 0);
  await page.keyboard.press('Escape');
  await barra.getByRole('button', { name: 'Menú' }).click();
  await menu.getByRole('link', { name: 'Equipos' }).click();
  await page.locator('#va-page[data-route="equipos"]').waitFor();
  assert.equal(await menu.count(), 0);
  assert.equal(await barra.locator('[aria-current]').count(), 0);
  assert.deepEqual(errores, []);
});

test('sin sesión, una invitación a una sala de Jugar conserva su código al entrar', async (t) => {
  const { page, errores } = await preparar(t, { ruta: '/#cs2/play?sala=ABC234' });
  const panel = page.locator('#va-page[data-route="cs2/play"]');
  await panel.waitFor();
  assert.equal((await panel.locator('h1').innerText()).trim(), 'Te han invitado a una sala');
  const vuelta = encodeURIComponent('/#cs2/play?sala=ABC234');
  assert.equal(await panel.getByRole('link', { name: 'Conecta con Steam', exact: true }).getAttribute('href'), '/auth/steam/start?returnTo=' + vuelta);
  assert.equal(await panel.getByRole('link', { name: 'Entra aquí' }).getAttribute('href'), '/entrar?volver=' + vuelta);
  assert.deepEqual(errores, []);
});
