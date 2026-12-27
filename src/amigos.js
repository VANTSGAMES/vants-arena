// Amigos y seguidos. /api/arena/amigos, con sesión: GET (amigos, solicitudes, a quién sigues y a quién bloqueas) y POST /pedir, /aceptar, /quitar
// (también rechaza y retira una solicitud) y /seguir, que responden con la relación que queda.
// GET /api/arena/tarjeta/<alias o pid>: la tarjeta de un jugador, con o sin sesión; con ella, también lo que tienes con él.
// GET /api/arena/buscar?q=: jugadores por su nombre o su dirección.
//
// A quien bloqueas no le llega ningún aviso: su solicitud le sale como enviada, pero tú no la ves.
import { fallo, leerCuerpo, repartir } from "./acciones.js";
import { canalPrivado } from "./comunidad-tablas.js";
import { buscarJugadores, fichaDeSesion, tarjetaDe } from "./fichas.js";
import { json } from "./http.js";

const PID = /^[0-9a-f]{16}$/;
const PENDIENTES = 50; // solicitudes enviadas sin contestar a la vez
const LISTA = 500;

const PAREJA = "((de = ?1 AND para = ?2) OR (de = ?2 AND para = ?1))";
const publico = (cuerpo) =>
  new Response(JSON.stringify({ ok: true, ...cuerpo }), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60", Vary: "Authorization" } });

async function relacionCon(env, yo, pid) {
  if (yo === pid) return { amistad: null, sigue: false, propia: true };
  const r = await env.DB.prepare(
    `SELECT (SELECT CASE WHEN estado = 'amigos' THEN 'amigos' WHEN de = ?1 THEN 'enviada' ELSE 'recibida' END FROM arena_amistades WHERE ${PAREJA} LIMIT 1) AS amistad,
      EXISTS (SELECT 1 FROM arena_seguidos WHERE pid = ?1 AND seguido = ?2) AS sigue, EXISTS (SELECT 1 FROM arena_bloqueos WHERE pid = ?1 AND bloqueado = ?2) AS bloqueado`,
  ).bind(yo, pid).first();
  return { amistad: r.bloqueado ? null : r.amistad, sigue: r.sigue === 1, ...(r.amistad === "amigos" && { canal: canalPrivado(yo, pid) }), ...(r.bloqueado && { bloqueado: true }) };
}

const quien = (f) => ({ pid: f.pid, alias: f.oculta ? null : f.alias, nick: f.nick, foto: f.foto });

async function leer(request, env) {
  const yo = await fichaDeSesion(request, env);
  const [amistades, seguidos, bloqueados] = await env.DB.batch([
    env.DB.prepare(
      `SELECT f.pid, f.alias, f.nick, f.foto, f.oculta, a.estado, a.de, v.visto
        FROM arena_amistades a JOIN arena_fichas f ON f.pid = CASE a.de WHEN ?1 THEN a.para ELSE a.de END LEFT JOIN arena_vistos v ON v.pid = f.pid
        WHERE (a.de = ?1 OR a.para = ?1) AND NOT EXISTS (SELECT 1 FROM arena_bloqueos WHERE pid = ?1 AND bloqueado = f.pid)
        ORDER BY v.visto DESC, f.nick LIMIT ${LISTA}`,
    ).bind(yo.pid),
    env.DB.prepare(`SELECT f.pid, f.alias, f.nick, f.foto, f.oculta FROM arena_seguidos s JOIN arena_fichas f ON f.pid = s.seguido WHERE s.pid = ? ORDER BY s.creado DESC LIMIT ${LISTA}`).bind(yo.pid),
    env.DB.prepare(`SELECT b.bloqueado AS pid, COALESCE(f.nick, 'Jugador') AS nick FROM arena_bloqueos b LEFT JOIN arena_fichas f ON f.pid = b.bloqueado WHERE b.pid = ? ORDER BY b.creado DESC LIMIT ${LISTA}`).bind(yo.pid),
  ]);
  const con = (sirve) => amistades.results.filter(sirve);
  return {
    amigos: con((a) => a.estado === "amigos").map((a) => ({ ...quien(a), visto: a.visto, canal: canalPrivado(yo.pid, a.pid) })),
    recibidas: con((a) => a.estado === "pedida" && a.de !== yo.pid).map(quien),
    enviadas: con((a) => a.estado === "pedida" && a.de === yo.pid).map(quien),
    siguiendo: seguidos.results.map(quien),
    bloqueados: bloqueados.results,
  };
}

// Quién lo pide, con quién y el cuerpo de la petición.
async function conQuien(request, env) {
  const c = await leerCuerpo(request);
  const yo = await fichaDeSesion(request, env);
  if (typeof c.pid !== "string" || !PID.test(c.pid) || c.pid === yo.pid) fallo(400, "datos_invalidos");
  return { c, yo: yo.pid, pid: c.pid };
}
const existe = async (env, pid) => (await env.DB.prepare("SELECT 1 FROM arena_fichas WHERE pid = ?").bind(pid).first()) ?? fallo(404, "jugador_no_existe");
const noBloqueado = async (env, yo, pid) => {
  if ((await relacionCon(env, yo, pid)).bloqueado) fallo(409, "bloqueado");
};

const acciones = {
  async pedir(request, env) {
    const { yo, pid } = await conQuien(request, env);
    await existe(env, pid);
    await noBloqueado(env, yo, pid);
    await env.DB.batch([
      // Si ya se la había pedido a él, quedan como amigos.
      env.DB.prepare("UPDATE arena_amistades SET estado = 'amigos' WHERE de = ?2 AND para = ?1 AND estado = 'pedida'").bind(yo, pid),
      env.DB.prepare(
        `INSERT INTO arena_amistades (de, para, estado, creada) SELECT ?1, ?2, 'pedida', ?3
          WHERE NOT EXISTS (SELECT 1 FROM arena_amistades WHERE ${PAREJA}) AND (SELECT COUNT(*) FROM arena_amistades WHERE de = ?1 AND estado = 'pedida') < ${PENDIENTES}`,
      ).bind(yo, pid, new Date().toISOString()),
    ]);
    const relacion = await relacionCon(env, yo, pid);
    return relacion.amistad ? { relacion } : fallo(409, "demasiadas_solicitudes");
  },

  async aceptar(request, env) {
    const { yo, pid } = await conQuien(request, env);
    await noBloqueado(env, yo, pid);
    await env.DB.prepare("UPDATE arena_amistades SET estado = 'amigos' WHERE de = ?2 AND para = ?1").bind(yo, pid).run();
    const relacion = await relacionCon(env, yo, pid);
    return relacion.amistad === "amigos" ? { relacion } : fallo(409, "sin_solicitud");
  },

  async quitar(request, env) {
    const { yo, pid } = await conQuien(request, env);
    await env.DB.prepare(`DELETE FROM arena_amistades WHERE ${PAREJA}`).bind(yo, pid).run();
    return { relacion: await relacionCon(env, yo, pid) };
  },

  async seguir(request, env) {
    const { c, yo, pid } = await conQuien(request, env);
    if (typeof c.seguir !== "boolean") fallo(400, "datos_invalidos");
    if (c.seguir) {
      await existe(env, pid);
      await noBloqueado(env, yo, pid);
      await env.DB.prepare("INSERT OR IGNORE INTO arena_seguidos (pid, seguido, creado) SELECT ?1, ?2, ?3 WHERE NOT EXISTS (SELECT 1 FROM arena_bloqueos WHERE pid = ?2 AND bloqueado = ?1)")
        .bind(yo, pid, new Date().toISOString()).run();
    } else await env.DB.prepare("DELETE FROM arena_seguidos WHERE pid = ? AND seguido = ?").bind(yo, pid).run();
    return { relacion: await relacionCon(env, yo, pid) };
  },
};

export const atenderAmigos = (request, env, accion) => repartir(request, env, accion, { leer, acciones });

export async function leerTarjeta(request, env, quienEs) {
  const jugador = await tarjetaDe(env, quienEs);
  if (!jugador) return json({ ok: false, error: "no_encontrado" }, 404);
  // Con una sesión que no vale se ve como sin ella.
  if (jugador.soloDiscord) return json({ ok: true, jugador });
  const yo = request.headers.has("Authorization") ? await fichaDeSesion(request, env).catch(() => null) : null;
  if (yo) return json({ ok: true, jugador, relacion: await relacionCon(env, yo.pid, jugador.pid) });
  return quienEs.startsWith("valorant-") ? json({ ok: true, jugador }) : publico({ jugador });
}

export async function buscar(env, q) {
  const texto = (q ?? "").trim();
  if ([...texto].length < 2 || texto.length > 40) return json({ ok: false, error: "busqueda_invalida" }, 400);
  return publico({ jugadores: await buscarJugadores(env, texto) });
}
