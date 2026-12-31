// El circuito conserva la agenda, la actividad y la clasificación reales de Arena.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { sembrarCarrera, sembrarPremio } from './helpers/carrera.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const jugador = { sub: 'google-oauth2|444', name: '<b>Runa</b>' };
const STEAM = '/auth/steam/start?returnTo=%2Fes%2Fcs2%2Fplay';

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
  clips: [{ url: 'https://vants.cc/int/clips/archivo/' + 'a'.repeat(32), titulo: '<b>Ace</b> en Mirage', autor: 'Runa',
    juego: 'cs2', miniatura: 'https://vants.cc/int/clips/mini/' + 'a'.repeat(32), creado: '2026-12-20T18:00:00.000Z' }],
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
// Cuántas alturas distintas tienen los días de la carrera.
const alturas = (carrera) => carrera.locator('.va-ca-dias > li').evaluateAll((dias) => new Set(dias.map((d) => { const r = document.createRange(); r.selectNodeContents(d); return Math.round(r.getBoundingClientRect().height); })).size);
const texto = async (loc) => (await loc.textContent()).replace(/\s+/g, ' ').trim();

test('El circuito conserva sus fuentes reales y filtra la agenda sin nuevas consultas', async (t) => {
  const { page, vista, errores, pedidas } = await preparar(t);
  assert.ok(await oculto(page.locator('#root > main:not(#va-page)')), 'la portada de ejemplo de la demo no se ve');
  assert.equal(await texto(vista.locator('h1')), 'Circuito VANTS');
  assert.equal(await page.title(), 'VANTS · Circuito VANTS');
  assert.equal(await vista.locator('.va-in-heroe').getByRole('link', { name: 'Conecta con Steam' }).getAttribute('href'), STEAM);

  const cifras = bloque(vista, 'cifras');
  await listo(cifras);
  assert.equal(await texto(cifras.locator('[data-cifra="jugadores"] b')), '2', 'las dos cuentas de datos.sql');
  assert.equal(await texto(cifras.locator('[data-cifra="directos"] b')), '1');
  assert.equal(await texto(cifras.locator('[data-cifra="torneos"] b')), '2');
  assert.equal(await cifras.getByRole('link', { name: 'Ver ranking' }).getAttribute('href'), '#ranking');

  const modos = bloque(vista, 'modos').getByRole('link');
  assert.equal(await modos.count(), 3);
  assert.match(await texto(bloque(vista, 'modos')), /Retake.*Próximamente/i);
  for (const [nombre, modo] of Object.entries({Duelo:'duelo', Pareja:'pareja', Escuadra:'equipo'})) {
    assert.equal(await bloque(vista, 'modos').getByRole('link', { name: new RegExp(nombre) }).getAttribute('href'), '#cs2/play?modo=' + modo, nombre);
  }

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
    ['#torneos?liga-valorant', '#torneos?copa-cs2-enero'],
    'primero los torneos en curso; nunca los de ejemplo',
  );
  assert.equal(await copas.getByRole('link', { name: 'Ver torneos' }).getAttribute('href'), '#torneos');
  await copas.getByRole('button', { name: 'VALORANT' }).click();
  assert.deepEqual(await tarjetas.evaluateAll(as => as.map(a => a.hash)), ['#torneos?liga-valorant']);
  await copas.getByRole('button', { name: 'CS2' }).click();
  assert.deepEqual(await tarjetas.evaluateAll(as => as.map(a => a.hash)), ['#torneos?copa-cs2-enero']);
  await copas.getByRole('button', { name: 'Todos' }).click();
  assert.equal(await tarjetas.count(), 2);

  const jugadas = bloque(vista, 'jugadas');
  await listo(jugadas);
  const enlaces = jugadas.locator('li a');
  assert.deepEqual(await enlaces.evaluateAll((as) => as.map((a) => a.getAttribute('href'))), [
    'https://vants.cc/int/clips/archivo/' + 'a'.repeat(32),
    'https://www.youtube.com/watch?v=D9e9QhXmWkg',
  ]);
  assert.match(await texto(enlaces.nth(0)), /<b>Ace<\/b> en Mirage.*Runa/, 'el título se escapa');
  assert.equal(await enlaces.nth(0).locator('b').filter({ hasText: 'Ace' }).count(), 0);
  assert.match(await texto(enlaces.nth(1)), /YouTube.*El mejor centinela/);

  const cs2 = bloque(vista, 'ranking-cs2');
  await listo(cs2);
  assert.match(await texto(cs2.locator('[data-puesto="1"]')), /FE1SS/);
  assert.match(await texto(cs2.locator('[data-puesto="2"]')), /Kairo/);
  assert.equal(await cs2.getByRole('link', { name: 'Ver ranking completo' }).getAttribute('href'), '#ranking');
  const valorant = bloque(vista, 'ranking-valorant');
  await listo(valorant);
  assert.match(await texto(valorant.locator('[data-puesto="1"]')), /xazzyN.*Ascendente/);

  assert.doesNotMatch(await texto(vista), /de ejemplo|de prueba|Nexo|VANTS Studio|Valorant Open|USDC|\bxp\b/i);
  assert.deepEqual(pedidas.sort(), ['/api/arena/inicio', '/api/arena/ranking', '/api/arena/torneos']);
  assert.deepEqual(errores, []);
});

test('la carrera semanal enseña a los tres primeros, los puestos libres y cuánto queda', async (t) => {
  const { e, page, vista, errores } = await preparar(t);
  const carrera = bloque(vista, 'carrera');
  await listo(carrera);
  assert.match(await texto(carrera), /Nadie ha jugado todavía esta semana/);
  assert.equal(await carrera.locator('li').filter({ hasText: 'Libre' }).count(), 6);
  // Lo que gana cada puesto, solo en la tabla de todas las partidas.
  const premios = (tabla) => carrera.locator(`[data-tabla="${tabla}"] li`).evaluateAll((filas) => filas.map((li) => li.querySelector('.va-ca-premio')?.textContent.trim() ?? ''));
  assert.deepEqual(await premios('semana'), ['+15', '+10', '+5']);
  assert.deepEqual(await premios('duelos'), ['', '', '']);
  assert.match(await texto(carrera.locator('[data-tabla="semana"] > p')), /3 rivales distintos ganan 15, 10 y 5 créditos VANTS/);

  await sembrarCarrera(e);
  await page.reload();
  await listo(carrera);
  assert.match(await texto(carrera), /En curso.*2 jugadores en carrera esta semana.*Cierra en \d+ (día|h|min)/);
  assert.match(await texto(bloque(vista, 'actividad')), /Mirage.*13–5/);
  assert.match(await texto(bloque(vista, 'rachas')), /Kira.*1 victoria/);
  const [semana, duelos] = [carrera.locator('[data-tabla="semana"]'), carrera.locator('[data-tabla="duelos"]')];
  assert.match(await texto(semana.locator('li').nth(0)), /1.*<b>Kira<\/b>.*3 pts/);
  assert.equal(await semana.locator('li').nth(0).locator('a[data-jugador]').getAttribute('href'), '#u/' + 'a'.repeat(16));
  assert.match(await texto(semana.locator('li').nth(1)), /2.*Runa.*1 pt/);
  assert.match(await texto(semana.locator('li').nth(2)), /3.*Libre/);
  assert.equal(await semana.getByRole('link', { name: 'Ver tabla' }).getAttribute('href'), '#ranking?semana');
  assert.match(await texto(duelos.locator('li').nth(0)), /<b>Kira<\/b>/);
  assert.equal(await duelos.getByRole('link', { name: 'Jugar un duelo' }).getAttribute('href'), '#cs2/play?modo=duelo');
  // Los siete días, y hoy con la hora.
  assert.equal(await carrera.locator('.va-ca-dias > *').count(), 7);
  assert.match(await texto(carrera.locator('.va-ca-dias [aria-current]')), /^(lun|mar|mié|jue|vie|sáb|dom) \d{2}:\d{2}$/i);
  assert.equal(await alturas(carrera), 1, 'la hora va en la misma línea que el día');
  // Con un solo rival todavía no se cobra; con tres, sí.
  assert.deepEqual(await premios('semana'), ['', '', '+15']);
  await sembrarPremio(e);
  await page.reload();
  await listo(carrera);
  assert.deepEqual(await premios('semana'), ['+15', '', '']);
  assert.deepEqual(errores, []);
});

test('con sesión saluda al jugador sin pedir Steam y mantiene la columna de comunidad', async (t) => {
  const { page, vista, errores } = await preparar(t, { sesion: true });
  const heroe = vista.locator('.va-in-heroe');
  assert.match(await texto(heroe), /Hola, <b>Runa<\/b>/);
  assert.equal(await heroe.getByRole('link', { name: 'Conecta con Steam' }).count(), 0);
  assert.ok(await page.locator('#va-rail').isVisible());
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
  assert.match(await texto(copas), /No hay torneos abiertos ahora/);
  assert.doesNotMatch(await texto(copas), /prop[oó]n|organiza/i);
  assert.equal(await texto(bloque(vista, 'cifras').locator('[data-cifra="torneos"] b')), '0');

  const cs2 = bloque(vista, 'ranking-cs2');
  const aviso = cs2.getByRole('alert');
  await aviso.waitFor();
  assert.match(await texto(aviso), /No se pudo cargar el ranking/);
  datos.fallaRanking = false;
  await cs2.getByRole('button', { name: 'Reintentar' }).click();
  await cs2.locator('[data-puesto="1"]').waitFor();
  assert.match(await texto(bloque(vista, 'ranking-valorant').locator('[data-puesto="1"]')), /xazzyN/);
  assert.deepEqual(errores, []);
  await page.close();
});

test('en el móvil la portada cabe sin desbordar', async (t) => {
  const { page, vista, errores } = await preparar(t, { movil: true });
  await listo(bloque(vista, 'jugadas'));
  await listo(bloque(vista, 'ranking-cs2'));
  await listo(bloque(vista, 'carrera'));
  assert.ok(await oculto(vista.locator('.va-ca-dias [aria-current] span')), 'en el móvil no cabe la hora');
  const ancho = await page.evaluate(() => document.scrollingElement.scrollWidth);
  assert.ok(ancho <= 390, 'sin desbordes: ' + ancho);
  const [a, b] = await bloque(vista, 'modos').getByRole('link').evaluateAll((as) => as.slice(0, 2).map((x) => x.getBoundingClientRect().top));
  assert.ok(b > a, 'los modos se apilan en el móvil');
  assert.deepEqual(errores, []);
});
