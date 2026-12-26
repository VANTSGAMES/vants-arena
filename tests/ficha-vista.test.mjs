// El perfil de un jugador con la forma del de la referencia: el que ve cualquiera en #u/<dirección> (public/arena/jugador.js)
// y el tuyo (#perfil), los dos con la misma cabecera y las mismas pestañas (public/arena/ficha.js); y tu ficha en Configuración.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { DE_ALLSTAR, FORTNITE, montarFichas, PERFIL } from './helpers/fichas-falso.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { PID } from './helpers/logros-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google', email_verified: true };
const haceHoras = (n) => new Date(Date.now() - n * 3600000).toISOString();
const enlace = (p, name) => p.getByRole('link', { name, exact: true });

async function preparar(t, { sesion = null, ruta, movil = false, antes, dueno = false, ...opciones } = {}) {
  const int = crearIntFalso();
  const estado = montarFichas(int, opciones);
  const e = await crearEntorno({ int, plataforma: { fetch: estado.vants }, bindings: { VANTS_FN: estado.fn }, dueno: dueno ? PID : '' });
  t.after(() => e.dispose());
  // El jugador ya ha entrado alguna vez: tiene ficha y sus logros están contados.
  const r = await fetch(e.url + '/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + int.crearSesion(JHOAN) } });
  const cabeceras = { authorization: 'Bearer ' + (await r.json()).access_token, 'content-type': 'application/json' };
  const pedir = async (camino, cuerpo) => (await fetch(e.url + '/api/arena/' + camino, { method: cuerpo ? 'POST' : 'GET', headers: cabeceras, body: cuerpo && JSON.stringify(cuerpo) })).json();
  await pedir('logros');
  await pedir('ficha');
  await e.db.prepare("INSERT INTO arena_partidas (id, modo, region, mapa, estado, puntos_a, puntos_b, creada, terminada) VALUES ('p1','duelo','latam-norte','Mirage','terminada',13,9,?1,?1)").bind(haceHoras(3)).run();
  await e.db.prepare("INSERT INTO arena_partida_jugadores (partida, sub, equipo, nick) VALUES ('p1','google-oauth2|111',2,'Jhoan'), ('p1','google-oauth2|7',1,'Rival')").run();
  await antes?.(pedir, e);
  const { browser, page } = await abrir(e, '/', { cookie: sesion ? int.crearSesion(sesion) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(8000);
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.route('https://allstar.gg/**', (r) => r.fulfill({ contentType: 'text/html', body: '<p>reproductor</p>' }));
  await page.goto(baseNavegador(e) + ruta);
  const vista = page.locator('#va-page');
  return { e, estado, page, vista, errores, pedir };
}
const pestana = (vista, nombre) => vista.locator('nav').getByRole('link', { name: nombre, exact: true });

test('cualquiera ve el perfil de un jugador: cabecera, pestañas y su canal', async (t) => {
  const { page, vista, errores } = await preparar(t, { ruta: '/#u/jhoan' });
  const cabeza = vista.locator('.va-pf-portada');
  await cabeza.getByRole('heading', { level: 1, name: 'Jhoan' }).waitFor();
  assert.equal(await page.title(), 'VANTS · Jhoan');
  assert.match(await cabeza.innerText(), /Creador verificado[\s\S]*vants\.cc\/u\/jhoan[\s\S]*Venezuela[\s\S]*Miembro desde junio de 2024/);
  assert.equal(await cabeza.locator('.va-bandera').getAttribute('src'), '/ui/banderas/ve.svg');
  assert.deepEqual(await cabeza.locator('.va-pf-redes a').evaluateAll((as) => as.map((a) => [a.getAttribute('aria-label'), a.href, a.rel])), [
    ['Steam: feis', 'https://steamcommunity.com/profiles/76561190000000000', 'noopener noreferrer'],
    ['FACEIT: feis', 'https://www.faceit.com/es/players/feis', 'noopener noreferrer'],
    ['Twitch: feistv', 'https://www.twitch.tv/feistv', 'noopener noreferrer'],
    ['YouTube: @feis', 'https://www.youtube.com/@feis', 'noopener noreferrer'],
    ['X: @feis', 'https://x.com/feis', 'noopener noreferrer'],
  ]);
  assert.equal(await vista.getByRole('link', { name: 'Editar perfil' }).count(), 0);
  assert.deepEqual(await vista.locator('nav a').allTextContents(), ['Canal', 'Resumen', 'Análisis', 'Historial', 'Highlights', 'Logros']);
  assert.equal(await vista.locator('nav [aria-current="page"]').textContent(), 'Canal');

  // Canal: sus clips y, a la derecha, dónde emite y cómo juega. Los torneos los publica VANTS: nadie tiene copas propias.
  const canal = vista.locator('.va-fi-canal');
  assert.doesNotMatch(await canal.innerText(), /copas|organiza|prop[oó]n/i);
  const clips = canal.locator('.va-fi-clips li');
  assert.deepEqual(await clips.locator('strong').allTextContents(), ['Nuke 3K', 'Ace en Nuke']);
  // El de Allstar se ve en su reproductor, que no se carga hasta que se pulsa y se quita al ver otro.
  assert.equal(await clips.first().locator('iframe').count(), 0);
  assert.match(await clips.first().innerText(), /CS2 · Allstar/i);
  await clips.first().getByRole('button', { name: 'Ver Nuke 3K' }).click();
  assert.equal(await clips.first().locator('iframe').getAttribute('src'), DE_ALLSTAR.url + '&location=userProfile');
  await clips.nth(1).getByRole('button', { name: 'Ver Ace en Nuke' }).click();
  assert.equal(await clips.first().locator('iframe').count(), 0);
  await clips.first().getByRole('button', { name: 'Ver Nuke 3K' }).waitFor();
  assert.equal(await canal.getByRole('link', { name: /Transmite en Twitch/ }).getAttribute('href'), 'https://www.twitch.tv/feistv');
  const juego = canal.locator('.va-fi-juego');
  assert.match(await juego.innerText(), /Nivel 8[\s\S]*1\.690 ELO[\s\S]*52 % de victorias/);
  const filas = juego.locator('.va-fi-partidas li');
  assert.equal(await filas.count(), 3);
  assert.match(await filas.first().innerText(), /Mirage[\s\S]*Duelo[\s\S]*hace 3 h[\s\S]*9 : 13/);
  assert.equal(await filas.first().getAttribute('data-resultado'), 'pierde');
  assert.equal(await filas.nth(1).getAttribute('data-resultado'), 'gana');
  assert.deepEqual(errores, []);
});

test('cada pestaña del perfil público enseña lo suyo y tiene su dirección', async (t) => {
  const { page, vista, errores } = await preparar(t, { ruta: '/#u/jhoan' });
  await vista.locator('.va-fi-canal').waitFor();
  await pestana(vista, 'Resumen').click();
  await vista.locator('[data-bloque="sello"]').waitFor();
  assert.equal(new URL(page.url()).hash, '#u/jhoan/resumen');
  assert.deepEqual(await vista.locator('.va-pf-bloque h2').allTextContents(), ['Highlights destacados', 'Logros', 'Su sello', 'Actividad', 'Su cuenta', 'Rango', 'Últimas partidas', 'Equipos', 'Amigos']);
  assert.match(await vista.locator('[data-bloque="actividad"]').innerText(), /3 partidas en los últimos 12 meses/);
  assert.match(await vista.locator('[data-bloque="equipos"]').innerText(), /Los V[\s\S]*Capitán/);
  assert.doesNotMatch(await vista.innerText(), /créditos|correo|Editar/i);

  await pestana(vista, 'Análisis').click();
  await vista.locator('.va-fi-analisis').waitFor();
  assert.match(await vista.locator('.va-fi-analisis').innerText(), /Perfil de combate[\s\S]*K\/D[\s\S]*1,12[\s\S]*Forma reciente[\s\S]*Mapas jugados[\s\S]*Mirage[\s\S]*53 %[\s\S]*150 partidas[\s\S]*Por formato/i);

  await pestana(vista, 'Historial').click();
  await vista.locator('.va-fi-historial li').first().waitFor();
  assert.equal(await vista.locator('.va-fi-historial li').count(), 3);
  assert.match(await vista.locator('.va-fi-historial').innerText(), /FACEIT[\s\S]*21 \/ 14 \/ 3/);

  await pestana(vista, 'Highlights').click();
  await vista.locator('.va-fi-clips li').first().waitFor();
  assert.equal(await vista.locator('.va-fi-clips li').count(), 2);
  assert.equal(await vista.locator('.va-fi-clips video').getAttribute('src'), '/int/clips/archivo/' + 'a'.repeat(32));

  await pestana(vista, 'Logros').click();
  await vista.locator('.va-lg-grupo').first().waitFor();
  assert.match(await vista.locator('.va-lg-total').innerText(), /^\d+ de \d+ conseguidos/);
  assert.equal(await vista.locator('.va-lg-cerca, .va-lg-aviso').count(), 0);
  assert.doesNotMatch(await vista.innerText(), /Lechuza/);
  assert.equal(await vista.locator('nav [aria-current="page"]').textContent(), 'Logros');
  // Al recargar sigue en su pestaña.
  await page.reload();
  await vista.locator('.va-lg-grupo').first().waitFor();
  assert.deepEqual(errores, []);
});

test('el tuyo sale igual, con «Editar perfil»; el del dueño, con su cargo', async (t) => {
  const { page, vista, errores } = await preparar(t, { sesion: JHOAN, ruta: '/#perfil', dueno: true, membresia: { plan: 'socio', activo: true, caduca: null } });
  const cabeza = vista.locator('.va-pf-portada');
  await cabeza.locator('.va-pf-redes a').first().waitFor();
  assert.match(await cabeza.innerText(), /Creador verificado[\s\S]*vants\.cc\/u\/jhoan[\s\S]*Venezuela[\s\S]*CEO & Founder at VANTS\./);
  assert.equal(await cabeza.getByRole('img', { name: 'Fundador de VANTS' }).count(), 1);
  assert.equal(await cabeza.locator('.va-pf-foto').getAttribute('data-aro'), 'oro');
  assert.equal(await enlace(cabeza, 'Editar perfil').getAttribute('href'), '#configuracion');
  assert.deepEqual(await vista.locator('nav a').allTextContents(), ['Canal', 'Resumen', 'Análisis', 'Historial', 'Highlights', 'Logros', 'Mis equipos']);
  await vista.locator('.va-fi-canal .va-fi-juego').waitFor();
  assert.doesNotMatch(await vista.locator('.va-fi-canal').innerText(), /copas|organiza|prop[oó]n/i);
  await pestana(vista, 'Resumen').click();
  await vista.locator('[data-bloque="creditos"]').waitFor();
  assert.equal(new URL(page.url()).hash, '#perfil/resumen');
  await vista.locator('[data-bloque="jugadas"]').getByRole('button', { name: 'Ver Nuke 3K' }).waitFor();
  await pestana(vista, 'Análisis').click();
  await vista.locator('.va-fi-analisis').waitFor();
  // Los movimientos de créditos siguen en Resumen.
  await page.goto(page.url().split('#')[0] + '#perfil?movimientos');
  await page.waitForFunction(() => document.activeElement?.id === 'va-pf-movimientos');
  assert.deepEqual(errores, []);
});

test('el Resumen enseña el rango y las estadísticas de Fortnite de quien ha vinculado Epic Games', async (t) => {
  const { vista, errores } = await preparar(t, { perfil: { ...PERFIL, fortnite: FORTNITE }, ruta: '/#u/jhoan/resumen' });
  const bloque = vista.locator('[data-bloque="fortnite"]');
  await bloque.waitFor();
  assert.deepEqual(await vista.locator('.va-pf-lateral .va-pf-bloque h2').allTextContents(), ['Su cuenta', 'Rango', 'Fortnite', 'Últimas partidas', 'Equipos', 'Amigos']);
  assert.match(await bloque.innerText(), /JhoanEpic[\s\S]*Batalla campal[\s\S]*Élite I[\s\S]*72 % hacia la siguiente división[\s\S]*Recarga[\s\S]*Platino II[\s\S]*Mejor: Platino III[\s\S]*Cero construcción[\s\S]*Irreal\s1\.234\.º/i);
  assert.deepEqual(await bloque.locator('dl > div').evaluateAll((ds) => ds.map((d) => [d.children[0].textContent, d.children[1].textContent])), [
    ['Partidas', '8.673'], ['Victorias', '462'], ['% victorias', '5,3 %'], ['K/D', '2,6'], ['Bajas', '21.351'], ['Top 10', '175'],
  ]);
  assert.equal(await bloque.locator('.va-fi-barra').count(), 2);
  assert.deepEqual(errores, []);
});

test('sin Epic Games, a ti se te ofrece vincularla; si tus estadísticas están ocultas, se te dice cómo enseñarlas', async (t) => {
  const sin = await preparar(t, { sesion: JHOAN, ruta: '/#perfil/resumen' });
  const bloque = sin.vista.locator('[data-bloque="fortnite"]');
  assert.equal(await enlace(bloque, 'Vincular Epic Games').getAttribute('href'), '#configuracion/conexiones?epic');
  const oculto = await preparar(t, { sesion: JHOAN, ruta: '/#perfil/resumen', perfil: { ...PERFIL, fortnite: { nombre: 'JhoanEpic', stats: null, error_stats: 'privadas' } } });
  await oculto.vista.locator('[data-bloque="fortnite"]').getByText(/Mostrar estadísticas del juego/).waitFor();
});

test('al ponerse al día tu perfil no se corta el clip que estás viendo', async (t) => {
  for (const [ruta, zona] of [['/#perfil/resumen', '[data-bloque="jugadas"]'], ['/#perfil/canal', '.va-fi-canal']]) {
    const { page, vista } = await preparar(t, { sesion: JHOAN, ruta: '/#novedades' });
    let seguir;
    const parada = new Promise((r) => (seguir = r));
    // La primera respuesta dice que tus logros están sin poner al día, como tras un rato sin entrar.
    await page.route('**/api/arena/ficha', async (r) => r.fulfill({ json: { ...(await (await r.fetch()).json()), revisar: true } }));
    await page.route('**/api/arena/logros', async (r) => (await parada, r.continue()));
    await page.evaluate((h) => (location.hash = h), ruta.slice(2));
    const caja = vista.locator(zona);
    await caja.getByRole('button', { name: 'Ver Nuke 3K' }).click();
    await caja.locator('iframe').waitFor();
    // Los logros se ponen al día y la ficha se vuelve a pedir.
    const otra = page.waitForResponse((r) => r.url().endsWith('/api/arena/ficha'));
    seguir();
    await (await otra).finished();
    await page.waitForTimeout(150);
    assert.equal(await caja.locator('iframe').count(), 1, ruta);
  }
});

test('el de otro sale al momento con lo último que se supo y se pone al día una sola vez', async (t) => {
  const { page, vista, errores } = await preparar(t, {
    ruta: '/#novedades',
    // Lo guardado es de ayer: hay que volver a preguntar.
    antes: (_, e) => e.db.prepare("UPDATE arena_fichas SET publico = json_set(publico, '$.cuando', ?1)").bind(haceHoras(24)).run(),
  });
  const pedidas = [];
  page.on('request', (r) => r.url().includes('/api/arena/jugador/') && pedidas.push(new URL(r.url()).search));
  let seguir;
  const parada = new Promise((r) => (seguir = r));
  await page.route('**/api/arena/jugador/jhoan?ahora', async (r) => (await parada, r.continue()));
  await page.evaluate(() => (location.hash = 'u/jhoan/resumen'));
  const equipos = vista.locator('[data-bloque="equipos"]');
  await equipos.getByText('Los V').waitFor();
  await equipos.evaluate((el) => (el.dataset.misma = 'si'));
  const nueva = page.waitForResponse((r) => r.url().endsWith('?ahora'));
  seguir();
  await (await nueva).finished();
  await page.waitForTimeout(150);
  assert.equal(await equipos.getAttribute('data-misma'), 'si', 'lo que no cambia no se vuelve a pintar');
  // Cambiar de pestaña ya no vuelve a pedirlo.
  await pestana(vista, 'Historial').click();
  await vista.locator('.va-hi-lista li').first().waitFor();
  assert.deepEqual(pedidas, ['', '?ahora']);
  assert.deepEqual(errores, []);
});

test('el historial se filtra y va por páginas', async (t) => {
  const { page, vista, errores } = await preparar(t, {
    ruta: '/#u/jhoan/historial',
    antes: async (_, e) => {
      for (let i = 0; i < 24; i++) {
        await e.db.prepare("INSERT INTO arena_partidas (id, modo, region, mapa, estado, puntos_a, puntos_b, creada, terminada) VALUES (?1,'pareja','latam-norte','Nuke','terminada',?2,?3,?4,?4)").bind('n' + i, i % 2 ? 13 : 5, i % 2 ? 5 : 13, haceHoras(30 + i)).run();
        await e.db.prepare("INSERT INTO arena_partida_jugadores (partida, sub, equipo, nick) VALUES (?1,'google-oauth2|111',1,'Jhoan')").bind('n' + i).run();
      }
    },
  });
  const filas = vista.locator('.va-hi-lista li');
  await filas.first().waitFor();
  assert.equal(await filas.count(), 20);
  assert.match(await vista.locator('.va-pf-cabeza').innerText(), /27 partidas/);
  await vista.getByRole('button', { name: 'Página 2' }).click();
  assert.equal(await filas.count(), 7);
  assert.equal(await vista.locator('.va-hi-paginas [aria-current="page"]').textContent(), '2');
  await vista.getByRole('button', { name: 'Filtros' }).click();
  // Cada mapa sale una vez, aunque FACEIT y Jugar lo escriban de otra forma; al filtrar se vuelve al principio.
  const mapa = vista.getByLabel('Mapa');
  assert.deepEqual(await mapa.locator('option').allTextContents(), ['Todos', 'Mirage', 'Nuke']);
  await vista.getByLabel('Modo').selectOption({ label: 'Pareja' });
  assert.equal(await vista.locator('.va-hi-paginas [aria-current="page"]').textContent(), '1');
  await vista.getByLabel('Resultado').selectOption({ label: 'Victorias' });
  assert.equal(await filas.count(), 12);
  assert.equal(await vista.locator('.va-hi-lista li:not([data-resultado="gana"])').count(), 0);
  await mapa.selectOption({ label: 'Mirage' });
  await vista.getByText('No hay partidas con esos filtros.').waitFor();
  assert.deepEqual(errores, []);
});

test('en Configuración eliges si se ven tus amigos', async (t) => {
  const { page, vista, errores, pedir } = await preparar(t, { sesion: JHOAN, ruta: '/#configuracion' });
  const boton = vista.getByRole('switch', { name: 'Enseñar mis amigos' });
  await page.waitForFunction(() => document.querySelector('[aria-label="Enseñar mis amigos"]')?.getAttribute('aria-checked') === 'true');
  await boton.click();
  await vista.getByRole('status').filter({ hasText: 'Tus amigos ya no salen en tu perfil' }).waitFor();
  assert.equal(await boton.getAttribute('aria-checked'), 'false');
  assert.equal((await pedir('jugador/jhoan')).amigos, null);
  assert.deepEqual(errores, []);
});

test('en Configuración cambias tu dirección, tu frase, tu país y tu portada, y se ve en el perfil', async (t) => {
  const { page, vista, errores } = await preparar(t, { sesion: JHOAN, ruta: '/#configuracion' });
  const form = vista.getByRole('form', { name: 'Tu ficha' });
  await page.waitForFunction(() => document.querySelector('[aria-label="Tu ficha"] [name="alias"]')?.value === 'jhoan');
  const guardar = form.getByRole('button', { name: 'Guardar ficha' });
  await form.getByLabel('Dirección de tu perfil').fill('con espacio');
  await guardar.click();
  await form.getByRole('alert').filter({ hasText: 'De 3 a 24' }).waitFor();
  await form.getByLabel('Dirección de tu perfil').fill('jhoan-cs');
  await form.getByLabel('Frase').fill('Entry de Los V');
  await form.getByLabel('País').selectOption('CO');
  await guardar.click();
  await form.getByRole('status').filter({ hasText: 'Ficha guardada' }).waitFor();

  await vista.getByRole('radio', { name: 'Trofeo' }).check({ force: true });
  await vista.getByRole('status').filter({ hasText: 'Portada cambiada' }).waitFor();
  await page.goto(page.url().split('#')[0] + '#perfil');
  const cabeza = vista.locator('.va-pf-portada');
  await cabeza.getByText('Entry de Los V').waitFor();
  assert.match(await cabeza.innerText(), /vants\.cc\/u\/jhoan-cs[\s\S]*Colombia/);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.va-pf-portada')).backgroundImage.includes('masters.webp'));
  assert.deepEqual(errores, []);
});

test('un perfil que no existe o que está oculto lo dice', async (t) => {
  const { page, vista } = await preparar(t, { ruta: '/#u/nadie', antes: (pedir) => pedir('ficha/guardar', { oculta: true }) });
  await vista.getByText('No hay ningún jugador en esta dirección').waitFor();
  await page.goto(page.url().split('#')[0] + '#u/jhoan');
  await vista.getByText('Este jugador tiene su perfil oculto').waitFor();
  assert.equal(await enlace(vista, 'Ver el ranking').getAttribute('href'), '#ranking');
});

test('la portada se lee en cualquier ancho y las redes que no caben están detrás de un botón', async (t) => {
  const { page, vista, errores } = await preparar(t, { ruta: '/#u/jhoan' });
  await vista.getByRole('heading', { level: 1, name: 'Jhoan' }).waitFor();
  const redes = vista.locator('.va-pf-redes a:visible');
  assert.equal(await redes.count(), 5);
  for (const ancho of [1280, 1100, 900, 768, 390]) {
    await page.setViewportSize({ width: ancho, height: 900 });
    const alto = await vista.locator('.va-pf-datos').evaluate((el) => el.getBoundingClientRect().height);
    assert.ok(alto < 150, `${ancho}: el nombre y sus datos ocupan ${alto} px de alto`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${ancho}: no se sale por los lados`);
  }
  assert.equal(await redes.count(), 2);
  await vista.locator('.va-pf-mas-redes').click();
  assert.equal(await redes.count(), 5);
  assert.deepEqual(errores, []);
});

test('en el móvil el Canal cabe entero', async (t) => {
  const { page, vista, errores } = await preparar(t, { ruta: '/#u/' + PID, movil: true });
  await vista.locator('.va-fi-canal .va-fi-juego').waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no se sale por los lados');
  const salidos = await vista.locator('.va-pf-portada, .va-fi-canal section').evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().right > innerWidth + 1).length);
  assert.equal(salidos, 0);
  assert.deepEqual(errores, []);
});

test('con tres juegos hay una única colección VANTS y un solo aviso por ascenso', async t => {
  const perfil = { ...PERFIL, fortnite: FORTNITE, valorant: { tier_id: 26, tier: 'Inmortal 3' } };
  const { page, vista, errores, e } = await preparar(t,{sesion:JHOAN,ruta:'/#perfil/resumen',perfil,movil:true});
  const panel = vista.locator('.vp-panel');
  await vista.locator('[data-bloque="fortnite"]').getByText('Élite I',{exact:true}).waitFor();
  await page.waitForFunction(() => Object.keys(localStorage).some(k=>k.startsWith('vants:progreso:')),null,{timeout:5000});
  assert.equal(await panel.count(),1);
  assert.match(await panel.textContent(),/Rango VANTS.*Todos los juegos/s);
  assert.equal(await page.locator('.vp-aviso').count(),0);
  const { registrarTorneo } = await import('../src/progreso-vants.js');
  const ganar = juego => registrarTorneo({ DB:e.db }, {sub:JHOAN.sub,juego,partida:'r1',resultado:'victoria'});
  await ganar('fortnite');
  await ganar('valorant');
  await page.reload();
  const aviso = page.locator('.vp-aviso[data-muestra="no"]');
  await aviso.waitFor();
  assert.equal(await aviso.locator('b').textContent(),'Acero II');
  assert.doesNotMatch(await aviso.textContent(), /CS2|Fortnite|VALORANT/);
  await page.keyboard.press('Escape');
  assert.equal(await aviso.locator('b').textContent(),'Nivel 3');
  await page.keyboard.press('Escape');
  await ganar('cs2');
  await page.reload();
  await aviso.waitFor();
  assert.equal(await aviso.locator('b').textContent(),'Oro I');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await panel.locator('summary').click();
  await panel.locator('.vp-celda').first().waitFor();
  assert.equal(await panel.locator('[data-muestra="rango"]').count(),3);
  assert.equal(await panel.locator('[data-muestra="nivel"]').count(),1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await panel.locator('[data-muestra="rango"]').last().click();
  assert.equal(await page.locator('.vp-aviso b').textContent(),'Oro I');
  assert.equal(await page.locator('.vp-aviso').evaluate(el=>el.getAnimations({subtree:true}).length),0);
  await page.keyboard.press('Escape');
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.deepEqual(errores,[]);
});
