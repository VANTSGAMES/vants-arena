// La portada (Inicio) con datos reales y VALORANT por delante: las cifras que dicen algo, la plantilla por rangos, la prueba para el
// equipo, los torneos de VALORANT, jugadas y directos. Lo de CS2 sigue a mano. Lee /api/arena/inicio, /api/arena/torneos y
// /api/arena/ranking.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const jugador = { sub: 'google-oauth2|444', name: '<b>Runa</b>' };
const DISCORD = '/auth/discord/start?returnTo=%2Fes';

const torneo = (extra) => ({
  slug: 'copa-cs2-enero', nombre: 'Copa CS2 de enero', game: { slug: 'cs2', nombre: 'Counter-Strike 2' },
  estado: 'upcoming', region: 'LATAM', location_type: 'online', prize: { value: 500, currency: 'USD' },
  fee: 0, max_teams: 16, starts_at: '2027-01-16T20:00:00Z', is_demo: false, ...extra,
});

const datosIniciales = () => ({
  directos: [
    { plataforma: 'twitch', canal: 'vantsgg', nombre: 'vantsgg', en_vivo: true, titulo: '<i>Scrims</i> de CS2',
      juego: 'Counter-Strike', espectadores: 42, miniatura: 'https://static-cdn.jtvnw.net/previews/vantsgg.jpg',
      url: 'https://www.twitch.tv/vantsgg', desde: '2026-12-21T03:00:00Z' },
    { plataforma: 'kick', canal: 'feis_vants', nombre: 'Feis', en_vivo: false, url: 'https://kick.com/feis_vants' },
  ],
  clips: [{ url: 'https://vants.cc/int/clips/archivo/' + 'a'.repeat(32), titulo: '<b>Ace</b> en Bind', autor: 'Runa',
    juego: 'valorant', miniatura: 'https://vants.cc/int/clips/mini/' + 'a'.repeat(32), creado: '2026-12-20T18:00:00.000Z' },
  { url: 'https://vants.cc/int/clips/archivo/' + 'b'.repeat(32), titulo: 'Clutch en Mirage', autor: 'Runa',
    juego: 'cs2', miniatura: 'https://vants.cc/int/clips/mini/' + 'b'.repeat(32), creado: '2026-12-20T17:00:00.000Z' }],
  videos: [{ id: 'D9e9QhXmWkg', titulo: 'El mejor centinela', fecha: '2026-09-01T13:19:51+00:00' }],
  listas: {
    upcoming: [torneo(), torneo({ slug: 'demo', nombre: 'VANTS Valorant Open', is_demo: true })],
    ongoing: [torneo({ slug: 'liga-valorant', nombre: 'Liga VALORANT', estado: 'ongoing',
      game: { slug: 'valorant', nombre: 'VALORANT' }, prize: null, max_teams: 8 })],
    archive: [],
  },
  ranking: {
    ok: true, xp: [],
    faceit: [
      { pos: 1, vants: 'FE1SS', nick: 'FE1SS', avatar: 'https://distribution.faceit-cdn.net/images/a.jpg', pais: 've',
        nivel: 4, elo: 1234, partidas: 49, winrate: 33, kd: 0.9, url: 'https://www.faceit.com/es/players/FE1SS' },
      { pos: 2, vants: 'Kairo', nick: 'kairo', avatar: null, pais: 'co', nivel: 3, elo: 900, partidas: 10, winrate: 50,
        kd: 1, url: 'https://www.faceit.com/es/players/kairo' },
    ],
  },
  valorant: { ok: true, jugadores: [{ nick: 'xazzyN', avatar: null, tier: 'Ascendente', tier_id: 18,
    icono: 'https://media.valorant-api.com/competitivetiers/x/18/largeicon.png', region: 'latam' }] },
  fallaRanking: false,
});

async function preparar(t, { sesion = false, movil = false, cambiar } = {}) {
  const datos = datosIniciales();
  cambiar?.(datos);
  const int = crearIntFalso();
  const original = int.fetch;
  int.fetch = async (request) => {
    const ruta = new URL(request.url).pathname;
    if (ruta === '/directos') return Response.json({ ok: true, directos: datos.directos });
    if (ruta === '/clips/comunidad') return Response.json({ ok: true, clips: datos.clips });
    if (ruta === '/ranking' || ruta === '/valorant/ranking') {
      if (datos.fallaRanking) return new Response('caído', { status: 502 });
      return Response.json(ruta === '/ranking' ? datos.ranking : datos.valorant);
    }
    return original(request);
  };
  const antiguo = (request) => {
    const url = new URL(request.url);
    if (url.pathname === '/api/youtube/ultimos') return Response.json({ ok: true, videos: datos.videos });
    const items = datos.listas[url.searchParams.get('estado')];
    if (url.pathname !== '/api/tournaments' || !items) return new Response('ok');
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
  page.on('request', (r) => /\/api\/arena\/(inicio|ranking|torneos)/.test(r.url()) && pedidas.push(new URL(r.url()).pathname));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + '/');
  await page.locator(`html[data-va-sesion="${sesion ? 'si' : 'no'}"]`).waitFor({ state: 'attached' });
  await page.waitForFunction(() => [...document.styleSheets].some((s) => s.href?.endsWith('/arena/interfaz.css')));
  const vista = page.locator('#va-page section.va-in');
  await vista.waitFor();
  return { e, page, vista, datos, errores, pedidas };
}

const oculto = async (loc) => (await loc.count()) === 0 || !(await loc.first().isVisible());
const bloque = (vista, nombre) => vista.locator(`[data-bloque="${nombre}"]`);
const listo = (b) => b.locator('[aria-busy="false"]').first().waitFor();
const texto = async (loc) => (await loc.textContent()).replace(/\s+/g, ' ').trim();

test('Inicio presenta al equipo y sus torneos de VALORANT con datos reales, sin datos de ejemplo', async (t) => {
  const { page, vista, errores, pedidas } = await preparar(t);
  assert.equal(await texto(vista.locator('h1')), 'Somos VANTS');
  assert.equal(await page.title(), 'VANTS · Equipo y torneos de VALORANT');
  assert.equal(await vista.locator('#va-portada').getByRole('link', { name: 'Entrar con Discord' }).getAttribute('href'), DISCORD);

  assert.deepEqual(await bloque(vista, 'casa').getByRole('link').evaluateAll(as => as.map(a => a.getAttribute('href'))),
    ['#ranking?valorant', '#plantilla?prueba', '#torneos?crear&juego=valorant']);
  const cifras = bloque(vista, 'cifras');
  await cifras.locator('[data-cifra="torneos"]').waitFor();
  await cifras.locator('[data-cifra="jugadores"]').waitFor();
  assert.equal(await texto(cifras.locator('[data-cifra="jugadores"]')), '1 jugador de VALORANT');
  assert.equal(await texto(cifras.locator('[data-cifra="directos"] b')), '1');
  assert.equal(await texto(cifras.locator('[data-cifra="torneos"]')), '1 torneo abierto', 'el de CS2 no cuenta aquí');

  const carteles = bloque(vista, 'competir').getByRole('link');
  assert.deepEqual(await carteles.evaluateAll((as) => as.map((a) => [a.querySelector('b').textContent, a.getAttribute('href')])),
    [['Equipo VANTS', '#plantilla'], ['Jugadores', '#ranking?valorant'], ['Torneos', '#torneos']]);
  assert.equal(await bloque(vista, 'prueba').getByRole('link', { name: 'Pedir una prueba' }).getAttribute('href'), '#plantilla?prueba');
  assert.doesNotMatch(await texto(vista), /5v5|\bpvp\b|abrir una sala|partida suelta/i);
  assert.equal(await vista.locator('[href="#sala"],[href="#plataformas"],.va-in-eco,.va-in-otras').count(), 0);

  const plantilla = bloque(vista, 'plantilla');
  await plantilla.locator('[data-torre]').first().waitFor();
  assert.equal(await plantilla.locator('[data-torre]').count(), 9);
  assert.equal(await plantilla.locator('[data-torre][aria-pressed="true"]').getAttribute('data-torre'), 'Ascendente');
  assert.match(await texto(plantilla.locator('.va-ci-gente')), /Ascendente.*xazzyN.*Este puesto es para ti/);

  const directos = bloque(vista, 'directos');
  await listo(directos);
  const canales = directos.locator('li a');
  assert.equal(await canales.count(), 2);
  assert.equal(await canales.nth(0).getAttribute('href'), 'https://www.twitch.tv/vantsgg');
  assert.equal(await canales.nth(0).getAttribute('target'), '_blank');
  assert.match(await canales.nth(0).getAttribute('rel'), /noopener/);
  assert.match(await texto(canales.nth(0)), /vantsgg.*En directo.*42 espectadores.*<i>Scrims<\/i> de CS2/);
  assert.match(await texto(canales.nth(1)), /Feis.*Sin directo ahora.*Kick/);

  const copas = bloque(vista, 'torneos');
  await listo(copas);
  const tarjetas = copas.locator('ul.va-tn-lista > li a');
  assert.deepEqual(
    await tarjetas.evaluateAll((as) => as.map((a) => a.getAttribute('href'))),
    ['#torneos?liga-valorant'],
    'solo los de VALORANT; nunca los de ejemplo',
  );
  assert.equal(await copas.getByRole('link', { name: 'Ver todos los torneos' }).getAttribute('href'), '#torneos');

  const jugadas = bloque(vista, 'jugadas');
  await listo(jugadas);
  const enlaces = jugadas.locator('li a');
  assert.deepEqual(await enlaces.evaluateAll((as) => as.map((a) => a.getAttribute('href'))), [ // el de CS2 no sale aquí
    'https://vants.cc/int/clips/archivo/' + 'a'.repeat(32),
    'https://www.youtube.com/watch?v=D9e9QhXmWkg',
  ]);
  assert.match(await texto(enlaces.nth(0)), /<b>Ace<\/b> en Bind.*Runa/, 'el título se escapa');
  assert.equal(await enlaces.nth(0).locator('b').filter({ hasText: 'Ace' }).count(), 0);
  assert.match(await texto(enlaces.nth(1)), /YouTube.*El mejor centinela/);

  assert.doesNotMatch(await texto(vista), /de ejemplo|de prueba\b|Nexo|VANTS Studio|Valorant Open|USDC|\bxp\b|Overskill/i);
  assert.deepEqual(pedidas.sort(), ['/api/arena/inicio', '/api/arena/ranking', '/api/arena/torneos']);
  assert.deepEqual(errores, []);
});

test('con sesión saluda al jugador sin pedirle que entre y deja la comunidad a la derecha', async (t) => {
  const { page, vista, errores } = await preparar(t, { sesion: true });
  const heroe = vista.locator('.va-in-entrada');
  assert.match(await texto(heroe), /Hola, <b>Runa<\/b>\./);
  assert.equal(await heroe.getByRole('link', { name: 'Entrar con Discord' }).count(), 0);
  assert.ok(await page.locator('#va-rail').isVisible());
  assert.deepEqual(await heroe.getByRole('link').evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute('href')])), [['Ver plantilla', '#plantilla'], ['Ver torneos', '#torneos']]);
  assert.deepEqual(errores, []);
});

test('sin datos se dice con claridad y un fallo se puede reintentar', async (t) => {
  const { page, vista, datos, errores } = await preparar(t, {
    cambiar: (d) => {
      d.directos = [];
      d.clips = [];
      d.videos = [];
      d.listas = { upcoming: [], ongoing: [], archive: [] };
      d.fallaRanking = true;
    },
  });
  const directos = bloque(vista, 'directos');
  await listo(directos);
  assert.match(await texto(directos), /Todavía no hay canales/);
  const jugadas = bloque(vista, 'jugadas');
  await listo(jugadas);
  assert.match(await texto(jugadas), /Todavía no hay jugadas/);
  const copas = bloque(vista, 'torneos');
  await listo(copas);
  assert.match(await texto(copas), /No hay ninguno abierto ahora/);
  assert.equal(await copas.getByRole('link', { name: 'Crear un torneo' }).getAttribute('href'), '#torneos?crear&juego=valorant', 'sin torneos, lo que se puede hacer');
  assert.doesNotMatch(await texto(copas), /prop[oó]n/i);
  assert.equal(await bloque(vista, 'cifras').locator('[data-cifra="torneos"]').count(), 0, 'un cero no se anuncia');

  const plantilla = bloque(vista, 'plantilla');
  const aviso = plantilla.getByRole('alert');
  await aviso.waitFor();
  assert.match(await texto(aviso), /No se pudo cargar la plantilla/);
  datos.fallaRanking = false;
  await plantilla.getByRole('button', { name: 'Reintentar' }).click();
  await plantilla.locator('[data-torre]').first().waitFor();
  assert.match(await texto(plantilla.locator('.va-ci-gente')), /xazzyN/);
  assert.deepEqual(errores, []);
  await page.close();
});

test('en el móvil la portada cabe sin desbordar', async (t) => {
  const { page, vista, errores } = await preparar(t, { movil: true });
  await listo(bloque(vista, 'jugadas'));
  await bloque(vista, 'plantilla').locator('[data-torre]').first().waitFor();
  const ancho = await page.evaluate(() => document.scrollingElement.scrollWidth);
  assert.ok(ancho <= 390, 'sin desbordes: ' + ancho);
  const [a, b] = await bloque(vista, 'competir').getByRole('link').evaluateAll((as) => as.slice(0, 2).map((x) => x.getBoundingClientRect().top));
  assert.ok(b > a, 'los carteles se apilan en el móvil');
  assert.deepEqual(errores, []);
});

test('Inicio enlaza la casa del jugador y muestra el rango de su ficha, sin adivinarlo por el nick', async (t) => {
  const { page, vista, errores } = await preparar(t, { sesion: true });
  await page.route('**/api/arena/ficha', (r) => r.fulfill({ json: {
    ok: true, jugador: { valorant: { rango: 'Oro 2', pos: 37 } },
  } }));
  await page.reload();
  const casa = bloque(vista, 'casa');
  await casa.getByText('Oro 2', { exact: true }).waitFor();
  assert.match(await texto(casa), /37.*Discord/);
  assert.deepEqual(await casa.getByRole('link').evaluateAll(as => as.map(a => a.getAttribute('href'))),
    ['#ranking?valorant', '#equipos?mios', '#torneos?mios']);
  for (const width of [360, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin desborde a ' + width);
    assert.ok(await casa.getByRole('link').evaluateAll(as => as.every(a => a.getBoundingClientRect().height >= 44)));
  }
  assert.deepEqual(errores, []);
});

test('Inicio separa un fallo de lectura de una ficha sin rango y permite reintentar', async (t) => {
  const { page, vista, errores } = await preparar(t, { sesion: true });
  let falla = true;
  await page.route('**/api/arena/ficha', (r) => falla
    ? r.fulfill({ status: 503, body: '' })
    : r.fulfill({ json: { ok: true, jugador: {} } }));
  await page.reload();
  const casa = bloque(vista, 'casa');
  const boton = casa.getByRole('button', { name: 'Reintentar' });
  await boton.waitFor();
  falla = false;
  await boton.click();
  await casa.locator('a[href="#configuracion/conexiones"]').waitFor();
  assert.match(await texto(casa), /Sin rango/);
  assert.deepEqual(errores, []);
});

test('si solo falla el rango, no se dice «Sin rango»: se reintenta y la ficha guardada no lo impide', async (t) => {
  const { page, vista, errores } = await preparar(t, { sesion: true });
  let falla = true;
  await page.route('**/api/arena/ficha', (r) => r.fulfill({ json: falla
    ? { ok: true, jugador: {}, rangoSinRespuesta: true }
    : { ok: true, jugador: { valorant: { rango: 'Oro', pos: 3 } } } }));
  await page.reload();
  const casa = bloque(vista, 'casa');
  const boton = casa.getByRole('button', { name: 'Reintentar' });
  await boton.waitFor();
  assert.doesNotMatch(await texto(casa), /Sin rango/);
  falla = false;
  await boton.click();
  await casa.getByText('Oro', { exact: true }).waitFor();
  assert.deepEqual(errores, []);
});

test('Ver sin sesión ignora al jugador de ejemplo de otra pestaña en Preview', async (t) => {
  const { page, vista, errores } = await preparar(t, { sesion: true });
  // La respuesta HTML de Preview marca al visitante. Una pestaña con la sesión anterior no debe cambiar esa decisión.
  await page.route(new URL('/', page.url()).href, async (ruta) => {
    const respuesta = await ruta.fetch();
    const html = (await respuesta.text()).replace('</header>', '</header><div data-previa="visita"></div>');
    await ruta.fulfill({ response: respuesta, body: html });
  });
  await page.reload();
  await bloque(vista, 'casa').getByText('Ranking', { exact: true }).waitFor();
  assert.equal(await vista.locator('#va-portada').getByRole('link', { name: 'Entrar con Discord' }).count(), 1);
  assert.equal(await bloque(vista, 'casa').getByText('Mi rango').count(), 0);
  assert.deepEqual(errores, []);
});

test('un creador con dos redes tiene una tarjeta, dos destinos y cuenta una vez en directo', async (t) => {
  const { vista, page } = await preparar(t, {
    movil: true,
    cambiar(d) {
      d.directos = [
        { plataforma: 'twitch', canal: 'amanecer', en_vivo: true, espectadores: 6 },
        { plataforma: 'kick', canal: 'noche', en_vivo: true, espectadores: 12 },
        { plataforma: 'twitch', canal: 'retirado', en_vivo: false },
      ];
    },
  });
  const zona = bloque(vista, 'directos');
  await listo(zona);
  assert.equal(await zona.locator('li').count(), 1);
  assert.equal(await texto(vista.locator('[data-cifra="directos"] b')), '1');
  const enlaces = zona.locator('li a');
  assert.equal(await enlaces.count(), 2);
  assert.equal(await zona.getByRole('link', { name: /Twitch/ }).getAttribute('href'), 'https://www.twitch.tv/amanecer');
  assert.equal(await zona.getByRole('link', { name: /Kick/ }).getAttribute('href'), 'https://kick.com/noche');
  for (const enlace of await enlaces.all()) {
    assert.equal(await enlace.getAttribute('target'), '_blank');
    assert.match(await enlace.getAttribute('rel'), /noopener/);
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});
