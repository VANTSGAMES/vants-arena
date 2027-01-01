// La ficha pública de cada jugador: su dirección (vants.cc/u/<alias>), su frase, su país y su portada, y todo lo que se
// enseña de él. La usan su propio perfil y el que ven los demás.
// - /api/arena/ficha, con sesión: GET (la suya; se crea la primera vez) y POST /guardar y /portada.
// - GET /api/arena/jugador/<alias o pid>, sin sesión: la que ve cualquiera.
// - GET /api/arena/portada/<pid>-<versión>: la imagen que subió.
//
// El `pid` es el identificador público de una cuenta de VANTS: la huella de su `sub`. Cada cuenta tiene su ficha y nunca la
// comparte, aunque vants-integraciones junte a las que tienen un mismo vínculo (integraciones/src/perfiles.js): puede ser de otra
// persona que entró en el mismo ordenador. arena_accesos dice de qué cuenta es cada ficha. Sus cuentas, FACEIT, Fortnite, equipos y clips son de otros servicios (src/ficha-servicio.js) y las
// partidas y los logros, de D1. Nunca sale un `sub`, un correo ni el identificador de Discord, y los logros e insignias
// antiguos que también manda vants-integraciones no se miran.
import { COMUNIDAD, jugadorValorant, TABLA_VALORANT } from "./valorant.js";
import { TABLA_TORNEOS } from "./progreso-vants.js";
import { esPais } from "../public/arena/paises.js";
import { campo, fallo, leerConImagen, leerCuerpo, pedirServicio, repartir } from "./acciones.js";
import { crearTablasComunidad, mudarComunidad } from "./comunidad-tablas.js";
import { canalDe, estaCompleta, numero, paisDe, perfilPublico, preguntar, redesDe } from "./ficha-servicio.js";
import { json } from "./http.js";
import { sha16 } from "./huella.js";
import { deArena } from "./ficha-partidas.js";
import { asegurarTablas as tablasDeLogros, tocaRevisar } from "./logros.js";
import { esDelDueno, esDueno } from "./nombres.js";
import { texto } from "./torneos.js";
import { identidadVisible, jugadorConSesion } from "./yo.js";

const INT = "https://int.vants.cc";
const PID = /^[0-9a-f]{16}$/;
const ALIAS = /^[a-z0-9](?:[a-z0-9-]{1,22}[a-z0-9])$/;
// Direcciones que parecerían de VANTS: solo para el dueño.
const RESERVADOS = new Set(["vants", "vantsgg", "vants-gg", "vants-team", "arena", "admin", "administrador", "soporte", "staff", "moderador", "oficial", "ceo", "fundador"]);
const esReservado = (alias) => RESERVADOS.has(alias) || esDelDueno(alias);
// Portadas de VANTS (public/ui). La primera es la de quien no ha elegido.
export const PORTADAS = ["venue", "arena", "core", "masters", "store"];
const FRASE_MAX = 120;
const FRASE_FUNDADOR = "CEO & Founder at VANTS.";
const IMAGEN_MAX = 400_000; // caracteres en base64
const VALE_MS = 60000; // lo que se tarda en volver a preguntar por alguien
const PLANES = ["pro", "creator", "socio"];
const TABLAS = [
  TABLA_TORNEOS,
  TABLA_VALORANT,
  `CREATE TABLE IF NOT EXISTS arena_fichas (
    pid TEXT PRIMARY KEY, alias TEXT NOT NULL UNIQUE, nick TEXT NOT NULL, foto TEXT, frase TEXT, pais TEXT, portada TEXT,
    oculta INTEGER NOT NULL DEFAULT 0, fundador INTEGER NOT NULL DEFAULT 0, plan TEXT, plan_hasta TEXT,
    publico TEXT NOT NULL DEFAULT '{}', creada TEXT NOT NULL, actualizada TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS arena_accesos (sub TEXT PRIMARY KEY, pid TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS arena_accesos_pid ON arena_accesos (pid)`,
  `CREATE TABLE IF NOT EXISTS arena_portadas (pid TEXT PRIMARY KEY, version TEXT NOT NULL, tipo TEXT NOT NULL, datos TEXT NOT NULL)`,
  // Quién ganó cada copa terminada y qué equipos la jugaron: no cambia, así que se pregunta una vez (src/ficha-servicio.js).
];
let listas = null;
export function asegurarTablas(env) {
  listas ||= tablasDeLogros(env)
    .then(() => env.DB.batch([...TABLAS.map((sql) => env.DB.prepare(sql)), ...crearTablasComunidad(env)]))
    .catch((e) => {
      listas = null;
      throw e;
    });
  return listas;
}

const https = (v) => (typeof v === "string" && v.startsWith("https://") && v.length <= 500 ? v : null);

// ── Dirección ──
const aAlias = (nick) =>
  String(nick).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 20).replace(/-+$/, "");
const valeAlias = (a) => ALIAS.test(a) && !PID.test(a);

// Alta con la primera dirección libre: jhoan, jhoan-2, jhoan-3… El UNIQUE decide si dos entran a la vez.
async function crear(env, pid, { nick, foto, fundador }, ahora) {
  const base = valeAlias(aAlias(nick)) ? aAlias(nick) : "jugador-" + pid.slice(0, 6);
  const cogidos = new Set((await env.DB.prepare("SELECT alias FROM arena_fichas WHERE alias = ?1 OR alias LIKE ?1 || '-%'").bind(base).all()).results.map((f) => f.alias));
  if (esReservado(base) && !fundador) cogidos.add(base);
  for (let n = 1, intentos = 0; intentos < 5; n++) {
    const alias = n === 1 ? base : `${base}-${n}`;
    if (cogidos.has(alias)) continue;
    intentos++;
    const r = await env.DB.prepare("INSERT OR IGNORE INTO arena_fichas (pid, alias, nick, foto, fundador, creada, actualizada) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)")
      .bind(pid, alias, nick, foto, fundador ? 1 : 0, ahora).run();
    if (r.meta.changes) return;
    if (await filaDe(env, pid)) return; // la acaba de crear otra petición suya
  }
  throw new Error("sin dirección libre para " + base);
}

const filaDe = (env, pid) => env.DB.prepare("SELECT * FROM arena_fichas WHERE pid = ?").bind(pid).first();

// Quién es: su pid. Si su ficha tenía otro (el que compartía con una cuenta vinculada), se la lleva, salvo que sea de alguien.
async function reconocer(env, sub) {
  const antes = (await env.DB.prepare("SELECT pid FROM arena_accesos WHERE sub = ?").bind(sub).first())?.pid ?? null;
  const pid = await sha16(sub);
  if (pid === antes) return pid;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO arena_accesos (sub, pid) VALUES (?1, ?2) ON CONFLICT(sub) DO UPDATE SET pid = excluded.pid").bind(sub, pid),
    ...(antes
      ? [
          ...["arena_fichas", "arena_portadas"].map((tabla) =>
            env.DB.prepare(`UPDATE ${tabla} SET pid = ?2 WHERE pid = ?1 AND NOT EXISTS (SELECT 1 FROM ${tabla} WHERE pid = ?2)
              AND NOT EXISTS (SELECT 1 FROM arena_accesos WHERE pid = ?1)`).bind(antes, pid)),
          ...mudarComunidad(env, antes, pid),
        ]
      : []),
  ]);
  return pid;
}

// La ficha del jugador con sesión, creada si hace falta y con su nombre y su foto de ahora.
async function asegurar(env, sub, { nick, foto }) {
  await asegurarTablas(env);
  const pid = await reconocer(env, sub);
  const fundador = esDueno(env, pid) ? 1 : 0;
  const ahora = new Date().toISOString();
  let fila = await filaDe(env, pid);
  if (!fila) {
    await crear(env, pid, { nick, foto, fundador }, ahora);
    fila = await filaDe(env, pid);
  } else if (fila.nick !== nick || fila.foto !== foto || fila.fundador !== fundador) {
    await env.DB.prepare("UPDATE arena_fichas SET nick = ?2, foto = ?3, fundador = ?4, actualizada = ?5 WHERE pid = ?1").bind(pid, nick, foto, fundador, ahora).run();
    fila = { ...fila, nick, foto, fundador };
  }
  return fila;
}

// La de quien hace la petición, para lo que solo necesita saber quién es (el chat). Su nombre y su foto ya se ponen al día al
// entrar en la web (/yo).
export async function fichaDeSesion(request, env) {
  const user = await jugadorConSesion(request, env);
  await asegurarTablas(env);
  return (
    (await env.DB.prepare("SELECT f.* FROM arena_accesos a JOIN arena_fichas f ON f.pid = a.pid WHERE a.sub = ?").bind(user.sub).first()) ??
    asegurar(env, user.sub, await identidadVisible(env, request, user))
  );
}

// ── Lo que se enseña ──
const publicoDe = (fila) => JSON.parse(fila?.publico || "{}");
const fraseDe = (fila) => fila.frase ?? (fila.fundador ? FRASE_FUNDADOR : "");
// El dueño de VANTS los tiene todos.
const planDe = (fila) => (fila.fundador ? "socio" : fila.plan && (!fila.plan_hasta || fila.plan_hasta > new Date().toISOString()) ? fila.plan : null);
const portadaDe = (fila) => {
  const p = fila?.portada ?? "";
  if (p.startsWith("propia:")) return `/api/arena/portada/${fila.pid}-${p.slice(7)}`;
  return `/ui/${PORTADAS.includes(p) ? p : PORTADAS[0]}.webp`;
};
// Lo que ve su dueño en Configuración. `amigos`, si los enseña.
const ensenaAmigos = async (env, pid) => !(await env.DB.prepare("SELECT 1 FROM arena_sin_amigos WHERE pid = ?").bind(pid).first());
const editable = (fila, amigos) => ({
  alias: fila.alias, frase: fraseDe(fila), pais: fila.pais, portada: fila.portada?.startsWith("propia:") ? "propia" : fila.portada, oculta: fila.oculta === 1, amigos,
});

// Para /api/arena/yo: lo justo para pintar la cabecera del perfil sin esperar, y si le esperan solicitudes de amistad.
export async function resumenDeFicha(env, user, identidad) {
  const fila = await asegurar(env, user.sub, identidad);
  const p = publicoDe(fila);
  const ahora = Date.now();
  const [, cuentas] = await env.DB.batch([
    env.DB.prepare("INSERT INTO arena_vistos (pid, visto) VALUES (?1, ?2) ON CONFLICT(pid) DO UPDATE SET visto = excluded.visto WHERE visto < ?3")
      .bind(fila.pid, new Date(ahora).toISOString(), new Date(ahora - 300000).toISOString()),
    env.DB.prepare(`SELECT (SELECT COUNT(*) FROM arena_amistades WHERE estado = 'amigos' AND (de = ?1 OR para = ?1)) AS amigos,
      (SELECT COUNT(*) FROM arena_amistades WHERE estado = 'pedida' AND para = ?1 AND NOT EXISTS (SELECT 1 FROM arena_bloqueos WHERE pid = ?1 AND bloqueado = de)) AS solicitudes`).bind(fila.pid),
  ]);
  return {
    alias: fila.alias, frase: fraseDe(fila), pais: fila.pais ?? p.pais ?? null, portada: portadaDe(fila), desde: p.desde ?? fila.creada.slice(0, 10),
    creador: !!p.creador, fundador: fila.fundador === 1, plan: planDe(fila), ...cuentas.results[0],
  };
}

// Todo lo que se enseña de él. Lo de otros servicios sale de lo guardado, sin esperar a nadie; se les vuelve a preguntar si no
// hay nada, o si tiene más de `cada` ms. `alDia` dice si lo que va es reciente, y `sinRespuesta`, que falta por saberse.
async function componer(env, pid, fila, { cada = Infinity, miembro } = {}) {
  const deValorant = miembro ?? jugadorValorant(env, pid).catch(() => undefined);
  const arena = deArena(env, pid);
  let publico = publicoDe(fila);
  let perfil = null;
  if (!estaCompleta(publico) || !(Date.now() - Date.parse(publico.cuando) < cada)) {
    ({ publico, perfil } = await preguntar(env, pid, publico));
    if (!fila && !perfil) return null;
    // Solo si nadie lo ha cambiado mientras tanto (otra visita, o su dueño al ocultar un clip).
    if (fila) await env.DB.prepare("UPDATE arena_fichas SET publico = ?2 WHERE pid = ?1 AND publico = ?3").bind(pid, JSON.stringify(publico), fila.publico).run();
  }
  const miRango = await deValorant;
  const valorant = miRango?.valorant;
  return {
    jugador: {
      ...(valorant && { valorant }),
      alias: fila?.alias ?? null, pid, nick: fila?.nick ?? texto(perfil.nick, 40) ?? "Jugador", foto: fila ? fila.foto : https(perfil.avatar),
      frase: fila ? fraseDe(fila) : esDueno(env, pid) ? FRASE_FUNDADOR : "", pais: fila?.pais ?? publico.pais ?? null, portada: portadaDe(fila),
      fundador: fila ? fila.fundador === 1 : esDueno(env, pid), plan: fila ? planDe(fila) : null, desde: publico.desde ?? fila?.creada.slice(0, 10) ?? null,
      creador: publico.creador ?? null, redes: publico.redes ?? [],
    },
    faceit: publico.faceit ?? null,
    fortnite: publico.fortnite ?? null,
    equipos: publico.equipos ?? [],
    clips: publico.clips ?? [],
    ...(await arena),
    alDia: Date.now() - Date.parse(publico.cuando) < VALE_MS,
    ...(!estaCompleta(publico) && { sinRespuesta: true }),
    ...(miRango === undefined && { rangoSinRespuesta: true }),
  };
}

// La tarjeta de un jugador: lo que se ve al pasar por encima de su nombre. Si tiene el perfil oculto, solo el nombre y la foto,
// que ya se ven donde sale; y si aún no ha entrado en la web nueva, lo que sabe vants-integraciones de él.
export async function tarjetaDe(env, quien) {
  let id = quien.toLowerCase();
  if (COMUNIDAD.test(id)) {
    await asegurarTablas(env);
    const miembro = await jugadorValorant(env, id);
    if (!miembro || miembro.soloDiscord) return miembro ?? null;
    id = miembro.pid;
  }
  const porPid = PID.test(id);
  if (!porPid && !ALIAS.test(id)) return null;
  await asegurarTablas(env);
  const fila = await env.DB.prepare(`SELECT f.*, (SELECT COUNT(*) FROM arena_seguidos WHERE seguido = f.pid) AS seguidores FROM arena_fichas f WHERE f.${porPid ? "pid" : "alias"} = ?`).bind(id).first();
  if (fila?.oculta) return porPid ? { pid: fila.pid, nick: fila.nick, foto: fila.foto, oculta: true } : null;
  if (fila) {
    const p = publicoDe(fila);
    return {
      pid: fila.pid, alias: fila.alias, nick: fila.nick, foto: fila.foto, pais: fila.pais ?? p.pais ?? null, nivel: p.nivel ?? null, fundador: fila.fundador === 1,
      plan: planDe(fila), creador: p.creador ?? null, seguidores: fila.seguidores,
    };
  }
  const perfil = porPid ? (await perfilPublico(env, id)).perfil : null;
  if (!perfil) return null;
  return {
    pid: id, alias: null, nick: texto(perfil.nick, 40) ?? "Jugador", foto: https(perfil.avatar), pais: paisDe(perfil), nivel: numero(perfil.faceit?.nivel, 10) || null,
    fundador: esDueno(env, id), plan: null, creador: canalDe(redesDe(perfil)), seguidores: 0,
  };
}

// Jugadores por su nombre o su dirección, primero los que empiezan así. Los que tienen el perfil oculto no salen.
export async function buscarJugadores(env, q) {
  await asegurarTablas(env);
  const como = (v) => v.replace(/[\\%_]/g, "\\$&");
  const alias = aAlias(q);
  const { results } = await env.DB.prepare(
    `SELECT pid, alias, nick, foto, pais FROM arena_fichas
      WHERE oculta = 0 AND (nick LIKE '%' || ?1 || '%' ESCAPE '\\' OR (?2 <> '' AND alias LIKE '%' || ?2 || '%' ESCAPE '\\'))
      ORDER BY nick LIKE ?1 || '%' ESCAPE '\\' DESC, length(nick), nick LIMIT 8`,
  ).bind(como(q), como(alias)).all();
  return results;
}

// ── Rutas ──
// `ahora`: que se pregunte otra vez por él. La web pinta lo guardado y lo pide después.
export async function leerJugador(env, quien, { ahora = false } = {}) {
  const nadie = (error = "no_encontrado") => json({ ok: false, error }, 404);
  // Los que valen no llevan nada que decodificar.
  let id = quien.toLowerCase();
  let miembro;
  if (COMUNIDAD.test(id)) {
    await asegurarTablas(env);
    miembro = await jugadorValorant(env, id);
    if (!miembro) return nadie();
    if (miembro.soloDiscord) return json({ ok: true, jugador: miembro, alDia: true });
    id = miembro.pid;
  }
  if (!PID.test(id) && !ALIAS.test(id)) return nadie();
  await asegurarTablas(env);
  const fila = await env.DB.prepare(`SELECT * FROM arena_fichas WHERE ${PID.test(id) ? "pid" : "alias"} = ?`).bind(id).first();
  if (fila?.oculta) return nadie("perfil_oculto");
  if (!fila && !PID.test(id)) return nadie();
  const d = await componer(env, fila?.pid ?? id, fila, { miembro, cada: ahora ? VALE_MS : Infinity });
  if (!d) return nadie();
  return new Response(JSON.stringify({ ok: true, ...d }), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": d.alDia && !miembro ? "public, max-age=60" : "no-store" },
  });
}

export async function servirPortada(env, clave) {
  const m = clave.match(/^([0-9a-f]{16})-([0-9a-z]{1,20})$/);
  await asegurarTablas(env);
  const p = m && (await env.DB.prepare("SELECT tipo, datos FROM arena_portadas WHERE pid = ? AND version = ?").bind(m[1], m[2]).first());
  if (!p) return json({ ok: false, error: "no_encontrado" }, 404);
  return new Response(Uint8Array.from(atob(p.datos), (c) => c.charCodeAt(0)), {
    headers: { "Content-Type": p.tipo, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
}

// Quién es, con su nombre, su foto y su plan.
async function suFicha(request, env) {
  const user = await jugadorConSesion(request, env);
  const oNull = (e) => (e.status === 401 ? Promise.reject(e) : null);
  const [identidad, membresia] = await Promise.all([
    identidadVisible(env, request, user),
    pedirServicio(env.VANTS_INT, INT + "/membresia", request, { espera: 5000 }).catch(oNull),
  ]);
  let fila = await asegurar(env, user.sub, identidad);
  // El plan que el servicio da por ser el dueño es solo suyo (`planDe`).
  const plan = membresia ? (membresia.activo === true && PLANES.includes(membresia.plan) && membresia.origen !== "owner" ? membresia.plan : null) : fila.plan;
  const caduca = Date.parse(String(membresia?.caduca ?? "").replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/, "$1T$2Z"));
  const hasta = membresia ? (plan && !Number.isNaN(caduca) ? new Date(caduca).toISOString() : null) : fila.plan_hasta;
  if (plan !== fila.plan || hasta !== fila.plan_hasta) {
    await env.DB.prepare("UPDATE arena_fichas SET plan = ?2, plan_hasta = ?3 WHERE pid = ?1").bind(fila.pid, plan, hasta).run();
    fila = { ...fila, plan, plan_hasta: hasta };
  }
  return { user, fila };
}

async function leer(request, env) {
  const { user, fila } = await suFicha(request, env);
  const [d, revisar] = await Promise.all([componer(env, fila.pid, fila, { cada: 0 }), tocaRevisar(env, user.sub)]);
  return { ficha: editable(fila, d.amigos !== null), revisar, ...d };
}

const limpiarFrase = (v) => v.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "").replace(/[\p{Cc}\s]+/gu, " ").trim();

const acciones = {
  async guardar(request, env) {
    const c = await leerCuerpo(request);
    const { fila } = await suFicha(request, env);
    const cambios = {};
    if (c.alias !== undefined) {
      const alias = campo(c.alias, 60).toLowerCase();
      if (!valeAlias(alias)) fallo(400, "alias_invalido");
      if (esReservado(alias) && !fila.fundador) fallo(409, "alias_reservado");
      cambios.alias = alias;
    }
    if (c.frase !== undefined) {
      if (typeof c.frase !== "string") fallo(400, "datos_invalidos");
      cambios.frase = limpiarFrase(c.frase);
      if ([...cambios.frase].length > FRASE_MAX) fallo(400, "frase_larga");
    }
    if (c.pais !== undefined) cambios.pais = c.pais === null || esPais(c.pais) ? c.pais : fallo(400, "pais_invalido");
    if (c.portada !== undefined) cambios.portada = c.portada === null || PORTADAS.includes(c.portada) ? c.portada : fallo(400, "portada_invalida");
    if (c.oculta !== undefined) cambios.oculta = typeof c.oculta === "boolean" ? Number(c.oculta) : fallo(400, "datos_invalidos");
    const campos = Object.keys(cambios);
    if (c.amigos !== undefined && typeof c.amigos !== "boolean") fallo(400, "datos_invalidos");
    if (!campos.length && c.amigos === undefined) fallo(400, "datos_invalidos");
    if (c.amigos !== undefined) {
      await env.DB.prepare(c.amigos ? "DELETE FROM arena_sin_amigos WHERE pid = ?" : "INSERT OR IGNORE INTO arena_sin_amigos (pid) VALUES (?)").bind(fila.pid).run();
    }
    await env.DB.prepare(`UPDATE arena_fichas SET ${campos.map((k, i) => `${k} = ?${i + 3}, `).join("")}actualizada = ?2 WHERE pid = ?1`)
      .bind(fila.pid, new Date().toISOString(), ...Object.values(cambios)).run()
      .catch((e) => (/UNIQUE/.test(e.message) ? fallo(409, "alias_ocupado") : Promise.reject(e)));
    return { ficha: editable({ ...fila, ...cambios }, await ensenaAmigos(env, fila.pid)) };
  },

  async portada(request, env) {
    const { imagen } = await leerConImagen(request, IMAGEN_MAX);
    const { fila } = await suFicha(request, env);
    let portada = null;
    if (imagen) {
      const [, tipo, datos] = imagen.match(/^data:(image\/\w+);base64,(.+)$/);
      const version = Date.now().toString(36);
      portada = "propia:" + version;
      await env.DB.prepare("INSERT INTO arena_portadas (pid, version, tipo, datos) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(pid) DO UPDATE SET version = excluded.version, tipo = excluded.tipo, datos = excluded.datos")
        .bind(fila.pid, version, tipo, datos).run();
    } else {
      await env.DB.prepare("DELETE FROM arena_portadas WHERE pid = ?").bind(fila.pid).run();
    }
    await env.DB.prepare("UPDATE arena_fichas SET portada = ?2, actualizada = ?3 WHERE pid = ?1").bind(fila.pid, portada, new Date().toISOString()).run();
    return { ficha: editable({ ...fila, portada }, await ensenaAmigos(env, fila.pid)), imagen: portadaDe({ ...fila, portada }) };
  },
};

export const atenderFicha = (request, env, accion) => repartir(request, env, accion, { leer, acciones });
