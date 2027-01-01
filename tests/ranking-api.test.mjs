// GET /api/arena/ranking: el ranking real de la comunidad (FACEIT de CS2 y rango de VALORANT)
// que publica vants-integraciones, con solo los campos que muestra la Arena.
// La XP antigua y los identificadores internos no salen nunca.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sha16 } from '../src/huella.js';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';

const faceit = (extra = {}) => ({
  pid: 'pid-interno-123', vants: 'Feis', fundador: true, pos: 9, nick: 'feis_faceit',
  avatar: 'https://distribution.faceit-cdn.net/images/a.jpg', pais: 've', nivel: 4, elo: 1234,
  partidas: 49, winrate: 33, kd: 0.26, faceit_id: 'faceit-id-secreto',
  url: 'https://www.faceit.com/es/players/feis_faceit', equipo: { slug: 'equipo-x' },
  actualizado: '2026-12-21 04:02:51', ...extra,
});

const valorant = (extra = {}) => ({
  pid: 'pid-valo-456', nick: 'Runa', avatar: 'https://vants.cc/ui/avatar.png', tier_id: 21,
  division: null, tier: 'Ascendente',
  icono: 'https://media.valorant-api.com/competitivetiers/x/21/largeicon.png', region: 'latam',
  actualizado: '2026-12-21T03:58:50.988Z', ...extra,
});

function servicio() {
  const s = {
    llamadas: [],
    ranking: { ok: true, faceit: [faceit()], xp: [{ pos: 1, pid: 'pid-xp', nick: 'xp-nick', xp: 99999 }] },
    valo: { ok: true, fuente: 'valotracker', jugadores: [valorant()] },
    fallos: new Set(),
    async fetch(request) {
      const url = new URL(request.url);
      s.llamadas.push({
        url: url.href, metodo: request.method,
        cookie: request.headers.get('cookie'), auth: request.headers.get('authorization'),
      });
      const clave = url.pathname === '/ranking' ? 'ranking' : url.pathname === '/valorant/ranking' ? 'valo' : null;
      if (!clave) return Response.json({ ok: false }, { status: 404 });
      if (s.fallos.has(clave)) return new Response('caído', { status: 500 });
      return Response.json(s[clave]);
    },
  };
  return s;
}

async function entorno(t, opciones = {}) {
  const s = servicio();
  const e = await crearEntorno({ ...opciones, bindings: { VANTS_INT: (request) => s.fetch(request) } });
  t.after(() => e.dispose());
  return { e, s };
}

test('el ranking real sale de vants-integraciones con solo los campos que se muestran', async (t) => {
  const { e, s } = await entorno(t);
  const r = await fetch(e.url + '/api/arena/ranking?sub=otro', {
    headers: { cookie: 'vants_rt=privado', authorization: 'Bearer privado' },
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
  const datos = await r.json();
  assert.deepEqual(datos, {
    ok: true,
    cs2: {
      actualizado: '2026-12-21T04:02:51.000Z',
      jugadores: [{
        pos: 1, nombre: 'Feis', faceit: 'feis_faceit',
        avatar: 'https://distribution.faceit-cdn.net/images/a.jpg', pais: 've', nivel: 4, elo: 1234,
        partidas: 49, winrate: 33, kd: 0.26, url: 'https://www.faceit.com/es/players/feis_faceit',
      }],
    },
    valorant: {
      actualizado: '2026-12-21T03:58:50.988Z',
      jugadores: [{
        pos: 1, nombre: 'Runa', avatar: 'https://vants.cc/ui/avatar.png', rango: 'Ascendente',
        icono: 'https://media.valorant-api.com/competitivetiers/x/21/largeicon.png', region: 'latam',
      }],
    },
  });
  // Ni la XP antigua ni identificadores internos ni datos del equipo.
  assert.doesNotMatch(JSON.stringify(datos), /pid-|faceit-id-secreto|xp|fundador|equipo/);
  // Solo las dos rutas públicas, sin credenciales ni parámetros del cliente.
  assert.deepEqual(
    s.llamadas.map((l) => [l.metodo, l.url, l.cookie, l.auth]).sort(),
    [
      ['GET', 'https://int.vants.cc/ranking', null, null],
      ['GET', 'https://int.vants.cc/valorant/ranking', null, null],
    ],
  );
  assert.equal((await fetch(e.url + '/api/arena/ranking', { method: 'POST' })).status, 405);
});

test('los datos dudosos se descartan y las posiciones se vuelven a contar', async (t) => {
  const { e, s } = await entorno(t);
  s.ranking.faceit = [
    faceit({ nick: '', vants: null }), // sin nombre: fuera
    faceit({
      vants: null, nick: 'n'.repeat(80), avatar: 'javascript:alert(1)', pais: 'Venezuela', nivel: 14,
      elo: -5, partidas: 'muchas', winrate: 140, kd: Infinity, url: 'https://otro.example/x',
      actualizado: 'ayer',
    }),
    faceit({ avatar: 'http://inseguro.example/a.png', url: 'https://www.faceit.com/es/players/b' }),
  ];
  s.valo.jugadores = [
    valorant({ nick: null }),
    valorant({ icono: 'https://otro.example/icono.png', avatar: 'data:image/png;base64,AAAA', region: 'r'.repeat(40) }),
  ];
  const datos = await (await fetch(e.url + '/api/arena/ranking')).json();
  assert.deepEqual(datos.cs2.jugadores, [
    { pos: 1, nombre: 'n'.repeat(40), faceit: 'n'.repeat(40) },
    {
      pos: 2, nombre: 'Feis', faceit: 'feis_faceit', pais: 've', nivel: 4, elo: 1234,
      partidas: 49, winrate: 33, kd: 0.26, url: 'https://www.faceit.com/es/players/b',
    },
  ]);
  assert.equal(datos.cs2.actualizado, '2026-12-21T04:02:51.000Z');
  assert.deepEqual(datos.valorant.jugadores, [{ pos: 1, nombre: 'Runa', rango: 'Ascendente' }]);

  // El identificador público sale si lo es, para abrir su perfil.
  s.ranking.faceit = [faceit({ pid: '4924bf0c30a8d687' })];
  s.valo.jugadores = [valorant({ pid: 'a501bcf3d4e67890' }), valorant({ pid: null }), valorant({ pid: 'invalido' })];
  const conPerfil = await (await fetch(e.url + '/api/arena/ranking')).json();
  assert.equal(conPerfil.cs2.jugadores[0].pid, '4924bf0c30a8d687');
  assert.deepEqual(conPerfil.valorant.jugadores.map(j => j.pid), ['a501bcf3d4e67890', undefined, undefined]);
  // Los perfiles de comunidad tienen su propia dirección, separada de los identificadores de cuenta.
  s.valo.jugadores = [
    valorant({ pid: '4924bf0c30a8d687', cuenta: true }),
    valorant({ pid: '5924bf0c30a8d688', nick: 'Sombra', cuenta: false, avatar: 'https://vants.cc/int/valorant/foto/5924bf0c30a8d688?v=1' }),
  ];
  assert.deepEqual(
    (await (await fetch(e.url + '/api/arena/ranking')).json()).valorant.jugadores.map((j) => [j.nombre, j.pid, j.soloDiscord, j.avatar]),
    [
      ['Runa', '4924bf0c30a8d687', undefined, 'https://vants.cc/ui/avatar.png'],
      ['Sombra', 'valorant-5924bf0c30a8d688', true, 'https://vants.cc/int/valorant/foto/5924bf0c30a8d688?v=1'],
    ],
  );
  // Como mucho 100 por juego.
  s.ranking.faceit = Array.from({ length: 150 }, (_, i) => faceit({ vants: 'J' + i }));
  const muchos = await (await fetch(e.url + '/api/arena/ranking')).json();
  assert.equal(muchos.cs2.jugadores.length, 100);
  assert.equal(muchos.cs2.jugadores.at(-1).pos, 100);
});

test('si una fuente falla se muestran las demás; si fallan todas, 503', async (t) => {
  const { e, s } = await entorno(t);
  s.fallos.add('valo');
  let r = await fetch(e.url + '/api/arena/ranking');
  assert.equal(r.status, 200);
  let datos = await r.json();
  assert.equal(datos.valorant, null);
  assert.equal(datos.cs2.jugadores.length, 1);

  s.fallos.clear();
  s.ranking = { ok: false, error: 'algo' };
  datos = await (await fetch(e.url + '/api/arena/ranking')).json();
  assert.equal(datos.cs2, null);
  assert.equal(datos.valorant.jugadores.length, 1);

  // Lista vacía no es un fallo: es que todavía no hay nadie.
  s.ranking = { ok: true, faceit: [], xp: [] };
  datos = await (await fetch(e.url + '/api/arena/ranking')).json();
  assert.deepEqual(datos.cs2, { actualizado: null, jugadores: [] });

  s.fallos.add('ranking');
  s.fallos.add('valo');
  r = await fetch(e.url + '/api/arena/ranking');
  assert.equal(r.status, 503);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await r.json(), { ok: false, error: 'servicio_no_disponible' });
});

test('la entrada de producción lo sirve en vants.cc y arena.vants.cc', async (t) => {
  const { e } = await entorno(t, { web: true });
  for (const host of ['https://vants.cc', 'https://arena.vants.cc']) {
    const r = await e.mf.dispatchFetch(host + '/api/arena/ranking');
    assert.equal(r.status, 200, host);
    assert.equal((await r.json()).cs2.jugadores[0].nombre, 'Feis');
  }
});

test('la ficha de comunidad de VALORANT se asocia solo al Discord verificado y respeta la privacidad', async t => {
  const int = crearIntFalso();
  const original = int.fetch;
  const discord = '123450000000000001';
  const origen = await sha16('valotracker:' + discord);
  const direccion = 'valorant-' + origen;
  const sub = 'google-oauth2|111';
  const pid = await sha16(sub);
  let jugadores = [valorant({ pid: origen, cuenta: false, nick: 'Jhoan', extra: 'privado' })];
  let vinculos = [];
  int.fetch = request => new URL(request.url).pathname === '/valorant/ranking'
    ? Response.json({ ok: true, jugadores }) : original(request);
  const e = await crearEntorno({ int, bindings: { VANTS_FN: () => Response.json({ ok: true, vinculos }) } });
  t.after(() => e.dispose());
  const ver = async (ruta, headers) => (await fetch(e.url + '/api/arena/' + ruta, { headers })).json();
  const entrar = async quien => {
    const cookie = 'vants_rt=' + int.crearSesion({ sub: quien, name: 'Jhoan' });
    const r = await fetch(e.url + '/auth/refresh', { method: 'POST', headers: { cookie } });
    const headers = { authorization: 'Bearer ' + (await r.json()).access_token };
    assert.ok((await ver('yo', headers)).ok);
    return headers;
  };
  const perfil = 'jugador/' + direccion;
  const tarjeta = 'tarjeta/' + direccion;
  const inicial = await ver(perfil);
  assert.equal(inicial.jugador.soloDiscord, true);
  assert.equal(inicial.jugador.valorant.rango, 'Ascendente');
  assert.equal((await ver(tarjeta)).jugador.nick, 'Jhoan');
  assert.doesNotMatch(JSON.stringify(inicial), /privado|123450000000000001|google-oauth2/);
  assert.equal((await ver('jugador/valorant-0000000000000000')).error, 'no_encontrado');
  await entrar(sub);
  assert.ok((await ver(perfil)).jugador.soloDiscord, 'el mismo nombre no basta');
  vinculos = [{ platform: 'discord', platform_user_id: discord, verified: 0 }];
  await entrar(sub);
  assert.ok((await ver(perfil)).jugador.soloDiscord);
  vinculos[0].verified = 1;
  const headers = await entrar(sub);
  const asociado = await ver(perfil);
  assert.equal(asociado.jugador.pid, pid);
  assert.equal(asociado.jugador.valorant.rango, 'Ascendente');
  assert.equal((await ver(tarjeta, headers)).relacion.propia, true);
  assert.equal((await ver('ranking')).valorant.jugadores[0].pid, pid);
  const conRango = await ver('ficha', headers);
  assert.equal(conRango.jugador.valorant.rango, 'Ascendente');
  assert.equal('rangoSinRespuesta' in conRango, false);
  const tabla = jugadores;
  jugadores = null;
  const sinTabla = await ver('ficha', headers);
  assert.equal(sinTabla.rangoSinRespuesta, true, 'no poder leer el ranking no es estar sin rango');
  assert.equal('valorant' in sinTabla.jugador, false);
  assert.equal((await ver(tarjeta)).error, 'no_encontrado');
  jugadores = [];
  assert.equal('rangoSinRespuesta' in (await ver('ficha', headers)), false, 'leído y sin su fila: no tiene rango');
  jugadores = tabla;
  await entrar('vants|otra');
  assert.equal((await ver(perfil)).jugador.pid, pid, 'otra cuenta no se puede apropiar de la ficha');
  jugadores = [valorant({ pid, cuenta: true, nick: 'Jhoan' })];
  assert.equal((await ver(perfil)).jugador.pid, pid, 'la dirección original sigue funcionando');
  await e.db.prepare('UPDATE arena_fichas SET oculta=1 WHERE pid=?').bind(pid).run();
  assert.equal((await ver(perfil)).error, 'perfil_oculto');
  assert.equal((await ver(tarjeta)).jugador.oculta, true);
  vinculos = [];
  await entrar(sub);
  assert.equal((await ver(perfil)).error, 'no_encontrado', 'sin vínculo no conserva la dirección');
  jugadores = [valorant({ pid: origen, cuenta: false })];
  const steam = 'vants|acceso-steam';
  await entrar(steam);
  assert.ok((await ver(perfil)).jugador.soloDiscord);
  vinculos = [{ platform: 'discord', platform_user_id: discord, verified: true }];
  await entrar(steam);
  assert.equal((await ver(perfil)).jugador.pid, await sha16(steam));
  jugadores = [];
  assert.equal((await ver(tarjeta)).error, 'no_encontrado', 'al salir del ranking deja de exponerse la dirección de comunidad');
});

test('Discord directo y conexión desde Google recuperan únicamente su dirección de comunidad', async t => {
  const int = crearIntFalso();
  const original = int.fetch;
  const discord = '123450000000000002';
  const nativo = 'oauth2|discord|' + discord;
  const google = 'google-oauth2|222';
  const pid = await sha16(google);
  const origen = await sha16('valotracker:' + discord);
  const otro = await sha16('valotracker:123450000000000003');
  const ruta = 'jugador/valorant-';
  let vinculos = [];
  int.fetch = request => {
    const path = new URL(request.url).pathname;
    if (path === '/valorant/ranking') return Response.json({ ok: true, jugadores: [
      valorant({ pid: origen, cuenta: false }), valorant({ pid: otro, cuenta: false }),
    ] });
    if (path === '/u/' + pid) return Response.json({ ok: true, perfil: {
      pid, nick: 'OtroJugador', cuentas: [{ plataforma: 'discord', id: '123450000000000003' }],
    } });
    return original(request);
  };
  const e = await crearEntorno({ int, bindings: { VANTS_FN: () => Response.json({ ok: true, vinculos }) } });
  t.after(() => e.dispose());
  const ver = async (url, headers) => (await fetch(e.url + '/api/arena/' + url, { headers })).json();
  const entrar = async sub => {
    const cookie = 'vants_rt=' + int.crearSesion({ sub, name: 'Runa' });
    const r = await fetch(e.url + '/auth/refresh', { method: 'POST', headers: { cookie } });
    const headers = { authorization: 'Bearer ' + (await r.json()).access_token };
    assert.ok((await ver('yo', headers)).ok);
    return headers;
  };
  await entrar(nativo);
  assert.equal((await ver(ruta + origen)).jugador.pid, await sha16(nativo));
  assert.ok((await ver(ruta + otro)).jugador.soloDiscord);
  vinculos = [{ platform: 'discord', handle: 'Runa' }];
  const headers = await entrar(google);
  assert.equal((await ver(ruta + otro)).jugador.pid, pid);
  assert.equal((await ver(ruta + origen)).jugador.pid, await sha16(nativo));
  const r = await fetch(e.url + '/api/arena/conexiones/desconectar', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ red: 'discord' }),
  });
  assert.equal(r.status, 200);
  assert.ok((await ver(ruta + otro)).jugador.soloDiscord);
});
