// La ficha pública de cada jugador: GET /api/arena/ficha (la tuya, con sesión) y POST /guardar y /portada; GET
// /api/arena/jugador/<dirección> (la que ve cualquiera), la imagen de portada y vants.cc/u/<dirección>.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { montarLogros, PID } from './helpers/logros-falso.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google', email: 'privado@correo.test', email_verified: true };
const OTRO = { sub: 'google-oauth2|909', name: 'jhoan' };
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const HEX = 'f00dfeed12345678';

const PERFIL = {
  pid: PID, nick: 'feis', avatar: 'https://img.test/a.png', fundador: false, xp: 9000, desde: '2024-06-01 10:00:00', banner: null,
  sello: { nombre: 'antiguo' }, insignias: ['MEMBER'], logros: { faceit: 3, valorant: 0, total: 3 },
  redes: { twitch: 'javascript:alert(1)', youtube: 'https://www.youtube.com/@feis', x: '@feis', tiktok: '', instagram: 'https://malo.test/feis' },
  faceit: { nick: 'feis', nivel: 8, elo: 1690, partidas: 412, winrate: 52, kd: 1.12, pais: 've', avatar: null, url: 'https://www.faceit.com/es/players/feis' },
  cuentas: [
    { plataforma: 'steam', handle: 'feis', id: '76561190000000000', url: 'https://steamcommunity.com/profiles/76561190000000000' },
    { plataforma: 'discord', handle: 'feis#1', id: '111222333444555666', url: 'https://discord.com/users/111222333444555666' },
    { plataforma: 'twitch', handle: 'feistv', id: '55', url: 'https://www.twitch.tv/feistv' },
    { plataforma: 'faceit', handle: 'feis', id: 'interno-faceit', url: 'https://www.faceit.com/es/players/feis' },
    { plataforma: 'kick', handle: 'feis', id: '1', url: 'https://malo.test/feis' },
  ],
  equipos: [{ slug: 'los-v', nombre: 'Los V', tag: 'LV', juego: 'cs2', logo_url: 'https://int.vants.cc/equipos/logo/los-v?v=1', rol: 'Capitán', oficial: false }, { slug: 'x', nombre: '' }],
  clips: [
    { id: 'c1', origen: 'vants', titulo: 'Ace en Nuke #cs2', juego: 'cs2', video: 'https://int.vants.cc/clips/archivo/' + 'a'.repeat(32), miniatura: 'https://int.vants.cc/clips/mini/' + 'a'.repeat(32), creado: '2026-12-10T10:00:00Z', autor: 'feis' },
    { id: 'c2', titulo: 'Fuera', url: 'https://malo.test/v.mp4' },
  ],
};

async function preparar(t, { inicial, perfil = PERFIL, dueno = false, membresia = { plan: null, activo: false } } = {}) {
  const int = crearIntFalso();
  const estado = montarLogros(int, inicial);
  Object.assign(estado.servicios, { ['/u/' + PID]: { perfil }, '/rol': { owner: dueno, nick: 'x' }, '/membresia': membresia });
  estado.torneos = [];
  const bracket = estado.vants;
  const vants = async (request) => {
    const url = new URL(request.url);
    if (url.pathname !== '/api/tournaments') return bracket(request);
    estado.pedidas.push(url.pathname + url.search);
    return new Response(JSON.stringify({ ok: true, data: { items: url.searchParams.get('estado') === 'archive' ? estado.torneos : [] } }), { headers: { 'content-type': 'application/json' } });
  };
  const e = await crearEntorno({ int, legado: { fetch: vants }, bindings: { VANTS_FN: estado.fn } });
  t.after(() => e.dispose());
  async function jugador(user = JHOAN) {
    const r = await fetch(e.url + '/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + int.crearSesion(user) } });
    const authorization = 'Bearer ' + (await r.json()).access_token;
    const pedir = async (ruta, cuerpo) => {
      const res = await fetch(e.url + '/api/arena/' + ruta, { method: cuerpo ? 'POST' : 'GET', headers: { authorization, 'content-type': 'application/json' }, body: cuerpo && JSON.stringify(cuerpo) });
      const texto = await res.text();
      return { status: res.status, d: JSON.parse(texto), texto };
    };
    return { pedir, mia: () => pedir('ficha'), guardar: (c) => pedir('ficha/guardar', c), portada: (c) => pedir('ficha/portada', c) };
  }
  const ver = async (quien) => {
    const res = await fetch(e.url + '/api/arena/jugador/' + quien);
    const texto = await res.text();
    return { status: res.status, d: JSON.parse(texto), texto, cache: res.headers.get('cache-control') };
  };
  const sql = (s, ...v) => e.db.prepare(s).bind(...v).run();
  return { e, int, estado, jugador, ver, sql };
}

test('la tuya se crea al entrar, con una dirección sacada de tu nombre', async (t) => {
  const { e, jugador, ver } = await preparar(t);
  assert.equal((await fetch(e.url + '/api/arena/ficha')).status, 401);
  assert.equal((await ver('jhoan')).status, 404);
  const { status, d, texto } = await (await jugador()).mia();
  assert.equal(status, 200);
  assert.deepEqual(d.ficha, { alias: 'jhoan', frase: '', pais: null, portada: null, oculta: false });
  assert.equal(d.jugador.nick, 'Jhoan');
  assert.equal(d.jugador.alias, 'jhoan');
  assert.equal(d.revisar, true, 'sus logros aún no se han contado');
  assert.doesNotMatch(texto, /google-oauth2|privado@|interno|discord\.com|"xp"|MEMBER|antiguo/);
  // Los datos de la sesión ya la traen, para pintar el perfil sin esperar.
  const yo = (await (await jugador()).pedir('yo')).d;
  assert.deepEqual(yo.ficha, { alias: 'jhoan', frase: '', pais: 'VE', portada: '/ui/venue.webp', desde: '2024-06-01', creador: true, fundador: false, plan: null });
});

test('cualquiera ve la ficha por su dirección o por su identificador, solo con lo público', async (t) => {
  const { jugador, ver } = await preparar(t);
  await (await jugador()).mia();
  const { status, d, texto, cache } = await ver('Jhoan');
  assert.equal(status, 200);
  assert.match(cache, /public, max-age=60/);
  assert.deepEqual((await ver(PID)).d, d);
  assert.deepEqual(d.jugador, {
    alias: 'jhoan', pid: PID, nick: 'Jhoan', foto: 'https://img.test/a.png', frase: '', pais: 'VE', portada: '/ui/venue.webp', fundador: false, plan: null, desde: '2024-06-01',
    creador: { red: 'twitch', usuario: 'feistv', url: 'https://www.twitch.tv/feistv' },
    redes: [
      { red: 'steam', usuario: 'feis', url: 'https://steamcommunity.com/profiles/76561190000000000' },
      { red: 'faceit', usuario: 'feis', url: 'https://www.faceit.com/es/players/feis' },
      { red: 'twitch', usuario: 'feistv', url: 'https://www.twitch.tv/feistv' },
      { red: 'youtube', usuario: '@feis', url: 'https://www.youtube.com/@feis' },
      { red: 'x', usuario: '@feis', url: 'https://x.com/feis' },
    ],
  });
  assert.deepEqual(d.faceit, { nick: 'feis', nivel: 8, elo: 1690, partidas: 412, victorias: 52, kd: 1.12, url: 'https://www.faceit.com/es/players/feis' });
  assert.deepEqual(d.equipos, [{ slug: 'los-v', nombre: 'Los V', tag: 'LV', juego: 'cs2', logo: '/int/equipos/logo/los-v?v=1', rol: 'Capitán' }]);
  assert.equal(d.clips.length, 1);
  assert.equal(d.clips[0].video, '/int/clips/archivo/' + 'a'.repeat(32));
  assert.doesNotMatch(texto, /google-oauth2|malo\.test|javascript|correo/);
  for (const mala of ['no-existe', HEX, 'a b', '..%2f', '<x>']) assert.equal((await ver(encodeURIComponent(mala))).status, 404, mala);
  assert.equal((await ver('%E0%A4%A')).status, 404);
});

test('sus partidas de VANTS y de FACEIT salen juntas, con sus días y sus mapas', async (t) => {
  const { jugador, ver, sql } = await preparar(t);
  const yo = await jugador();
  await yo.mia();
  await yo.pedir('logros');
  await sql("INSERT INTO arena_partidas (id, modo, region, mapa, estado, puntos_a, puntos_b, creada, terminada) VALUES ('p1','duelo','latam-norte','Mirage','terminada',9,13,'2026-12-21T20:00:00.000Z','2026-12-21T21:00:00.000Z'), ('p2','duelo','latam-norte','Mirage','en_juego',NULL,NULL,'2026-12-22T01:00:00.000Z',NULL)");
  await sql("INSERT INTO arena_partida_jugadores (partida, sub, equipo, nick) VALUES ('p1','google-oauth2|111',2,'Jhoan'), ('p1','google-oauth2|7',1,'Rival'), ('p2','google-oauth2|111',1,'Jhoan')");
  const { d, texto } = await ver('jhoan');
  assert.deepEqual(d.partidas, [
    { origen: 'vants', modo: 'duelo', mapa: 'mirage', resultado: 1, propias: 13, rivales: 9, fecha: '2026-12-21T21:00:00.000Z' },
    { origen: 'faceit', mapa: 'nuke', resultado: 1, propias: 13, rivales: 0, fecha: '2026-12-21T07:10:00.000Z', bajas: 21, muertes: 14, asistencias: 3, adr: 88.1, hs: 48 },
    { origen: 'faceit', mapa: 'mirage', resultado: 1, propias: 13, rivales: 7, fecha: '2026-12-20T22:00:00.000Z', bajas: 21, muertes: 14, asistencias: 3, adr: 88.1, hs: 48 },
  ]);
  assert.deepEqual(d.dias, { '2026-12-20': 1, '2026-12-21': 2 });
  assert.deepEqual(d.mapas, [{ mapa: 'mirage', jugadas: 2, ganadas: 2 }, { mapa: 'nuke', jugadas: 1, ganadas: 1 }]);
  assert.equal(d.totales.bajas, 7100);
  assert.equal(d.totales.aces, 6);
  assert.doesNotMatch(texto, /Rival/);
});

test('sus logros: los niveles de cada uno; de los secretos, solo cuántos', async (t) => {
  const { jugador, ver } = await preparar(t);
  const yo = await jugador();
  await yo.mia();
  await yo.pedir('logros');
  const { d, texto } = await ver('jhoan');
  assert.equal(d.logros.niveles.partidas, 3);
  assert.equal(d.logros.secretos, 1);
  assert.equal(d.logros.conseguidos, Object.keys(d.logros.niveles).length + 1);
  assert.doesNotMatch(texto, /lechuza|Lechuza/);
  assert.equal((await yo.mia()).d.revisar, false);
});

test('dos jugadores con el mismo nombre no comparten dirección, y las de VANTS están reservadas', async (t) => {
  const { jugador, estado } = await preparar(t);
  await (await jugador()).mia();
  estado.servicios['/perfil/foto'] = { pid: null, avatar: null, propia: false };
  const otro = await jugador(OTRO);
  assert.equal((await otro.mia()).d.ficha.alias, 'jhoan-2');
  assert.equal((await (await jugador({ sub: 'x|1', name: 'VANTS' })).mia()).d.ficha.alias, 'vants-2');
  assert.match((await (await jugador({ sub: 'x|2', name: '★' })).mia()).d.ficha.alias, /^jugador-[0-9a-f]{4,}$/);
  assert.equal((await (await jugador({ sub: 'x|3', name: 'Ñandú  del Sur!!' })).mia()).d.ficha.alias, 'nandu-del-sur');
  for (const [alias, error] of [['jhoan', 'alias_ocupado'], ['JHOAN', 'alias_ocupado'], ['vants', 'alias_reservado'], ['a', 'alias_invalido'], ['con espacio', 'alias_invalido'], ['-x-', 'alias_invalido'], [HEX, 'alias_invalido'], ['x'.repeat(25), 'alias_invalido']]) {
    assert.equal((await otro.guardar({ alias })).d.error, error, alias);
  }
  assert.equal((await otro.guardar({ alias: 'Otro-Yo' })).d.ficha.alias, 'otro-yo');
});

test('frase, país y portada: se guarda lo que mandas y se limpia', async (t) => {
  const { jugador, ver } = await preparar(t);
  const yo = await jugador();
  await yo.mia();
  const r = await yo.guardar({ frase: '  Entry  de\n Los V \u202Etxt\u200B ', pais: 'CO', portada: 'arena' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.d.ficha, { alias: 'jhoan', frase: 'Entry de Los V txt', pais: 'CO', portada: 'arena', oculta: false });
  const { d } = await ver('jhoan');
  assert.deepEqual([d.jugador.frase, d.jugador.pais, d.jugador.portada], ['Entry de Los V txt', 'CO', '/ui/arena.webp']);
  for (const [cuerpo, error] of [[{ pais: 'ZZ' }, 'pais_invalido'], [{ pais: 'co' }, 'pais_invalido'], [{ portada: '../x' }, 'portada_invalida'], [{ portada: 'propia' }, 'portada_invalida'], [{ frase: 'x'.repeat(121) }, 'frase_larga'], [{ oculta: 'si' }, 'datos_invalidos'], [{}, 'datos_invalidos']]) {
    const mal = await yo.guardar(cuerpo);
    assert.deepEqual([mal.status, mal.d.error], [400, error], JSON.stringify(cuerpo).slice(0, 40));
  }
  assert.equal((await yo.guardar({ pais: null })).d.ficha.pais, null);
  assert.equal((await ver('jhoan')).d.jugador.pais, 'VE', 'sin elegir, el de FACEIT');
});

test('el dueño sale como fundador, con su frase, hasta que escribe otra', async (t) => {
  const { jugador, ver } = await preparar(t, { dueno: true, perfil: { ...PERFIL, fundador: true }, membresia: { plan: 'socio', activo: true, caduca: null } });
  const yo = await jugador();
  const { d } = await yo.mia();
  assert.equal(d.jugador.frase, 'CEO & Founder at VANTS.');
  assert.equal(d.jugador.fundador, true);
  assert.equal(d.jugador.plan, 'socio');
  assert.equal(d.ficha.frase, 'CEO & Founder at VANTS.');
  assert.equal((await yo.guardar({ alias: 'vants' })).d.ficha.alias, 'vants');
  await yo.guardar({ frase: '' });
  assert.equal((await ver('vants')).d.jugador.frase, '');
});

test('la portada propia se guarda y se sirve como imagen; quitarla vuelve a la de VANTS', async (t) => {
  const { e, jugador, ver } = await preparar(t);
  const yo = await jugador();
  await yo.mia();
  assert.equal((await yo.portada({ imagen: 'data:text/html;base64,AAAA' })).d.error, 'imagen_invalida');
  assert.equal((await yo.portada({ imagen: 'data:image/png;base64,' + 'A'.repeat(400_004) })).d.error, 'imagen_grande');
  const r = await yo.portada({ imagen: 'data:image/png;base64,' + PIXEL });
  assert.equal(r.d.ficha.portada, 'propia');
  const { portada } = (await ver('jhoan')).d.jugador;
  assert.match(portada, new RegExp(`^/api/arena/portada/${PID}-[0-9a-z]+$`));
  const img = await fetch(e.url + portada);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.match(img.headers.get('cache-control'), /immutable/);
  assert.equal(img.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(Buffer.from(await img.arrayBuffer()).toString('base64'), PIXEL);
  await yo.portada({ quitar: true });
  assert.equal((await ver('jhoan')).d.jugador.portada, '/ui/venue.webp');
  assert.equal((await fetch(e.url + portada)).status, 404);
});

test('oculta, solo la ve su dueño', async (t) => {
  const { jugador, ver } = await preparar(t);
  const yo = await jugador();
  await yo.mia();
  await yo.guardar({ oculta: true });
  assert.deepEqual([(await ver('jhoan')).status, (await ver('jhoan')).d.error, (await ver(PID)).d.error], [404, 'perfil_oculto', 'perfil_oculto']);
  assert.equal((await yo.mia()).d.jugador.nick, 'Jhoan');
});

test('si su identificador cambia al vincular cuentas, la ficha sigue siendo la suya', async (t) => {
  const { jugador, ver, estado, e } = await preparar(t);
  const yo = await jugador();
  await yo.mia();
  await yo.guardar({ alias: 'el-jefe', frase: 'Hola' });
  const nuevo = 'fedcba9876543210';
  estado.servicios['/perfil/foto'] = { pid: nuevo, avatar: 'https://img.test/a.png', propia: true };
  estado.servicios['/u/' + nuevo] = { perfil: { ...PERFIL, pid: nuevo } };
  assert.equal((await yo.mia()).d.ficha.alias, 'el-jefe');
  assert.equal((await ver('el-jefe')).d.jugador.pid, nuevo);
  assert.equal((await e.db.prepare('SELECT COUNT(*) AS n FROM arena_fichas').first()).n, 1);
});

test('si el servicio no responde, la ficha sale con lo que hay aquí; sin ficha, vale su identificador', async (t) => {
  const { jugador, ver, estado } = await preparar(t);
  // Aún no ha entrado en la web nueva, pero ya tenía perfil público.
  const antes = await ver(PID);
  assert.deepEqual([antes.status, antes.d.jugador.nick, antes.d.jugador.alias], [200, 'feis', null]);
  await (await jugador()).mia();
  estado.cae.add('/u/' + PID);
  const { status, d, cache } = await ver('jhoan');
  assert.equal(status, 200);
  assert.equal(d.jugador.nick, 'Jhoan');
  assert.equal(d.sinRespuesta, true);
  assert.match(cache, /no-store/);
  assert.equal(d.faceit, null);
});

test('las copas que ha organizado salen con sus datos públicos', async (t) => {
  const { jugador, ver, estado } = await preparar(t);
  estado.torneos = [
    { slug: 'copa-mia', nombre: 'Copa Mía', is_demo: false, estado: 'finished', starts_at: '2026-12-01T20:00:00Z', game: { slug: 'cs2', nombre: 'CS2' }, prize: { value: 50, currency: 'USD' }, max_teams: 8 },
    { slug: 'ajena', nombre: 'Ajena', is_demo: false, estado: 'finished', starts_at: '2026-12-02T20:00:00Z' },
  ];
  const yo = await jugador();
  await yo.mia();
  await yo.pedir('logros');
  const { d } = await ver('jhoan');
  assert.deepEqual(d.copas.map((c) => c.slug), ['copa-mia']);
  assert.deepEqual(d.copas[0].premio, { valor: 50, moneda: 'USD' });
});

test('vants.cc/u/<dirección> abre su perfil dentro de Arena', async (t) => {
  const { e } = await preparar(t);
  for (const [ruta, destino] of [['/u/jhoan', '/#u/jhoan'], ['/u/' + PID, '/#u/' + PID], ['/u/Jhoan/', '/#u/jhoan']]) {
    const r = await fetch(e.url + ruta, { redirect: 'manual' });
    assert.equal(r.status, 302, ruta);
    assert.equal(new URL(r.headers.get('location'), e.url).href, e.url + destino);
  }
});
