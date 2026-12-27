// GET /api/arena/equipos: los equipos reales de VANTS para la vista de Equipos.
// - La lista sale de /api/teams del vants-integraciones, sin los de demostración.
// - La plantilla de cada equipo sale de /api/teams/<slug> (nombre, rol y país) y se completa con
//   /int/equipos/<slug> de vants-integraciones (foto y nivel de FACEIT de los miembros).
// - Solo los campos que se pintan: sin identificadores internos, slugs de jugador ni países escritos
//   a mano. El logo se sirve desde vants.cc (int.vants.cc ya no es público).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';

const equipo = (extra = {}) => ({
  slug: 'meta-sports', nombre: 'META SPORTS', tag: 'MS', game: 'valorant', region: 'LATAM', logo_url: null, is_demo: false, ...extra,
});
const jugador = (extra = {}) => ({
  slug: 'fosst-valorant', nombre: 'FOSST', game: { slug: 'valorant', nombre: 'VALORANT' }, team_slug: 'meta-sports',
  rol: 'Capitán', pais: null, bio: 'privado', source: 'vants', is_demo: false, ...extra,
});
const miembro = (extra = {}) => ({
  nick: 'FOSST', rol: 'capitan', unido: '2026-11-18 05:22:08', nivel: 7, elo: 1650, slug: 'fosst-valorant',
  pid: '4924bf0c30a8d687', avatar: 'https://lh3.googleusercontent.com/a/foto-fosst=s96-c', ...extra,
});

function servicios() {
  const s = {
    llamadas: [],
    fallos: new Set(),
    lista: [
      equipo(),
      equipo({ slug: 'equipo-demo', nombre: 'Equipo Demo', is_demo: true }),
      equipo({ slug: 'vants', nombre: 'VANTS TEAM', tag: 'VTS', game: null, logo_url: 'https://int.vants.cc/equipos/logo/vants?v=mw2shl17' }),
    ],
    plantillas: {
      'meta-sports': [jugador()],
      vants: [
        jugador({ slug: 'vants-feiss', nombre: 'FEISS', team_slug: 'vants', rol: 'CEO', pais: 'VE' }),
        jugador({ slug: 'vants-xazzyn', nombre: 'xazzyN', team_slug: 'vants', rol: 'Coach', pais: 'Panama' }),
      ],
    },
    miembros: {
      'meta-sports': { ok: true, vants: true, creado: '2026-11-18 05:22:07', miembros: [miembro()] },
      vants: { ok: true, vants: false, miembros: [] },
    },
    registrar(request) {
      s.llamadas.push([request.method, request.url, request.headers.get('cookie'), request.headers.get('authorization')].join(' '));
    },
    web(request) {
      s.registrar(request);
      const ruta = new URL(request.url).pathname;
      if (ruta === '/api/teams') {
        return s.fallos.has('lista') ? new Response('caído', { status: 502 }) : Response.json({ ok: true, data: s.lista });
      }
      const slug = ruta.match(/^\/api\/teams\/([^/]+)$/)?.[1];
      if (!slug || !(slug in s.plantillas) || s.fallos.has('plantilla:' + slug)) return Response.json({ ok: false }, { status: 404 });
      const base = s.lista.find((e) => e.slug === slug) ?? equipo({ slug });
      return Response.json({ ok: true, data: { ...base, game: { slug: base.game, nombre: '' }, plantilla: s.plantillas[slug], partidas: [] } });
    },
    int(request) {
      s.registrar(request);
      if (new URL(request.url).pathname === '/roster-oficial') return Response.json({ ok: true, jugadores: s.oficial ?? [] });
      const slug = new URL(request.url).pathname.match(/^\/equipos\/([^/]+)$/)?.[1];
      if (!slug || s.fallos.has('miembros:' + slug)) return new Response('caído', { status: 502 });
      return Response.json(s.miembros[slug] ?? { ok: true, vants: false, miembros: [] });
    },
  };
  return s;
}

async function entorno(t, opciones = {}) {
  const s = servicios();
  const e = await crearEntorno({
    ...opciones,
    int: { fetch: (request) => s.int(request) },
    bindings: { PLATAFORMA: (request) => s.web(request) },
  });
  t.after(() => e.dispose());
  return { e, s };
}

test('los equipos llegan con su plantilla y los jugadores, solo con lo que se pinta', async (t) => {
  const { e, s } = await entorno(t);
  const r = await fetch(e.url + '/api/arena/equipos?x=1', { headers: { cookie: 'vants_rt=privado', authorization: 'Bearer privado' } });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=120');
  const datos = await r.json();
  assert.deepEqual(datos, {
    ok: true,
    equipos: [
      {
        slug: 'vants', nombre: 'VANTS TEAM', tag: 'VTS', region: 'LATAM', logo: '/int/equipos/logo/vants?v=mw2shl17',
        miembros: 2, paises: ['VE'],
        plantilla: [{ nombre: 'FEISS', rol: 'CEO' }, { nombre: 'xazzyN', rol: 'Coach' }],
      },
      {
        slug: 'meta-sports', nombre: 'META SPORTS', tag: 'MS', juego: 'valorant', region: 'LATAM',
        miembros: 1, paises: [],
        plantilla: [{ nombre: 'FOSST', rol: 'Capitán', nivel: 7, elo: 1650, avatar: 'https://lh3.googleusercontent.com/a/foto-fosst=s96-c', pid: '4924bf0c30a8d687' }],
      },
    ],
    jugadores: [
      { nombre: 'FOSST', rol: 'Capitán', nivel: 7, elo: 1650, avatar: 'https://lh3.googleusercontent.com/a/foto-fosst=s96-c', pid: '4924bf0c30a8d687', equipo: 'MS' },
      { nombre: 'FEISS', rol: 'CEO', equipo: 'VTS' },
      { nombre: 'xazzyN', rol: 'Coach', equipo: 'VTS' },
    ],
  });
  // Ni identificadores internos, ni slugs de jugador, ni biografías, ni países escritos a mano, ni lo que mande el cliente.
  assert.doesNotMatch(JSON.stringify(datos), /fosst-valorant|vants-feiss|Panama|privado|is_demo|Demo|int\.vants\.cc/);
  assert.deepEqual(s.llamadas.sort(), [
    'GET https://int.vants.cc/equipos/meta-sports  ',
    'GET https://int.vants.cc/roster-oficial  ',
    'GET https://vants.cc/api/teams  ',
    'GET https://vants.cc/api/teams/meta-sports  ',
    'GET https://vants.cc/api/teams/vants  ',
  ]);
  assert.equal((await fetch(e.url + '/api/arena/equipos', { method: 'POST' })).status, 405);
});

test('los datos dudosos se descartan y las listas tienen tope', async (t) => {
  const { e, s } = await entorno(t);
  s.lista = [
    equipo({ slug: '../admin' }), // slug no válido: ni se muestra ni se pide su plantilla
    equipo({ slug: 'sin-nombre', nombre: '  ' }),
    equipo({
      slug: 'raro', nombre: 'n'.repeat(60), tag: 'a<b>', game: 'Valorant!', region: 'r'.repeat(80),
      logo_url: 'https://int.vants.cc/equipos/logo/otro?v=1', // logo de otro equipo
    }),
    equipo({ slug: 'ajeno', logo_url: 'https://malo.example/logo.png' }),
    equipo({ slug: 'propio', tag: 'ok1', logo_url: 'https://vants.cc/int/equipos/logo/propio' }),
  ];
  s.plantillas = {
    raro: [
      jugador({ nombre: 'x'.repeat(50), rol: 'r'.repeat(40), pais: 've' }),
      jugador({ slug: 'b', nombre: 'B', rol: null, pais: 'VE' }),
      jugador({ slug: 'c', nombre: ' ', pais: 'AR' }), // sin nombre: fuera
    ],
    ajeno: [],
    propio: [],
  };
  s.miembros.raro = { ok: true, vants: true, miembros: [miembro({ slug: 'fosst-valorant', pid: 'pid-interno', nivel: 11, elo: -5, avatar: 'http://inseguro.example/a.png' })] };
  const datos = await (await fetch(e.url + '/api/arena/equipos')).json();
  assert.deepEqual(datos.equipos, [
    {
      slug: 'raro', nombre: 'n'.repeat(40), region: 'r'.repeat(40), miembros: 2, paises: ['VE'],
      plantilla: [{ nombre: 'x'.repeat(32), rol: 'r'.repeat(24) }, { nombre: 'B' }],
    },
    { slug: 'ajeno', nombre: 'META SPORTS', tag: 'MS', juego: 'valorant', region: 'LATAM', miembros: 0, paises: [], plantilla: [] },
    { slug: 'propio', nombre: 'META SPORTS', tag: 'OK1', juego: 'valorant', region: 'LATAM', logo: '/int/equipos/logo/propio', miembros: 0, paises: [], plantilla: [] },
  ]);
  assert.ok(!s.llamadas.some((l) => l.includes('admin') || l.includes('sin-nombre')));

  s.lista = Array.from({ length: 30 }, (_, i) => equipo({ slug: 'equipo-' + i, nombre: 'Equipo ' + i }));
  s.plantillas = Object.fromEntries(s.lista.map((x) => [x.slug, Array.from({ length: 14 }, (_, j) => jugador({ slug: 'j' + j, nombre: 'J' + j }))]));
  s.llamadas = [];
  const muchos = await (await fetch(e.url + '/api/arena/equipos')).json();
  assert.equal(muchos.equipos.length, 12);
  assert.ok(muchos.equipos.every((x) => x.plantilla.length === 10 && x.miembros === 14));
  assert.equal(muchos.jugadores.length, 6);
  assert.equal(s.llamadas.length, 1 + 12 * 2, 'una lista y dos lecturas por equipo mostrado');
});

test('si falla una plantilla el equipo sigue; si falla la lista, 503', async (t) => {
  const { e, s } = await entorno(t);
  s.fallos.add('plantilla:vants');
  s.fallos.add('miembros:meta-sports');
  const datos = await (await fetch(e.url + '/api/arena/equipos')).json();
  assert.deepEqual(datos.equipos.map((x) => [x.slug, x.miembros ?? null, x.plantilla]), [
    ['meta-sports', 1, [{ nombre: 'FOSST', rol: 'Capitán' }]], // sin foto ni nivel
    ['vants', null, []],
  ]);
  assert.deepEqual(datos.jugadores, [{ nombre: 'FOSST', rol: 'Capitán', equipo: 'MS' }]);

  s.lista = [];
  assert.deepEqual(await (await fetch(e.url + '/api/arena/equipos')).json(), { ok: true, equipos: [], jugadores: [] });

  s.fallos.add('lista');
  const r = await fetch(e.url + '/api/arena/equipos');
  assert.equal(r.status, 503);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await r.json(), { ok: false, error: 'servicio_no_disponible' });
});

test('la entrada de producción lo sirve en vants.cc y arena.vants.cc', async (t) => {
  const { e } = await entorno(t, { web: true });
  for (const host of ['https://vants.cc', 'https://arena.vants.cc']) {
    const r = await e.mf.dispatchFetch(host + '/api/arena/equipos');
    assert.equal(r.status, 200, host);
    assert.equal((await r.json()).equipos.length, 2);
  }
});
test('la plaza de dirección de VANTS abre la ficha del dueño y usa la foto actual', async t => {
  const pid = 'ba1234567890abcd';
  const { e, s } = await entorno(t);
  const leer = async () => (await (await fetch(e.url + '/api/arena/equipos')).json());
  s.oficial = [
    { nombre: 'FEISS', cuenta: 'FE1SS', rol: 'CEO', pid, avatar: 'https://vants.cc/antigua.png', faceit: { nivel: 1, elo: 234 } },
    { nombre: 'Coach', cuenta: 'xazzyN', rol: 'Coach', pid: 'ca1234567890abcd', avatar: 'https://vants.cc/coach.png' },
  ];
  s.plantillas['meta-sports'].push(jugador({ nombre: 'FE1SS', slug: 'vants-feiss', rol: 'CEO' }));
  await leer();
  await e.db.prepare("INSERT INTO arena_fichas(pid,nick,alias,foto,creada,actualizada) VALUES (?,'FE1SS','fe1ss','https://vants.cc/foto.png','hoy','hoy')").bind(pid).run();
  const d = await leer();
  const jefe = d.equipos.find(e => e.slug === 'vants').plantilla[0];
  assert.equal(jefe.pid, pid);
  assert.equal(jefe.nombre, 'FE1SS');
  assert.equal(d.equipos.find(e => e.slug === 'vants').plantilla[1].pid, 'ca1234567890abcd');
  assert.equal(jefe.avatar, 'https://vants.cc/foto.png');
  assert.equal(d.jugadores.find(j => j.equipo === 'VTS' && j.rol === 'CEO').pid, pid);
  assert.equal(d.equipos.find(e => e.slug === 'meta-sports').plantilla[1].pid, undefined);
});
