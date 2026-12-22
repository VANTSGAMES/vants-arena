// La sección Torneos de Arena muestra los torneos publicados de verdad (GET /api/arena/torneos)
// con la forma de la web de referencia: cabecera, banner para creadores, pestañas Descubrir /
// Mis torneos / Finalizados, filtro por juego y tarjetas. «Mis torneos» lee la cuenta con sesión.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const jugador = { sub: 'google-oauth2|333', name: 'Nombre de acceso' };
const STEAM = '/auth/steam/start?returnTo=%2Fes%2Fcs2%2Fplay';

const torneo = (extra) => ({
  slug: 'copa-cs2-enero', nombre: 'Copa CS2 de enero', game: { slug: 'cs2', nombre: 'Counter-Strike 2' },
  estado: 'upcoming', major: false, region: 'LATAM', location_type: 'online', prize: { value: 500, currency: 'USD' },
  fee: 0, max_teams: 16, starts_at: '2027-01-16T20:00:00Z', ends_at: null, logo_url: null,
  formato: 'Eliminación simple', is_demo: false, ...extra,
});

const datosIniciales = () => ({
  listas: {
    upcoming: [torneo(), torneo({ slug: 'demo', nombre: 'VANTS Valorant Open', is_demo: true })],
    ongoing: [torneo({ slug: 'liga-valorant', nombre: 'Liga VALORANT', estado: 'ongoing',
      game: { slug: 'valorant', nombre: 'VALORANT' }, prize: null, max_teams: 8 })],
    archive: [torneo({ slug: 'copa-pasada', nombre: 'Copa pasada', estado: 'archive', starts_at: '2026-11-07T20:00:00Z' })],
  },
  inscripciones: [{ slug: 'copa-cs2-enero', torneo: 'Copa CS2 de enero', name: '<i>Los Prueba</i>', tag: 'LP',
    status: 'confirmado', estado: 'upcoming', game_slug: 'cs2', starts_at: '2027-01-16T20:00:00Z' }],
  propuestos: [{ slug: 'copa-de-mi-canal', nombre: 'Copa de mi canal', juego: 'cs2', estado: 'pendiente' }],
  falla: false,
});

async function preparar(t, { sesion = false, movil = false } = {}) {
  const datos = datosIniciales();
  const int = crearIntFalso();
  const original = int.fetch;
  int.fetch = async (request) => {
    const ruta = new URL(request.url).pathname;
    if (ruta === '/mis-inscripciones') return Response.json({ ok: true, inscripciones: datos.inscripciones });
    if (ruta === '/mis-torneos') return Response.json({ ok: true, torneos: datos.propuestos });
    return original(request);
  };
  const antiguo = (request) => {
    const url = new URL(request.url);
    const items = datos.listas[url.searchParams.get('estado')];
    if (url.pathname !== '/api/tournaments' || !items) return new Response('ok');
    if (datos.falla) return new Response('caído', { status: 502 });
    return Response.json({ ok: true, data: { pag: 1, total: items.length, items } });
  };
  const e = await crearEntorno({ int, bindings: { VANTS_WEB: antiguo } });
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/', { cookie: sesion ? e.int.crearSesion(jugador) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  const pedidas = [];
  page.on('request', (r) => r.url().includes('/api/arena/torneos') && pedidas.push(r.url()));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + '/#torneos');
  await page.locator(`html[data-va-sesion="${sesion ? 'si' : 'no'}"]`).waitFor({ state: 'attached' });
  await page.waitForFunction(() => [...document.styleSheets].some((s) => s.href?.endsWith('/arena/interfaz.css')));
  const vista = page.locator('#va-page[data-route="torneos"]');
  await vista.waitFor();
  return { page, vista, datos, errores, pedidas };
}

const oculto = async (loc) => (await loc.count()) === 0 || !(await loc.first().isVisible());
const tarjetas = (panel) => panel.locator('ul.va-tn-lista > li');

test('Torneos muestra los torneos publicados con la forma de la referencia', async (t) => {
  const { page, vista, errores, pedidas } = await preparar(t);
  assert.ok(await oculto(page.locator('#root > main:not(#va-page)')), 'los torneos de ejemplo de la demo no se ven');
  assert.equal((await vista.locator('h1').textContent()).trim(), 'Torneos de VANTS');
  assert.equal(await page.title(), 'VANTS · Torneos de VANTS');
  assert.equal(await vista.getByRole('link', { name: 'Proponer torneo' }).getAttribute('href'), '#torneos?proponer');

  const pestanas = vista.getByRole('tab');
  assert.deepEqual((await pestanas.allTextContents()).map((s) => s.trim()), ['Descubrir', 'Mis torneos', 'Finalizados']);
  assert.equal(await pestanas.first().getAttribute('aria-selected'), 'true');

  const panel = vista.getByRole('tabpanel');
  await tarjetas(panel).first().waitFor();
  assert.equal(await tarjetas(panel).count(), 2, 'en curso y próximos, sin los de ejemplo');
  assert.match(await tarjetas(panel).nth(0).innerText(), /Liga VALORANT/);
  assert.match(await tarjetas(panel).nth(0).innerText(), /En curso/i);
  const copa = tarjetas(panel).nth(1);
  assert.match(await copa.innerText(), /16 ene 2027/i);
  assert.match(await copa.innerText(), /\$500/);
  assert.match(await copa.innerText(), /Copa CS2 de enero/);
  assert.match(await copa.innerText(), /16 equipos/);
  assert.equal(await copa.locator('a').getAttribute('href'), '#torneos?copa-cs2-enero');
  assert.doesNotMatch(await vista.innerText(), /VANTS Valorant Open|CS2 Masters|Fortnite|30 duelos|USDC|overskill/i);

  // Filtro por juego.
  await vista.getByRole('button', { name: 'VALORANT', exact: true }).click();
  assert.equal(await vista.getByRole('button', { name: 'VALORANT', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.equal(await tarjetas(panel).count(), 1);
  assert.match(await tarjetas(panel).first().innerText(), /Liga VALORANT/);
  await vista.getByRole('button', { name: 'Todos', exact: true }).click();
  assert.equal(await tarjetas(panel).count(), 2);

  await pestanas.nth(2).click();
  assert.equal(await pestanas.nth(2).getAttribute('aria-selected'), 'true');
  assert.equal(await tarjetas(panel).count(), 1);
  assert.match(await tarjetas(panel).first().innerText(), /Copa pasada/);
  assert.match(await tarjetas(panel).first().innerText(), /Finalizado/i);

  // Sin sesión, «Mis torneos» invita a entrar.
  await pestanas.nth(1).click();
  assert.equal(await panel.getByRole('link', { name: 'Conecta con Steam' }).getAttribute('href'), STEAM);

  assert.equal(pedidas.length, 1, 'las pestañas no vuelven a pedir los torneos');
  assert.deepEqual(errores, []);
});

test('con sesión, «Mis torneos» lista inscripciones y torneos propuestos', async (t) => {
  const { vista, errores } = await preparar(t, { sesion: true });
  await vista.getByRole('tab', { name: 'Mis torneos' }).click();
  const panel = vista.getByRole('tabpanel');
  const inscripcion = panel.locator('[data-lista="inscripciones"][aria-busy="false"] li').first();
  await inscripcion.waitFor();
  assert.match(await inscripcion.innerText(), /Copa CS2 de enero[\s\S]*<i>Los Prueba<\/i> \[LP\][\s\S]*Confirmada/);
  assert.equal(await inscripcion.locator('a').getAttribute('href'), '#torneos?copa-cs2-enero');
  assert.equal(await inscripcion.locator('i', { hasText: 'Los Prueba' }).count(), 0, 'el nombre del equipo es texto');
  const propuesto = panel.locator('[data-lista="propuestos"][aria-busy="false"] li').first();
  await propuesto.waitFor();
  assert.match(await propuesto.innerText(), /Copa de mi canal[\s\S]*En revisión/);
  assert.equal(await propuesto.locator('a').count(), 0, 'un torneo en revisión todavía no tiene página');
  assert.deepEqual(errores, []);
});

test('sin torneos se dice que no hay; si falla, se puede reintentar', async (t) => {
  const { page, vista, datos } = await preparar(t);
  const panel = vista.getByRole('tabpanel');
  await tarjetas(panel).first().waitFor();

  datos.listas = { upcoming: [], ongoing: [], archive: [] };
  datos.falla = true;
  await page.reload();
  await page.locator('#va-page[data-route="torneos"]').waitFor();
  const aviso = panel.getByRole('alert');
  await aviso.waitFor();
  assert.match(await aviso.innerText(), /No se pudieron cargar los torneos/i);

  datos.falla = false;
  await panel.getByRole('button', { name: 'Reintentar' }).click();
  await panel.getByText(/No hay torneos abiertos ahora/i).waitFor();
  assert.equal(await tarjetas(panel).count(), 0);
  await panel.getByRole('button', { name: 'Ver finalizados' }).click();
  assert.equal(await vista.getByRole('tab', { name: 'Finalizados' }).getAttribute('aria-selected'), 'true');
  await panel.getByText(/Todavía no hay torneos finalizados/i).waitFor();
});

test('en el móvil las tarjetas caben sin desplazarse de lado', async (t) => {
  const { page, vista, errores } = await preparar(t, { movil: true });
  await tarjetas(vista).first().waitFor();
  const ancho = await page.evaluate(() => document.scrollingElement.scrollWidth);
  assert.ok(ancho <= 390, 'ancho de la página: ' + ancho);
  assert.ok(await tarjetas(vista).first().isVisible());
  assert.deepEqual(errores, []);
});

test('la dirección puede abrir una pestaña: #torneos?mios y #torneos?finalizados', async (t) => {
  const { page, vista } = await preparar(t);
  const elegida = vista.getByRole('tab', { selected: true });
  await page.goto(page.url().split('#')[0] + '#torneos?finalizados');
  await tarjetas(vista.getByRole('tabpanel')).filter({ hasText: 'Copa pasada' }).waitFor();
  assert.match(await elegida.innerText(), /^finalizados$/i);
  await page.goto(page.url().split('#')[0] + '#torneos?mios');
  await vista.getByText('Entra para ver tus torneos').waitFor();
  assert.match(await elegida.innerText(), /^mis torneos$/i);
  await page.goto(page.url().split('#')[0] + '#torneos?Otra=cosa');
  await vista.getByText('Copa CS2 de enero').waitFor();
  assert.match(await elegida.innerText(), /^descubrir$/i);
});
