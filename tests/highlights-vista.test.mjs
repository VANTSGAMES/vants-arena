// La sección Highlights de Arena muestra los clips reales (GET /api/arena/highlights) con la forma de
// la web de referencia: un muro vertical con un highlight por pantalla, el título de la página oculto,
// el reproductor, autor y juego, «Compartir», el enlace al vídeo, y las flechas arriba y abajo para
// pasar de uno a otro. Se filtra por juego y destacados, y «Cargar más» trae los anteriores. YouTube y Allstar no se cargan hasta que se pulsa reproducir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const jugador = { sub: 'google-oauth2|444', name: 'Runa' };
const A = 'a'.repeat(32);
const B = 'b'.repeat(32);
const ALLSTAR = 'https://allstar.gg/iframe?clip=6b2b0343cbbdb485ae3f0dc5&known=false&platform=VANTSGG&useCase=POTG';

const datosIniciales = () => ({
  clips: [
    {
      id: A, plataforma: 'subido', url: 'https://vants.cc/int/clips/archivo/' + A, video: 'https://vants.cc/int/clips/archivo/' + A,
      miniatura: 'https://vants.cc/int/clips/mini/' + A, titulo: '<b>Ace</b> en Mirage', juego: 'cs2', autor: '<i>Runa</i>',
      creado: '2026-12-20T18:00:00.000Z', publico: true,
    },
    {
      id: B, plataforma: 'subido', url: 'https://vants.cc/int/clips/archivo/' + B, video: null, miniatura: null,
      titulo: 'Clutch 1v3', juego: 'valorant', autor: 'Kaze', creado: '2026-12-01T18:00:00.000Z', publico: true,
    },
  ],
  videos: [{ id: 'D9e9QhXmWkg', titulo: 'El mejor centinela de Valorant #shorts', fecha: '2026-09-01T13:19:51+00:00' }],
  allstar: [],
  extra: {}, // destacados y siguiente
  mas: null, // la página siguiente
  falla: false,
});

async function preparar(t, { sesion = false, movil = false, ruta = 'cs2/clips', cambiar, antes } = {}) {
  const datos = datosIniciales();
  cambiar?.(datos);
  const int = crearIntFalso();
  const original = int.fetch;
  const archivos = [];
  int.fetch = async (request) => {
    const camino = new URL(request.url).pathname;
    if (camino === '/clips/comunidad') {
      return datos.falla ? new Response('caído', { status: 502 }) : Response.json({ ok: true, clips: datos.clips });
    }
    if (camino === '/allstar/comunidad') {
      if (new URL(request.url).searchParams.has('antes')) return datos.mas ? Response.json({ ok: true, ...datos.mas }) : new Response('caído', { status: 502 });
      return datos.falla ? new Response('caído', { status: 502 }) : Response.json({ ok: true, clips: datos.allstar, ...datos.extra });
    }
    return original(request);
  };
  // En esta entrada de pruebas (worker.js), /int/... sigue el pase al Worker antiguo; en producción
  // vants-web.js lo manda a integraciones (legado.test.mjs). Aquí basta con ver qué vídeo se pide.
  const antiguo = (request) => {
    const camino = new URL(request.url).pathname;
    if (camino.startsWith('/int/clips/archivo/')) {
      archivos.push(camino);
      return new Response('no', { status: 404 }); // el vídeo no carga: la vista ofrece «Reintentar»
    }
    return camino === '/api/youtube/ultimos' && !datos.falla
      ? Response.json({ ok: true, fuente: 'rss', videos: datos.videos })
      : new Response('no', { status: 502 });
  };
  const e = await crearEntorno({ int, bindings: { PLATAFORMA: antiguo } });
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/', { cookie: sesion ? e.int.crearSesion(jugador) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  const pedidas = [];
  page.on('request', (r) => r.url().includes('/api/arena/highlights') && pedidas.push(r.url()));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await antes?.(page);
  await page.goto(baseNavegador(e) + '/#' + ruta);
  await page.locator(`html[data-va-sesion="${sesion ? 'si' : 'no'}"]`).waitFor({ state: 'attached' });
  await page.waitForFunction(() => [...document.styleSheets].some((s) => s.href?.endsWith('/arena/interfaz.css')));
  const vista = page.locator('#va-page[data-route="cs2/clips"]');
  await vista.waitFor();
  return { page, vista, datos, errores, pedidas, archivos };
}

const oculto = async (loc) => (await loc.count()) === 0 || !(await loc.first().isVisible());
const texto = async (loc) => (await loc.textContent()).replace(/\s+/g, ' ').trim();

test('Highlights muestra los clips reales con la forma de la referencia', async (t) => {
  const { page, vista, errores, pedidas, archivos } = await preparar(t);
  assert.ok(await oculto(page.locator('#root > main:not(#va-page)')), 'los highlights de ejemplo de la demo no se ven');
  // Como en la referencia, el título existe para los lectores de pantalla pero no se ve.
  assert.equal(await texto(vista.locator('h1')), 'Highlights');
  const caja = await vista.locator('h1').boundingBox();
  assert.ok(!caja || (caja.width <= 1 && caja.height <= 1), 'el título está oculto a la vista');
  assert.equal(await page.title(), 'VANTS · Highlights');
  assert.equal(await vista.locator('a[href="#cs2/clips/manage"]').count(), 0, 'sin sesión no hay «Tus clips»');

  const items = vista.locator('.va-hl-lista > li');
  await items.first().waitFor();
  assert.equal(await items.count(), 3);

  const primero = items.nth(0);
  const video = primero.locator('video');
  assert.equal(await video.getAttribute('src'), '/int/clips/archivo/' + A);
  assert.equal(await video.getAttribute('poster'), '/int/clips/mini/' + A);
  assert.equal(await video.evaluate((v) => v.playsInline && v.muted), true, 'en línea y sin sonido al empezar');
  assert.equal(await texto(primero.locator('h2')), '<b>Ace</b> en Mirage', 'el título va escapado');
  assert.equal(await texto(primero.locator('.va-hl-autor b')), '<i>Runa</i>');
  assert.equal(await texto(primero.locator('.va-hl-juego')), 'CS2');
  assert.match(await texto(primero.locator('.va-hl-meta')), /^Clip de la comunidad · /);
  const ver = primero.getByRole('link', { name: 'Ver vídeo' });
  assert.equal(await ver.getAttribute('href'), '/int/clips/archivo/' + A);
  assert.equal(await ver.getAttribute('target'), '_blank');

  // El vídeo no carga (404): el reproductor lo dice y ofrece «Reintentar», como la referencia.
  await primero.getByText('No se pudo cargar el vídeo').waitFor();
  const antes = archivos.length;
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/int/clips/archivo/')),
    primero.getByRole('button', { name: 'Reintentar' }).click(),
  ]);
  await primero.getByText('No se pudo cargar el vídeo').waitFor();
  assert.ok(archivos.length > antes, 'Reintentar vuelve a pedir el vídeo');
  assert.ok(archivos.every((a) => a === '/int/clips/archivo/' + A), 'solo se pide el vídeo del highlight actual');

  // Compartir manda el enlace directo a ese highlight.
  await page.evaluate(() => {
    navigator.share = (d) => {
      window.compartido = d;
      return Promise.resolve();
    };
  });
  await primero.getByRole('button', { name: 'Compartir' }).click();
  const compartido = await page.evaluate(() => window.compartido);
  assert.equal(compartido.url, new URL(page.url()).origin + '/#cs2/clips?clip-' + A);
  assert.equal(compartido.title, '<b>Ace</b> en Mirage');

  // Las flechas cambian de highlight y el estado lo anuncia.
  const estado = vista.locator('.va-hl-estado');
  assert.equal(await texto(estado), 'Highlight 1 de 3 · <b>Ace</b> en Mirage de <i>Runa</i>');
  assert.match(await texto(vista.locator('.va-hl-ayuda')), /flechas arriba y abajo.*barra espaciadora.*con la M/);
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => document.querySelector('.va-hl-estado')?.textContent.startsWith('Highlight 2 de 3'));
  assert.equal(await items.nth(1).getAttribute('data-actual'), 'si');
  assert.equal(new URL(page.url()).hash, '#cs2/clips?clip-' + B, 'la dirección apunta al highlight actual');
  assert.equal(await items.nth(1).locator('video').getAttribute('poster'), null, 'sin portada si no la hay');
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => document.querySelector('.va-hl-estado')?.textContent.startsWith('Highlight 3 de 3'));
  await page.keyboard.press('ArrowDown'); // en el último no pasa nada
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => document.querySelector('.va-hl-estado')?.textContent.startsWith('Highlight 2 de 3'));
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => document.querySelector('.va-hl-estado')?.textContent.startsWith('Highlight 3 de 3'));

  // YouTube: portada y botón; el reproductor de YouTube solo se carga al pulsar.
  const yt = items.nth(2);
  assert.equal(await yt.locator('iframe').count(), 0, 'YouTube no se carga sin pulsar');
  assert.equal(await yt.locator('img.va-hl-portada').getAttribute('src'), 'https://i.ytimg.com/vi/D9e9QhXmWkg/hqdefault.jpg');
  assert.equal(await texto(yt.locator('h2')), 'El mejor centinela de Valorant');
  assert.equal(await texto(yt.locator('.va-hl-juego')), 'VALORANT');
  assert.match(await texto(yt.locator('.va-hl-meta')), /^YouTube de VANTS · /);
  const enlace = yt.getByRole('link', { name: 'Ver en YouTube' });
  assert.equal(await enlace.getAttribute('href'), 'https://www.youtube.com/watch?v=D9e9QhXmWkg');
  assert.equal(await enlace.getAttribute('rel'), 'noopener noreferrer');
  await yt.getByRole('button', { name: 'Reproducir vídeo' }).click();
  const marco = yt.locator('iframe');
  assert.match(await marco.getAttribute('src'), /^https:\/\/www\.youtube-nocookie\.com\/embed\/D9e9QhXmWkg\?/);
  assert.equal(await marco.getAttribute('title'), 'El mejor centinela de Valorant');
  // Al irse del vídeo se quita el reproductor de YouTube, para que deje de sonar.
  await page.locator('body').focus();
  await page.keyboard.press('ArrowUp');
  await page.waitForFunction(() => document.querySelector('.va-hl-estado')?.textContent.startsWith('Highlight 2 de 3'));
  assert.equal(await yt.locator('iframe').count(), 0);

  assert.equal(pedidas.length, 1);
  assert.deepEqual(errores, []);
});

test('un clip de Allstar se ve en su reproductor, que solo se carga al pulsar y se quita al pasar a otro', async (t) => {
  const deAllstar = [];
  const { page, vista, errores } = await preparar(t, {
    sesion: true,
    cambiar: (d) => (d.allstar = [{ url: ALLSTAR, titulo: '<b>Nuke</b> 3K', miniatura: 'https://media2.allstar.gg/a/thumbs/b_thumb.jpg', creado: '2026-12-22T23:20:01Z' }]),
    antes: (p) => p.route('https://allstar.gg/**', (r) => (deAllstar.push(r.request().url()), r.fulfill({ contentType: 'text/html', body: '<p>reproductor</p>' }))),
  });
  const li = vista.locator('.va-hl-lista > li').first();
  await li.waitFor();
  assert.equal(await texto(li.locator('h2')), '<b>Nuke</b> 3K');
  assert.equal(await texto(li.locator('.va-hl-juego')), 'CS2');
  assert.match(await texto(li.locator('.va-hl-meta')), /^Creado con Allstar · Publicado /);
  assert.match(await texto(vista.locator('.va-hl-estado')), /^Highlight 1 de 4 · <b>Nuke<\/b> 3K de VANTS$/);
  assert.equal(await li.locator('img.va-hl-portada').getAttribute('src'), 'https://media2.allstar.gg/a/thumbs/b_thumb.jpg');
  assert.equal(await li.getByRole('link', { name: 'Ver en Allstar' }).getAttribute('href'), ALLSTAR);
  assert.equal(new URL(page.url()).hash, '#cs2/clips?allstar-6b2b0343cbbdb485ae3f0dc5');
  assert.deepEqual(deAllstar, [], 'Allstar no se carga sin pulsar');

  await li.getByRole('button', { name: 'Reproducir vídeo' }).click();
  const marco = li.locator('iframe');
  await marco.waitFor();
  // Se sabe desde dónde se ve, pero no quién: el SteamID del jugador no se manda.
  assert.equal(await marco.getAttribute('src'), ALLSTAR + '&location=watchFeed');
  assert.equal(await marco.getAttribute('title'), '<b>Nuke</b> 3K');
  const [caja, video] = [await marco.boundingBox(), await li.locator('.va-hl-video').boundingBox()];
  assert.ok(Math.abs(caja.width - video.width) <= 2 && Math.abs(caja.height - video.height) <= 2, 'llena el hueco del vídeo');

  await page.locator('body').focus();
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => document.querySelector('.va-hl-estado')?.textContent.startsWith('Highlight 2 de 4'));
  assert.equal(await li.locator('iframe').count(), 0, 'deja de sonar al pasar a otro');
  assert.ok(await li.getByRole('button', { name: 'Reproducir vídeo' }).count());
  assert.deepEqual(errores, []);
});

const deJugador = (n, extra = {}) => ({
  url: ALLSTAR.replace('6b2b0343cbbdb485ae3f0dc5', 'clip' + n), titulo: 'Jugada ' + n, juego: 'cs2', creado: `2026-12-${String(23 - n).padStart(2, '0')}T10:00:00Z`,
  autor: '<i>Ana</i>', pid: 'a1'.repeat(8), avatar: 'https://img.test/ana.png', ...extra,
});

test('el clip de un jugador dice de quién es y lleva a su perfil', async (t) => {
  const { page, vista, errores } = await preparar(t, {
    cambiar: (d) => Object.assign(d, { allstar: [deJugador(1), deJugador(2, { avatar: null, pid: null })], clips: [], videos: [] }),
    antes: (p) => p.route('https://img.test/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' })),
  });
  const items = vista.locator('.va-hl-lista > li');
  await items.first().waitFor();
  const autor = items.nth(0).getByRole('link', { name: '<i>Ana</i>' });
  assert.equal(await autor.getAttribute('href'), '#u/' + 'a1'.repeat(8));
  assert.equal(await items.nth(0).locator('.va-hl-avatar img').getAttribute('src'), 'https://img.test/ana.png');
  assert.match(await texto(vista.locator('.va-hl-estado')), /Jugada 1 de <i>Ana<\/i>$/);
  // Sin perfil no hay enlace, y sin foto van sus iniciales.
  assert.equal(await items.nth(1).locator('.va-hl-autor a').count(), 0);
  assert.equal(await texto(items.nth(1).locator('.va-hl-avatar')), '<');
  assert.equal(await vista.getByRole('group', { name: 'Filtrar highlights' }).count(), 0, 'con un solo juego no hay nada que filtrar');
  await autor.click();
  await page.waitForFunction(() => location.hash.startsWith('#u/'));
  assert.deepEqual(errores, []);
});

test('se filtra por destacados y por juego', async (t) => {
  const { page, vista } = await preparar(t, { cambiar: (d) => Object.assign(d, { allstar: [deJugador(1), deJugador(2)], extra: { destacados: [deJugador(2)] } }) });
  const filtros = vista.getByRole('group', { name: 'Filtrar highlights' });
  await filtros.waitFor();
  assert.deepEqual(await filtros.getByRole('button').allTextContents(), ['Todos', 'Destacados', 'CS2', 'VALORANT']);
  const titulos = () => vista.locator('.va-hl-lista > li h2').allTextContents();
  assert.equal((await titulos()).length, 5);
  assert.equal(await texto(vista.locator('.va-hl-item', { hasText: 'Jugada 2' }).locator('.va-hl-destacado')), 'Destacado');
  await filtros.getByRole('button', { name: 'Destacados' }).click();
  assert.deepEqual(await titulos(), ['Jugada 2']);
  assert.equal(await filtros.getByRole('button', { name: 'Destacados' }).getAttribute('aria-pressed'), 'true');
  assert.match(await texto(vista.locator('.va-hl-estado')), /^Highlight 1 de 1/);
  await filtros.getByRole('button', { name: 'VALORANT' }).click();
  assert.deepEqual(await titulos(), ['Clutch 1v3', 'El mejor centinela de Valorant']);
  await filtros.getByRole('button', { name: 'Todos' }).click();
  assert.equal((await titulos()).length, 5);
  assert.equal(new URL(page.url()).hash, '#cs2/clips?allstar-clip1');
});

test('al final, «Cargar más» trae los anteriores sin repetir; si falla se puede volver a intentar', async (t) => {
  const { page, vista, datos, pedidas, errores } = await preparar(t, {
    cambiar: (d) => Object.assign(d, { clips: [], videos: [], allstar: [deJugador(1), deJugador(2)], extra: { siguiente: '2026-12-21T10:00:00Z_clip2' } }),
  });
  await vista.locator('.va-hl-item').first().waitFor();
  const mas = vista.getByRole('button', { name: 'Cargar más' });
  await page.locator('body').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown'); // detrás del último está el botón
  await page.waitForFunction(() => document.querySelector('.va-hl-mas')?.getBoundingClientRect().top < innerHeight / 2);
  await mas.click();
  await vista.getByText('No se pudieron cargar más').waitFor();
  datos.mas = { clips: [deJugador(2), deJugador(3)], siguiente: null };
  await mas.click();
  await page.waitForFunction(() => document.querySelector('.va-hl-estado')?.textContent.startsWith('Highlight 3 de 3 · Jugada 3'));
  assert.deepEqual(await vista.locator('.va-hl-item h2').allTextContents(), ['Jugada 1', 'Jugada 2', 'Jugada 3']);
  assert.equal(await mas.count(), 0, 'ya no hay más');
  assert.equal(new URL(pedidas.at(-1)).searchParams.get('antes'), '2026-12-21T10:00:00Z_clip2');
  assert.deepEqual(errores, []);
});

test('con sesión aparece «Tus clips»', async (t) => {
  const { vista } = await preparar(t, { sesion: true });
  await vista.locator('.va-hl-lista > li').first().waitFor();
  const nav = vista.getByRole('navigation', { name: 'Secciones de highlights' });
  assert.equal(await nav.locator('a[aria-current="page"]').getAttribute('href'), '#cs2/clips');
  assert.equal(await texto(nav.locator('a[href="#cs2/clips/manage"]')), 'Tus clips');
});

test('el enlace directo abre ese highlight', async (t) => {
  const { page, vista } = await preparar(t, { ruta: 'cs2/clips?yt-D9e9QhXmWkg' });
  await page.waitForFunction(() => document.querySelector('.va-hl-estado')?.textContent.startsWith('Highlight 3 de 3'));
  assert.equal(await vista.locator('.va-hl-lista > li').nth(2).getAttribute('data-actual'), 'si');
  assert.ok(await vista.locator('.va-hl-lista > li').nth(2).isVisible());
});

test('si la portada de YouTube no carga no se ve una imagen rota', async (t) => {
  const { page, vista } = await preparar(t, {
    ruta: 'cs2/clips?yt-D9e9QhXmWkg',
    antes: (p) => p.route('https://i.ytimg.com/**', (r) => r.abort()),
  });
  const portada = vista.locator('.va-hl-lista > li').nth(2).locator('img.va-hl-portada');
  await portada.waitFor({ state: 'attached' });
  await page.waitForFunction(() => document.querySelector('img.va-hl-portada')?.hidden === true);
  assert.ok(await vista.getByRole('button', { name: 'Reproducir vídeo' }).isVisible(), 'el botón sigue');
});

test('si falla la carga ofrece reintentar y sin highlights lo dice', async (t) => {
  const { page, vista, datos } = await preparar(t, { cambiar: (d) => (d.falla = true) });
  const aviso = vista.getByRole('alert');
  await aviso.waitFor();
  assert.match(await texto(aviso), /No se pudieron cargar los highlights/);
  datos.falla = false;
  datos.clips = [];
  datos.videos = [];
  await aviso.getByRole('button', { name: 'Reintentar' }).click();
  await vista.getByText('Todavía no hay highlights').waitFor();
  assert.equal(await vista.locator('.va-hl-lista').count(), 0);
  assert.equal(await page.title(), 'VANTS · Highlights');
});

test('en el móvil el vídeo ocupa el ancho y no hay desbordamiento', async (t) => {
  const { page, vista } = await preparar(t, { movil: true });
  const primero = vista.locator('.va-hl-lista > li').first();
  await primero.waitFor();
  const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(ancho <= 390, 'sin desbordamiento horizontal: ' + ancho);
  const lista = await vista.locator('.va-hl-lista').boundingBox();
  const reproductor = await primero.locator('.va-hl-video').boundingBox();
  assert.ok(Math.abs(reproductor.width - lista.width) <= 1, 'el vídeo ocupa el ancho de la lista');
  assert.ok(await primero.getByRole('button', { name: 'Compartir' }).isVisible());
  // Con los filtros, el highlight sigue cabiendo entero entre la cabecera y la barra de abajo.
  const filtros = await vista.getByRole('group', { name: 'Filtrar highlights' }).boundingBox();
  assert.ok(filtros.y + filtros.height <= lista.y + 1 && lista.y + lista.height <= 844 - 58);
});
