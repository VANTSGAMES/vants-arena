// La sección Novedades de Arena con datos reales y la forma de la web de referencia: cabecera,
// pestañas de tipo y la lista por meses con fecha, imagen, etiqueta, título, resumen y firma.
// - Lo nuevo en VANTS (GET /api/arena/novedades): mejoras de la web, anuncios, torneos y eventos.
// - Un anuncio entero en #novedades?<slug> (GET /api/arena/novedades/<slug>).
// Nada del texto de la referencia ni de la demo, ni logros ni insignias.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const datosIniciales = () => ({
  articulos: [
    { slug: 'copa-de-invierno', titulo: 'Abrimos la Copa de Invierno', resumen: 'Inscripciones <b>hasta</b> el 10 de enero.',
      autor: 'nick-privado', game: 'cs2', publicado_at: '2026-12-20T18:00:00Z', is_demo: false },
    { slug: 'demo', titulo: 'Anuncio de demostración', publicado_at: '2026-12-19T18:00:00Z', is_demo: true },
  ],
  cuerpo: 'Primera parte del anuncio.\n\nSegunda parte con <script>window.__inyectado = 1</script> dentro.\nMisma parte, otra línea.',
  proximos: [
    { slug: 'copa-cs2-enero', nombre: 'Copa CS2 de enero', game: { slug: 'cs2' }, estado: 'upcoming', location_type: 'online',
      max_teams: 16, starts_at: '2027-01-16T20:00:00Z', is_demo: false },
  ],
  eventos: [
    { id: 'ev-noche', titulo: 'Noche de comunidad', tipo: 'comunidad', descripcion: 'Partidas abiertas con el equipo de VANTS.',
      lugar: 'Discord de VANTS', url: 'https://discord.gg/vants', empieza: '2026-12-28T19:00:00Z' },
  ],
  fallan: new Set(),
});

async function preparar(t, { movil = false, ruta = '#novedades' } = {}) {
  const datos = datosIniciales();
  const int = crearIntFalso();
  const original = int.fetch;
  int.fetch = async (request) => {
    if (new URL(request.url).pathname !== '/eventos') return original(request);
    return datos.fallan.has('eventos') ? new Response('caído', { status: 503 }) : Response.json({ ok: true, eventos: datos.eventos });
  };
  const antiguo = async (request) => {
    const url = new URL(request.url);
    if (url.pathname === '/api/articles') {
      if (datos.fallan.has('anuncios')) return new Response('caído', { status: 502 });
      return Response.json({ ok: true, data: { pag: 1, items: datos.articulos, total: datos.articulos.length } });
    }
    if (url.pathname.startsWith('/api/articles/')) {
      if (datos.fallan.has('detalle')) return new Response('caído', { status: 500 });
      const a = datos.articulos.find((x) => x.slug === url.pathname.split('/').pop() && x.is_demo === false);
      return a ? Response.json({ ok: true, data: { ...a, cuerpo: datos.cuerpo } }) : Response.json({ ok: false }, { status: 404 });
    }
    if (url.pathname === '/api/tournaments') {
      const items = url.searchParams.get('estado') === 'upcoming' ? datos.proximos : [];
      return Response.json({ ok: true, data: { items } });
    }
    return new Response('ok');
  };
  const e = await crearEntorno({ int, bindings: { VANTS_WEB: antiguo } });
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/');
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  const pedidas = [];
  page.on('request', (r) => r.url().includes('/api/arena/novedades') && pedidas.push(new URL(r.url()).pathname));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + '/' + ruta);
  await page.locator('html[data-va-sesion="no"]').waitFor({ state: 'attached' });
  await page.waitForFunction(() => [...document.styleSheets].some((s) => s.href?.endsWith('/arena/interfaz.css')));
  const vista = page.locator('#va-page[data-route^="novedades"]');
  await vista.waitFor();
  return { page, vista, datos, errores, pedidas };
}

const oculto = async (loc) => (await loc.count()) === 0 || !(await loc.first().isVisible());
const textos = async (loc) => (await loc.allTextContents()).map((s) => s.replace(/\s+/g, ' ').trim());
const meses = (panel) => panel.locator('.va-nv-mes');
const items = (loc) => loc.locator('ol.va-nv-lista > li');
const item = (panel, titulo) => items(panel).filter({ has: panel.page().getByRole('heading', { name: titulo, exact: true }) });

test('Novedades enseña lo nuevo en VANTS por meses, con la forma de la referencia', async (t) => {
  const { page, vista, errores, pedidas } = await preparar(t);
  assert.ok(await oculto(page.locator('#root > main:not(#va-page)')), 'las novedades de ejemplo de la demo no se ven');
  assert.equal((await vista.locator('h1').textContent()).trim(), 'Lo nuevo en VANTS');
  assert.equal(await page.title(), 'VANTS · Lo nuevo en VANTS');

  const pestanas = vista.getByRole('tab');
  assert.deepEqual(await textos(pestanas), ['Todo', 'Mejoras', 'Anuncios', 'Torneos', 'Eventos']);
  assert.equal(await pestanas.first().getAttribute('aria-selected'), 'true');

  const panel = vista.getByRole('tabpanel');
  await items(panel).first().waitFor();
  assert.deepEqual(await textos(meses(panel).locator('h2')), ['Enero 2027', 'Diciembre 2026']);
  for (const mes of await meses(panel).all()) {
    const n = await items(mes).count();
    assert.equal((await mes.locator('.va-nv-cuenta').textContent()).trim(), n === 1 ? '1 entrada' : `${n} entradas`);
  }

  // Torneo: etiqueta, enlace a su página y resumen hecho con sus datos.
  const copa = item(panel, 'Copa CS2 de enero');
  assert.match(await copa.innerText(), /16[\s\S]*sáb · ene[\s\S]*Torneo[\s\S]*Copa CS2 de enero[\s\S]*Torneo de CS2 · Online · 16 equipos/i);
  assert.equal(await copa.getByRole('link', { name: 'Copa CS2 de enero' }).getAttribute('href'), '/torneos/copa-cs2-enero');

  // Evento: enlace externo seguro y su lugar.
  const noche = item(panel, 'Noche de comunidad');
  assert.match(await noche.innerText(), /28[\s\S]*lun · dic[\s\S]*Evento[\s\S]*Partidas abiertas[\s\S]*Discord de VANTS/i);
  const externo = noche.getByRole('link', { name: 'Noche de comunidad' });
  assert.equal(await externo.getAttribute('href'), 'https://discord.gg/vants');
  assert.equal(await externo.getAttribute('target'), '_blank');
  assert.equal(await externo.getAttribute('rel'), 'noopener noreferrer');

  // Anuncio: se abre dentro de Novedades; el resumen se pinta como texto.
  const anuncio = item(panel, 'Abrimos la Copa de Invierno');
  assert.match(await anuncio.innerText(), /Anuncio[\s\S]*Inscripciones <b>hasta<\/b> el 10 de enero\.[\s\S]*Equipo VANTS/i);
  // El 20 de diciembre tiene más novedades: la fecha sale en la primera de ese día.
  assert.match(await item(panel, 'La nueva web de VANTS ya está en vants.cc').locator('.va-nv-dia').innerText(), /20[\s\S]*dom · dic/i);
  assert.equal(await anuncio.getByRole('link', { name: 'Abrimos la Copa de Invierno' }).getAttribute('href'), '#novedades?copa-de-invierno');

  // Mejoras de la web: llevan a su sección. La fecha sale solo en la primera de cada día.
  const premios = item(panel, 'Recompensas con tus créditos de verdad');
  assert.match(await premios.innerText(), /Mejora[\s\S]*bono diario/i);
  assert.equal(await premios.getByRole('link', { name: 'Recompensas con tus créditos de verdad' }).getAttribute('href'), '#recompensas');
  assert.equal((await premios.locator('.va-nv-dia').innerText()).trim(), '', 'el mismo día ya tiene su fecha más arriba');
  const dias = (await textos(panel.locator('.va-nv-dia b')));
  assert.equal(new Set(dias).size, dias.length);
  assert.equal(await panel.locator('.va-nv-arte img').count(), await items(panel).count());

  const todo = await vista.innerText();
  assert.doesNotMatch(todo, /Actualización|\bAviso\b|Guía|overskill|Lince|Organiza una copa|Una sala para cada formato|Tu plantilla, paso a paso|demostración|nick-privado|logro|insignia/i);

  // Filtros por tipo.
  await pestanas.nth(2).click();
  assert.equal(await pestanas.nth(2).getAttribute('aria-selected'), 'true');
  assert.deepEqual(await textos(items(panel).locator('h3')), ['Abrimos la Copa de Invierno']);
  assert.deepEqual(await textos(meses(panel).locator('.va-nv-cuenta')), ['1 entrada']);
  await pestanas.nth(3).click();
  assert.deepEqual(await textos(items(panel).locator('h3')), ['Copa CS2 de enero']);
  await pestanas.nth(4).click();
  assert.deepEqual(await textos(items(panel).locator('h3')), ['Noche de comunidad']);
  await pestanas.nth(1).click();
  const etiquetas = await textos(items(panel).locator('.va-nv-chip'));
  assert.ok(etiquetas.length >= 8 && etiquetas.every((e) => e === 'Mejora'));
  await pestanas.nth(1).press('ArrowLeft');
  assert.equal(await pestanas.first().getAttribute('aria-selected'), 'true');
  assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Todo');

  assert.deepEqual(pedidas, ['/api/arena/novedades']);
  assert.deepEqual(errores, []);
});

test('un anuncio se lee entero dentro de Novedades y se vuelve a la lista', async (t) => {
  const { page, vista, errores, pedidas } = await preparar(t);
  const panel = vista.getByRole('tabpanel');
  await item(panel, 'Abrimos la Copa de Invierno').getByRole('link').first().click();
  await page.waitForURL(/#novedades\?copa-de-invierno$/);
  const h1 = vista.locator('h1');
  await page.waitForFunction(() => document.querySelector('#va-page h1')?.textContent.trim() === 'Abrimos la Copa de Invierno');
  assert.equal(await page.title(), 'VANTS · Abrimos la Copa de Invierno');
  const articulo = vista.locator('article.va-nv-anuncio');
  assert.match(await articulo.innerText(), /Anuncio[\s\S]*20 de diciembre de 2026[\s\S]*Abrimos la Copa de Invierno[\s\S]*Inscripciones <b>hasta<\/b> el 10 de enero\./i);
  const parrafos = articulo.locator('.va-nv-texto p');
  assert.equal(await parrafos.count(), 2);
  assert.equal((await parrafos.first().innerText()).trim(), 'Primera parte del anuncio.');
  assert.match(await parrafos.nth(1).innerText(), /<script>window\.__inyectado = 1<\/script> dentro\.\nMisma parte, otra línea\./);
  assert.equal(await page.evaluate(() => window.__inyectado), undefined);
  assert.ok(!(await articulo.innerText()).includes('nick-privado'));

  await vista.getByRole('link', { name: 'Volver a novedades' }).click();
  await page.waitForURL(/#novedades$/);
  await items(vista.getByRole('tabpanel')).first().waitFor();
  assert.equal((await h1.textContent()).trim(), 'Lo nuevo en VANTS');

  await page.evaluate(() => (location.hash = '#novedades?no-existe'));
  await vista.getByText(/Este anuncio ya no está/).waitFor();
  assert.equal(await vista.getByRole('link', { name: 'Ver todas las novedades' }).getAttribute('href'), '#novedades');

  assert.deepEqual(pedidas, ['/api/arena/novedades', '/api/arena/novedades/copa-de-invierno', '/api/arena/novedades', '/api/arena/novedades/no-existe']);
  assert.deepEqual(errores, []);
});

test('si algo falla lo dice, deja lo demás y se puede reintentar', async (t) => {
  const { page, vista, datos, errores } = await preparar(t);
  const panel = vista.getByRole('tabpanel');
  await items(panel).first().waitFor();

  // Dos fuentes caídas: aviso arriba, lo demás sigue y en su pestaña lo dice.
  datos.fallan = new Set(['anuncios', 'eventos']);
  await page.reload();
  await items(panel).first().waitFor();
  const aviso = panel.getByRole('alert');
  assert.match(await aviso.innerText(), /No se pudieron cargar los anuncios y los eventos/);
  assert.equal(await item(panel, 'Abrimos la Copa de Invierno').count(), 0);
  assert.equal(await item(panel, 'Copa CS2 de enero').count(), 1);
  await vista.getByRole('tab', { name: 'Anuncios' }).click();
  assert.match(await panel.innerText(), /No se pudieron cargar los anuncios/);
  datos.fallan = new Set();
  await panel.getByRole('button', { name: 'Reintentar' }).click();
  await item(panel, 'Abrimos la Copa de Invierno').waitFor();
  assert.equal(await panel.getByRole('alert').count(), 0);

  // Nada publicado: cada pestaña lo dice a su manera.
  datos.articulos = [];
  datos.proximos = [];
  datos.eventos = [];
  await page.reload();
  await items(panel).first().waitFor();
  await vista.getByRole('tab', { name: 'Anuncios' }).click();
  assert.match(await panel.innerText(), /VANTS no ha publicado anuncios todavía/);
  await vista.getByRole('tab', { name: 'Torneos' }).click();
  assert.match(await panel.innerText(), /No hay torneos abiertos ahora/);
  assert.equal(await panel.getByRole('link', { name: 'Ver torneos' }).getAttribute('href'), '#torneos');
  await vista.getByRole('tab', { name: 'Eventos' }).click();
  assert.match(await panel.innerText(), /No hay eventos programados/);

  // La lista entera no llega.
  await page.route('**/api/arena/novedades', (r) => r.abort());
  await page.reload();
  await panel.getByRole('alert').waitFor();
  assert.match(await panel.innerText(), /No se pudieron cargar las novedades/i);
  await page.unroute('**/api/arena/novedades');
  await panel.getByRole('button', { name: 'Reintentar' }).click();
  await items(panel).first().waitFor();

  // Si solo falla el anuncio entero, sale de la lista sin cuerpo.
  datos.articulos = datosIniciales().articulos;
  datos.fallan = new Set(['detalle']);
  await page.evaluate(() => (location.hash = '#novedades?copa-de-invierno'));
  await page.waitForFunction(() => document.querySelector('#va-page h1')?.textContent.trim() === 'Abrimos la Copa de Invierno');
  assert.match(await vista.innerText(), /Inscripciones <b>hasta<\/b> el 10 de enero\./);
  assert.equal(await vista.locator('.va-nv-texto').count(), 0);

  // Si tampoco llega la lista, el anuncio no se puede cargar.
  datos.fallan = new Set(['detalle', 'anuncios']);
  await page.evaluate(() => (location.hash = '#novedades'));
  await panel.getByRole('alert').waitFor();
  await page.evaluate(() => (location.hash = '#novedades?copa-de-invierno'));
  await vista.getByRole('alert').waitFor();
  assert.match(await vista.innerText(), /No se pudo cargar el anuncio/i);
  datos.fallan = new Set();
  await vista.getByRole('button', { name: 'Reintentar' }).click();
  await page.waitForFunction(() => document.querySelector('#va-page h1')?.textContent.trim() === 'Abrimos la Copa de Invierno');
  assert.deepEqual(errores, []);
});

test('en el móvil cabe sin desbordar y la imagen va a lo ancho', async (t) => {
  const { page, vista } = await preparar(t, { movil: true });
  const panel = vista.getByRole('tabpanel');
  await items(panel).first().waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390));
  const caja = await vista.boundingBox();
  const arte = await panel.locator('.va-nv-arte').first().boundingBox();
  assert.ok(arte.width >= caja.width - 40, 'la imagen ocupa el ancho de la página');
  assert.ok(arte.x >= caja.x - 1 && arte.x + arte.width <= caja.x + caja.width + 1);
  await vista.getByRole('tab', { name: 'Eventos' }).scrollIntoViewIfNeeded();
  assert.ok(await vista.getByRole('tab', { name: 'Eventos' }).isVisible());
});
