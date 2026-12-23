// La ficha pública de cada jugador: su dirección (vants.cc/u/<alias>), su frase, su país y su portada, y todo lo que se
// enseña de él. La usan su propio perfil y el que ven los demás.
// - /api/arena/ficha, con sesión: GET (la suya; se crea la primera vez) y POST /guardar y /portada.
// - GET /api/arena/jugador/<alias o pid>, sin sesión: la que ve cualquiera.
// - GET /api/arena/portada/<pid>-<versión>: la imagen que subió.
//
// El `pid` es el identificador público de una persona en VANTS (la huella de su acceso principal, integraciones/src/
// perfiles.js); quien aún no lo tiene usa la huella del suyo, que es la que le tocará. arena_accesos dice qué accesos son
// de la misma persona. De /u/<pid> de vants-integraciones se leen sus cuentas, FACEIT, equipos y clips, y de
// /allstar/comunidad los que tiene en Allstar; las partidas, los logros y las copas salen de D1. Nunca sale un `sub`, un correo ni el identificador de Discord, y los logros e insignias
// antiguos que también manda ese servicio no se miran.
import { LOGROS } from "../public/arena/logros-catalogo.js";
import { esPais } from "../public/arena/paises.js";
import { campo, fallo, leerConImagen, leerCuerpo, pedirServicio, repartir } from "./acciones.js";
import { crearTablasComunidad, mudarComunidad } from "./comunidad-tablas.js";
import { logo } from "./equipos.js";
import { clip, clipAllstar, leer as leerServicio, porFecha } from "./highlights.js";
import { json } from "./http.js";
import { sha16 } from "./huella.js";
import { asegurarTablas as tablasDeLogros, mapaDe, tocaRevisar } from "./logros.js";
import secretos from "./logros-secretos.js";
import { leerLista, texto } from "./torneos.js";
import { identidadVisible, jugadorConSesion } from "./yo.js";

const INT = "https://int.vants.cc";
const PID = /^[0-9a-f]{16}$/;
const ALIAS = /^[a-z0-9](?:[a-z0-9-]{1,22}[a-z0-9])$/;
// Direcciones que parecerían de VANTS: solo para el dueño.
const RESERVADOS = new Set(["vants", "vantsgg", "vants-gg", "vants-team", "arena", "admin", "administrador", "soporte", "staff", "moderador", "oficial", "ceo", "fundador"]);
// Portadas de VANTS (public/ui). La primera es la de quien no ha elegido.
export const PORTADAS = ["venue", "arena", "core", "masters", "store"];
const FRASE_MAX = 120;
const FRASE_FUNDADOR = "CEO & Founder at VANTS.";
const IMAGEN_MAX = 400_000; // caracteres en base64
const PARTIDAS = 30;
const PLANES = ["pro", "creator", "socio"];
const TOTALES = [
  "partidas", "victorias", "nivel", "elo", "kd", "adr", "cabezaMedia", "racha", "bajas", "cabezas", "asistencias", "mvps", "dobles", "triples",
  "cuatros", "aces", "unoContraUno", "unoContraDos", "entradas", "maxBajas", "maxAdr",
];
const DE_CATALOGO = new Set(LOGROS.map((l) => l.id));
const SECRETOS = new Set(secretos.map((l) => l.id));

const TABLAS = [
  `CREATE TABLE IF NOT EXISTS arena_fichas (
    pid TEXT PRIMARY KEY, alias TEXT NOT NULL UNIQUE, nick TEXT NOT NULL, foto TEXT, frase TEXT, pais TEXT, portada TEXT,
    oculta INTEGER NOT NULL DEFAULT 0, fundador INTEGER NOT NULL DEFAULT 0, plan TEXT, plan_hasta TEXT,
    publico TEXT NOT NULL DEFAULT '{}', creada TEXT NOT NULL, actualizada TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS arena_accesos (sub TEXT PRIMARY KEY, pid TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS arena_accesos_pid ON arena_accesos (pid)`,
  `CREATE TABLE IF NOT EXISTS arena_portadas (pid TEXT PRIMARY KEY, version TEXT NOT NULL, tipo TEXT NOT NULL, datos TEXT NOT NULL)`,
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

const lista = (v) => (Array.isArray(v) ? v : []);
const numero = (v, max = 1e9) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
const limpio = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
const https = (v) => (typeof v === "string" && v.startsWith("https://") && v.length <= 500 ? v : null);
const pidDe = (v) => (typeof v === "string" && PID.test(v) ? v : null);

// ── Dirección ──
const aAlias = (nick) =>
  String(nick).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 20).replace(/-+$/, "");
const valeAlias = (a) => ALIAS.test(a) && !PID.test(a);

// Alta con la primera dirección libre: jhoan, jhoan-2, jhoan-3… El UNIQUE decide si dos entran a la vez.
async function crear(env, pid, { nick, foto, fundador }, ahora) {
  const base = valeAlias(aAlias(nick)) ? aAlias(nick) : "jugador-" + pid.slice(0, 6);
  const cogidos = new Set((await env.DB.prepare("SELECT alias FROM arena_fichas WHERE alias = ?1 OR alias LIKE ?1 || '-%'").bind(base).all()).results.map((f) => f.alias));
  if (RESERVADOS.has(base) && !fundador) cogidos.add(base);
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

// Quién es: su pid y, si ha cambiado (al vincular cuentas se juntan dos accesos), se lleva su ficha.
async function reconocer(env, sub, pidActual) {
  const antes = (await env.DB.prepare("SELECT pid FROM arena_accesos WHERE sub = ?").bind(sub).first())?.pid ?? null;
  const pid = pidActual ?? antes ?? (await sha16(sub));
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
async function asegurar(env, sub, { nick, foto, pid: pidActual, fundador }) {
  await asegurarTablas(env);
  const pid = await reconocer(env, sub, pidDe(pidActual));
  const ahora = new Date().toISOString();
  let fila = await filaDe(env, pid);
  if (!fila) {
    await crear(env, pid, { nick, foto, fundador }, ahora);
    fila = await filaDe(env, pid);
  } else if (fila.nick !== nick || fila.foto !== foto) {
    await env.DB.prepare("UPDATE arena_fichas SET nick = ?2, foto = ?3, actualizada = ?4 WHERE pid = ?1").bind(pid, nick, foto, ahora).run();
    fila = { ...fila, nick, foto };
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
const planDe = (fila) => (fila.plan && (!fila.plan_hasta || fila.plan_hasta > new Date().toISOString()) ? fila.plan : null);
const portadaDe = (fila) => {
  const p = fila?.portada ?? "";
  if (p.startsWith("propia:")) return `/api/arena/portada/${fila.pid}-${p.slice(7)}`;
  return `/ui/${PORTADAS.includes(p) ? p : PORTADAS[0]}.webp`;
};
// Lo que ve su dueño en Configuración.
const editable = (fila) => ({
  alias: fila.alias, frase: fraseDe(fila), pais: fila.pais, portada: fila.portada?.startsWith("propia:") ? "propia" : fila.portada, oculta: fila.oculta === 1,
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

// Cada red con su página oficial. La cuenta vinculada manda sobre la que escribió a mano.
const REDES = {
  steam: { host: "steamcommunity.com" },
  faceit: { host: "www.faceit.com" },
  twitch: { host: "www.twitch.tv", con: (u) => "https://www.twitch.tv/" + u },
  kick: { host: "kick.com", con: (u) => "https://kick.com/" + u },
  youtube: { host: "www.youtube.com", con: (u) => "https://www.youtube.com/@" + u },
  x: { host: "x.com", con: (u) => "https://x.com/" + u },
  tiktok: { host: "www.tiktok.com", con: (u) => "https://www.tiktok.com/@" + u },
  instagram: { host: "www.instagram.com", con: (u) => "https://www.instagram.com/" + u },
};
function pagina(red, url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    const suyo = REDES[red].host.replace(/^www\./, "");
    if (u.protocol !== "https:" || u.username || u.password || u.port || !(host === suyo || (red === "x" && host === "twitter.com") || (red === "youtube" && host === "youtu.be"))) return null;
    return u.pathname.length > 1 && u.href.length <= 200 ? u.href : null;
  } catch {
    return null;
  }
}
function redesDe(perfil) {
  const cuentas = lista(perfil?.cuentas);
  const redes = [];
  for (const red of Object.keys(REDES)) {
    const c = cuentas.find((x) => x && x.plataforma === red);
    const vinculada = c && pagina(red, c.url);
    if (vinculada) {
      redes.push({ red, usuario: texto(c.handle, 40) ?? red, url: vinculada, verificada: true });
      continue;
    }
    const v = texto(perfil?.redes?.[red], 120);
    if (!v || !REDES[red].con) continue;
    const usuario = v.replace(/^@/, "");
    const url = /^[\p{L}\p{N}_.-]{1,60}$/u.test(usuario) ? REDES[red].con(encodeURIComponent(usuario)) : pagina(red, v);
    if (url) redes.push({ red, usuario: /^https:/.test(v) ? decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() ?? red).slice(0, 40) : v.slice(0, 40), url });
  }
  return redes;
}

async function perfilPublico(env, pid) {
  try {
    const r = await env.VANTS_INT.fetch(new Request(`${INT}/u/${pid}`, { headers: { Accept: "application/json" }, redirect: "manual", signal: AbortSignal.timeout(6000) }));
    if (r.status === 404) return { perfil: null, responde: true };
    const d = r.ok ? await r.json() : null;
    return { perfil: d?.ok === true && d.perfil ? d.perfil : null, responde: d?.ok === true };
  } catch {
    return { perfil: null, responde: false };
  }
}

function faceitDe(f) {
  const nick = texto(f?.nick, 40);
  if (!nick) return null;
  return {
    nick, nivel: numero(f.nivel, 10), elo: numero(f.elo, 10000), partidas: numero(f.partidas), victorias: numero(f.winrate, 100), kd: numero(f.kd, 100),
    url: "https://www.faceit.com/es/players/" + encodeURIComponent(nick),
  };
}
const equipoDe = (e) => {
  const slug = typeof e?.slug === "string" && /^[a-z0-9][a-z0-9-]{0,47}$/.test(e.slug) ? e.slug : null;
  const nombre = texto(e?.nombre, 40);
  return slug && nombre
    ? limpio({ slug, nombre, tag: texto(e.tag, 6), juego: /^[a-z0-9-]{1,30}$/.test(e.juego) ? e.juego : null, logo: logo(e.logo_url, slug), rol: texto(e.rol, 24) })
    : null;
};

// Todas las partidas terminadas de la persona (de cualquiera de sus accesos), de VANTS y de FACEIT.
const SUYAS = `WITH suyas AS (
  SELECT 'vants' AS origen, p.modo, LOWER(p.mapa) AS mapa, p.terminada AS fecha, CASE j.equipo WHEN 1 THEN p.puntos_a ELSE p.puntos_b END AS propias,
    CASE j.equipo WHEN 1 THEN p.puntos_b ELSE p.puntos_a END AS rivales, NULL AS gano, NULL AS bajas, NULL AS muertes, NULL AS asistencias, NULL AS adr, NULL AS hs
  FROM arena_accesos a JOIN arena_partida_jugadores j ON j.sub = a.sub JOIN arena_partidas p ON p.id = j.partida
  WHERE a.pid = ?1 AND p.estado = 'terminada' GROUP BY p.id
  UNION ALL
  SELECT 'faceit', NULL, f.mapa, f.fecha, f.propias, f.rivales, f.victoria, f.bajas, f.muertes, f.asistencias, f.adr, f.hs
  FROM arena_accesos a JOIN arena_partidas_faceit f ON f.sub = a.sub WHERE a.pid = ?1 GROUP BY f.partida)`;
const GANO = "CASE origen WHEN 'faceit' THEN gano = 1 ELSE propias > rivales END";

async function deArena(env, pid) {
  const s = (sql, ...v) => env.DB.prepare(sql).bind(pid, ...v);
  const [partidas, dias, mapas, niveles, datos] = (
    await env.DB.batch([
      s(`${SUYAS} SELECT * FROM suyas ORDER BY fecha DESC LIMIT ${PARTIDAS}`),
      // El día, en hora de Venezuela, como en los logros.
      s(`${SUYAS} SELECT substr(datetime(fecha, '-4 hours'), 1, 10) AS dia, COUNT(*) AS n FROM suyas WHERE fecha > ?2 GROUP BY dia`, new Date(Date.now() - 372 * 86400000).toISOString()),
      s(`${SUYAS} SELECT mapa, COUNT(*) AS jugadas, SUM(${GANO}) AS ganadas FROM suyas WHERE mapa IS NOT NULL GROUP BY mapa ORDER BY jugadas DESC, ganadas DESC, mapa LIMIT 20`),
      s("SELECT l.logro, MAX(l.nivel) AS nivel FROM arena_accesos a JOIN arena_logros l ON l.sub = a.sub WHERE a.pid = ?1 GROUP BY l.logro"),
      s("SELECT d.datos FROM arena_accesos a JOIN arena_logros_datos d ON d.sub = a.sub WHERE a.pid = ?1"),
    ])
  ).map((r) => r.results);

  const totales = {};
  const organizadas = new Set();
  for (const f of datos) {
    const { mejores = {}, memoria = {} } = JSON.parse(f.datos);
    for (const k of TOTALES) if (mejores[k] > (totales[k] ?? 0)) totales[k] = mejores[k];
    for (const slug of lista(memoria.organizadas)) organizadas.add(slug);
  }
  const deCatalogo = niveles.filter((n) => DE_CATALOGO.has(n.logro));
  const descubiertos = niveles.filter((n) => SECRETOS.has(n.logro)).length;
  return {
    partidas: partidas.map(({ gano, mapa, ...p }) =>
      limpio({ ...p, mapa: mapaDe(mapa), resultado: gano === null ? Math.sign(p.propias - p.rivales) : gano ? 1 : -1 })),
    dias: Object.fromEntries(dias.map((d) => [d.dia, d.n])),
    mapas: mapas.map((m) => ({ ...m, mapa: mapaDe(m.mapa) })),
    totales,
    logros: { conseguidos: deCatalogo.length + descubiertos, secretos: descubiertos, niveles: Object.fromEntries(deCatalogo.map((n) => [n.logro, n.nivel])) },
    organizadas,
  };
}

// Las copas que ha organizado y están publicadas, de la más nueva a la más vieja.
async function copasDe(env, organizadas) {
  if (!organizadas.size) return [];
  const listas = await Promise.all(["upcoming", "ongoing", "archive"].map((estado) => leerLista(env, estado)));
  return listas.flatMap((l) => l ?? []).filter((t) => organizadas.has(t.slug)).sort((a, b) => String(b.empieza).localeCompare(String(a.empieza)));
}

async function componer(env, pid, fila) {
  const [{ perfil, responde }, arena, allstar] = await Promise.all([
    perfilPublico(env, pid), deArena(env, pid), leerServicio(env.VANTS_INT, `${INT}/allstar/comunidad?pid=${pid}`),
  ]);
  if (!fila && !perfil) return null;
  const redes = redesDe(perfil);
  const canal = redes.find((r) => r.verificada && (r.red === "twitch" || r.red === "kick"));
  const pais = String(perfil?.faceit?.pais ?? "").toUpperCase();
  const antes = publicoDe(fila);
  // Lo que se guarda para la cabecera: si el servicio no responde, vale lo último que dijo.
  const publico = responde
    ? limpio({ desde: /^\d{4}-\d{2}-\d{2}/.test(perfil?.desde) ? perfil.desde.slice(0, 10) : antes.desde, pais: esPais(pais) ? pais : null, creador: canal ? { red: canal.red, usuario: canal.usuario, url: canal.url } : null, nivel: numero(perfil?.faceit?.nivel, 10) || null })
    : antes;
  if (fila && JSON.stringify(publico) !== fila.publico) {
    await env.DB.prepare("UPDATE arena_fichas SET publico = ?2 WHERE pid = ?1").bind(pid, JSON.stringify(publico)).run();
  }
  const { organizadas, ...resto } = arena;
  return {
    jugador: {
      alias: fila?.alias ?? null, pid, nick: fila?.nick ?? texto(perfil.nick, 40) ?? "Jugador", foto: fila ? fila.foto : https(perfil.avatar),
      frase: fila ? fraseDe(fila) : perfil.fundador === true ? FRASE_FUNDADOR : "", pais: fila?.pais ?? publico.pais ?? null, portada: portadaDe(fila),
      fundador: fila ? fila.fundador === 1 : perfil.fundador === true, plan: fila ? planDe(fila) : null, desde: publico.desde ?? fila?.creada.slice(0, 10) ?? null,
      creador: publico.creador ?? null, redes: redes.map(({ verificada, ...r }) => r),
    },
    faceit: faceitDe(perfil?.faceit),
    equipos: lista(perfil?.equipos).slice(0, 12).map(equipoDe).filter(Boolean),
    clips: [...lista(perfil?.clips).map(clip), ...lista(allstar?.clips).map(clipAllstar)].filter(Boolean).sort(porFecha).slice(0, 12),
    ...resto,
    copas: await copasDe(env, organizadas),
    ...(!responde && { sinRespuesta: true }),
  };
}

// La tarjeta de un jugador: lo que se ve al pasar por encima de su nombre. Si tiene el perfil oculto, solo el nombre y la foto,
// que ya se ven donde sale; y si aún no ha entrado en la web nueva, lo que sabe vants-integraciones de él.
export async function tarjetaDe(env, quien) {
  const id = quien.toLowerCase();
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
  const pais = String(perfil.faceit?.pais ?? "").toUpperCase();
  const canal = redesDe(perfil).find((r) => r.verificada && (r.red === "twitch" || r.red === "kick"));
  return {
    pid: id, alias: null, nick: texto(perfil.nick, 40) ?? "Jugador", foto: https(perfil.avatar), pais: esPais(pais) ? pais : null, nivel: numero(perfil.faceit?.nivel, 10) || null,
    fundador: perfil.fundador === true, plan: null, creador: canal ? { red: canal.red, usuario: canal.usuario, url: canal.url } : null, seguidores: 0,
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
export async function leerJugador(env, quien) {
  const nadie = (error = "no_encontrado") => json({ ok: false, error }, 404);
  // Los que valen no llevan nada que decodificar.
  const id = quien.toLowerCase();
  if (!PID.test(id) && !ALIAS.test(id)) return nadie();
  await asegurarTablas(env);
  const fila = await env.DB.prepare(`SELECT * FROM arena_fichas WHERE ${PID.test(id) ? "pid" : "alias"} = ?`).bind(id).first();
  if (fila?.oculta) return nadie("perfil_oculto");
  if (!fila && !PID.test(id)) return nadie();
  const d = await componer(env, fila?.pid ?? id, fila);
  if (!d) return nadie();
  return new Response(JSON.stringify({ ok: true, ...d }), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": d.sinRespuesta ? "no-store" : "public, max-age=60" },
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

// Quién es, con su nombre, su foto y si es el dueño de VANTS.
async function suFicha(request, env) {
  const user = await jugadorConSesion(request, env);
  const oNull = (e) => (e.status === 401 ? Promise.reject(e) : null);
  const [identidad, rol, membresia] = await Promise.all([
    identidadVisible(env, request, user),
    pedirServicio(env.VANTS_INT, INT + "/rol", request, { espera: 5000 }).catch(oNull),
    pedirServicio(env.VANTS_INT, INT + "/membresia", request, { espera: 5000 }).catch(oNull),
  ]);
  let fila = await asegurar(env, user.sub, { ...identidad, fundador: rol?.owner === true });
  const fundador = rol ? (rol.owner === true ? 1 : 0) : fila.fundador;
  const plan = membresia ? (membresia.activo === true && PLANES.includes(membresia.plan) ? membresia.plan : null) : fila.plan;
  const caduca = Date.parse(String(membresia?.caduca ?? "").replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/, "$1T$2Z"));
  const hasta = membresia ? (plan && !Number.isNaN(caduca) ? new Date(caduca).toISOString() : null) : fila.plan_hasta;
  if (fundador !== fila.fundador || plan !== fila.plan || hasta !== fila.plan_hasta) {
    await env.DB.prepare("UPDATE arena_fichas SET fundador = ?2, plan = ?3, plan_hasta = ?4 WHERE pid = ?1").bind(fila.pid, fundador, plan, hasta).run();
    fila = { ...fila, fundador, plan, plan_hasta: hasta };
  }
  return { user, fila };
}

async function leer(request, env) {
  const { user, fila } = await suFicha(request, env);
  const [d, revisar] = await Promise.all([componer(env, fila.pid, fila), tocaRevisar(env, user.sub)]);
  return { ficha: editable(fila), revisar, ...d };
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
      if (RESERVADOS.has(alias) && !fila.fundador) fallo(409, "alias_reservado");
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
    if (!campos.length) fallo(400, "datos_invalidos");
    await env.DB.prepare(`UPDATE arena_fichas SET ${campos.map((k, i) => `${k} = ?${i + 3}`).join(", ")}, actualizada = ?2 WHERE pid = ?1`)
      .bind(fila.pid, new Date().toISOString(), ...Object.values(cambios)).run()
      .catch((e) => (/UNIQUE/.test(e.message) ? fallo(409, "alias_ocupado") : Promise.reject(e)));
    return { ficha: editable({ ...fila, ...cambios }) };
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
    return { ficha: editable({ ...fila, portada }), imagen: portadaDe({ ...fila, portada }) };
  },
};

export const atenderFicha = (request, env, accion) => repartir(request, env, accion, { leer, acciones });
