// Tu perfil dentro de Arena (#perfil): portada, pestañas de la cuenta y,
// en el Resumen, dos columnas de bloques. Lo que comparte con el que ven los demás está en tests/ficha-vista.test.mjs.
// - Columna principal: tus jugadas, tus logros más raros, tu sello (mapa, modo y día más jugados) y tu actividad de los
//   últimos 12 meses, todo de tu ficha (/api/arena/ficha).
// - Columna lateral: tu cuenta (lo comprobado, tu correo y tus conexiones), tus créditos VANTS (saldo, racha y últimos
//   movimientos de /api/arena/yo), tu rango, tus últimas partidas, tus equipos y tus amigos.
// El perfil sale al momento con lo que ya se sabe de ti (/api/arena/jugador/<dirección>) y se completa al llegar tu ficha.
// La antigua página suelta /perfil lleva aquí.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google', picture: 'https://pic.test/111.png' };
const NUEVO = { sub: 'vants|recien', name: 'Recién Llegado' };
const archivo = (letra) => 'https://int.vants.cc/clips/archivo/' + letra.repeat(32);
const haceDias = (n) => new Date(Date.now() - n * 86400000).toISOString();
const enlace = (p, name) => p.getByRole('link', { name, exact: true });

function datosIniciales() {
  return {
    conexiones: [
      { platform: 'steam', handle: 'JhoanSteam' },
      { platform: 'twitch', handle: 'JhoanTV' },
    ],
    // [modo, mapa, puntos míos, puntos del rival, fecha]: partidas de Jugar.
    partidas: [
      ['pareja', 'Mirage', 13, 7, haceDias(2)],
      ['pareja', 'Mirage', 4, 13, haceDias(5)],
      ['duelo', 'Nuke', 13, 11, haceDias(9)],
      ['pareja', 'Mirage', 13, 2, haceDias(40)],
      ['equipo', 'Inferno', 8, 13, haceDias(100)],
      // Más de un año: cuenta para el sello pero no para la actividad.
      ['pareja', 'Mirage', 13, 10, haceDias(500)],
    ],
    clips: [
      { id: 'c1', titulo: 'Ace en Mirage', juego: 'cs2', video: archivo('a'), creado: '2026-12-20T18:00:00Z' },
      { id: 'c2', titulo: '<i>Clutch</i>', juego: 'valorant', video: archivo('b'), creado: '2026-12-19T18:00:00Z' },
      { id: 'c3', titulo: 'Fuera', juego: 'cs2', video: 'javascript:alert(1)' },
    ],
    equipos: [{ slug: 'los-v', nombre: 'Los V', tag: 'LV', juego: 'cs2', rol: 'Capitán' }],
    fallan: new Set(),
  };
}

async function preparar(t, { sesion = JHOAN, movil = false, ruta = '/#perfil', datos = datosIniciales(), servicios = [] } = {}) {
  const int = crearIntFalso();
  int.fallan = new Set(servicios);
  const original = int.fetch;
  int.fetch = async (request) => {
    // Lo que vants-integraciones sabe de un jugador: de ahí salen sus equipos y sus clips.
    if (new URL(request.url).pathname.startsWith('/u/')) {
      return datos.fallan.has('perfil') ? new Response('caído', { status: 503 }) : Response.json({ ok: true, perfil: { nick: 'Jhoan', cuentas: [], equipos: datos.equipos ?? [], clips: datos.clips } });
    }
    return original(request);
  };
  const fn = async (request) => {
    const ruta = new URL(request.url).pathname;
    if (ruta === '/fn/linker/api/link/mine') {
      return datos.fallan.has('conexiones') ? new Response('caído', { status: 503 }) : Response.json({ ok: true, vinculos: datos.conexiones });
    }
    return new Response('desconocido', { status: 404 });
  };
  const e = await crearEntorno({ int, bindings: { VANTS_FN: fn } });
  t.after(() => e.dispose());
  if (datos.partidas.length) {
    // La primera visita crea la ficha y las tablas; después, sus partidas.
    const r = await fetch(e.url + '/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + int.crearSesion(sesion ?? JHOAN) } });
    const cabeceras = { authorization: 'Bearer ' + (await r.json()).access_token };
    await fetch(e.url + '/api/arena/ficha', { headers: cabeceras });
    for (const [i, [modo, mapa, a, b, fecha]] of datos.partidas.entries()) {
      await e.db.prepare("INSERT INTO arena_partidas (id, modo, region, mapa, estado, puntos_a, puntos_b, creada, terminada) VALUES (?1,?2,'latam-norte',?3,'terminada',?4,?5,?6,?6)").bind('p' + i, modo, mapa, a, b, fecha).run();
      await e.db.prepare("INSERT INTO arena_partida_jugadores (partida, sub, equipo, nick) VALUES (?1,?2,1,'Jhoan')").bind('p' + i, (sesion ?? JHOAN).sub).run();
    }
  }
  const { browser, page } = await abrir(e, '/', { cookie: sesion ? e.int.crearSesion(sesion) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  const pedidas = [];
  page.on('request', (r) => pedidas.push(new URL(r.url()).pathname));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  if (datos.fallan.has('ficha')) for (const de of ['ficha', 'jugador/**']) await page.route('**/api/arena/' + de, (r) => r.fulfill({ status: 502, body: '{}' }));
  if (ruta !== '/') await page.goto(baseNavegador(e) + ruta);
  await page.locator(`html[data-va-sesion="${sesion ? 'si' : 'no'}"]`).waitFor({ state: 'attached' });
  return { e, page, errores, pedidas };
}

async function verPerfil(page) {
  await page.locator('#va-page[data-route^="perfil"] .va-pf').waitFor();
  return page.locator('#va-page');
}
const bloque = (vista, nombre) => vista.locator(`.va-pf-bloque[data-bloque="${nombre}"]`);

test('Mi perfil dentro de Arena', async (t) => {
  await t.test('el menú abre el perfil: portada, pestañas y las dos columnas con tus datos', async (t) => {
    const { page, errores, pedidas } = await preparar(t, { ruta: '/' });
    await page.getByRole('button', { name: 'Jhoan', exact: true }).click();
    let menu = page.locator('dialog.drawer[open]');
    assert.equal(await enlace(menu, 'Perfil').getAttribute('href'), '#perfil');
    assert.equal(await menu.getByRole('link', { name: /Ver movimientos/ }).getAttribute('href'), '#perfil?movimientos');
    await enlace(menu, 'Perfil').click();
    const vista = await verPerfil(page);
    assert.equal(new URL(page.url()).pathname, '/');

    // Portada: foto, nombre como título de la página, su dirección y «Editar perfil» (lo demás, en tests/ficha-vista.test.mjs).
    const portada = vista.locator('.va-pf-portada');
    assert.equal(await portada.locator('h1').textContent(), 'Jhoan');
    assert.equal(await page.title(), 'VANTS · Jhoan');
    assert.equal(await portada.locator('.va-pf-foto img').getAttribute('src'), 'https://img.test/111-viva.png');
    assert.match(await portada.innerText(), /vants\.cc\/u\/jhoan[\s\S]*Miembro desde/i);
    assert.doesNotMatch(await portada.innerText(), /correo|créditos/i);
    assert.equal(await enlace(portada, 'Editar perfil').getAttribute('href'), '#configuracion');
    // Las pestañas, en su orden.
    assert.deepEqual(await vista.locator('nav a').allTextContents(), ['Resumen', 'Análisis', 'Historial', 'Highlights', 'Logros', 'Mis equipos']);
    assert.equal(await vista.locator('nav [aria-current="page"]').textContent(), 'Resumen');

    // Dos columnas, cada bloque con su título propio. El de Fortnite sale cuando llegan los datos del jugador.
    await bloque(vista, 'fortnite').waitFor();
    assert.deepEqual(await vista.locator('.va-pf-principal > .va-pf-bloque h2').allTextContents(), ['Highlights destacados', 'Logros', 'Tu sello', 'Actividad']);
    assert.deepEqual(await vista.locator('.va-pf-lateral > .va-pf-bloque h2').allTextContents(), ['Tu cuenta', 'Créditos VANTS', 'Rango', 'Fortnite', 'Últimas partidas', 'Equipos', 'Amigos']);

    // Highlights destacados: tus clips; solo se reproducen archivos de VANTS y el texto va escapado.
    const jugadas = bloque(vista, 'jugadas');
    await jugadas.locator('.va-fi-clips li').nth(1).waitFor();
    assert.equal(await jugadas.locator('.va-fi-clips li').count(), 2);
    assert.deepEqual(await jugadas.locator('video').evaluateAll((vs) => vs.map((v) => v.getAttribute('src'))), ['a', 'b'].map((c) => '/int/clips/archivo/' + c.repeat(32)));
    assert.deepEqual(await jugadas.locator('.va-fi-clips strong').allTextContents(), ['Ace en Mirage', '<i>Clutch</i>']);
    assert.equal(await enlace(jugadas, 'Ver todos los highlights').getAttribute('href'), '#perfil/highlights');

    // Tu sello: mapa, modo y día más jugados, con lo que ganas en cada uno.
    const sello = bloque(vista, 'sello');
    await sello.locator('.va-pf-sello li').nth(2).waitFor();
    const tarjetas = await sello.locator('.va-pf-sello li').allInnerTexts();
    assert.match(tarjetas[0], /75 %[\s\S]*Mapa[\s\S]*Mirage[\s\S]*4 partidas/i);
    assert.match(tarjetas[1], /75 %[\s\S]*Modo[\s\S]*Pareja[\s\S]*4 partidas/i);
    assert.match(tarjetas[2], /\d+ %[\s\S]*Día[\s\S]*(lunes|martes|miércoles|jueves|viernes|sábado|domingo)/i);

    // Actividad: las partidas de los últimos 12 meses, día a día.
    const anio = bloque(vista, 'actividad');
    await anio.getByText('5 partidas en los últimos 12 meses').waitFor();
    assert.equal(await anio.locator('.va-pf-dia').count(), 53 * 7);
    assert.equal(await anio.locator('.va-pf-dia:not([data-n="0"])').count(), 5);

    // Tu cuenta: lo que VANTS ha comprobado, tu correo (nunca la dirección) y tus conexiones.
    const cuenta = bloque(vista, 'cuenta');
    await cuenta.getByText('Steam y Twitch').waitFor();
    assert.match(await cuenta.innerText(), /Steam[\s\S]*Sin vincular[\s\S]*Días jugados[\s\S]*Correo[\s\S]*Sin confirmar[\s\S]*Conexiones[\s\S]*Steam y Twitch/i);

    // Créditos VANTS: saldo, racha, lo ganado y lo gastado, y los últimos movimientos.
    const creditos = bloque(vista, 'creditos');
    assert.match(await creditos.locator('.va-pf-emblema').innerText(), /980[\s\S]*créditos/i);
    assert.match(await creditos.locator('.va-pf-cifras').innerText(), /VANTS PC[\s\S]*Edición[\s\S]*Ganado[\s\S]*\+750[\s\S]*Gastado[\s\S]*0[\s\S]*Último[\s\S]*12 dic 2026/i);
    assert.equal(await enlace(creditos, 'Ganar créditos').getAttribute('href'), '#recompensas');
    assert.equal(await creditos.locator('.va-pf-movimientos li').count(), 4);
    await creditos.getByRole('button', { name: 'Ver más' }).click();
    assert.equal(await creditos.locator('.va-pf-movimientos li').count(), 10);
    assert.match(await creditos.locator('.va-pf-movimientos li').first().innerText(), /bono-12[\s\S]*12 dic 2026[\s\S]*\+120/);

    // Últimas partidas: las cinco últimas, de la más nueva a la más vieja.
    const partidas = bloque(vista, 'partidas');
    await partidas.locator('.va-fi-partidas li[data-resultado]').nth(4).waitFor();
    assert.equal(await partidas.locator('.va-fi-partidas li[data-resultado]').count(), 5);
    assert.match(await partidas.locator('.va-fi-partidas li[data-resultado]').first().innerText(), /Mirage[\s\S]*Pareja[\s\S]*anteayer[\s\S]*13 : 7/i);
    assert.match(await partidas.locator('.va-fi-partidas li[data-resultado]').last().innerText(), /Inferno[\s\S]*Escuadra[\s\S]*8 : 13/i);
    assert.equal(await enlace(partidas, 'Ver historial').getAttribute('href'), '#perfil/historial');

    // Equipos: tarjeta con juego y rol.
    const equipos = bloque(vista, 'equipos');
    assert.equal(await equipos.locator('.va-pf-equipos li').count(), 1);
    assert.match(await equipos.locator('.va-pf-equipos li').innerText(), /Los V[\s\S]*CS2[\s\S]*Capitán/);
    assert.equal(await enlace(equipos, 'Gestionar').getAttribute('href'), '#equipos?mios');

    // Nada que VANTS no tenga, ni insignias antiguas, ni texto sin escapar.
    assert.doesNotMatch(await vista.locator('.va-pf').innerText(), /insignia|comentario|CSRep|USDC|FEISS/i);
    assert.equal(await vista.locator('a[href^="javascript:"]').count(), 0);

    // «Ver movimientos» deja la lista de movimientos a la vista, con el foco.
    await page.evaluate(() => scrollTo(0, 0));
    await page.getByRole('button', { name: 'Jhoan', exact: true }).click();
    menu = page.locator('dialog.drawer[open]');
    await menu.getByRole('link', { name: /Ver movimientos/ }).click();
    await page.waitForFunction(() => document.activeElement?.id === 'va-pf-movimientos');
    await page.waitForFunction(() => {
      const r = document.querySelector('#va-pf-movimientos').getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight;
    }); // lo de encima puede llegar después: la lista se queda a la vista

    assert.ok(!pedidas.includes('/perfil'), 'no se sale a la página suelta');
    assert.deepEqual(errores, []);
  });

  await t.test('si los créditos o los equipos no responden, se dice en su bloque y el resto sigue', async (t) => {
    const datos = datosIniciales();
    datos.fallan.add('perfil');
    const { page, errores } = await preparar(t, { datos, servicios: ['/creditos'] });
    const vista = await verPerfil(page);
    assert.equal(await vista.locator('.va-pf-portada h1').textContent(), 'Jhoan');
    await bloque(vista, 'creditos').getByRole('alert').filter({ hasText: 'No se pudieron cargar tus créditos' }).waitFor();
    for (const nombre of ['equipos', 'jugadas']) await bloque(vista, nombre).getByText('No se ha podido leer ahora mismo').waitFor();
    assert.doesNotMatch(await vista.locator('.va-pf').innerText(), /Aún no estás en ningún equipo|Todavía no tienes clips|Sin vincular/, 'no se da por vacío lo que no se sabe');
    assert.doesNotMatch(await bloque(vista, 'creditos').locator('.va-pf-emblema').innerText(), /\d/, 'nunca un saldo inventado');
    assert.equal(await vista.locator('.va-pf-bienvenida').count(), 0, 'no es un jugador nuevo');
    assert.equal(await bloque(vista, 'partidas').locator('.va-fi-partidas li[data-resultado]').count(), 5);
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
    const datos = { conexiones: [], partidas: [], clips: [], fallan: new Set() };
    const { page, errores } = await preparar(t, { sesion: NUEVO, datos });
    const vista = await verPerfil(page);
    assert.equal(await vista.locator('.va-pf-portada h1').textContent(), 'Recién Llegado');
    assert.match(await vista.locator('.va-pf-bienvenida').innerText(), /Te damos la bienvenida[\s\S]*Recién Llegado/);
    assert.match(await bloque(vista, 'creditos').locator('.va-pf-emblema').innerText(), /^0\s+créditos$/i);
    assert.equal(await vista.locator('.va-pf-movimientos li').count(), 0);
    assert.match(await bloque(vista, 'creditos').innerText(), /Todavía no hay movimientos/);
    await bloque(vista, 'equipos').getByText(/Aún no estás en ningún equipo/).waitFor();
    assert.equal(await enlace(bloque(vista, 'equipos'), 'Crear o unirme a un equipo').getAttribute('href'), '#equipos?mios');
    await bloque(vista, 'jugadas').getByText('Todavía no tienes clips.').waitFor();
    assert.equal(await enlace(bloque(vista, 'jugadas'), 'Ver highlights').getAttribute('href'), '#cs2/clips');
    await bloque(vista, 'rango').getByText('Vincula FACEIT y aquí saldrá tu nivel.').waitFor();
    await bloque(vista, 'sello').getByText(/^Vincula FACEIT para descubrir tu sello/).waitFor();
    assert.equal(await enlace(bloque(vista, 'sello'), 'Vincular FACEIT').getAttribute('href'), '#configuracion/conexiones?faceit');
    await bloque(vista, 'actividad').getByText('0 partidas en los últimos 12 meses').waitFor();
    await bloque(vista, 'partidas').getByText('Vincula FACEIT y tus partidas de CS2 saldrán aquí.').waitFor();
    await bloque(vista, 'cuenta').getByText('Ninguna todavía').waitFor();
    assert.deepEqual(errores, []);
  });

  await t.test('si una sección no carga, lo dice en su bloque y el resto se ve', async (t) => {
    const datos = datosIniciales();
    datos.fallan.add('ficha');
    const { page, errores } = await preparar(t, { datos });
    const vista = await verPerfil(page);
    for (const nombre of ['jugadas', 'logros', 'sello', 'actividad', 'cuenta', 'rango', 'partidas', 'equipos']) {
      await bloque(vista, nombre).getByRole('alert').filter({ hasText: 'No se pudo cargar' }).waitFor();
    }
    await bloque(vista, 'cuenta').getByText('Steam y Twitch').waitFor();
    assert.equal(await vista.locator('.va-pf-movimientos li').count(), 4);
    assert.deepEqual(errores, []);
  });

  await t.test('sale al momento con lo que ya se sabe y se completa al llegar tu ficha', async (t) => {
    const { page, errores } = await preparar(t, { ruta: '/' });
    let seguir;
    const parada = new Promise((r) => (seguir = r));
    await page.route('**/api/arena/ficha', async (r) => (await parada, r.continue()));
    await page.evaluate(() => { location.hash = '#perfil'; });
    const vista = await verPerfil(page);
    // Tu ficha aún no ha contestado: se ve lo que ven los demás.
    await bloque(vista, 'partidas').locator('.va-fi-partidas li[data-resultado]').nth(4).waitFor();
    await bloque(vista, 'partidas').evaluate((el) => (el.dataset.misma = 'si'));
    const lista = page.waitForResponse((r) => r.url().endsWith('/api/arena/ficha'));
    seguir();
    await (await lista).finished();
    await page.waitForTimeout(150);
    assert.equal(await bloque(vista, 'partidas').getAttribute('data-misma'), 'si', 'lo que no cambia no se vuelve a pintar');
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
    await page.locator('#va-page .va-pf-movimientos li').nth(3).waitFor();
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
    for (const c of 'cdef') datos.clips.push({ id: c, titulo: 'Jugada ' + c, juego: 'cs2', video: archivo(c), creado: '2026-12-01T00:00:00Z' });
    const { page, errores } = await preparar(t, { movil: true, datos });
    const vista = await verPerfil(page);
    await bloque(vista, 'jugadas').locator('.va-fi-clips li').first().waitFor();
    const orden = ['cuenta', 'creditos', 'rango', 'jugadas', 'logros', 'actividad', 'sello', 'partidas', 'equipos', 'amigos'];
    // La ficha se repinta cuando llegan las conexiones. Medimos los bloques visibles en el mismo fotograma.
    await page.waitForFunction(nombres => nombres.every(nombre =>
      document.querySelector(`#va-page .va-pf-bloque[data-bloque="${nombre}"]`)?.getClientRects().length
    ), orden);
    const alturas = await vista.evaluate((el, nombres) => nombres.map(nombre =>
      el.querySelector(`.va-pf-bloque[data-bloque="${nombre}"]`).getClientRects()[0].y
    ), orden);
    assert.deepEqual([...alturas].sort((a, b) => a - b), alturas, orden.join(' → '));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin desbordar en horizontal');
    // Ningún bloque se sale de la pantalla (aunque la página oculte lo que sobra).
    await bloque(vista, 'actividad').locator('.va-pf-dia').first().waitFor();
    const salidos = await vista.locator('.va-pf-portada, .va-pf-bloque').evaluateAll((els) =>
      els.filter((el) => el.getBoundingClientRect().right > innerWidth + 1).map((el) => el.dataset.bloque || el.className));
    assert.deepEqual(salidos, []);
    assert.deepEqual(errores, []);
  });
});
