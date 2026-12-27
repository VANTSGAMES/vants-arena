// GET /api/arena/ranking: el ranking real de la comunidad (FACEIT de CS2 y rango de VALORANT)
// que publica vants-integraciones, con solo los campos que muestra la Arena.
// La XP antigua y los identificadores internos no salen nunca.
import test from 'node:test';
import assert from 'node:assert/strict';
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
  const { carrera, ...datos } = await r.json();
  assert.equal(carrera.semana.total, 0); // con sus propias pruebas en carrera.test.mjs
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
  // En VALORANT también, salvo quien sale solo por el Discord de VANTS: no tiene perfil que abrir.
  s.valo.jugadores = [
    valorant({ pid: '4924bf0c30a8d687', cuenta: true }),
    valorant({ pid: '5924bf0c30a8d688', nick: 'Sombra', cuenta: false, avatar: 'https://vants.cc/int/valorant/foto/5924bf0c30a8d688?v=1' }),
  ];
  assert.deepEqual(
    (await (await fetch(e.url + '/api/arena/ranking')).json()).valorant.jugadores.map((j) => [j.nombre, j.pid, j.soloDiscord, j.avatar]),
    [
      ['Runa', '4924bf0c30a8d687', undefined, 'https://vants.cc/ui/avatar.png'],
      ['Sombra', undefined, true, 'https://vants.cc/int/valorant/foto/5924bf0c30a8d688?v=1'],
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
  datos = await (await fetch(e.url + '/api/arena/ranking')).json();
  assert.deepEqual([datos.cs2, datos.valorant, datos.carrera.semana.total], [null, null, 0]);
  await e.db.prepare('DROP TABLE arena_partidas').run();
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
