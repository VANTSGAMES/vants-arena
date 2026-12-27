// La sección Recompensas de Arena con datos reales y la forma de la web de referencia: cabecera,
// pestañas y tarjetas tipo boleto.
// - Descubrir: los sorteos que publica VANTS (GET /api/arena/recompensas), lo que da créditos y el canje
//   (tests/canje-vista.test.mjs).
// - En juego (con sesión): créditos, racha y bono diario (/api/arena/cuenta/creditos, que se reclama en
//   /int/creditos/bono) y los torneos en los que juegas (/api/arena/cuenta/inscripciones).
// - Historial: las recompensas cobradas (/api/arena/cuenta/recompensas) y los sorteos finalizados.
// Nada de logros ni insignias antiguos, y nada del texto de la referencia ni de la demo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const jugador = { sub: 'google-oauth2|333', name: 'Nombre de acceso' };
const STEAM = '/auth/steam/start?returnTo=%2Fes%2Fcs2%2Fplay';

const datosIniciales = () => ({
  eventos: [
    { id: 'ev-enero', tipo: 'sorteo', titulo: 'Sorteo de skins de enero', descripcion: 'Entre los <b>equipos</b> inscritos.',
      juego: 'cs2', lugar: 'Discord de VANTS', url: 'https://discord.gg/vants', empieza: '2027-01-20T15:00:00Z', termina: null },
    { id: 'ev-diciembre', tipo: 'sorteo', titulo: 'Sorteo de diciembre', empieza: '2025-12-20T15:00:00Z' },
    { id: 'ev-copa', tipo: 'torneo', titulo: 'Copa de enero', empieza: '2027-01-16T20:00:00Z' },
  ],
  eventosFallan: false,
  creditos: { saldo: 120, tope: 250, racha: 4, bono_hoy: false, bono_base: 15, plan: { id: 'gratis' } },
  creditosFallan: false,
  ganadas: [
    { motivo: 'campeon', texto: 'Campeón de torneo', creditos: 250, creado: '2026-12-10 10:00:00', ref: 'interno' },
    { motivo: 'clip', texto: '<b>Clip publicado</b>', creditos: 5, creado: '2026-12-09 18:00:00' },
  ],
  inscripciones: [
    { slug: 'copa-cs2-enero', torneo: 'Copa CS2 de enero', name: '<i>Los Prueba</i>', tag: 'LP', status: 'confirmado',
      estado: 'upcoming', starts_at: '2027-01-16T20:00:00Z' },
    { slug: 'copa-pasada', torneo: 'Copa pasada', status: 'confirmado', estado: 'archive' },
    { slug: 'copa-rechazada', torneo: 'Copa rechazada', status: 'rechazado', estado: 'upcoming' },
  ],
  bonos: [],
});

async function preparar(t, { sesion = false, movil = false } = {}) {
  const datos = datosIniciales();
  const int = crearIntFalso();
  const original = int.fetch;
  int.fetch = async (request) => {
    const ruta = new URL(request.url).pathname;
    if (ruta === '/eventos') {
      return datos.eventosFallan ? new Response('caído', { status: 502 }) : Response.json({ ok: true, eventos: datos.eventos });
    }
    if (ruta === '/creditos') {
      return datos.creditosFallan ? new Response('caído', { status: 503 }) : Response.json({ ok: true, ...datos.creditos });
    }
    if (ruta === '/recompensas') return Response.json({ ok: true, premios: [], ganadas: datos.ganadas });
    if (ruta === '/mis-inscripciones') return Response.json({ ok: true, inscripciones: datos.inscripciones });
    return original(request);
  };
  // En la Arena de pruebas, /int/* pasa al Worker antiguo; en producción va a vants-integraciones.
  const antiguo = async (request) => {
    const url = new URL(request.url);
    if (url.pathname === '/int/creditos/bono') {
      datos.bonos.push([request.method, request.headers.get('authorization')]);
      Object.assign(datos.creditos, { saldo: 141, racha: 5, bono_hoy: true });
      return Response.json({ ok: true, concedido: true, bono: 21, abonado: 21, extra: 6, racha: 5, saldo: 141 });
    }
    return new Response('ok');
  };
  const e = await crearEntorno({ int, bindings: { PLATAFORMA: antiguo } });
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/', { cookie: sesion ? e.int.crearSesion(jugador) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  const pedidas = [];
  page.on('request', (r) => /\/api\/arena\/(?:recompensas|cuenta\/)/.test(r.url()) && pedidas.push(new URL(r.url()).pathname));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + '/#recompensas');
  await page.locator(`html[data-va-sesion="${sesion ? 'si' : 'no'}"]`).waitFor({ state: 'attached' });
  await page.waitForFunction(() => [...document.styleSheets].some((s) => s.href?.endsWith('/arena/interfaz.css')));
  const vista = page.locator('#va-page[data-route="recompensas"]');
  await vista.waitFor();
  return { page, vista, datos, errores, pedidas };
}

const oculto = async (loc) => (await loc.count()) === 0 || !(await loc.first().isVisible());
const seccion = (panel, titulo) => panel.locator('.va-rc-seccion', { has: panel.page().getByRole('heading', { name: titulo, exact: true }) });
const tarjetas = (loc) => loc.locator('ul.va-rc-lista > li');

test('Recompensas enseña los sorteos, lo que da créditos y el canje, con la forma de la referencia', async (t) => {
  const { page, vista, errores, pedidas } = await preparar(t);
  assert.ok(await oculto(page.locator('#root > main:not(#va-page)')), 'las recompensas de ejemplo de la demo no se ven');
  assert.equal((await vista.locator('h1').textContent()).trim(), 'Premios VANTS');
  assert.equal(await page.title(), 'VANTS · Premios VANTS');

  const pestanas = vista.getByRole('tab');
  assert.deepEqual((await pestanas.allTextContents()).map((s) => s.trim()), ['Descubrir', 'En juego', 'Historial']);
  assert.equal(await pestanas.first().getAttribute('aria-selected'), 'true');
  assert.ok(await oculto(vista.locator('.va-rc-saldo')), 'sin sesión no hay saldo');

  const panel = vista.getByRole('tabpanel');
  const sorteos = seccion(panel, 'Sorteos');
  await tarjetas(sorteos).first().waitFor();
  assert.deepEqual((await panel.locator('h2').allTextContents()).map((s) => s.trim()), ['Sorteos', 'Gana créditos', 'Canjea un código']);

  assert.equal(await tarjetas(sorteos).count(), 1, 'solo los sorteos próximos, sin otros eventos');
  const sorteo = tarjetas(sorteos).first();
  const textoSorteo = await sorteo.innerText();
  assert.match(textoSorteo, /Próximo/i);
  assert.match(textoSorteo, /Sorteo de skins de enero/);
  assert.match(textoSorteo, /\b20\b[\s\S]*ene/i);
  assert.match(textoSorteo, /Discord de VANTS/);
  assert.match(textoSorteo, /Entre los <b>equipos<\/b> inscritos\./, 'la descripción es texto');
  const participar = sorteo.getByRole('link', { name: 'Cómo participar' });
  assert.equal(await participar.getAttribute('href'), 'https://discord.gg/vants');
  assert.equal(await participar.getAttribute('target'), '_blank');
  assert.equal(await participar.getAttribute('rel'), 'noopener noreferrer');

  const ganar = seccion(panel, 'Gana créditos');
  assert.equal(await tarjetas(ganar).count(), 7);
  const textos = await tarjetas(ganar).allInnerTexts();
  assert.match(textos[0], /Inscribe a tu equipo[\s\S]*\+20/);
  assert.match(textos[1], /Gana un partido[\s\S]*\+10/);
  assert.match(textos[2], /Llega a la final[\s\S]*\+100/);
  assert.match(textos[3], /Gana el torneo[\s\S]*\+250/);
  assert.match(textos[4], /Publica un clip desde VANTS PC[\s\S]*\+5[\s\S]*Hasta 3 al día/);
  assert.match(textos[5], /Carrera de la semana[\s\S]*\+150[\s\S]*\+100 y \+50[\s\S]*3 rivales distintos/);
  assert.match(textos[6], /Bono diario[\s\S]*\+10[\s\S]*50[\s\S]*\+2 por día de racha[\s\S]*hasta \+12/);
  assert.equal(await tarjetas(ganar).nth(3).getByRole('link', { name: 'Ver torneos' }).getAttribute('href'), '#torneos');
  assert.equal(await tarjetas(ganar).nth(4).getByRole('link', { name: 'Ver VANTS PC' }).getAttribute('href'), '/descargas');
  // Los datos de una tarjeta caben en cuatro líneas, sin apretarse en una columna estrecha.
  const altos = await tarjetas(ganar).locator('.va-rc-cuando').evaluateAll((datos) => datos.map((d) => Math.round(d.getBoundingClientRect().height)));
  assert.ok(altos.every((alto) => alto <= 80), 'altos: ' + altos);
  assert.equal(await tarjetas(ganar).nth(5).getByRole('link', { name: 'Ver la carrera' }).getAttribute('href'), '#ranking?semana');
  assert.equal(await tarjetas(ganar).nth(6).getByRole('link', { name: 'Entra para reclamar' }).getAttribute('href'), '/entrar');

  const canje = seccion(panel, 'Canjea un código');
  assert.equal(await tarjetas(canje).count(), 1);
  assert.equal(await canje.getByRole('link', { name: 'Entra para canjear' }).count(), 1, 'el canje va en canje-vista.test.mjs');

  // Ni la referencia ni la demo, ni logros o insignias antiguos.
  assert.doesNotMatch(await vista.innerText(),
    /Próximamente|Descubre recompensas|Ver sorteo|ticket|tomados|para sortear|Participando|Completadas|overskill|PASE S4|Pase de temporada|Pack de equipo|Acceso Plus|Tarjeta VANTS|demostración|insignia|logro/i);

  // Sin sesión, «En juego» invita a entrar y el historial enseña los sorteos finalizados.
  await pestanas.nth(1).click();
  assert.equal(await panel.getByRole('link', { name: 'Conecta con Steam' }).getAttribute('href'), STEAM);
  await pestanas.nth(2).click();
  assert.equal(await panel.getByRole('link', { name: 'Conecta con Steam' }).getAttribute('href'), STEAM);
  const finalizados = seccion(panel, 'Sorteos finalizados');
  assert.equal(await tarjetas(finalizados).count(), 1);
  assert.match(await tarjetas(finalizados).first().innerText(), /Finalizado[\s\S]*Sorteo de diciembre/i);

  assert.deepEqual(pedidas, ['/api/arena/recompensas'], 'una sola petición y ninguna de cuenta sin sesión');
  assert.deepEqual(errores, []);
});

test('con sesión: saldo, racha, bono diario que se reclama, torneos en juego e historial', async (t) => {
  const { vista, datos, errores, pedidas } = await preparar(t, { sesion: true });
  const saldo = vista.locator('.va-rc-saldo');
  await saldo.getByText('120').waitFor();
  assert.equal(await saldo.getAttribute('aria-label'), '120 créditos');

  const panel = vista.getByRole('tabpanel');
  const ganar = seccion(panel, 'Gana créditos');
  await tarjetas(ganar).first().waitFor();
  assert.equal(await tarjetas(ganar).nth(4).getByRole('link', { name: 'Ver VANTS PC' }).getAttribute('href'), '/descargas');
  await tarjetas(ganar).nth(6).getByRole('button', { name: 'Reclamar bono' }).click();
  assert.equal(await vista.getByRole('tab', { name: 'En juego' }).getAttribute('aria-selected'), 'true');

  const resumen = panel.locator('.va-rc-resumen[aria-busy="false"]');
  await resumen.waitFor();
  assert.match(await resumen.innerText(), /Saldo[\s\S]*120[\s\S]*de 250[\s\S]*Racha[\s\S]*4[\s\S]*Bono de hoy[\s\S]*Disponible/i);
  const torneos = seccion(panel, 'Torneos en juego').locator('[data-lista="torneos"][aria-busy="false"] li');
  await torneos.first().waitFor();
  assert.equal(await torneos.count(), 1, 'sin los torneos acabados ni las inscripciones rechazadas');
  assert.match(await torneos.first().innerText(), /Copa CS2 de enero[\s\S]*<i>Los Prueba<\/i> \[LP\]/);
  assert.equal(await torneos.first().locator('a').getAttribute('href'), '#torneos?copa-cs2-enero');

  await resumen.getByRole('button', { name: 'Reclamar bono' }).click();
  await panel.getByRole('status').filter({ hasText: '+21 créditos' }).waitFor();
  assert.match(await resumen.innerText(), /141[\s\S]*Racha[\s\S]*5[\s\S]*Reclamado/i);
  assert.equal(await saldo.getAttribute('aria-label'), '141 créditos');
  assert.equal(await resumen.getByRole('button', { name: 'Reclamar bono' }).count(), 0);
  assert.equal(datos.bonos.length, 1);
  assert.equal(datos.bonos[0][0], 'POST');
  assert.match(datos.bonos[0][1], /^Bearer \S+$/);

  await vista.getByRole('tab', { name: 'Historial' }).click();
  const cobradas = seccion(panel, 'Tus recompensas').locator('[data-lista="cobradas"][aria-busy="false"] li');
  await cobradas.first().waitFor();
  assert.equal(await cobradas.count(), 2);
  assert.match(await cobradas.nth(0).innerText(), /10[\s\S]*dic[\s\S]*Campeón de torneo[\s\S]*\+250/i);
  assert.match(await cobradas.nth(1).innerText(), /<b>Clip publicado<\/b>[\s\S]*\+5/, 'el texto del servicio es texto');

  // Cada lectura de cuenta una vez por visita.
  await vista.getByRole('tab', { name: 'En juego' }).click();
  await vista.getByRole('tab', { name: 'Historial' }).click();
  assert.deepEqual(pedidas.sort(), [
    '/api/arena/cuenta/creditos', '/api/arena/cuenta/inscripciones', '/api/arena/cuenta/recompensas', '/api/arena/recompensas',
  ]);
  assert.deepEqual(errores, []);
});

test('si fallan los sorteos o la cuenta se dice y se puede reintentar; sin sorteos se dice que no hay', async (t) => {
  const { page, vista, datos } = await preparar(t, { sesion: true });
  const panel = vista.getByRole('tabpanel');
  await tarjetas(seccion(panel, 'Sorteos')).first().waitFor();

  datos.eventosFallan = true;
  datos.creditosFallan = true;
  await page.reload();
  await page.locator('#va-page[data-route="recompensas"]').waitFor();
  const sorteos = seccion(panel, 'Sorteos');
  const aviso = sorteos.getByRole('alert');
  await aviso.waitFor();
  assert.match(await aviso.innerText(), /No se pudieron cargar los sorteos/i);
  assert.equal(await tarjetas(seccion(panel, 'Gana créditos')).count(), 7, 'la tabla de créditos sigue');

  datos.eventosFallan = false;
  datos.eventos = [];
  await sorteos.getByRole('button', { name: 'Reintentar' }).click();
  await sorteos.getByText(/No hay sorteos abiertos ahora/i).waitFor();

  await vista.getByRole('tab', { name: 'En juego' }).click();
  await panel.getByRole('alert').filter({ hasText: /No se pudieron cargar tus créditos/i }).waitFor();
  assert.ok(await oculto(vista.locator('.va-rc-saldo')));

  // Si no llega ni la tabla, la pestaña entera ofrece reintentar.
  await page.route('**/api/arena/recompensas', (r) => r.abort());
  await page.reload();
  await page.locator('#va-page[data-route="recompensas"]').waitFor();
  const general = panel.getByRole('alert').filter({ hasText: /No se pudieron cargar las recompensas/i });
  await general.waitFor();
  await page.unroute('**/api/arena/recompensas');
  await panel.getByRole('button', { name: 'Reintentar' }).click();
  await tarjetas(seccion(panel, 'Gana créditos')).first().waitFor();
});

test('en el móvil las tarjetas caben sin desplazarse de lado', async (t) => {
  const { page, vista, errores } = await preparar(t, { movil: true });
  const primera = tarjetas(vista).first();
  await primera.waitFor();
  const ancho = await page.evaluate(() => document.scrollingElement.scrollWidth);
  assert.ok(ancho <= 390, 'ancho de la página: ' + ancho);
  const caja = await primera.boundingBox();
  const pagina = await page.locator('#va-page').boundingBox();
  assert.ok(caja.x >= pagina.x - 1 && caja.x + caja.width <= pagina.x + pagina.width + 1, 'la tarjeta cabe en la página');
  assert.ok(await vista.getByRole('tab', { name: 'Historial' }).isVisible());
  assert.deepEqual(errores, []);
});

test('en móvil se elige un número libre y se conserva al volver a Recompensas', async t => {
  const {page, vista, datos, errores} = await preparar(t,{sesion:true,movil:true});
  Object.assign(datos.eventos[0], {descripcion:'[tickets:20] Un ticket por cuenta',empieza:'2026-01-01T00:00:00Z',termina:'2035-01-01T00:00:00Z'});
  await page.reload();
  await vista.getByText('Elegir número',{exact:true}).click();
  await vista.getByRole('button',{name:'Número 7',exact:true}).click();
  await vista.getByRole('button',{name:'Reservar el 7'}).click();
  await vista.getByText('Tu número es el 7',{exact:true}).waitFor();
  await page.reload();
  await vista.getByText('Tu número es el 7',{exact:true}).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errores,[]);
});
