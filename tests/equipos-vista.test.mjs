// La sección Equipos de Arena muestra los equipos reales (GET /api/arena/equipos) con la forma de la
// web de referencia: cabecera, pestañas («Mis equipos» solo con sesión), «Crear equipo», tarjetas de
// equipo y los jugadores de las plantillas. Crear y gestionar un equipo sigue en /mi-equipo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const jugador = { sub: 'google-oauth2|333', name: 'Runa' };

const datosIniciales = () => ({
  lista: [
    { slug: 'meta-sports', nombre: 'META SPORTS', tag: 'MS', game: 'valorant', region: 'LATAM', logo_url: null, is_demo: false },
    { slug: 'equipo-demo', nombre: 'Caracas Nova', tag: 'CN', game: 'valorant', region: 'LATAM', logo_url: null, is_demo: true },
    { slug: 'vants', nombre: 'VANTS TEAM', tag: 'VTS', game: null, region: 'LATAM', logo_url: 'https://int.vants.cc/equipos/logo/vants?v=mw2shl17', is_demo: false },
  ],
  plantillas: {
    'meta-sports': [{ slug: 'fosst-valorant', nombre: 'FOSST', rol: 'Capitán', pais: null }],
    vants: [
      { slug: 'vants-feiss', nombre: 'FEISS', rol: '<i>CEO</i>', pais: 'VE' },
      { slug: 'vants-xazzyn', nombre: 'xazzyN', rol: 'Coach', pais: 'Panama' },
    ],
  },
  miembros: {
    'meta-sports': [{ nick: 'FOSST', rol: 'capitan', nivel: 7, elo: 1650, slug: 'fosst-valorant', pid: 'p1', avatar: 'https://lh3.googleusercontent.com/a/fosst=s96-c' }],
  },
  mios: [{ slug: 'los-prueba', nombre: '<b>Los Prueba</b>', tag: 'LP', juego: 'cs2', region: 'LATAM', capitan: true, codigo: 'SECRETO' }],
  falla: false,
});

async function preparar(t, { sesion = false, movil = false, cambiar } = {}) {
  const datos = datosIniciales();
  cambiar?.(datos);
  const int = crearIntFalso();
  const original = int.fetch;
  int.fetch = async (request) => {
    const ruta = new URL(request.url).pathname;
    if (ruta === '/mis-equipos') return Response.json({ ok: true, equipos: datos.mios });
    const slug = ruta.match(/^\/equipos\/([a-z0-9-]+)$/)?.[1];
    if (slug) return Response.json({ ok: true, vants: slug in datos.miembros, miembros: datos.miembros[slug] ?? [] });
    return original(request);
  };
  const antiguo = (request) => {
    const ruta = new URL(request.url).pathname;
    if (ruta === '/api/teams') {
      return datos.falla ? new Response('caído', { status: 502 }) : Response.json({ ok: true, data: datos.lista });
    }
    const slug = ruta.match(/^\/api\/teams\/([a-z0-9-]+)$/)?.[1];
    if (slug && datos.plantillas[slug]) return Response.json({ ok: true, data: { slug, plantilla: datos.plantillas[slug] } });
    return new Response('no', { status: 404 });
  };
  const e = await crearEntorno({ int, bindings: { VANTS_WEB: antiguo } });
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/', { cookie: sesion ? e.int.crearSesion(jugador) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  const pedidas = [];
  page.on('request', (r) => r.url().includes('/api/arena/equipos') && pedidas.push(r.url()));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + '/#equipos');
  await page.locator(`html[data-va-sesion="${sesion ? 'si' : 'no'}"]`).waitFor({ state: 'attached' });
  await page.waitForFunction(() => [...document.styleSheets].some((s) => s.href?.endsWith('/arena/interfaz.css')));
  const vista = page.locator('#va-page[data-route="equipos"]');
  await vista.waitFor();
  return { page, vista, datos, errores, pedidas };
}

const oculto = async (loc) => (await loc.count()) === 0 || !(await loc.first().isVisible());
const texto = async (loc) => (await loc.textContent()).replace(/\s+/g, ' ').trim();

test('Equipos muestra los equipos reales con la forma de la referencia', async (t) => {
  const { page, vista, errores, pedidas } = await preparar(t);
  assert.ok(await oculto(page.locator('#root > main:not(#va-page)')), 'los equipos de ejemplo de la demo no se ven');
  assert.equal(await texto(vista.locator('h1')), 'Equipos de VANTS');
  assert.equal(await page.title(), 'VANTS · Equipos de VANTS');
  assert.deepEqual((await vista.getByRole('tab').allTextContents()).map((s) => s.trim()), ['Descubrir equipos'], 'sin sesión no hay «Mis equipos»');
  assert.equal(await vista.getByRole('link', { name: 'Crear equipo' }).first().getAttribute('href'), '/mi-equipo');

  const equipos = vista.locator('[data-bloque="equipos"]');
  const tarjetas = equipos.locator('ul.va-eq-lista > li');
  await tarjetas.first().waitFor();
  assert.equal(await tarjetas.count(), 2, 'sin los de demostración');
  const vants = tarjetas.nth(0);
  assert.match(await texto(vants), /VANTS TEAM/);
  assert.match(await texto(vants), /VTS/);
  assert.match(await texto(vants), /2 jugadores/);
  assert.match(await texto(vants), /FEISS · <i>CEO<\/i>/, 'los textos del equipo se escapan');
  assert.equal(await vants.locator('img.va-eq-logo').getAttribute('src'), '/int/equipos/logo/vants?v=mw2shl17');
  assert.equal(await vants.locator('[data-pais="VE"]').getAttribute('title'), 'Venezuela');
  const meta = tarjetas.nth(1);
  assert.match(await texto(meta), /META SPORTS/);
  assert.match(await texto(meta), /VALORANT · LATAM/);
  assert.match(await texto(meta), /1 jugador\b/);

  const jugadores = vista.locator('[data-bloque="jugadores"] .va-eq-jugador');
  assert.equal(await jugadores.count(), 3);
  assert.match(await texto(jugadores.first()), /FOSST/);
  assert.equal(await texto(jugadores.first().locator('.va-rk-nivel')), 'Nivel 7');
  assert.match(await texto(jugadores.first()), /MS/);
  assert.match(await texto(jugadores.nth(1)), /FEISS/);

  assert.doesNotMatch(await vista.innerText(), /Caracas Nova|Cóndores|Andes Five|Orbit Club|Jaguar GG|Furia Norte|overskill|OVSKL|Panama/i);
  assert.equal(pedidas.length, 1);
  assert.deepEqual(errores, []);
});

test('con sesión, «Mis equipos» lista los equipos de la cuenta', async (t) => {
  const { vista, errores } = await preparar(t, { sesion: true });
  const pestanas = vista.getByRole('tab');
  assert.deepEqual((await pestanas.allTextContents()).map((s) => s.trim()), ['Descubrir equipos', 'Mis equipos']);
  await vista.getByRole('tab', { name: 'Mis equipos' }).click();
  const panel = vista.getByRole('tabpanel');
  const fila = panel.locator('[data-lista="mios"][aria-busy="false"] li').first();
  await fila.waitFor();
  assert.match(await texto(fila), /<b>Los Prueba<\/b>/);
  assert.match(await texto(fila), /LP · CS2 · LATAM/);
  assert.match(await texto(fila), /Capitán/);
  assert.equal(await fila.locator('a').getAttribute('href'), '/mi-equipo');
  assert.doesNotMatch(await vista.innerText(), /SECRETO/);
  assert.deepEqual(errores, []);
});

test('sin equipos se dice; si falla la carga se puede reintentar', async (t) => {
  const { vista, datos, errores } = await preparar(t, { cambiar: (d) => { d.falla = true; } });
  const panel = vista.getByRole('tabpanel');
  const alerta = panel.getByRole('alert');
  await alerta.waitFor();
  assert.match(await texto(alerta), /No se pudieron cargar los equipos/);
  datos.falla = false;
  datos.lista = [];
  await panel.getByRole('button', { name: 'Reintentar' }).click();
  await panel.getByText('Todavía no hay equipos').waitFor();
  assert.equal(await panel.getByRole('link', { name: 'Crear equipo' }).getAttribute('href'), '/mi-equipo');
  assert.ok(await oculto(vista.locator('[data-bloque="jugadores"]')), 'sin equipos no hay lista de jugadores');
  assert.deepEqual(errores, []);
});

test('en el móvil las tarjetas van en una columna y nada se sale', async (t) => {
  const { page, vista, errores } = await preparar(t, { movil: true });
  const tarjetas = vista.locator('ul.va-eq-lista > li');
  await tarjetas.nth(1).waitFor();
  const [a, b] = [await tarjetas.nth(0).boundingBox(), await tarjetas.nth(1).boundingBox()];
  assert.ok(b.y >= a.y + a.height - 1, 'una debajo de otra');
  assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= 390));
  assert.deepEqual(errores, []);
});
