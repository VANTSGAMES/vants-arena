// Tu perfil dentro de Arena (#perfil) con la forma del perfil de la web de referencia: portada con tu foto,
// tu nombre y tus conexiones; pestañas de la cuenta; y dos columnas de bloques.
// - Columna principal: tus jugadas (/api/arena/cuenta/clips), tu sello (juego, modo y día más jugados)
//   y tu año en VANTS (actividad de los últimos 12 meses), estos dos del historial (/api/arena/cuenta/historial).
// - Columna lateral: tu cuenta (correo, conexiones, equipos), créditos VANTS (saldo, racha y últimos
//   movimientos de /api/arena/yo), partidas recientes y tus equipos.
// Los logros van en su pestaña (tests/logros-vista.test.mjs). Nada de amigos ni comentarios, y nada del texto de la referencia.
// La antigua página suelta /perfil lleva aquí.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google', picture: 'https://pic.test/111.png' };
const NUEVO = { sub: 'vants|recien', name: 'Recién Llegado' };
const ARCHIVO = 'https://vants.cc/int/clips/archivo/' + 'a'.repeat(32);
const haceDias = (n) => new Date(Date.now() - n * 86400000).toISOString();
const enlace = (p, name) => p.getByRole('link', { name, exact: true });

function datosIniciales() {
  return {
    conexiones: [
      { platform: 'steam', handle: 'JhoanSteam' },
      { platform: 'twitch', handle: 'JhoanTV' },
    ],
    historial: [
      { game: 'CS2', mode: 'duo', played_at: haceDias(2) },
      { game: 'CS2', mode: 'duo', played_at: haceDias(5) },
      { game: 'CS2', mode: 'solo', played_at: haceDias(9) },
      { game: 'CS2', mode: 'duo', played_at: haceDias(40) },
      { game: 'VALORANT', mode: '5v5', played_at: haceDias(100) },
      // Más de un año: cuenta para el sello pero no para la actividad.
      { game: 'CS2', mode: '<b>raro</b>', played_at: haceDias(500) },
    ],
    clips: [
      { titulo: 'Ace en Mirage', juego: 'CS2', origen: 'subido', url: ARCHIVO, creado: '2026-12-20 18:00:00' },
      { titulo: '<i>Clutch</i>', juego: 'VALORANT', origen: 'clipper', url: 'javascript:alert(1)' },
    ],
    fallan: new Set(),
  };
}

async function preparar(t, { sesion = JHOAN, movil = false, ruta = '/#perfil', datos = datosIniciales(), servicios = [] } = {}) {
  const int = crearIntFalso();
  int.fallan = new Set(servicios);
  const original = int.fetch;
  int.fetch = async (request) => {
    if (new URL(request.url).pathname === '/clips/mios') {
      return datos.fallan.has('clips') ? new Response('caído', { status: 503 }) : Response.json({ ok: true, subidos: datos.clips });
    }
    return original(request);
  };
  const fn = async (request) => {
    const ruta = new URL(request.url).pathname;
    if (ruta === '/fn/linker/api/link/mine') {
      return datos.fallan.has('conexiones') ? new Response('caído', { status: 503 }) : Response.json({ ok: true, vinculos: datos.conexiones });
    }
    if (ruta === '/fn/mm/historial') {
      return datos.fallan.has('historial') ? new Response('caído', { status: 503 }) : Response.json({ ok: true, data: datos.historial });
    }
    return new Response('desconocido', { status: 404 });
  };
  const e = await crearEntorno({ int, bindings: { VANTS_FN: fn } });
  t.after(() => e.dispose());
  const { browser, page } = await abrir(e, '/', { cookie: sesion ? e.int.crearSesion(sesion) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  const pedidas = [];
  page.on('request', (r) => pedidas.push(new URL(r.url()).pathname));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  if (ruta !== '/') await page.goto(baseNavegador(e) + ruta);
  await page.locator(`html[data-va-sesion="${sesion ? 'si' : 'no'}"]`).waitFor({ state: 'attached' });
  return { e, page, errores, pedidas };
}

async function verPerfil(page) {
  await page.locator('#va-page[data-route^="perfil"] .va-pf').waitFor();
  return page.locator('#va-page');
}
const bloque = (vista, nombre) => vista.locator(`.va-pf-bloque[data-bloque="${nombre}"]`);

test('Mi perfil dentro de Arena, con la forma del perfil de la referencia', async (t) => {
  await t.test('el menú abre el perfil: portada, pestañas y las dos columnas con tus datos', async (t) => {
    const { page, errores, pedidas } = await preparar(t, { ruta: '/' });
    await page.getByRole('button', { name: 'Jhoan', exact: true }).click();
    let menu = page.locator('dialog.drawer[open]');
    assert.equal(await enlace(menu, 'Perfil').getAttribute('href'), '#perfil');
    assert.equal(await menu.getByRole('link', { name: /Ver movimientos/ }).getAttribute('href'), '#perfil?movimientos');
    await enlace(menu, 'Perfil').click();
    const vista = await verPerfil(page);
    assert.equal(new URL(page.url()).pathname, '/');

    // Portada: foto, nombre como título de la página, cuenta, conexiones y «Editar perfil».
    const portada = vista.locator('.va-pf-portada');
    assert.equal(await portada.locator('h1').textContent(), 'Jhoan');
    assert.equal(await page.title(), 'VANTS · Jhoan');
    assert.equal(await portada.locator('.va-pf-foto img').getAttribute('src'), 'https://img.test/111-viva.png');
    assert.match(await portada.innerText(), /Cuenta VANTS[\s\S]*Correo sin confirmar/i);
    assert.match(await portada.innerText(), /Racha de 3 días[\s\S]*1 equipo/i);
    assert.equal(await enlace(portada, 'Editar perfil').getAttribute('href'), '#configuracion');
    await portada.locator('.va-pf-redes a').nth(1).waitFor();
    assert.deepEqual(
      await portada.locator('.va-pf-redes a').evaluateAll((as) => as.map((a) => [a.getAttribute('aria-label'), a.getAttribute('href')])),
      [['Steam: JhoanSteam', '#configuracion/conexiones'], ['Twitch: JhoanTV', '#configuracion/conexiones']],
    );

    // Pestañas en el orden de la referencia.
    assert.deepEqual(await vista.locator('nav a').allTextContents(), ['Resumen', 'Análisis', 'Historial', 'Highlights', 'Logros', 'Mis equipos']);
    assert.equal(await vista.locator('nav [aria-current="page"]').textContent(), 'Resumen');

    // Dos columnas, cada bloque con su título propio.
    assert.deepEqual(await vista.locator('.va-pf-principal > .va-pf-bloque h2').allTextContents(), ['Tus mejores jugadas', 'Tu sello', 'Tu año en VANTS']);
    assert.deepEqual(await vista.locator('.va-pf-lateral > .va-pf-bloque h2').allTextContents(), ['Tu cuenta', 'Créditos VANTS', 'Partidas recientes', 'Tus equipos']);

    // Tus mejores jugadas: tus clips; solo se reproducen archivos de VANTS y el texto va escapado.
    const jugadas = bloque(vista, 'jugadas');
    await jugadas.locator('.va-pf-clips li').nth(1).waitFor();
    assert.equal(await jugadas.locator('.va-pf-clips li').count(), 2);
    assert.equal(await jugadas.locator('video').count(), 1);
    assert.equal(await jugadas.locator('video').getAttribute('src'), ARCHIVO);
    assert.match(await jugadas.locator('.va-pf-clips li').first().innerText(), /CS2[\s\S]*Ace en Mirage/i);
    assert.match(await jugadas.locator('.va-pf-clips li').nth(1).innerText(), /<i>Clutch<\/i>/i);
    assert.equal(await enlace(jugadas, 'Ver todos').getAttribute('href'), '#cs2/clips/manage');

    // Tu sello: juego, modo y día más jugados, con su porcentaje.
    const sello = bloque(vista, 'sello');
    await sello.locator('.va-pf-sello li').nth(2).waitFor();
    const tarjetas = await sello.locator('.va-pf-sello li').allInnerTexts();
    assert.match(tarjetas[0], /83 %[\s\S]*Juego[\s\S]*CS2[\s\S]*5 partidas/i);
    assert.match(tarjetas[1], /50 %[\s\S]*Modo[\s\S]*duo[\s\S]*3 partidas/i);
    assert.match(tarjetas[2], /\d+ %[\s\S]*Día[\s\S]*(lunes|martes|miércoles|jueves|viernes|sábado|domingo)/i);

    // Tu año en VANTS: las partidas de los últimos 12 meses, día a día.
    const anio = bloque(vista, 'actividad');
    await anio.getByText('5 partidas en los últimos 12 meses').waitFor();
    assert.equal(await anio.locator('.va-pf-dia').count(), 53 * 7);
    assert.equal(await anio.locator('.va-pf-dia:not([data-n="0"])').count(), 5);

    // Tu cuenta: correo, conexiones y equipos (nunca la dirección de correo).
    const cuenta = bloque(vista, 'cuenta');
    await cuenta.getByText('Steam y Twitch').waitFor();
    assert.match(await cuenta.innerText(), /Correo[\s\S]*Sin confirmar[\s\S]*Conexiones[\s\S]*Steam y Twitch[\s\S]*Equipos[\s\S]*1/i);

    // Créditos VANTS: saldo, racha, lo ganado y lo gastado, y los últimos movimientos.
    const creditos = bloque(vista, 'creditos');
    assert.match(await creditos.locator('.va-pf-emblema').innerText(), /980[\s\S]*créditos/i);
    assert.match(await creditos.locator('.va-pf-cifras').innerText(), /Racha[\s\S]*3 días[\s\S]*Ganado[\s\S]*\+750[\s\S]*Gastado[\s\S]*0[\s\S]*Último[\s\S]*12 dic 2026/i);
    assert.equal(await enlace(creditos, 'Ganar créditos').getAttribute('href'), '#recompensas');
    assert.equal(await creditos.locator('.va-pf-movimientos li').count(), 10);
    assert.match(await creditos.locator('.va-pf-movimientos li').first().innerText(), /bono-12[\s\S]*12 dic 2026[\s\S]*\+120/);

    // Partidas recientes: las cinco últimas, de la más nueva a la más vieja.
    const partidas = bloque(vista, 'partidas');
    await partidas.locator('.va-pf-partidas li').nth(4).waitFor();
    assert.equal(await partidas.locator('.va-pf-partidas li').count(), 5);
    assert.match(await partidas.locator('.va-pf-partidas li').first().innerText(), /CS2[\s\S]*duo/i);
    assert.match(await partidas.locator('.va-pf-partidas li').last().innerText(), /VALORANT[\s\S]*5v5/i);
    assert.equal(await enlace(partidas, 'Ver historial').getAttribute('href'), '#perfil/historial');

    // Tus equipos: tarjeta con juego y rol.
    const equipos = bloque(vista, 'equipos');
    assert.equal(await equipos.locator('.va-pf-equipos li').count(), 1);
    assert.match(await equipos.locator('.va-pf-equipos li').innerText(), /Los V[\s\S]*CS2[\s\S]*Capitán/);
    assert.equal(await enlace(equipos, 'Gestionar').getAttribute('href'), '#equipos?mios');

    // Nada de la referencia que VANTS no tiene, ni insignias antiguas, ni texto sin escapar.
    assert.doesNotMatch(await vista.locator('.va-pf').innerText(), /logro|insignia|amigos|comentario|FEISS/i);
    assert.equal(await vista.locator('a[href^="javascript:"]').count(), 0);
    assert.equal(await vista.locator('b').filter({ hasText: /^raro$/ }).count(), 0);

    // «Ver movimientos» deja la lista de movimientos a la vista, con el foco.
    await page.evaluate(() => scrollTo(0, 0));
    await page.getByRole('button', { name: 'Jhoan', exact: true }).click();
    menu = page.locator('dialog.drawer[open]');
    await menu.getByRole('link', { name: /Ver movimientos/ }).click();
    await page.waitForFunction(() => document.activeElement?.id === 'va-pf-movimientos');
    assert.ok(await page.locator('#va-pf-movimientos').evaluate((h) => {
      const r = h.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight;
    }));

    assert.ok(!pedidas.includes('/perfil'), 'no se sale a la página suelta');
    assert.deepEqual(errores, []);
  });

  await t.test('si los créditos o los equipos no responden, se dice en su bloque y el resto sigue', async (t) => {
    const datos = datosIniciales();
    const { page, errores } = await preparar(t, { datos, servicios: ['/creditos', '/mis-equipos'] });
    const vista = await verPerfil(page);
    assert.equal(await vista.locator('.va-pf-portada h1').textContent(), 'Jhoan');
    await bloque(vista, 'creditos').getByRole('alert').filter({ hasText: 'No se pudieron cargar tus créditos' }).waitFor();
    await bloque(vista, 'equipos').getByRole('alert').filter({ hasText: 'No se pudieron cargar tus equipos' }).waitFor();
    assert.doesNotMatch(await bloque(vista, 'creditos').locator('.va-pf-emblema').innerText(), /\d/, 'nunca un saldo inventado');
    assert.equal(await vista.locator('.va-pf-bienvenida').count(), 0, 'no es un jugador nuevo');
    await bloque(vista, 'jugadas').locator('.va-pf-clips li').first().waitFor();
    assert.deepEqual(errores, []);
  });

  await t.test('la antigua dirección /perfil lleva al perfil de Arena', async (t) => {
    const { page } = await preparar(t, { ruta: '/perfil' });
    const vista = await verPerfil(page);
    await vista.locator('.va-pf-portada h1').waitFor();
    const url = new URL(page.url());
    assert.equal(url.pathname + url.hash, '/#perfil');
  });

  await t.test('jugador nuevo: bienvenida y cada bloque dice qué hacer para llenarlo', async (t) => {
    const datos = { conexiones: [], historial: [], clips: [], fallan: new Set() };
    const { page, errores } = await preparar(t, { sesion: NUEVO, datos });
    const vista = await verPerfil(page);
    assert.equal(await vista.locator('.va-pf-portada h1').textContent(), 'Recién Llegado');
    assert.match(await vista.locator('.va-pf-bienvenida').innerText(), /Bienvenid[\s\S]*Recién Llegado/);
    assert.match(await bloque(vista, 'creditos').locator('.va-pf-emblema').innerText(), /^0\s+créditos$/i);
    assert.equal(await vista.locator('.va-pf-movimientos li').count(), 0);
    assert.match(await bloque(vista, 'creditos').innerText(), /Todavía no hay movimientos/);
    assert.match(await bloque(vista, 'equipos').innerText(), /Aún no estás en ningún equipo/);
    assert.equal(await enlace(bloque(vista, 'equipos'), 'Crear o unirme a un equipo').getAttribute('href'), '#equipos?mios');
    await bloque(vista, 'jugadas').getByText('Todavía no has subido jugadas.').waitFor();
    assert.equal(await enlace(bloque(vista, 'jugadas'), 'Subir una jugada').getAttribute('href'), '#cs2/clips/manage');
    await bloque(vista, 'sello').getByText('Juega en el buscador de VANTS para descubrir tu sello.').waitFor();
    assert.equal(await enlace(bloque(vista, 'sello'), 'Jugar').getAttribute('href'), '#cs2/play');
    await bloque(vista, 'actividad').getByText('0 partidas en los últimos 12 meses').waitFor();
    await bloque(vista, 'partidas').getByText('Aún no has jugado partidas en VANTS.').waitFor();
    await bloque(vista, 'cuenta').getByText('Ninguna todavía').waitFor();
    assert.equal(await vista.locator('.va-pf-redes a').count(), 0);
    assert.deepEqual(errores, []);
  });

  await t.test('si una sección no carga, lo dice en su bloque y el resto se ve', async (t) => {
    const datos = datosIniciales();
    datos.fallan.add('historial');
    const { page, errores } = await preparar(t, { datos });
    const vista = await verPerfil(page);
    for (const nombre of ['sello', 'actividad', 'partidas']) {
      await bloque(vista, nombre).getByRole('alert').filter({ hasText: /No se pudo cargar/ }).waitFor();
    }
    await bloque(vista, 'jugadas').locator('.va-pf-clips li').nth(1).waitFor();
    assert.equal(await vista.locator('.va-pf-movimientos li').count(), 10);
    assert.deepEqual(errores, []);
  });

  await t.test('si los datos de la cuenta no llegan, avisa y deja reintentar', async (t) => {
    const { page } = await preparar(t, { ruta: '/' });
    await page.route('**/api/arena/yo', (r) => r.fulfill({ status: 500, body: '{}' }));
    await page.evaluate(() => { location.hash = '#perfil'; });
    await page.reload();
    const vista = await verPerfil(page);
    await vista.getByRole('alert').filter({ hasText: /No se pudieron cargar los datos de tu cuenta/i }).waitFor();
    await page.unroute('**/api/arena/yo');
    await vista.getByRole('button', { name: 'Reintentar' }).click();
    await page.locator('#va-page .va-pf-movimientos li').nth(9).waitFor();
  });

  await t.test('sin sesión invita a entrar', async (t) => {
    const { page } = await preparar(t, { sesion: null });
    const vista = await verPerfil(page);
    assert.match(await vista.innerText(), /Entra para ver tu perfil/);
    assert.equal(await enlace(vista, 'Entrar').getAttribute('href'), '/entrar');
    assert.equal(await vista.locator('.va-pf-portada').count(), 0);
  });

  await t.test('en el móvil va en una columna, con tu cuenta y tus créditos antes que tus jugadas', async (t) => {
    const datos = datosIniciales();
    for (let i = 0; i < 4; i++) datos.clips.push({ titulo: 'Jugada ' + i, juego: 'CS2', origen: 'subido' });
    const { page, errores } = await preparar(t, { movil: true, datos });
    const vista = await verPerfil(page);
    await bloque(vista, 'jugadas').locator('.va-pf-clips li').first().waitFor();
    const y = async (nombre) => (await bloque(vista, nombre).boundingBox()).y;
    assert.ok((await y('cuenta')) < (await y('creditos')));
    assert.ok((await y('creditos')) < (await y('jugadas')));
    assert.ok((await y('jugadas')) < (await y('partidas')));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin desbordar en horizontal');
    // Ningún bloque se sale de la pantalla (aunque la página oculte lo que sobra).
    await bloque(vista, 'actividad').locator('.va-pf-dia').first().waitFor();
    const salidos = await vista.locator('.va-pf-portada, .va-pf-bloque').evaluateAll((els) =>
      els.filter((el) => el.getBoundingClientRect().right > innerWidth + 1).map((el) => el.dataset.bloque || el.className));
    assert.deepEqual(salidos, []);
    assert.deepEqual(errores, []);
  });
});
