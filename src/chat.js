// /api/arena/chat — chat global (por idioma) y chat de cada equipo, con sesión.
// - GET: tus equipos y tus conversaciones con amigos, con lo que tienes sin leer. GET ?canal=<id>: sus últimos mensajes; con &antes=<id>, los anteriores, y con
//   &desde=<cambio>, solo lo que ha pasado desde entonces.
// - POST /enviar, /borrar, /denunciar, /bloquear, /leido, /moderar y /entrada (para conectarse a la sala en directo).
// - GET /ws: la conexión con la sala (src/sala.js). GET /imagen/<clave>: una imagen; la clave no se adivina.
//
// Canales: «es» y «en» son de todos; «equipo-<slug>», solo de sus jugadores, y eso lo dice vants-integraciones cada vez; y
// «privado-<pid>-<pid>», de dos jugadores mientras sean amigos (src/amigos.js). A cada uno se le conoce por el `pid` de su ficha (src/fichas.js): nunca sale un `sub`. Los mensajes se guardan en D1 90 días.
import { campo, fallo, leerCuerpo, pedirServicio, repartir } from "./acciones.js";
import { paisDeEquipo } from "./equipos.js";
import { fichaDeSesion } from "./fichas.js";
import { json } from "./http.js";
import { equiposDeCuenta } from "./mis-equipos.js";
import { conectarASala, emitir, pedirEntrada } from "./sala.js";

const GLOBALES = ["es", "en"];
const CANAL = /^(?:es|en|equipo-[a-z0-9][a-z0-9-]{0,47})$/;
const PRIVADO = /^privado-([0-9a-f]{16})-([0-9a-f]{16})$/;
const PID = /^[0-9a-f]{16}$/;
const PAGINA = 50;
const LARGO = 500;
const IMAGEN_MAX = 250_000; // caracteres en base64
const IMAGENES_AL_DIA = 20;
const DENUNCIAS = 3; // de personas distintas, ocultan el mensaje hasta que se revise
const DIAS = 90;
const HORAS = [1, 24, 168, 87600]; // lo que puede durar un silencio; el último es «siempre»

const hace = (ms) => new Date(Date.now() - ms).toISOString();
const entero = (v) => (/^\d{1,12}$/.test(v ?? "") ? Number(v) : null);

// Un mensaje en una línea: sin caracteres de control ni invisibles que den la vuelta al texto (el que une emojis se queda) y
// sin pilas de tildes que tapen a los demás.
function limpiarTexto(v) {
  const t = String(typeof v === "string" ? v : "")
    .normalize("NFC")
    .replace(/[\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .replace(/\p{Cc}/gu, "")
    .replace(/(\p{M}{3})\p{M}+/gu, "$1")
    .trim();
  return /[^\s\u200d\ufe0f]/u.test(t) ? t : "";
}

// El canal, si puede estar en él. `ficha` es la suya, o la promesa de tenerla.
async function canalDe(env, request, id, ficha) {
  const pareja = typeof id === "string" && id.match(PRIVADO);
  if (pareja && pareja[1] < pareja[2]) return entreAmigos(env, id, (await ficha).pid, pareja.slice(1));
  if (typeof id !== "string" || !CANAL.test(id)) fallo(404, "canal_no_existe");
  if (GLOBALES.includes(id)) return { id, tipo: "global" };
  const equipo = (await equiposDeCuenta(env, request)).find((e) => "equipo-" + e.slug === id) ?? fallo(403, "canal_ajeno");
  return deEquipo(equipo);
}
const deEquipo = ({ slug, nombre, tag, juego, logo, rol }) => ({ id: "equipo-" + slug, tipo: "equipo", slug, nombre, tag, juego, logo, capitan: rol === "capitan" });

async function entreAmigos(env, id, yo, pareja) {
  if (!pareja.includes(yo)) fallo(403, "canal_ajeno");
  const con = await env.DB.prepare(
    `SELECT f.pid, f.nick, f.foto, f.alias, f.oculta, f.fundador FROM arena_amistades a JOIN arena_fichas f ON f.pid = ?2
      WHERE a.estado = 'amigos' AND ((a.de = ?1 AND a.para = ?2) OR (a.de = ?2 AND a.para = ?1))`,
  ).bind(yo, pareja.find((p) => p !== yo)).first();
  return con ? { id, tipo: "privado", con: autorDe(con.pid, con) } : fallo(403, "no_sois_amigos");
}

const COLUMNAS = `m.id, m.canal, m.autor, m.texto, m.imagen, m.creado, m.estado, m.revisado, m.cambio, f.nick, f.foto, f.alias, f.oculta, f.fundador
  FROM arena_mensajes m LEFT JOIN arena_fichas f ON f.pid = m.autor`;
const autorDe = (pid, f) => ({ pid, nick: f.nick ?? "Jugador", foto: f.foto ?? null, alias: f.oculta ? null : (f.alias ?? null), fundador: f.fundador === 1 });
const mensajeDe = (m) => ({
  id: m.id, autor: autorDe(m.autor, m), texto: m.texto, ...(m.imagen && { imagen: "/api/arena/chat/imagen/" + m.imagen }), creado: m.creado, ...(m.estado === "oculto" && { oculto: true }),
});

const bloqueadosDe = async (env, pid) =>
  (await env.DB.prepare("SELECT b.bloqueado AS pid, COALESCE(f.nick, 'Jugador') AS nick FROM arena_bloqueos b LEFT JOIN arena_fichas f ON f.pid = b.bloqueado WHERE b.pid = ? ORDER BY b.creado DESC LIMIT 200").bind(pid).all()).results;
const silencioDe = async (env, pid) => (await env.DB.prepare("SELECT hasta FROM arena_silencios WHERE pid = ? AND hasta > ?").bind(pid, new Date().toISOString()).first())?.hasta ?? null;

// Las conversaciones con amigos que ya tienen algo escrito, de la más reciente a la más vieja.
async function misPrivados(env, ficha) {
  const { results } = await env.DB.prepare(
    `WITH otros AS (SELECT CASE de WHEN ?1 THEN para ELSE de END AS pid FROM arena_amistades WHERE estado = 'amigos' AND (de = ?1 OR para = ?1)),
      canales AS (SELECT pid, 'privado-' || min(pid, ?1) || '-' || max(pid, ?1) AS canal FROM otros),
      ultimos AS (SELECT c.pid AS con, c.canal AS id_canal, (SELECT MAX(id) FROM arena_mensajes WHERE canal = c.canal AND estado = 'visible' AND creado > ?2) AS id FROM canales c)
      SELECT u.con, u.id_canal, m.texto, m.creado, m.autor, f.nick, f.foto, f.alias, f.oculta, f.fundador,
        (SELECT COUNT(*) FROM (SELECT 1 FROM arena_mensajes WHERE canal = u.id_canal AND estado = 'visible' AND autor <> ?1 AND creado > ?2
          AND id > COALESCE((SELECT mensaje FROM arena_chat_leidos WHERE pid = ?1 AND canal = u.id_canal), 0) LIMIT 99)) AS sin_leer
      FROM ultimos u JOIN arena_mensajes m ON m.id = u.id JOIN arena_fichas f ON f.pid = u.con ORDER BY m.id DESC LIMIT 50`,
  ).bind(ficha.pid, hace(DIAS * 86400000)).all();
  return results.map((r) => ({
    id: r.id_canal, tipo: "privado", con: autorDe(r.con, r), sin_leer: r.sin_leer, ultimo: { nick: r.autor === ficha.pid ? "Tú" : r.nick, texto: r.texto, imagen: false, creado: r.creado },
  }));
}

async function misEquipos(env, request, ficha) {
  const equipos = await equiposDeCuenta(env, request);
  if (!equipos.length) return [];
  const res = await env.DB.batch(
    equipos.flatMap(({ slug }) => [
      env.DB.prepare(`SELECT COUNT(*) AS n FROM (SELECT 1 FROM arena_mensajes WHERE canal = ?1 AND estado = 'visible' AND autor <> ?2 AND creado > ?3
        AND id > COALESCE((SELECT mensaje FROM arena_chat_leidos WHERE pid = ?2 AND canal = ?1), 0) LIMIT 99)`).bind("equipo-" + slug, ficha.pid, hace(DIAS * 86400000)),
      env.DB.prepare(`SELECT ${COLUMNAS} WHERE m.canal = ? AND m.estado = 'visible' AND m.creado > ? ORDER BY m.id DESC LIMIT 1`).bind("equipo-" + slug, hace(DIAS * 86400000)),
    ]),
  );
  return equipos.map((e, i) => {
    const m = res[i * 2 + 1].results[0];
    return { ...deEquipo(e), sin_leer: res[i * 2].results[0].n, ultimo: m ? { nick: m.nick ?? "Jugador", texto: m.texto, imagen: !!m.imagen, creado: m.creado } : null };
  });
}

async function leer(request, env) {
  const consulta = new URL(request.url).searchParams;
  const ficha = await fichaDeSesion(request, env);
  const yo = { pid: ficha.pid, moderador: ficha.fundador === 1, silenciado: await silencioDe(env, ficha.pid) };
  if (!consulta.has("canal")) return { yo, canales: (await Promise.all([misEquipos(env, request, ficha), misPrivados(env, ficha)])).flat() };

  const canal = await canalDe(env, request, consulta.get("canal"), ficha);
  const antes = entero(consulta.get("antes"));
  const desde = entero(consulta.get("desde"));
  const caduca = hace(DIAS * 86400000);
  const ve = yo.moderador ? "('visible', 'oculto')" : "('visible')";
  // El cambio se lee antes que los mensajes: si entra uno en medio, se repite en la vez siguiente, pero no se pierde.
  const cambio = (await env.DB.prepare("SELECT MAX(cambio) AS n FROM arena_mensajes WHERE canal = ?").bind(canal.id).first()).n ?? 0;
  const bloqueados = await bloqueadosDe(env, ficha.pid);
  if (desde !== null) {
    const { results } = await env.DB.prepare(`SELECT ${COLUMNAS} WHERE m.canal = ? AND m.cambio > ? AND m.creado > ? ORDER BY m.cambio DESC LIMIT ${PAGINA * 2}`).bind(canal.id, desde, caduca).all();
    const visible = (m) => m.estado === "visible" || (yo.moderador && m.estado === "oculto");
    return { yo, canal, bloqueados, cambio: Math.max(cambio, desde), mensajes: results.sort((a, b) => a.id - b.id).map((m) => (visible(m) ? mensajeDe(m) : { id: m.id, borrado: true })) };
  }
  const [{ results }, pais] = await Promise.all([
    env.DB.prepare(`SELECT ${COLUMNAS} WHERE m.canal = ?1 AND m.id < ?2 AND m.estado IN ${ve} AND m.creado > ?3 ORDER BY m.id DESC LIMIT ${PAGINA + 1}`)
      .bind(canal.id, antes ?? Number.MAX_SAFE_INTEGER, caduca).all(),
    canal.tipo === "equipo" && antes === null ? paisDeEquipo(env, canal.slug).catch(() => null) : null,
  ]);
  if (pais) canal.pais = pais;
  return { yo, canal, bloqueados, cambio, hay_mas: results.length > PAGINA, mensajes: results.slice(0, PAGINA).reverse().map(mensajeDe) };
}

// Un mensaje por su número y su canal, si puede estar en él.
async function elegido(env, request, id, ficha) {
  if (!Number.isInteger(id) || id < 1) fallo(400, "datos_invalidos");
  const m = (await env.DB.prepare(`SELECT ${COLUMNAS} WHERE m.id = ? AND m.estado <> 'borrado'`).bind(id).first()) ?? fallo(404, "mensaje_no_existe");
  return { m, canal: await canalDe(env, request, m.canal, ficha) };
}

const SUBE = "cambio = (SELECT MAX(cambio) + 1 FROM arena_mensajes WHERE canal = ?2)";

async function soloModerador(env, request) {
  const rol = await pedirServicio(env.VANTS_INT, "https://int.vants.cc/rol", request, { espera: 5000, valida: (d) => typeof d.owner === "boolean" });
  if (rol.owner !== true) fallo(403, "solo_moderador");
}

function imagenDe(v) {
  if (v === undefined || v === null) return null;
  const m = typeof v === "string" && v.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!m) fallo(400, "imagen_invalida");
  if (m[2].length > IMAGEN_MAX) fallo(413, "imagen_grande");
  return { tipo: m[1], datos: m[2] };
}

async function guardarImagen(env, autor, { tipo, datos }, ahora) {
  const clave = crypto.randomUUID().replaceAll("-", "");
  const r = await env.DB.prepare(
    `INSERT INTO arena_chat_imagenes (clave, autor, tipo, datos, creada) SELECT ?1, ?2, ?3, ?4, ?5
      WHERE (SELECT COUNT(*) FROM arena_chat_imagenes WHERE autor = ?2 AND creada > ?6) < ${IMAGENES_AL_DIA}`,
  ).bind(clave, autor, tipo, datos, ahora, hace(86400000)).run();
  return r.meta.changes ? clave : fallo(429, "demasiadas_imagenes");
}

// Su ficha y el canal que pide, a la vez.
const suyoY = (request, env, canal) => {
  const ficha = fichaDeSesion(request, env);
  return Promise.all([ficha, canalDe(env, request, canal, ficha)]);
};

const acciones = {
  async enviar(request, env) {
    const c = await leerCuerpo(request, IMAGEN_MAX + 5000).catch((e) => fallo(e.status, e.error === "cuerpo_grande" ? "imagen_grande" : e.error));
    const texto = limpiarTexto(c.texto);
    const imagen = imagenDe(c.imagen);
    if (!texto && !imagen) fallo(400, "mensaje_vacio");
    if ([...texto].length > LARGO) fallo(400, "mensaje_largo");
    const [ficha, canal] = await suyoY(request, env, c.canal);
    // Solo en el de equipo: en el de todos no hay quien mire las imágenes antes de que se vean, y en uno de dos, quien las quite.
    if (imagen && canal.tipo !== "equipo") fallo(400, "imagen_no_permitida");
    if (canal.tipo === "global") {
      const hasta = await silencioDe(env, ficha.pid);
      if (hasta) fallo(403, "silenciado", { hasta });
    }
    const ahora = new Date().toISOString();
    const clave = imagen ? await guardarImagen(env, ficha.pid, imagen, ahora) : null;
    // Los límites van en la misma sentencia que el alta: valen aunque lleguen varios a la vez.
    const fila = await env.DB.prepare(
      `INSERT INTO arena_mensajes (canal, autor, texto, imagen, creado, cambio)
        SELECT ?1, ?2, ?3, ?4, ?5, COALESCE((SELECT MAX(cambio) FROM arena_mensajes WHERE canal = ?1), 0) + 1
        WHERE (SELECT COUNT(*) FROM arena_mensajes WHERE autor = ?2 AND creado > ?6) < 5
          AND (SELECT COUNT(*) FROM arena_mensajes WHERE autor = ?2 AND creado > ?7) < 15
          AND (?4 IS NOT NULL OR NOT EXISTS (SELECT 1 FROM arena_mensajes WHERE autor = ?2 AND creado > ?8 AND canal = ?1 AND texto = ?3))
        RETURNING id, cambio`,
    ).bind(canal.id, ficha.pid, texto, clave, ahora, hace(10000), hace(60000), hace(30000)).first();
    if (!fila) {
      if (clave) await env.DB.prepare("DELETE FROM arena_chat_imagenes WHERE clave = ?").bind(clave).run();
      fallo(429, "muy_rapido");
    }
    const mensaje = mensajeDe({ ...ficha, id: fila.id, autor: ficha.pid, texto, imagen: clave, creado: ahora, estado: "visible" });
    await Promise.all([
      emitir(env, canal.id, { tipo: "mensaje", mensaje, cambio: fila.cambio }),
      limpiar(env, clave && [clave, fila.id]).catch((e) => console.error("arena chat: limpieza", (e && e.message) || e)),
    ]);
    return { mensaje, cambio: fila.cambio };
  },

  async borrar(request, env) {
    const { id } = await leerCuerpo(request);
    const ficha = await fichaDeSesion(request, env);
    const { m, canal } = await elegido(env, request, id, ficha);
    // Lo suyo; el capitán, lo de su equipo; y el dueño de VANTS, lo del chat global.
    if (m.autor !== ficha.pid && !canal.capitan) {
      if (canal.tipo !== "global" || ficha.fundador !== 1) fallo(403, "no_es_tuyo");
      await soloModerador(env, request);
    }
    await env.DB.batch([
      env.DB.prepare(`UPDATE arena_mensajes SET estado = 'borrado', texto = '', imagen = NULL, ${SUBE} WHERE id = ?1`).bind(id, canal.id),
      env.DB.prepare("DELETE FROM arena_chat_imagenes WHERE clave = ?").bind(m.imagen ?? ""),
      env.DB.prepare("DELETE FROM arena_denuncias WHERE mensaje = ?").bind(id),
    ]);
    await emitir(env, canal.id, { tipo: "quitar", id });
    return { id };
  },

  async denunciar(request, env) {
    const { id } = await leerCuerpo(request);
    const ficha = await fichaDeSesion(request, env);
    const { m, canal } = await elegido(env, request, id, ficha);
    if (m.autor === ficha.pid) fallo(400, "es_tuyo");
    const [, tapado] = await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO arena_denuncias (mensaje, pid, creada) VALUES (?, ?, ?)").bind(id, ficha.pid, new Date().toISOString()),
      env.DB.prepare(`UPDATE arena_mensajes SET estado = 'oculto', ${SUBE} WHERE id = ?1 AND estado = 'visible' AND revisado = 0
        AND (SELECT COUNT(*) FROM arena_denuncias WHERE mensaje = ?1) >= ${DENUNCIAS}`).bind(id, canal.id),
    ]);
    if (tapado.meta.changes) await emitir(env, canal.id, { tipo: "quitar", id });
    return { id };
  },

  async bloquear(request, env) {
    const { pid, bloquear } = await leerCuerpo(request);
    const ficha = await fichaDeSesion(request, env);
    if (typeof pid !== "string" || !PID.test(pid) || pid === ficha.pid || typeof bloquear !== "boolean") fallo(400, "datos_invalidos");
    await env.DB.batch(
      bloquear
        ? [
            env.DB.prepare("INSERT OR IGNORE INTO arena_bloqueos (pid, bloqueado, creado) VALUES (?, ?, ?)").bind(ficha.pid, pid, new Date().toISOString()),
            // Dejan de ser amigos y de seguirse.
            env.DB.prepare("DELETE FROM arena_amistades WHERE (de = ?1 AND para = ?2) OR (de = ?2 AND para = ?1)").bind(ficha.pid, pid),
            env.DB.prepare("DELETE FROM arena_seguidos WHERE (pid = ?1 AND seguido = ?2) OR (pid = ?2 AND seguido = ?1)").bind(ficha.pid, pid),
          ]
        : [env.DB.prepare("DELETE FROM arena_bloqueos WHERE pid = ? AND bloqueado = ?").bind(ficha.pid, pid)],
    );
    return { bloqueados: await bloqueadosDe(env, ficha.pid) };
  },

  async leido(request, env) {
    const c = await leerCuerpo(request);
    if (!Number.isInteger(c.id) || c.id < 1) fallo(400, "datos_invalidos");
    const [ficha, canal] = await suyoY(request, env, c.canal);
    await env.DB.prepare("INSERT INTO arena_chat_leidos (pid, canal, mensaje) VALUES (?1, ?2, ?3) ON CONFLICT(pid, canal) DO UPDATE SET mensaje = MAX(mensaje, excluded.mensaje)")
      .bind(ficha.pid, canal.id, c.id).run();
    return {};
  },

  // Solo el dueño de VANTS: devolver un mensaje oculto por denuncias, y silenciar en el chat global (o dejar de hacerlo).
  async moderar(request, env) {
    const c = await leerCuerpo(request);
    const hacer = campo(c.hacer, 20);
    await Promise.all([soloModerador(env, request), fichaDeSesion(request, env)]);
    if (hacer === "dejar_hablar") {
      if (typeof c.pid !== "string" || !PID.test(c.pid)) fallo(400, "datos_invalidos");
      await env.DB.prepare("DELETE FROM arena_silencios WHERE pid = ?").bind(c.pid).run();
      return {};
    }
    if (!Number.isInteger(c.id) || c.id < 1) fallo(400, "datos_invalidos");
    const m = (await env.DB.prepare("SELECT id, canal, autor FROM arena_mensajes WHERE id = ?").bind(c.id).first()) ?? fallo(404, "mensaje_no_existe");
    if (!GLOBALES.includes(m.canal)) fallo(403, "canal_ajeno");
    if (hacer === "restaurar") {
      await env.DB.prepare(`UPDATE arena_mensajes SET estado = 'visible', revisado = 1, ${SUBE} WHERE id = ?1 AND estado = 'oculto'`).bind(m.id, m.canal).run();
      return {};
    }
    if (hacer !== "silenciar" || !HORAS.includes(c.horas)) fallo(400, "datos_invalidos");
    const hasta = new Date(Date.now() + c.horas * 3600000).toISOString();
    await env.DB.prepare("INSERT INTO arena_silencios (pid, hasta, creado) VALUES (?1, ?2, ?3) ON CONFLICT(pid) DO UPDATE SET hasta = excluded.hasta, creado = excluded.creado")
      .bind(m.autor, hasta, new Date().toISOString()).run();
    return { hasta };
  },

  async entrada(request, env) {
    const c = await leerCuerpo(request);
    const [ficha, canal] = await suyoY(request, env, c.canal);
    // En el global, la sala solo cuenta cuántos hay: no se dice quién está leyendo.
    const { fundador, ...jugador } = canal.tipo === "global" ? { pid: ficha.pid } : autorDe(ficha.pid, ficha);
    try {
      return { entrada: await pedirEntrada(env, canal.id, jugador) };
    } catch (e) {
      console.error("arena chat: sala", canal.id, (e && e.message) || e);
      return fallo(503, "sala_no_disponible");
    }
  },
};

// Con cada mensaje se borran unos cuantos de los que ya han caducado: no hay tarea programada. De paso, apunta de qué mensaje
// es la imagen que se acaba de subir.
async function limpiar(env, imagen) {
  const caduca = hace(DIAS * 86400000);
  await env.DB.batch([
    ...(imagen ? [env.DB.prepare("UPDATE arena_chat_imagenes SET mensaje = ?2 WHERE clave = ?1").bind(...imagen)] : []),
    env.DB.prepare(`DELETE FROM arena_chat_imagenes WHERE mensaje IN (SELECT id FROM (SELECT id, creado FROM arena_mensajes ORDER BY id LIMIT 20) WHERE creado < ?)`).bind(caduca),
    env.DB.prepare(`DELETE FROM arena_mensajes WHERE id IN (SELECT id FROM (SELECT id, creado FROM arena_mensajes ORDER BY id LIMIT 20) WHERE creado < ?)`).bind(caduca),
  ]);
}

async function servirImagen(env, clave) {
  const p = /^[0-9a-f]{32}$/.test(clave) && (await env.DB.prepare("SELECT tipo, datos FROM arena_chat_imagenes WHERE clave = ?").bind(clave).first().catch(() => null));
  if (!p) return json({ ok: false, error: "no_encontrado" }, 404);
  return new Response(Uint8Array.from(atob(p.datos), (c) => c.charCodeAt(0)), {
    headers: { "Content-Type": p.tipo, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
}

async function conectar(request, env) {
  const url = new URL(request.url);
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return json({ ok: false, error: "falta_websocket" }, 426);
  if (request.headers.get("Origin") !== url.origin) return json({ ok: false, error: "origen_no_valido" }, 403);
  const canal = url.searchParams.get("canal") ?? "";
  if (!CANAL.test(canal)) return json({ ok: false, error: "canal_no_existe" }, 404);
  try {
    return await conectarASala(env, canal, request);
  } catch (e) {
    console.error("arena chat: sala", canal, (e && e.message) || e);
    return json({ ok: false, error: "sala_no_disponible" }, 503);
  }
}

export function atenderChat(request, env, accion) {
  if (request.method === "GET" && accion === "ws") return conectar(request, env);
  if (request.method === "GET" && accion.startsWith("imagen/")) return servirImagen(env, accion.slice("imagen/".length));
  return repartir(request, env, accion, { leer, acciones });
}
