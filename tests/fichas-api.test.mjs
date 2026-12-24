// La ficha pública de cada jugador: GET /api/arena/ficha (la tuya, con sesión) y POST /guardar y /portada; GET
// /api/arena/jugador/<dirección> (la que ve cualquiera), la imagen de portada y vants.cc/u/<dirección>.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { FORTNITE, montarFichas, PERFIL, RANGOS } from './helpers/fichas-falso.mjs';
import { PID } from './helpers/logros-falso.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google', email: 'privado@correo.test', email_verified: true };
const OTRO = { sub: 'google-oauth2|909', name: 'jhoan' };
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const HEX = 'f00dfeed12345678';

async function preparar(t, { inicial, perfil, dueno, membresia } = {}) {
  const int = crearIntFalso();
  const estado = montarFichas(int, { inicial, perfil, membresia });
  const e = await crearEntorno({ int, legado: { fetch: estado.vants }, bindings: { VANTS_FN: estado.fn }, dueno: dueno ? PID : '' });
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
  const ver = async (quien, consulta = '') => {
    const res = await fetch(e.url + '/api/arena/jugador/' + quien + consulta);
    const texto = await res.text();
    return { status: res.status, d: JSON.parse(texto), texto, cache: res.headers.get('cache-control') };
  };
  const sql = (s, ...v) => e.db.prepare(s).bind(...v).run();
  // Como si lo último que dijo el servicio fuera de hace una hora.
  const envejecer = () => sql("UPDATE arena_fichas SET publico = json_set(publico, '$.cuando', ?)", new Date(Date.now() - 3600000).toISOString());
  return { e, int, estado, jugador, ver, sql, envejecer };
}

test('la tuya se crea al entrar, con una dirección sacada de tu nombre', async (t) => {
  const { e, jugador, ver } = await preparar(t);
  assert.equal((await fetch(e.url + '/api/arena/ficha')).status, 401);
  assert.equal((await ver('jhoan')).status, 404);
  const { status, d, texto } = await (await jugador()).mia();
  assert.equal(status, 200);
  assert.deepEqual(d.ficha, { alias: 'jhoan', frase: '', pais: null, portada: null, oculta: false, amigos: true });
  assert.equal(d.jugador.nick, 'Jhoan');
  assert.equal(d.jugador.alias, 'jhoan');
  assert.equal(d.revisar, true, 'sus logros aún no se han contado');
  assert.doesNotMatch(texto, /google-oauth2|privado@|interno|discord\.com|"xp"|MEMBER|antiguo/);
  // Los datos de la sesión ya la traen, para pintar el perfil sin esperar.
  const yo = (await (await jugador()).pedir('yo')).d;
  assert.deepEqual(yo.ficha, { alias: 'jhoan', frase: '', pais: 'VE', portada: '/ui/venue.webp', desde: '2024-06-01', creador: true, fundador: false, plan: null, amigos: 0, solicitudes: 0 });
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
  // Los de Allstar y los que ha subido, del más nuevo al más viejo.
  assert.deepEqual(d.clips.map((c) => [c.fuente, c.titulo]), [['allstar', 'Nuke 3K'], ['clip', 'Ace en Nuke']]);
  assert.match(d.clips[0].enlace, /^https:\/\/allstar\.gg\/iframe\?clip=/);
  assert.equal(d.clips[1].video, '/int/clips/archivo/' + 'a'.repeat(32));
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
    { origen: 'faceit', mapa: 'nuke', resultado: 1, propias: 13, rivales: 0, fecha: '2026-12-21T07:10:00.000Z', bajas: 21, muertes: 14, asistencias: 3, adr: 88.1, hs: 48, sala: '1-bbb' },
    { origen: 'faceit', mapa: 'mirage', resultado: 1, propias: 13, rivales: 7, fecha: '2026-12-20T22:00:00.000Z', bajas: 21, muertes: 14, asistencias: 3, adr: 88.1, hs: 48, sala: '1-aaa' },
  ]);
  assert.equal(d.totalPartidas, 3);
  assert.deepEqual(d.dias, { '2026-12-20': 1, '2026-12-21': 2 });
  // Por modo. De FACEIT, los de toda su carrera; el K/D, de las partidas que se han visto.
  assert.deepEqual(d.mapas, [
    { modo: 'faceit', mapa: 'mirage', jugadas: 150, ganadas: 80, kd: 1.5 },
    { modo: 'faceit', mapa: 'dust2', jugadas: 60, ganadas: 31 },
    { modo: 'duelo', mapa: 'mirage', jugadas: 1, ganadas: 1 },
    { modo: 'faceit', mapa: 'nuke', jugadas: 1, ganadas: 1, kd: 1.5 },
  ]);
  assert.equal(d.totales.bajas, 7100);
  assert.equal(d.totales.aces, 6);
  assert.doesNotMatch(texto, /Rival/);
});

test('de los rivales de Jugar solo se nombra a quien tiene su perfil a la vista', async (t) => {
  const { jugador, ver, sql, estado } = await preparar(t);
  await (await jugador()).mia();
  estado.servicios['/perfil/foto'] = { pid: null, avatar: null, propia: false };
  const otro = await jugador({ sub: 'x|9', name: 'Mara' });
  await otro.mia();
  await sql("INSERT INTO arena_partidas (id, modo, region, mapa, estado, puntos_a, puntos_b, creada, terminada) VALUES ('p1','pareja','latam-norte','Nuke','terminada',13,9,'2026-12-21T20:00:00.000Z','2026-12-21T21:00:00.000Z')");
  await sql("INSERT INTO arena_partida_jugadores (partida, sub, equipo, nick) VALUES ('p1','google-oauth2|111',1,'Jhoan'), ('p1','x|8',1,'Compa'), ('p1','x|9',2,'Mara'), ('p1','x|7',2,'Anonimo')");
  const primera = async () => (await ver('jhoan')).d.partidas[0];
  const { contra, ...resto } = await primera();
  assert.deepEqual(resto, { origen: 'vants', modo: 'pareja', mapa: 'nuke', resultado: 1, propias: 13, rivales: 9, fecha: '2026-12-21T21:00:00.000Z' });
  assert.deepEqual(contra.map(({ alias, nick }) => [alias, nick]), [['mara', 'Mara']]);
  assert.doesNotMatch((await ver('jhoan')).texto, /Anonimo|Compa|x\|/);
  await otro.guardar({ oculta: true });
  assert.equal((await primera()).contra, undefined);
});

test('sus amigos salen si los dos los enseñan', async (t) => {
  const { jugador, ver, estado } = await preparar(t);
  const yo = await jugador();
  await yo.mia();
  estado.servicios['/perfil/foto'] = { pid: null, avatar: null, propia: false };
  const mara = await jugador({ sub: 'x|9', name: 'Mara' });
  const { pid } = (await mara.mia()).d.jugador;
  await mara.pedir('amigos/pedir', { pid: PID });
  assert.deepEqual((await ver('jhoan')).d.amigos, { total: 0, lista: [] }, 'una solicitud no es un amigo');
  estado.servicios['/perfil/foto'] = { pid: PID, avatar: 'https://img.test/a.png', propia: true };
  await yo.pedir('amigos/aceptar', { pid });
  assert.deepEqual((await ver('jhoan')).d.amigos, { total: 1, lista: [{ pid, alias: 'mara', nick: 'Mara', foto: null, nivel: null }] });
  assert.equal((await ver('mara')).d.amigos.lista[0].nivel, 8);
  assert.equal((await yo.mia()).d.ficha.amigos, true);
  // Uno deja de enseñarlos: no salen en ninguno de los dos.
  assert.equal((await yo.guardar({ amigos: false })).d.ficha.amigos, false);
  assert.deepEqual([(await ver('jhoan')).d.amigos, (await ver('mara')).d.amigos], [null, { total: 0, lista: [] }]);
  assert.equal((await yo.guardar({ amigos: 'no' })).d.error, 'datos_invalidos');
  assert.equal((await yo.guardar({ amigos: true })).d.ficha.amigos, true);
  assert.equal((await ver('mara')).d.amigos.total, 1);
  // Y con el perfil oculto, tampoco.
  await yo.guardar({ oculta: true });
  assert.equal((await ver('mara')).d.amigos.total, 0);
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
  assert.deepEqual(r.d.ficha, { alias: 'jhoan', frase: 'Entry de Los V txt', pais: 'CO', portada: 'arena', oculta: false, amigos: true });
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
  const { jugador, ver } = await preparar(t, { dueno: true });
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

test('otra cuenta que comparte un vínculo con la del dueño ni entra en su ficha ni sale como dueña', async (t) => {
  const { jugador, ver, estado, e } = await preparar(t, { dueno: true });
  const yo = await jugador();
  await yo.mia();
  // Vinculó un Discord del dueño en el mismo ordenador: el servicio las junta y a las dos les contesta lo del dueño.
  Object.assign(estado.servicios, { '/rol': { owner: true }, '/membresia': { plan: 'socio', activo: true, origen: 'owner' }, ['/u/' + PID]: { perfil: { ...PERFIL, fundador: true } } });
  const otra = await jugador({ ...OTRO, name: 'FOSST', picture: 'https://img.test/fosst.png' });
  const { d } = await otra.mia();
  assert.deepEqual([d.jugador.nick, d.jugador.foto, d.jugador.fundador, d.jugador.plan, d.jugador.frase], ['FOSST', 'https://img.test/fosst.png', false, null, '']);
  assert.notEqual(d.jugador.pid, PID);
  const suya = (await ver('jhoan')).d.jugador;
  assert.deepEqual([suya.pid, suya.nick, suya.foto, suya.fundador, suya.plan], [PID, 'Jhoan', 'https://img.test/a.png', true, 'socio']);
  assert.equal((await e.db.prepare('SELECT COUNT(*) AS n FROM arena_fichas').first()).n, 2);
});

test('si a una ficha se le pegó lo de otra cuenta, vuelve a ser la suya cuando entra su jugador', async (t) => {
  const { jugador, ver, sql } = await preparar(t, { dueno: true });
  const yo = await jugador();
  await yo.mia();
  await sql("UPDATE arena_fichas SET nick = 'FOSST', foto = 'https://img.test/fosst.png', fundador = 0");
  await yo.mia();
  const { nick, foto, fundador } = (await ver('jhoan')).d.jugador;
  assert.deepEqual([nick, foto, fundador], ['Jhoan', 'https://img.test/a.png', true]);
});

test('un nombre es de quien lo tiene: quien estrena cuenta con uno cogido recibe otro', async (t) => {
  const { jugador, e } = await preparar(t, { dueno: true });
  await (await jugador()).mia();
  const nick = async (user) => (await (await jugador(user)).pedir('yo')).d.jugador.nick;
  assert.equal(await nick(OTRO), 'jhoan-2');
  assert.equal(await nick({ sub: 'vants|a', name: 'JHOAN' }), 'JHOAN-3');
  assert.equal(await nick(OTRO), 'jhoan-2', 'y se lo queda');
  // El del dueño, ni parecido.
  for (const [i, name] of ['FE1SS', 'Feiss', 'fe_1ss'].entries()) assert.match(await nick({ sub: 'vants|b' + i, name }), /^Jugador/);
  const { results } = await e.db.prepare('SELECT lower(nickname) AS n FROM arena_profiles').all();
  assert.equal(new Set(results.map((f) => f.n)).size, results.length);
  assert.equal((await (await jugador(OTRO)).guardar({ alias: 'fe1ss' })).d.error, 'alias_reservado');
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

test('la ficha que tenía el identificador de una cuenta vinculada se queda con el suyo', async (t) => {
  const { jugador, ver, sql, e } = await preparar(t);
  const yo = await jugador();
  await yo.mia();
  await yo.guardar({ alias: 'el-jefe', frase: 'Hola' });
  await sql("UPDATE arena_fichas SET pid = 'fedcba9876543210'");
  await sql("UPDATE arena_accesos SET pid = 'fedcba9876543210'");
  assert.equal((await yo.mia()).d.ficha.alias, 'el-jefe');
  assert.equal((await ver('el-jefe')).d.jugador.pid, PID);
  assert.equal((await e.db.prepare('SELECT COUNT(*) AS n FROM arena_fichas').first()).n, 1);
});

test('quien ya tiene ficha se ve sin esperar al servicio; con ?ahora se pone al día', async (t) => {
  const { jugador, ver, estado, envejecer } = await preparar(t);
  await (await jugador()).mia();
  const recien = await ver('jhoan');
  assert.equal(recien.d.alDia, true);
  await envejecer();
  estado.servicios['/u/' + PID] = { perfil: { ...PERFIL, faceit: { ...PERFIL.faceit, elo: 1900 } } };
  estado.pedidas.length = 0;
  const guardada = await ver('jhoan');
  assert.deepEqual(estado.pedidas, [], 'no pregunta a nadie');
  assert.equal(guardada.d.alDia, false);
  assert.match(guardada.cache, /no-store/);
  assert.deepEqual({ ...guardada.d, alDia: true }, recien.d, 'lo último que se supo, entero');
  const ahora = await ver('jhoan', '?ahora');
  assert.deepEqual([ahora.d.alDia, ahora.d.faceit.elo], [true, 1900]);
  assert.match(ahora.cache, /public, max-age=60/);
  estado.pedidas.length = 0;
  assert.equal((await ver('jhoan')).d.faceit.elo, 1900, 'y queda guardado');
  await ver('jhoan', '?ahora');
  assert.deepEqual(estado.pedidas, [], 'recién puesta al día, no se repite');
});

test('si el servicio no responde, sale lo último que dijo; sin nada guardado, se avisa', async (t) => {
  const { jugador, ver, estado, envejecer, sql } = await preparar(t);
  // Aún no ha entrado en la web nueva, pero ya tenía perfil público.
  const antes = await ver(PID);
  assert.deepEqual([antes.status, antes.d.jugador.nick, antes.d.jugador.alias], [200, 'feis', null]);
  const yo = await jugador();
  await yo.mia();
  const { d: buena } = await ver('jhoan');
  await envejecer();
  for (const ruta of ['/u/' + PID, '/allstar/comunidad']) estado.cae.add(ruta);
  const { status, d, cache } = await ver('jhoan', '?ahora');
  assert.equal(status, 200);
  assert.match(cache, /no-store/);
  assert.deepEqual(d, { ...buena, alDia: false });
  assert.deepEqual((await yo.mia()).d.equipos, buena.equipos, 'en el suyo, igual');
  // Solo falla Allstar: sus clips de antes se quedan.
  estado.cae.delete('/u/' + PID);
  assert.deepEqual((await ver('jhoan', '?ahora')).d.clips, buena.clips);
  // Nunca se ha sabido nada de él.
  estado.cae.add('/u/' + PID);
  await sql("UPDATE arena_fichas SET publico = '{}'");
  const nada = await ver('jhoan');
  assert.deepEqual([nada.d.sinRespuesta, nada.d.faceit, nada.d.equipos, nada.d.alDia], [true, null, [], false]);
  assert.match(nada.cache, /no-store/);
});

test('lo que oculta o desvincula deja de salir en el momento', async (t) => {
  const { jugador, ver, estado } = await preparar(t);
  estado.servicios['/allstar/visible'] = {};
  const yo = await jugador();
  await yo.mia();
  assert.equal((await ver('jhoan')).d.clips.length, 2);
  estado.servicios['/allstar/comunidad'] = { clips: [] };
  assert.equal((await yo.pedir('clips/visible', { clip: 'allstar-6b2b0343cbbdb485ae3f0dc5', visible: false })).status, 200);
  assert.deepEqual((await ver('jhoan')).d.clips.map((c) => c.titulo), ['Ace en Nuke']);
  // Desvincular una cuenta y borrar las redes escritas a mano.
  estado.servicios['/epic/desvincular'] = {};
  estado.servicios['/u/' + PID] = { perfil: { ...PERFIL, cuentas: [], redes: {}, faceit: null } };
  assert.equal((await yo.pedir('conexiones/desconectar', { red: 'epic' })).status, 200);
  const { d } = await ver('jhoan');
  assert.deepEqual([d.jugador.redes, d.jugador.creador, d.faceit], [[], null, null]);
  estado.servicios['/u/' + PID] = { perfil: { ...PERFIL, cuentas: [] } };
  assert.equal((await yo.pedir('ajustes/redes', { redes: { x: '@feis' } })).status, 200);
  assert.deepEqual((await ver('jhoan')).d.jugador.redes.map((r) => r.red), ['youtube', 'x']);
});

test('un equipo en el que está por dos lados sale una vez, con el cargo oficial', async (t) => {
  const vants = { slug: 'vants', nombre: 'VANTS TEAM', tag: 'VTS', juego: 'cs2', logo_url: null };
  const { jugador, ver } = await preparar(t, { perfil: { ...PERFIL, equipos: [{ ...vants, rol: 'CEO', oficial: true }, { ...vants, rol: 'Capitán', oficial: false }, ...PERFIL.equipos] } });
  await (await jugador()).mia();
  assert.deepEqual((await ver('jhoan')).d.equipos.map((x) => [x.slug, x.rol]), [['vants', 'CEO'], ['los-v', 'Capitán']]);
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
  await yo.mia();
  const { d } = await ver('jhoan');
  assert.deepEqual(d.copas.map((c) => c.slug), ['copa-mia']);
  assert.deepEqual(d.copas[0].premio, { valor: 50, moneda: 'USD' });
});

test('de sus copas terminadas se guarda quién ganó, y con ellas sus cifras y su salón de la fama', async (t) => {
  const { jugador, ver, estado, envejecer } = await preparar(t);
  const copa = (slug, dia, valor) => ({ slug, nombre: 'Copa ' + slug, is_demo: false, estado: 'finished', starts_at: `2026-12-${dia}T20:00:00Z`, prize: { value: valor, currency: 'USD' } });
  estado.torneos = [copa('copa-mia', '10', 50), copa('copa-dos', '12', 30), copa('copa-tres', '14', 20)];
  estado.servicios['/mis-torneos'] = { torneos: ['copa-mia', 'copa-dos', 'copa-tres'].map((slug) => ({ slug, estado: 'finished' })) };
  const cuadro = (gana, ...equipos) => ({ equipos: equipos.map((name, i) => ({ id: 'id' + i, name, status: 'confirmado' })), bracket: [{ ronda: 'f', slot: 0, team_a: 'id0', team_b: 'id1', ganador: gana, estado: 'final' }] });
  estado.cuadros = { 'copa-mia': cuadro('id0', 'Los V', 'Rayo'), 'copa-dos': cuadro('id1', 'Fénix', 'Los V'), 'copa-tres': cuadro(null, 'Los V', 'Lince') };
  const yo = await jugador();
  await yo.pedir('logros');
  await yo.mia();
  const { d } = await ver('jhoan');
  assert.deepEqual(d.copas.map((c) => [c.slug, c.campeon]), [['copa-tres', undefined], ['copa-dos', 'Los V'], ['copa-mia', 'Los V']]);
  assert.deepEqual(d.organizador, {
    copas: 3, ultima: '2026-12-14T20:00:00.000Z', equipos: 4, repiten: 25, repartido: [{ valor: 80, moneda: 'USD' }], ganadores: 1, salon: [{ nombre: 'Los V', copas: 2 }],
  });
  // Lo que ya se sabe no se vuelve a pedir.
  await envejecer();
  estado.pedidas.length = 0;
  await ver('jhoan', '?ahora');
  assert.deepEqual(estado.pedidas.filter((p) => p.includes('bracket')), ['/api/torneos/bracket?torneo=copa-tres']);
});

test('vants.cc/u/<dirección> abre su perfil dentro de Arena', async (t) => {
  const { e } = await preparar(t);
  for (const [ruta, destino] of [['/u/jhoan', '/#u/jhoan'], ['/u/' + PID, '/#u/' + PID], ['/u/Jhoan/', '/#u/jhoan']]) {
    const r = await fetch(e.url + ruta, { redirect: 'manual' });
    assert.equal(r.status, 302, ruta);
    assert.equal(new URL(r.headers.get('location'), e.url).href, e.url + destino);
  }
});

test('la portada, la frase y tenerlo todo relleno cuentan para los logros', async (t) => {
  const { jugador, e } = await preparar(t);
  const yo = await jugador();
  await yo.mia();
  await yo.guardar({ portada: 'core' });
  const niveles = async () => {
    const { logros } = (await yo.pedir('logros')).d;
    return ['fondo', 'en-pocas-palabras', 'ficha-completa'].map((id) => logros[id]?.nivel ?? 0);
  };
  assert.deepEqual(await niveles(), [1, 0, 0]);
  await yo.guardar({ frase: 'Entry de Los V', pais: 'VE' });
  await e.db.prepare("UPDATE arena_logros_datos SET revisada = '2026-01-01T00:00:00.000Z'").run();
  assert.deepEqual(await niveles(), [1, 1, 1]);
});

test('quien ha vinculado Epic Games enseña su rango y sus estadísticas de Fortnite', async (t) => {
  const { jugador, ver, estado, envejecer } = await preparar(t, { perfil: { ...PERFIL, fortnite: FORTNITE } });
  const rangos = '/epic/rangos';
  estado.servicios[rangos] = { vinculada: true, rangos: [...RANGOS, { modo: '<b>x</b>', rango: 7 }, null], error_rangos: null };
  const yo = await jugador();
  await yo.mia();
  const suyo = {
    nick: 'JhoanEpic',
    rangos: [
      { modo: 'Batalla campal', rango: 'Élite I', progreso: 72 },
      { modo: 'Recarga', rango: 'Platino II', mejor: 'Platino III', progreso: 85 },
      { modo: 'Cero construcción', rango: 'Irreal', puesto: 1234 },
    ],
    cifras: { partidas: 8673, victorias: 462, porciento: 5.3268, kd: 2.6002, bajas: 21351, top10: 175 },
  };
  assert.deepEqual((await ver('jhoan')).d.fortnite, suyo);

  // Si el servicio falla, se queda lo que se sabía.
  estado.servicios[rangos] = { vinculada: true, rangos: null, error_rangos: 'no_disponible' };
  estado.servicios['/u/' + PID] = { perfil: { ...PERFIL, fortnite: { ...FORTNITE, stats: null, error_stats: 'no_disponible' } } };
  await envejecer();
  assert.deepEqual((await ver('jhoan', '?ahora')).d.fortnite, suyo);

  // Quien pone sus estadísticas en privado deja de enseñar las dos cosas.
  for (const error of ['privadas', 'sin_datos']) {
    estado.servicios[rangos] = { vinculada: true, rangos: null, error_rangos: error };
    estado.servicios['/u/' + PID] = { perfil: { ...PERFIL, fortnite: { ...FORTNITE, stats: null, error_stats: error } } };
    await envejecer();
    assert.deepEqual((await ver('jhoan', '?ahora')).d.fortnite, { nick: 'JhoanEpic', oculto: true }, error);
  }
});

test('sin Epic Games no hay Fortnite ni se pregunta por él, y al desconectarla deja de salir ya', async (t) => {
  const { jugador, ver, estado } = await preparar(t);
  const yo = await jugador();
  await yo.mia();
  assert.equal((await ver('jhoan')).d.fortnite, null);
  assert.ok(!estado.pedidas.includes('/epic/rangos'));
  estado.servicios['/u/' + PID] = { perfil: { ...PERFIL, fortnite: FORTNITE } };
  await yo.mia();
  assert.equal((await ver('jhoan')).d.fortnite.rangos.length, 3);
  estado.servicios['/epic/desvincular'] = {};
  estado.cae.add('/u/' + PID); // aunque el servicio no conteste
  assert.equal((await yo.pedir('conexiones/desconectar', { red: 'epic' })).status, 200);
  assert.equal((await ver('jhoan')).d.fortnite, null);
});
