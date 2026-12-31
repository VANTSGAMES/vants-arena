// La sección Torneos de Arena muestra los torneos publicados de verdad (GET /api/arena/torneos)
// con cabecera, pestañas Descubrir / Mis torneos / Finalizados,
// filtro por juego y tarjetas. «Mis torneos» lee la cuenta con sesión. Las copas de la comunidad tienen su propio formulario.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const jugador = { sub: 'google-oauth2|333', name: 'Nombre de acceso' };
const STEAM = '/auth/steam/start?returnTo=%2Fes';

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
  falla: false,
});

async function preparar(t, { sesion = false, movil = false } = {}) {
  const datos = datosIniciales();
  const int = crearIntFalso();
  const original = int.fetch;
  int.fetch = async (request) => {
    const ruta = new URL(request.url).pathname;
    if (ruta === '/membresia') return Response.json({ ok:true, activo:false });
    if (ruta === '/mis-inscripciones') return Response.json({ ok: true, inscripciones: datos.inscripciones });
    return original(request);
  };
  const antiguo = (request) => {
    const url = new URL(request.url);
    const items = datos.listas[url.searchParams.get('estado')];
    if (url.pathname !== '/api/tournaments' || !items) return new Response('ok');
    if (datos.falla) return new Response('caído', { status: 502 });
    return Response.json({ ok: true, data: { pag: 1, total: items.length, items } });
  };
  const e = await crearEntorno({ int, bindings: { PLATAFORMA: antiguo } });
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

test('Torneos muestra los torneos publicados con sus datos reales', async (t) => {
  const { page, vista, errores, pedidas } = await preparar(t);
  assert.equal((await vista.locator('h1').textContent()).trim(), 'Torneos de VANTS');
  assert.equal(await page.title(), 'VANTS · Torneos de VANTS');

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
  assert.ok(await vista.getByRole('link', { name: 'Crear torneo' }).isVisible());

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
  assert.equal(await panel.getByRole('link', { name: 'Entrar con Steam' }).getAttribute('href'), STEAM);

  assert.equal(pedidas.length, 1, 'las pestañas no vuelven a pedir los torneos');
  assert.deepEqual(errores, []);
});

test('con sesión, «Mis torneos» lista tus inscripciones', async (t) => {
  const { vista, errores } = await preparar(t, { sesion: true });
  await vista.getByRole('tab', { name: 'Mis torneos' }).click();
  const panel = vista.getByRole('tabpanel');
  const inscripcion = panel.locator('[data-lista="inscripciones"][aria-busy="false"] li').first();
  await inscripcion.waitFor();
  assert.match(await inscripcion.innerText(), /Copa CS2 de enero[\s\S]*<i>Los Prueba<\/i> \[LP\][\s\S]*Confirmada/);
  assert.equal(await inscripcion.locator('a').getAttribute('href'), '#torneos?copa-cs2-enero');
  assert.equal(await inscripcion.locator('i', { hasText: 'Los Prueba' }).count(), 0, 'el nombre del equipo es texto');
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
  // «Proponer torneo» ya no existe: su dirección, que sigue en enlaces guardados, abre la lista.
  for (const vieja of ['Otra=cosa', 'proponer']) {
    await page.goto(page.url().split('#')[0] + '#torneos?' + vieja);
    await vista.getByText('Copa CS2 de enero').waitFor();
    assert.match(await elegida.innerText(), /^descubrir$/i);
  }
});

test('desde el móvil se crea una copa, se ve en Mis torneos y se indica el cupo mensual', async t => {
  const { page, vista, errores } = await preparar(t, { sesion:true, movil:true });
  const abrir = vista.getByRole('button', { name:'Crear torneo' });
  await abrir.click();
  const dialogo = vista.getByRole('dialog', { name:'Crear torneo' });
  await dialogo.getByLabel('Nombre del torneo').fill('Copa de prueba');
  await dialogo.getByLabel('Juego').selectOption('valorant');
  assert.equal(await dialogo.locator('option[value="8"]').evaluate(o => o.disabled), true);
  assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= 390));
  await dialogo.getByRole('button', { name:'Publicar torneo' }).click();
  const copa = vista.locator('[data-copas] article').filter({ hasText:'Copa de prueba' });
  await copa.waitFor();
  await copa.getByRole('button', { name: 'Inscribirme' }).click();
  await copa.getByText('1 de 4 plazas', { exact:false }).waitFor();
  await abrir.click();
  await dialogo.getByText('Alcanzaste el límite mensual.').waitFor();
  assert.ok(await dialogo.getByRole('button', { name:'Publicar torneo' }).isDisabled());
  assert.deepEqual(errores, []);
});

test('#torneos?crear abre el diálogo de crear; sin sesión, lleva a entrar y vuelve ahí', async t => {
  const { page, vista, errores } = await preparar(t, { sesion:true });
  await page.evaluate(() => { location.hash = '#torneos?crear'; });
  const dialogo = vista.getByRole('dialog', { name:'Crear torneo' });
  await dialogo.waitFor();
  await dialogo.getByRole('button', { name:'Volver' }).click();
  await page.waitForFunction(() => location.hash === '#torneos'); // al cerrarlo, el mismo enlace vuelve a abrirlo
  await page.evaluate(() => { location.hash = '#torneos?crear'; });
  await dialogo.waitFor();
  assert.deepEqual(errores, []);

  const sin = await preparar(t);
  await sin.page.evaluate(() => { location.hash = '#torneos?crear'; });
  const aviso = sin.vista.getByRole('status').filter({ hasText:'Entra para crear tu torneo' });
  assert.match(await aviso.getByRole('link').getAttribute('href'), /^\/entrar\?volver=.*torneos.*crear/);
  assert.equal(await sin.vista.getByRole('dialog').count(), 0);
});
