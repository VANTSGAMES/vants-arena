// Ecosistema (las herramientas de VANTS y las cuentas que se conectan) y Dónde jugar: la partida se juega en Overskill, que
// sale como plataforma independiente: sin acuerdo, sin su logo, sin mandar datos de nadie y solo si el jugador lo decide.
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

test('Ecosistema reúne VANTS PC, Clipper, Difusión y las cuentas que se conectan, solo con lo que ya funciona', async (t) => {
  const { page, vista, errores } = await preparar(t, 'ecosistema');
  assert.match(await vista.locator('h1').innerText(), /ecosistema/i);
  assert.equal(await vista.getByRole('link', { name: 'Descargar VANTS PC' }).getAttribute('href'), '/descargas');
  for (const nombre of ['VANTS PC', 'VANTS Clipper', 'Difusión', 'Highlights', 'Discord de VANTS']) {
    assert.ok(await vista.getByRole('heading', { name: nombre, exact: true }).isVisible(), nombre);
  }
  const cuentas = vista.getByRole('list', { name: 'Cuentas que se conectan' });
  for (const red of ['Steam', 'FACEIT', 'Discord', 'Twitch', 'Kick', 'YouTube', 'Allstar', 'Epic Games', 'Riot Games']) {
    assert.ok(await cuentas.getByText(red, { exact: true }).isVisible(), red);
  }
  assert.match(await cuentas.locator('li').filter({ hasText: 'Riot Games' }).innerText(), /pendiente/i);
  assert.equal(await cuentas.getByText('Overskill').count(), 0, 'Overskill no es una cuenta que se conecte');
  assert.equal(await vista.getByRole('link', { name: 'Dónde jugar' }).getAttribute('href'), '#plataformas');
  assert.equal(await page.title(), 'VANTS · Ecosistema VANTS');
  assert.deepEqual(errores, []);
});

test('Dónde jugar presenta Overskill como independiente, cuenta qué pone cada una y no da ninguna alianza por hecha', async (t) => {
  const { page, vista, errores } = await preparar(t, 'plataformas', { sesion: true });
  const texto = (await vista.innerText()).replace(/\s+/g, ' ');
  assert.match(texto, /plataforma independiente/i);
  assert.match(texto, /no hay (ningún )?acuerdo/i);
  assert.match(texto, /mayores de 18/i);
  assert.match(texto, /algunos torneos cobran entrada/i);
  assert.match(texto, /no enviamos (ningún dato|nada) /i);
  assert.match(texto, /en estudio: no está acordada/i);
  assert.match(texto, /VANTS no busca partidas/);
  assert.deepEqual(await vista.locator('.va-ps-camino h3').allTextContents(), ['Arma tu equipo', 'Juega en Overskill', 'Guarda la jugada', 'Que se vea']);
  assert.deepEqual(await vista.locator('.va-ps-lados h3').allTextContents(), ['VANTS', 'Overskill']);
  // Lo que hay hoy y lo que solo es una propuesta van en columnas distintas.
  assert.deepEqual((await vista.locator('.va-ps-colaborar thead th').allTextContents()).slice(1), ['Hoy', 'Con un acuerdo']);
  assert.equal(await page.title(), 'VANTS · Dónde jugar');
  assert.doesNotMatch(texto, /socio oficial|alianza oficial|partner|en colaboración con|aliado oficial/i);
  // Ni su logo ni nada cargado de su web.
  const cargas = await vista.locator('img, iframe, script, link').evaluateAll((els) => els.map((el) => el.src || el.href));
  assert.ok(cargas.every((u) => !/overskill/i.test(u)), cargas.join());
  assert.deepEqual(errores, []);
});

test('salir hacia Overskill se avisa antes, no lleva datos y cancelar no abre nada', async (t) => {
  const { page, context, vista, errores } = await preparar(t, 'plataformas', { sesion: true });
  const fuera = [];
  await context.route('https://app.overskill.gg/**', (r) => {
    fuera.push({ url: r.request().url(), referer: r.request().headers().referer ?? null });
    return r.fulfill({ status: 200, contentType: 'text/html', body: '<title>otra web</title>' });
  });
  const destinos = { 'Buscar partida en Overskill': 'https://app.overskill.gg/es/cs2/play', 'Ver sus torneos': 'https://app.overskill.gg/es/cs2/tournaments', 'Crear cuenta en Overskill': 'https://app.overskill.gg/es' };
  for (const [boton, url] of Object.entries(destinos)) {
    await vista.getByRole('button', { name: boton }).click();
    const aviso = page.getByRole('dialog', { name: 'Vas a salir de VANTS' });
    assert.match(await aviso.innerText(), /otra cuenta|cuenta aparte/i);
    const abrirla = aviso.getByRole('link', { name: 'Tengo 18 años o más: abrir Overskill' });
    assert.equal(await abrirla.getAttribute('href'), url, 'sin parámetros ni identificadores');
    assert.equal(await abrirla.getAttribute('target'), '_blank');
    assert.match(await abrirla.getAttribute('rel'), /noopener.*noreferrer/);
    await aviso.getByRole('button', { name: 'Quedarme en VANTS' }).click();
    assert.equal(await aviso.count(), 0);
  }
  assert.equal(fuera.length, 0, 'cancelar no abre nada');
  await vista.getByRole('button', { name: 'Ver sus torneos' }).click();
  const [otra] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: /abrir Overskill/ }).click()]);
  await otra.waitForLoadState();
  assert.deepEqual(fuera, [{ url: destinos['Ver sus torneos'], referer: null }]);
  assert.match(page.url(), /#plataformas$/, 'VANTS sigue abierto');
  assert.deepEqual(errores, []);
});
