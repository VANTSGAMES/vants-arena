// /api/arena/organizar — solo para el dueño de VANTS (src/nombres.js): llevar los torneos oficiales desde su ficha.
// - GET ?torneo=<slug>: quién ha pedido plaza, quién ha confirmado que está y el cuadro.
// - POST /abrir, /cambiar (de día, o cancelar), /equipo (dar o negar la plaza), /asistencia, /sortear y /resultado.
//
// Abrir un torneo y dar una plaza lo hace vants-integraciones, que además avisa a los jugadores. El cuadro se escribe aquí, en sus
// mismas tablas y con el identificador de cada equipo: de ahí salen el cuadro público y los créditos que reparte a quien gana.
//
// Un cruce nunca se cambia con UPDATE: se reemplaza la fila. El disparador `tm_avanza` de D1 no mira la ronda y, al acabar una
// semifinal, escribiría al ganador encima de los equipos de la primera.
import { campo, fallo, leerCuerpo, pedirServicio, repartir } from "./acciones.js";
import { sha16 } from "./huella.js";
import { esDueno } from "./nombres.js";
import { jugadorConSesion } from "./yo.js";

const INT = "https://int.vants.cc";
const RONDAS = ["q", "s", "f"];
const PRIMERA = { 2: "f", 4: "s", 8: "q" }; // con cuántos equipos se empieza en cada ronda
const ABIERTA_ANTES = 60 * 60 * 1000; // el capitán puede decir que su equipo está desde una hora antes

let tabla;
export function prepararAsistencia(env) {
  tabla ||= env.DB.prepare("CREATE TABLE IF NOT EXISTS arena_torneo_asistencia (equipo TEXT PRIMARY KEY, hecho TEXT NOT NULL)")
    .run()
    .catch((e) => {
      tabla = null;
      throw e;
    });
  return tabla;
}

const torneoDe = async (env, slug) =>
  (await env.DB.prepare("SELECT slug, game_slug AS juego, estado, starts_at AS empieza, max_teams AS plazas FROM pt_torneos WHERE slug = ?").bind(campo(slug, 140)).first()) ?? fallo(404, "torneo_no_existe");

async function situacion(env, slug) {
  await prepararAsistencia(env);
  const [torneo, { results: equipos }, { results: cuadro }] = await Promise.all([
    torneoDe(env, slug),
    env.DB.prepare(
      `SELECT t.id, t.name AS nombre, t.tag, t.captain AS capitan, t.auth0_sub AS sub, t.status AS estado, a.equipo IS NOT NULL AS listo
        FROM tournament_teams t LEFT JOIN arena_torneo_asistencia a ON a.equipo = t.id WHERE t.tournament_id = ? ORDER BY t.created_at, t.id`,
    ).bind(slug).all(),
    env.DB.prepare("SELECT * FROM tournament_matches WHERE tournament_id = ?").bind(slug).all(),
  ]);
  return { torneo, equipos, cuadro: cuadro.filter((c) => RONDAS.includes(c.ronda)).sort((x, y) => RONDAS.indexOf(x.ronda) - RONDAS.indexOf(y.ronda) || x.slot - y.slot) };
}

// Lo que ve quien organiza: nombres y perfiles, nunca la cuenta de nadie.
async function ver(env, slug) {
  const { torneo, equipos, cuadro } = await situacion(env, slug);
  const nombres = new Map(equipos.map((e) => [e.id, e.nombre]));
  return {
    estado: torneo.estado, empieza: torneo.empieza, plazas: torneo.plazas,
    equipos: await Promise.all(equipos.map(async ({ sub, listo, ...e }) => ({ ...e, listo: listo === 1, pid: sub ? await sha16(sub) : null }))),
    cuadro: cuadro.map((c) => ({
      ronda: c.ronda, slot: c.slot, a: nombres.get(c.team_a) ?? null, b: nombres.get(c.team_b) ?? null, puntosA: c.score_a, puntosB: c.score_b,
      ganador: !c.ganador ? null : c.ganador === c.team_a ? "a" : "b",
    })),
  };
}

const sinEmpezar = (torneo) => torneo.estado === "upcoming" || fallo(409, "torneo_empezado");

function fechaFutura(v) {
  const ms = typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) ? Date.parse(v) : NaN;
  return ms > Date.now() ? new Date(ms).toISOString().replace(/\.\d+Z$/, "Z") : fallo(400, "fecha_invalida");
}

function alAzar(lista) {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

const acciones = {
  async abrir(request, env) {
    const c = await leerCuerpo(request, 8000);
    const t = {
      nombre: campo(c.nombre, 60), juego: c.juego, max_teams: c.plazas, formato: campo(c.formato, 80),
      descripcion: campo(c.descripcion, 1000), reglas: campo(c.reglas, 4000), estado: "upcoming", region: "LATAM", fee: 0,
    };
    if (t.nombre.length < 3) fallo(400, "nombre_invalido");
    if (!["valorant", "cs2"].includes(t.juego)) fallo(400, "juego_invalido");
    if (!Object.hasOwn(PRIMERA, t.max_teams)) fallo(400, "plazas_invalidas");
    t.starts_at = fechaFutura(c.empieza);
    // Se anuncia a todos: un segundo toque no puede repetirlo.
    if (await env.DB.prepare("SELECT 1 FROM pt_torneos WHERE lower(nombre) = lower(?) AND estado IN ('upcoming', 'ongoing')").bind(t.nombre).first()) fallo(409, "ya_abierto");
    const { slug } = await pedirServicio(env.VANTS_INT, INT + "/admin/torneo", request, { cuerpo: t });
    return { torneo: slug };
  },

  async cambiar(request, env) {
    const c = await leerCuerpo(request);
    sinEmpezar(await torneoDe(env, c.torneo));
    await prepararAsistencia(env);
    const cambio = c.cancelar === true
      ? env.DB.prepare("UPDATE pt_torneos SET estado = 'cancelled', updated_at = datetime('now') WHERE slug = ? AND estado = 'upcoming'").bind(c.torneo)
      : env.DB.prepare("UPDATE pt_torneos SET starts_at = ?2, ends_at = NULL, updated_at = datetime('now') WHERE slug = ?1 AND estado = 'upcoming'").bind(c.torneo, fechaFutura(c.empieza));
    await env.DB.batch([cambio, env.DB.prepare("DELETE FROM arena_torneo_asistencia WHERE equipo IN (SELECT id FROM tournament_teams WHERE tournament_id = ?)").bind(c.torneo)]);
    return ver(env, c.torneo);
  },

  async equipo(request, env) {
    const c = await leerCuerpo(request);
    if (!["confirmado", "rechazado"].includes(c.estado)) fallo(400, "estado_invalido");
    const { torneo, equipos } = await situacion(env, c.torneo);
    const equipo = equipos.find((e) => e.id === c.equipo) ?? fallo(404, "equipo_no_existe");
    sinEmpezar(torneo);
    if (c.estado === "confirmado" && equipo.estado !== "confirmado" && torneo.plazas && equipos.filter((e) => e.estado === "confirmado").length >= torneo.plazas) fallo(409, "torneo_lleno");
    await pedirServicio(env.VANTS_INT, INT + "/admin/inscripcion", request, { cuerpo: { id: equipo.id, status: c.estado } });
    return ver(env, torneo.slug);
  },

  async asistencia(request, env) {
    const c = await leerCuerpo(request);
    const { torneo, equipos } = await situacion(env, c.torneo);
    const equipo = equipos.find((e) => e.id === c.equipo && e.estado === "confirmado") ?? fallo(404, "equipo_no_existe");
    sinEmpezar(torneo);
    await (c.listo === true
      ? env.DB.prepare("INSERT OR IGNORE INTO arena_torneo_asistencia (equipo, hecho) VALUES (?, datetime('now'))")
      : env.DB.prepare("DELETE FROM arena_torneo_asistencia WHERE equipo = ?")
    ).bind(equipo.id).run();
    return ver(env, torneo.slug);
  },

  async sortear(request, env) {
    const { torneo, equipos } = await situacion(env, (await leerCuerpo(request)).torneo);
    sinEmpezar(torneo);
    const listos = alAzar(equipos.filter((e) => e.estado === "confirmado" && e.listo === 1));
    const primera = PRIMERA[listos.length] ?? fallo(409, "faltan_equipos");
    const lote = [env.DB.prepare("DELETE FROM tournament_matches WHERE tournament_id = ?1 AND EXISTS (SELECT 1 FROM pt_torneos WHERE slug = ?1 AND estado = 'upcoming')").bind(torneo.slug)];
    for (let cruces = listos.length / 2, r = RONDAS.indexOf(primera); r < RONDAS.length; cruces /= 2, r++) {
      for (let slot = 0; slot < cruces; slot++) {
        const [a, b] = RONDAS[r] === primera ? [listos[slot * 2].id, listos[slot * 2 + 1].id] : [null, null];
        lote.push(env.DB.prepare(
          `INSERT INTO tournament_matches (id, tournament_id, game, ronda, slot, team_a, team_b)
            SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE EXISTS (SELECT 1 FROM pt_torneos WHERE slug = ?2 AND estado = 'upcoming')`,
        ).bind(crypto.randomUUID(), torneo.slug, torneo.juego, RONDAS[r], slot, a, b));
      }
    }
    lote.push(env.DB.prepare("UPDATE pt_torneos SET estado = 'ongoing', updated_at = datetime('now') WHERE slug = ? AND estado = 'upcoming'").bind(torneo.slug));
    if (!(await env.DB.batch(lote)).at(-1).meta.changes) fallo(409, "torneo_empezado");
    return ver(env, torneo.slug);
  },

  async resultado(request, env) {
    const c = await leerCuerpo(request);
    const { torneo, cuadro } = await situacion(env, c.torneo);
    const cruce = cuadro.find((x) => x.ronda === c.ronda && x.slot === c.slot) ?? fallo(404, "cruce_no_existe");
    if (!cruce.team_a || !cruce.team_b) fallo(409, "cruce_incompleto");
    const vale = (n) => Number.isInteger(n) && n >= 0 && n <= 99;
    if (!vale(c.puntosA) || !vale(c.puntosB) || c.puntosA === c.puntosB) fallo(400, "marcador_invalido");
    const ganador = c.puntosA > c.puntosB ? cruce.team_a : cruce.team_b;
    const cambian = [{ ...cruce, score_a: c.puntosA, score_b: c.puntosB, estado: "final", ganador }];
    const siguiente = cuadro.find((x) => x.ronda === RONDAS[RONDAS.indexOf(cruce.ronda) + 1] && x.slot === cruce.slot >> 1);
    if (siguiente && ganador !== cruce.ganador) {
      if (siguiente.estado === "final") fallo(409, "ronda_cerrada");
      cambian.push({ ...siguiente, [cruce.slot % 2 ? "team_b" : "team_a"]: ganador });
    }
    const lote = cambian.map((x) => env.DB.prepare(
      `INSERT OR REPLACE INTO tournament_matches (id, tournament_id, game, ronda, slot, team_a, team_b, score_a, score_b, estado, ganador, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    ).bind(x.id, x.tournament_id, x.game, x.ronda, x.slot, x.team_a, x.team_b, x.score_a, x.score_b, x.estado, x.ganador));
    if (cruce.ronda === "f") lote.push(env.DB.prepare("UPDATE pt_torneos SET estado = 'finished', updated_at = datetime('now') WHERE slug = ?").bind(torneo.slug));
    await env.DB.batch(lote);
    return ver(env, torneo.slug);
  },
};

// Del capitán, no de quien organiza: su equipo está y va a jugar. Lo atiende /api/arena/competir/asistencia (src/torneo.js).
export async function confirmarAsistencia(request, env) {
  const [{ sub }, { torneo: slug }] = await Promise.all([jugadorConSesion(request, env), leerCuerpo(request)]);
  const torneo = await torneoDe(env, slug);
  sinEmpezar(torneo);
  if (!(Date.parse(torneo.empieza) - ABIERTA_ANTES <= Date.now())) fallo(409, "asistencia_cerrada");
  await prepararAsistencia(env);
  const equipo = await env.DB.prepare("SELECT id FROM tournament_teams WHERE tournament_id = ? AND auth0_sub = ? AND status = 'confirmado'").bind(torneo.slug, sub).first();
  if (!equipo) fallo(403, "sin_plaza");
  await env.DB.prepare("INSERT OR IGNORE INTO arena_torneo_asistencia (equipo, hecho) VALUES (?, datetime('now'))").bind(equipo.id).run();
  return { listo: true };
}

// Lo que la ficha pública añade desde D1: las reglas y los equipos que han dicho que están.
export async function extrasDeTorneo(env, slug) {
  await prepararAsistencia(env);
  const [{ results: [fila] }, { results: listos }] = await env.DB.batch([
    env.DB.prepare("SELECT reglas FROM pt_torneos WHERE slug = ?").bind(slug),
    env.DB.prepare("SELECT t.name AS nombre FROM arena_torneo_asistencia a JOIN tournament_teams t ON t.id = a.equipo WHERE t.tournament_id = ?").bind(slug),
  ]);
  return { reglas: fila?.reglas || null, listos: new Set(listos.map((e) => e.nombre)) };
}

const soloDueno = (hacer) => async (request, env) => {
  const { sub } = await jugadorConSesion(request, env);
  return esDueno(env, await sha16(sub)) ? hacer(request, env) : fallo(403, "solo_organizador");
};
const leer = soloDueno((request, env) => ver(env, new URL(request.url).searchParams.get("torneo")));
const protegidas = Object.fromEntries(Object.entries(acciones).map(([nombre, hacer]) => [nombre, soloDueno(hacer)]));

export const atenderOrganizar = (request, env, accion) => repartir(request, env, accion, { leer, acciones: protegidas });
