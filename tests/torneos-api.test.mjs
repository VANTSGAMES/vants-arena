// GET /api/arena/torneos: los torneos publicados (próximos, en curso y finalizados) que sirve
// la API pública de vants-integraciones (/api/tournaments), con solo los campos que muestra la Arena.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';

const torneo = (extra = {}) => ({
  slug: 'copa-cs2-enero', nombre: 'Copa CS2 de enero', descripcion: 'Texto largo', reglas: 'Reglas internas',
  game: { slug: 'cs2', nombre: 'Counter-Strike 2' }, estado: 'upcoming', major: false, region: 'LATAM',
  location_type: 'online', prize: { value: 500, currency: 'USD' }, fee: 0, max_teams: 16,
  starts_at: '2027-01-16T20:00:00Z', ends_at: '2027-01-17T02:00:00Z',
  logo_url: 'https://vants.cc/ui/copa.webp', formato: 'Eliminación simple BO1', is_demo: false,
  id: 'id-interno', creador_sub: 'google-oauth2|privado', ...extra,
});

function antiguo() {
  const s = {
    llamadas: [],
    listas: { upcoming: [torneo()], ongoing: [], archive: [] },
    fallos: new Set(),
    async fetch(request) {
      const url = new URL(request.url);
      s.llamadas.push([request.method, url.href, request.headers.get('cookie'), request.headers.get('authorization')]);
      const estado = url.searchParams.get('estado');
      if (url.pathname !== '/api/tournaments' || !(estado in s.listas)) return Response.json({ ok: false }, { status: 404 });
      if (s.fallos.has(estado)) return new Response('caído', { status: 502 });
      return Response.json({ ok: true, data: { pag: 1, porPagina: 100, total: s.listas[estado].length, items: s.listas[estado] } });
    },
  };
  return s;
}

async function entorno(t, opciones = {}) {
  const s = antiguo();
  const e = await crearEntorno({ ...opciones, bindings: { PLATAFORMA: (request) => s.fetch(request) } });
  t.after(() => e.dispose());
  return { e, s };
}

const esperado = {
  slug: 'copa-cs2-enero', nombre: 'Copa CS2 de enero', juego: 'cs2', nombreJuego: 'Counter-Strike 2',
  estado: 'upcoming', region: 'LATAM', modalidad: 'online', premio: { valor: 500, moneda: 'USD' }, cuota: 0,
  plazas: 16, empieza: '2027-01-16T20:00:00.000Z', termina: '2027-01-17T02:00:00.000Z',
  logo: 'https://vants.cc/ui/copa.webp', formato: 'Eliminación simple BO1',
};

test('los torneos salen de la API pública con solo los campos que se muestran', async (t) => {
  const { e, s } = await entorno(t);
  s.listas.ongoing = [torneo({ slug: 'liga-valorant', nombre: 'Liga VALORANT', estado: 'ongoing', major: true,
    game: { slug: 'valorant', nombre: 'VALORANT' }, prize: null, fee: 5, location_type: 'lan' })];
  s.listas.archive = [torneo({ slug: 'demo-vieja', is_demo: true }), torneo({ slug: 'copa-pasada', estado: 'archive' })];
  const r = await fetch(e.url + '/api/arena/torneos?game=otro', {
    headers: { cookie: 'vants_rt=privado', authorization: 'Bearer privado' },
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
  const datos = await r.json();
  assert.deepEqual(datos, {
    ok: true,
    proximos: [esperado],
    enCurso: [{
      ...esperado, slug: 'liga-valorant', nombre: 'Liga VALORANT', juego: 'valorant', nombreJuego: 'VALORANT',
      estado: 'ongoing', premio: undefined, cuota: 5, modalidad: 'lan', major: true,
    }].map((x) => JSON.parse(JSON.stringify(x))),
    finalizados: [{ ...esperado, slug: 'copa-pasada', estado: 'archive' }],
  });
  // Ni los de ejemplo, ni identificadores internos, ni descripciones o reglas.
  assert.doesNotMatch(JSON.stringify(datos), /demo-vieja|id-interno|privado|Reglas internas|Texto largo/);
  assert.deepEqual(s.llamadas.map((l) => l.join(' ')).sort(), [
    'GET https://vants.cc/api/tournaments?estado=archive&porPagina=100  ',
    'GET https://vants.cc/api/tournaments?estado=ongoing&porPagina=100  ',
    'GET https://vants.cc/api/tournaments?estado=upcoming&porPagina=100  ',
  ]);
  assert.equal((await fetch(e.url + '/api/arena/torneos', { method: 'POST' })).status, 405);
});

test('los datos dudosos se descartan', async (t) => {
  const { e, s } = await entorno(t);
  s.listas.upcoming = [
    torneo({ slug: '../admin' }), // dirección no válida: fuera
    torneo({ nombre: '  ' }), // sin nombre: fuera
    torneo({
      slug: 'copa-rara', nombre: 'x'.repeat(120), game: { slug: 'CS 2!', nombre: 7 }, estado: 'raro',
      region: 'r'.repeat(80), location_type: 'luna', prize: { value: -5, currency: 'dólares' }, fee: -1,
      max_teams: 0, starts_at: 'mañana', ends_at: 12, logo_url: 'http://inseguro.example/a.png',
      formato: '', major: 'sí',
    }),
  ];
  const datos = await (await fetch(e.url + '/api/arena/torneos')).json();
  assert.deepEqual(datos.proximos, [{ slug: 'copa-rara', nombre: 'x'.repeat(80), region: 'r'.repeat(40), modalidad: 'online' }]);

  s.listas.upcoming = Array.from({ length: 130 }, (_, i) => torneo({ slug: 'copa-' + i }));
  const muchos = await (await fetch(e.url + '/api/arena/torneos')).json();
  assert.equal(muchos.proximos.length, 100);
});

test('si falla una lista se sirven las demás; si fallan todas, 503', async (t) => {
  const { e, s } = await entorno(t);
  s.fallos.add('archive');
  let r = await fetch(e.url + '/api/arena/torneos');
  assert.equal(r.status, 200);
  let datos = await r.json();
  assert.equal(datos.finalizados, null);
  assert.equal(datos.proximos.length, 1);
  assert.deepEqual(datos.enCurso, []);

  s.fallos.add('upcoming');
  s.fallos.add('ongoing');
  r = await fetch(e.url + '/api/arena/torneos');
  assert.equal(r.status, 503);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await r.json(), { ok: false, error: 'servicio_no_disponible' });
});

test('la entrada de producción lo sirve en vants.cc y arena.vants.cc', async (t) => {
  const { e } = await entorno(t, { web: true });
  for (const host of ['https://vants.cc', 'https://arena.vants.cc']) {
    const r = await e.mf.dispatchFetch(host + '/api/arena/torneos');
    assert.equal(r.status, 200, host);
    assert.equal((await r.json()).proximos[0].slug, 'copa-cs2-enero');
  }
});
test('copas de la comunidad con cupo real, privacidad y resultados bilaterales', async t => {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  // La base de producción conserva los campeones históricos en otra tabla.
  await e.db.prepare('CREATE TABLE IF NOT EXISTS arena_copas (slug TEXT PRIMARY KEY, campeon TEXT NOT NULL, equipos TEXT NOT NULL)').run();
  await e.db.prepare("INSERT INTO arena_copas VALUES ('anterior', 'Alfa', '[]')").run();
  const anon = await fetch(e.url + '/api/arena/copas');
  assert.equal(anon.status, 200);
  assert.deepEqual((await anon.json()).copas, []);
  const llamadas = [];
  let pro = false;
  const original = e.int.fetch;
  e.int.fetch = async req => {
    const ruta = new URL(req.url).pathname;
    if (ruta === '/membresia') return Response.json({ ok: true, activo: pro, plan: 'pro' });
    if (ruta === '/premios/partida') {
      llamadas.push(await req.json());
      return Response.json({ ok: true });
    }
    return original(req);
  };
  async function cliente(n) {
    const rt = e.int.crearSesion({ sub: 'vants|privado' + n, name: 'Jugador ' + n });
    const res = await fetch(e.url + '/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + rt } });
    const token = (await res.json()).access_token;
    return async (accion, cuerpo = {}) => {
      const r = await fetch(e.url + '/api/arena/copas/' + accion, {
        method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(cuerpo)
      });
      return { status: r.status, ...await r.json() };
    };
  }
  const a = await cliente(1), b = await cliente(2), c = await cliente(3);
  const datos = { nombre: 'Copa semanal', juego: 'valorant', plazas: 2, plan: 'pro' };
  assert.equal((await a('crear', { ...datos, plazas: 8 })).status, 403);
  const r = await a('crear', datos);
  assert.equal(r.status, 200, JSON.stringify(r));
  const id = r.id;
  assert.equal((await a('crear', datos)).status, 409);
  assert.equal((await a('unirse', { id })).status, 200);
  assert.equal((await a('unirse', { id })).status, 409);
  assert.equal((await b('unirse', { id })).status, 200);
  assert.equal((await c('unirse', { id })).status, 409);
  assert.equal((await b('iniciar', { id })).status, 403);
  assert.equal((await a('iniciar', { id })).status, 200);
  const lista = async () => (await (await fetch(e.url + '/api/arena/copas')).json()).copas;
  const [copa] = await lista();
  assert.doesNotMatch(JSON.stringify(copa), /privado|sub"/);
  const partido = { id, cruce: 0, ganador: copa.jugadores[0].pid };
  assert.equal((await c('resultado', partido)).status, 403);
  assert.equal((await a('resultado', partido)).status, 200);
  assert.equal((await a('confirmar', partido)).status, 403);
  assert.equal((await b('confirmar', partido)).status, 200);
  assert.equal((await b('confirmar', partido)).status, 409);
  assert.equal((await lista())[0].campeon, partido.ganador);
  assert.equal(llamadas.length, 0, 'en menos de cinco minutos no se cobra');
  pro = true;
  for (let i = 0; i < 7; i++) assert.equal((await a('crear', { ...datos, plazas: 32 })).status, 200);
  assert.equal((await a('crear', datos)).status, 409);
  pro = false;
  const dobles = await Promise.all([c('crear', datos), c('crear', datos)]);
  assert.deepEqual(dobles.map(d => d.status).sort(), [200,409]);
  assert.equal((await e.db.prepare("SELECT campeon FROM arena_copas WHERE slug='anterior'").first()).campeon, 'Alfa');
});
