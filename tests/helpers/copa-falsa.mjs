// Un torneo oficial de punta a punta: las tablas de D1 con el esquema y los disparadores de producción, y los dobles de
// vants-integraciones que las leen y las escriben (/api/tournaments, /api/torneos/bracket, /admin/torneo, /admin/inscripcion...).
import { Response } from 'miniflare';
import { DUENO } from './chat-falso.mjs';

const json = (d, status = 200) => Response.json(d, { status });

// El de producción (01/2027). `tm_avanza` no mira de qué ronda es el cruce: al acabar una semifinal con un UPDATE cambia los equipos de
// la primera semifinal. Está aquí tal cual para que una prueba lo note si el cuadro vuelve a escribirse así.
const ESQUEMA = [
  `CREATE TABLE pt_torneos (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, source TEXT NOT NULL DEFAULT 'vants', game_slug TEXT NOT NULL, nombre TEXT NOT NULL, descripcion TEXT,
    estado TEXT NOT NULL DEFAULT 'upcoming' CHECK (estado IN ('upcoming','ongoing','finished','cancelled','pendiente','rechazado')), region TEXT, location_type TEXT,
    prize_value REAL, prize_currency TEXT NOT NULL DEFAULT 'USD', fee REAL NOT NULL DEFAULT 0, max_teams INTEGER, starts_at TEXT, ends_at TEXT, formato TEXT, reglas TEXT,
    is_demo INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at))`,
  `CREATE TABLE tournament_teams (id TEXT PRIMARY KEY, tournament_id TEXT NOT NULL, game TEXT NOT NULL DEFAULT 'valorant', name TEXT NOT NULL, tag TEXT NOT NULL,
    captain TEXT, region TEXT, auth0_sub TEXT, player_id TEXT, status TEXT NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente','confirmado','rechazado')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  "CREATE UNIQUE INDEX tt_nombre_unico ON tournament_teams (tournament_id, lower(trim(name)))",
  `CREATE TABLE tournament_matches (id TEXT PRIMARY KEY, tournament_id TEXT NOT NULL, game TEXT NOT NULL DEFAULT 'valorant',
    ronda TEXT NOT NULL CHECK (ronda IN ('q','s','f','l1','l2','lf')), slot INTEGER NOT NULL DEFAULT 0 CHECK (slot BETWEEN 0 AND 3),
    team_a TEXT, team_b TEXT, score_a INTEGER, score_b INTEGER, estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','en_curso','final')),
    ganador TEXT, updated_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (tournament_id, ronda, slot))`,
  `CREATE TRIGGER tm_avanza AFTER UPDATE ON tournament_matches FOR EACH ROW
    WHEN NEW.estado = 'final' AND NEW.ganador IS NOT NULL AND (OLD.estado <> 'final' OR OLD.ganador IS NOT NEW.ganador)
    BEGIN
      UPDATE tournament_matches SET team_a = CASE WHEN NEW.slot % 2 = 0 THEN NEW.ganador ELSE team_a END, team_b = CASE WHEN NEW.slot % 2 = 1 THEN NEW.ganador ELSE team_b END
        WHERE tournament_id = NEW.tournament_id AND ronda = 's' AND slot = NEW.slot / 2;
      UPDATE tournament_matches SET team_a = CASE WHEN NEW.slot = 0 THEN NEW.ganador ELSE team_a END, team_b = CASE WHEN NEW.slot = 1 THEN NEW.ganador ELSE team_b END
        WHERE tournament_id = NEW.tournament_id AND ronda = 'f' AND slot = 0;
    END`,
];

const SLUG = 'copa-vants';
export const enMinutos = (m) => new Date(Date.now() + m * 60000).toISOString().replace(/\.\d+Z$/, 'Z');
export const idEquipo = (n) => `0000000${n}-0000-4000-8000-000000000000`;
// Quien inscribió al equipo n.
export const capitan = (n) => ({ sub: 'google-oauth2|70' + n, name: 'Capi ' + n });

export async function prepararCopa(db, { equipos = 4, confirmados = equipos, empieza = enMinutos(30), estado = 'upcoming', listos = 0, plazas = 4, reglas = 'Dos por turno.\nSin trampas.' } = {}) {
  await db.prepare("INSERT INTO pt_torneos (id, slug, game_slug, nombre, estado, region, location_type, max_teams, starts_at, formato, reglas) VALUES ('t1', ?, 'valorant', 'Copa VANTS', ?, 'LATAM', 'online', ?, ?, '5v5', ?)")
    .bind(SLUG, estado, plazas, empieza, reglas).run();
  for (let n = 1; n <= equipos; n++) {
    await db.prepare('INSERT INTO tournament_teams (id, tournament_id, name, tag, captain, region, auth0_sub, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(idEquipo(n), SLUG, 'Equipo ' + n, 'E' + n, 'Capi ' + n, 'LATAM', capitan(n).sub, n <= confirmados ? 'confirmado' : 'pendiente', `2026-12-20 10:0${n}:00`).run();
  }
  if (listos) {
    await db.prepare('CREATE TABLE IF NOT EXISTS arena_torneo_asistencia (equipo TEXT PRIMARY KEY, hecho TEXT NOT NULL)').run();
    for (let n = 1; n <= listos; n++) await db.prepare("INSERT INTO arena_torneo_asistencia VALUES (?, '2027-01-01')").bind(idEquipo(n)).run();
  }
  return SLUG;
}

// `db()` da la base de la prueba, que existe después que los dobles.
export function montarCopa(int, db) {
  const avisos = []; // lo que vants-integraciones anuncia o escribe a los jugadores
  const cae = new Set();
  const deInt = int.fetch;
  const usuario = async (request) => {
    const r = await deInt(new Request(new URL('/auth/me', request.url), { headers: { authorization: request.headers.get('authorization') || '' } }));
    return r.status === 200 ? (await r.json()).user : null;
  };
  const admin = {
    async '/admin/torneo'(b) {
      const slug = b.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36);
      await db().prepare('INSERT INTO pt_torneos (id, slug, game_slug, nombre, descripcion, estado, region, location_type, max_teams, starts_at, formato, reglas) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(slug, slug, b.juego, b.nombre, b.descripcion, b.estado, b.region, 'online', b.max_teams, b.starts_at, b.formato, b.reglas).run();
      avisos.push(['todos', b.nombre]);
      return json({ ok: true, slug });
    },
    async '/admin/inscripcion'(b) {
      const r = await db().prepare('UPDATE tournament_teams SET status = ? WHERE id = ?').bind(b.status, b.id).run();
      if (!r.meta.changes) return json({ ok: false, error: 'no_encontrado' }, 404);
      if (b.status !== 'pendiente') avisos.push([b.id, b.status]);
      return json({ ok: true });
    },
  };
  int.fetch = async (request) => {
    const { pathname } = new URL(request.url);
    if (cae.has(pathname)) return new Response('caído', { status: 502 });
    const yo = pathname.startsWith('/admin/') || pathname === '/mis-inscripciones' ? await usuario(request) : null;
    if (pathname === '/mis-inscripciones') {
      if (!yo) return json({ ok: false, error: 'sin_sesion' }, 401);
      const { results } = await db().prepare('SELECT id, tournament_id AS slug, name, tag, status FROM tournament_teams WHERE auth0_sub = ?').bind(yo.sub).all();
      return json({ ok: true, inscripciones: results });
    }
    if (!Object.hasOwn(admin, pathname)) return deInt(request);
    return yo?.sub === DUENO.sub ? admin[pathname](await request.json()) : json({ ok: false, error: 'solo_owner' }, 403);
  };
  const deTorneo = (t) => ({
    slug: t.slug, nombre: t.nombre, descripcion: t.descripcion, game: { slug: t.game_slug, nombre: 'VALORANT' }, estado: t.estado, major: false, region: t.region, location_type: t.location_type,
    prize: null, fee: 0, max_teams: t.max_teams, starts_at: t.starts_at, ends_at: t.ends_at, logo_url: null, formato: t.formato, source: 'vants', is_demo: false,
  });
  async function plataforma(request) {
    const url = new URL(request.url);
    const todas = async (sql, ...v) => (await db().prepare(sql).bind(...v).all()).results;
    if (url.pathname === '/api/tournaments') {
      const estado = { archive: 'finished' }[url.searchParams.get('estado')] ?? url.searchParams.get('estado');
      return json({ ok: true, data: { items: (await todas('SELECT * FROM pt_torneos WHERE estado = ?', estado)).map(deTorneo) } });
    }
    if (url.pathname.startsWith('/api/tournaments/')) {
      const slug = url.pathname.split('/').pop();
      const [t] = await todas('SELECT * FROM pt_torneos WHERE slug = ?', slug);
      if (!t) return json({ ok: false }, 404);
      return json({ ok: true, data: { ...deTorneo(t), participantes: await todas("SELECT name, tag, region FROM tournament_teams WHERE tournament_id = ? AND status = 'confirmado' ORDER BY created_at", slug) } });
    }
    if (url.pathname === '/api/torneos/bracket') {
      const slug = url.searchParams.get('torneo');
      const [equipos, bracket] = [await todas("SELECT id, name, tag, status FROM tournament_teams WHERE tournament_id = ? AND status <> 'rechazado'", slug), await todas('SELECT * FROM tournament_matches WHERE tournament_id = ?', slug)];
      return json({ ok: true, equipos, bracket });
    }
    if (url.pathname === '/api/matches') return json({ ok: true, data: { items: [] } });
    return new Response('antigua');
  }
  return { avisos, cae, plataforma, crear: async () => { for (const s of ESQUEMA) await db().prepare(s).run(); } };
}
