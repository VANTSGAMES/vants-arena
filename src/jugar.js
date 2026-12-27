// /api/arena/jugar — la cola de Jugar de la web nueva, con sus propias tablas en D1 (vantsgg-data-v1).
//
// Cada jugador está siempre en una sala (la suya o la de quien le invitó con el código). El líder
// elige modo y región y busca; la cola junta salas del mismo modo y región hasta llenar dos equipos
// (las salas van enteras en un equipo y los huecos se completan con otros jugadores). La partida
// guarda mapa, equipos y el resultado que acuerdan los dos equipos. No hay servidores de juego:
// la partida se juega en CS2 y aquí se forma y se apunta.
//
// Nunca se devuelve el identificador de cuenta (sub) de nadie: solo nick, foto y si eres tú.
import { TABLA_PREMIOS, pagarPendientes } from "./premios-partidas.js";
import { formarEquipos } from "./emparejar.js";
import { Fallo, fallo, leerCuerpo } from "./acciones.js";
import { json } from "./http.js";
import { identidadVisible, usuarioDeSesion } from "./yo.js";

export const PLAZAS = { duelo: 1, pareja: 2, equipo: 5 };
export const REGIONES = ["latam-norte", "latam-sur", "norteamerica"];
export const MAPAS = ["Mirage", "Dust II", "Nuke", "Inferno", "Anubis"];
const BUSQUEDA_MAX_MS = 15 * 60 * 1000;
const PARTIDA_MAX_MS = 4 * 60 * 60 * 1000;
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const TABLAS = [
  TABLA_PREMIOS,
  `CREATE TABLE IF NOT EXISTS arena_salas (
    id TEXT PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, lider TEXT NOT NULL,
    modo TEXT NOT NULL, region TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'formando',
    partida TEXT, buscando_desde TEXT, aviso TEXT, creada TEXT NOT NULL, actualizada TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS arena_salas_cola ON arena_salas (modo, region, buscando_desde) WHERE estado = 'buscando'`,
  `CREATE TABLE IF NOT EXISTS arena_sala_miembros (
    sub TEXT PRIMARY KEY, sala TEXT NOT NULL, nick TEXT NOT NULL, foto TEXT, unido TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS arena_sala_miembros_sala ON arena_sala_miembros (sala, unido)`,
  `CREATE TABLE IF NOT EXISTS arena_partidas (
    id TEXT PRIMARY KEY, modo TEXT NOT NULL, region TEXT NOT NULL, mapa TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'en_juego', puntos_a INTEGER, puntos_b INTEGER,
    reportada_por TEXT, creada TEXT NOT NULL, terminada TEXT)`,
  `CREATE INDEX IF NOT EXISTS arena_partidas_abiertas ON arena_partidas (estado,creada)`,
  `CREATE INDEX IF NOT EXISTS arena_partidas_terminadas ON arena_partidas (terminada) WHERE estado = 'terminada'`,
  `CREATE TABLE IF NOT EXISTS arena_partida_jugadores (
    partida TEXT NOT NULL, sub TEXT NOT NULL, equipo INTEGER NOT NULL, nick TEXT NOT NULL, foto TEXT,
    PRIMARY KEY (partida, sub))`,
  `CREATE INDEX IF NOT EXISTS arena_partida_jugadores_sub ON arena_partida_jugadores (sub)`,
  // De qué sala venía cada uno, y si la lideraba.
  `CREATE TABLE IF NOT EXISTS arena_partida_grupos (
    partida TEXT NOT NULL, sub TEXT NOT NULL, sala TEXT NOT NULL, lider INTEGER NOT NULL, PRIMARY KEY (partida, sub))`,
  `CREATE INDEX IF NOT EXISTS arena_partida_grupos_sub ON arena_partida_grupos (sub)`,
];

let tablasListas = null;
export function asegurarTablas(env) {
  tablasListas ||= env.DB.batch(TABLAS.map((sql) => env.DB.prepare(sql))).catch((e) => {
    tablasListas = null;
    throw e;
  });
  return tablasListas;
}

function codigoNuevo() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return [...bytes].map((b) => ALFABETO[b % ALFABETO.length]).join("");
}
function alAzar(lista) {
  return lista[crypto.getRandomValues(new Uint32Array(1))[0] % lista.length];
}

const primera = (env, sql, ...valores) => env.DB.prepare(sql).bind(...valores).first();

async function miembroDe(env, sub) {
  return primera(
    env,
    "SELECT m.sala, s.codigo, s.lider, s.modo, s.region, s.estado, s.partida, s.buscando_desde, s.aviso FROM arena_sala_miembros m JOIN arena_salas s ON s.id = m.sala WHERE m.sub = ?",
    sub
  );
}

// Crea la sala propia del jugador (y lo mete en ella). Reintenta si el código ya existe.
async function crearSala(env, sub, perfil, ahora, { modo = "equipo", region = "latam-norte" } = {}) {
  const id = crypto.randomUUID();
  for (let intento = 0; intento < 5; intento++) {
    try {
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO arena_salas (id, codigo, lider, modo, region, creada, actualizada) VALUES (?, ?, ?, ?, ?, ?, ?)"
        ).bind(id, codigoNuevo(), sub, modo, region, ahora, ahora),
        env.DB.prepare("INSERT INTO arena_sala_miembros (sub, sala, nick, foto, unido) VALUES (?, ?, ?, ?, ?)").bind(
          sub, id, perfil.nick, perfil.foto, ahora
        ),
      ]);
      return;
    } catch (e) {
      if (!/UNIQUE/i.test(String(e && e.message))) throw e;
      // Otra petición del mismo jugador ya le creó la sala.
      if (await miembroDe(env, sub)) return;
    }
  }
  throw new Error("no se pudo crear la sala");
}

// Saca al jugador de su sala: si era el último se borra; si era el líder, manda el que más lleva.
function sentenciasSalida(env, sub, sala) {
  return [
    env.DB.prepare("DELETE FROM arena_sala_miembros WHERE sub = ?").bind(sub),
    env.DB.prepare(
      "DELETE FROM arena_salas WHERE id = ? AND NOT EXISTS (SELECT 1 FROM arena_sala_miembros WHERE sala = ?)"
    ).bind(sala, sala),
    env.DB.prepare(
      `UPDATE arena_salas SET lider = (SELECT sub FROM arena_sala_miembros WHERE sala = ?1 ORDER BY unido, rowid LIMIT 1)
        WHERE id = ?1 AND lider = ?2`
    ).bind(sala, sub),
  ];
}

// Detiene las búsquedas demasiado largas y cierra sin resultado las partidas olvidadas.
async function limpiar(env, ahora) {
  const limiteBusqueda = new Date(Date.parse(ahora) - BUSQUEDA_MAX_MS).toISOString();
  const limitePartida = new Date(Date.parse(ahora) - PARTIDA_MAX_MS).toISOString();
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE arena_salas SET estado = 'formando', buscando_desde = NULL, aviso = 'caducada', actualizada = ? WHERE estado = 'buscando' AND buscando_desde < ?"
    ).bind(ahora, limiteBusqueda),
    env.DB.prepare(
      "UPDATE arena_partidas SET estado = 'sin_resultado', terminada = ? WHERE estado IN ('en_juego','pendiente') AND creada < ?"
    ).bind(ahora, limitePartida),
  ]);
}

// Media de la sala con las últimas 20 partidas válidas de cada jugador.
// Cuatro resultados neutros evitan clasificar a un recién llegado por una sola victoria.
async function emparejar(env, modo, region, ahora) {
  const plazas = PLAZAS[modo];
  const { results } = await env.DB.prepare(
    `WITH cola AS (
       SELECT id, buscando_desde FROM arena_salas WHERE estado='buscando' AND modo=?1 AND region=?2
       ORDER BY buscando_desde, id LIMIT 40
     ), miembros AS (
       SELECT m.sala, m.sub, c.buscando_desde FROM cola c JOIN arena_sala_miembros m ON m.sala=c.id
     ), ultimas AS (
       SELECT j.sub, ROW_NUMBER() OVER (PARTITION BY j.sub ORDER BY p.terminada DESC,p.id) AS orden,
         CASE WHEN p.puntos_a=p.puntos_b THEN 0.5 WHEN (p.puntos_a>p.puntos_b)=(j.equipo=1) THEN 1 ELSE 0 END AS valor
       FROM miembros m JOIN arena_partida_jugadores j ON j.sub=m.sub JOIN arena_partidas p ON p.id=j.partida
       WHERE (SELECT COUNT(*) FROM miembros)>=?4 AND p.estado='terminada' AND unixepoch(p.terminada)-unixepoch(p.creada)>=300
     ), niveles AS (
       SELECT sub, 100.0*(SUM(valor)+2)/(COUNT(*)+4) AS nivel FROM ultimas WHERE orden<=20 GROUP BY sub
     )
     SELECT m.sala AS id, COUNT(*) AS n, AVG(COALESCE(n.nivel,50)) AS nivel,
       unixepoch(?3)-unixepoch(m.buscando_desde) AS espera
     FROM miembros m LEFT JOIN niveles n ON n.sub=m.sub
     GROUP BY m.sala ORDER BY m.buscando_desde,m.sala`
  ).bind(modo, region, ahora, plazas * 2).all();
  const equipos = formarEquipos(results, plazas);
  if (!equipos) return;
  const [a,b] = equipos;

  const id = crypto.randomUUID();
  const todas = [...a, ...b];
  const huecos = (lista) => lista.map(() => "?").join(",");
  // Todo en una transacción: si alguna sala ya no buscaba, no se crea la partida y las demás vuelven a la cola.
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE arena_salas SET estado = 'emparejada', partida = ?, actualizada = ? WHERE estado = 'buscando' AND id IN (${huecos(todas)})`
    ).bind(id, ahora, ...todas),
    env.DB.prepare(
      `INSERT INTO arena_partidas (id, modo, region, mapa, estado, creada)
        SELECT ?, ?, ?, ?, 'en_juego', ? WHERE (SELECT COUNT(*) FROM arena_salas WHERE partida = ? AND estado = 'emparejada') = ?`
    ).bind(id, modo, region, alAzar(MAPAS), ahora, id, todas.length),
    env.DB.prepare(
      `INSERT INTO arena_partida_jugadores (partida, sub, equipo, nick, foto)
        SELECT ?, m.sub, CASE WHEN m.sala IN (${huecos(a)}) THEN 1 ELSE 2 END, m.nick, m.foto
        FROM arena_sala_miembros m WHERE m.sala IN (${huecos(todas)}) AND EXISTS (SELECT 1 FROM arena_partidas WHERE id = ?)`
    ).bind(id, ...a, ...todas, id),
    env.DB.prepare(
      `INSERT INTO arena_partida_grupos (partida, sub, sala, lider)
        SELECT ?, m.sub, m.sala, s.lider = m.sub FROM arena_sala_miembros m JOIN arena_salas s ON s.id = m.sala
        WHERE m.sala IN (${huecos(todas)}) AND EXISTS (SELECT 1 FROM arena_partidas WHERE id = ?)`
    ).bind(id, ...todas, id),
    env.DB.prepare(
      `UPDATE arena_salas SET estado = 'buscando', partida = NULL
        WHERE partida = ? AND NOT EXISTS (SELECT 1 FROM arena_partidas WHERE id = ?)`
    ).bind(id, id),
  ]);
}

// Una propuesta no puntúa. Solo un rival puede aceptar o impugnar ese marcador exacto.
async function responder(env, sub, yo, cuerpo, ahora, estado) {
  if (!yo.partida || yo.partida !== cuerpo.partida) fallo(409, "sin_partida");
  const cambio = env.DB.prepare(
    `UPDATE arena_partidas SET estado=?1, terminada=?2
     WHERE id=?3 AND estado='pendiente' AND puntos_a=?4 AND puntos_b=?5
       AND EXISTS (SELECT 1 FROM arena_partida_jugadores j JOIN arena_partida_jugadores rival
         ON j.partida=rival.partida AND j.equipo<>rival.equipo
         WHERE j.partida=?3 AND j.sub=?6 AND rival.sub=arena_partidas.reportada_por)`
  ).bind(estado, ahora, yo.partida, puntos(cuerpo.a), puntos(cuerpo.b), sub);
  const [r] = await env.DB.batch([
    cambio,
    env.DB.prepare(`INSERT OR IGNORE INTO arena_premios_partida(id)
      SELECT id FROM arena_partidas WHERE id=? AND estado='terminada' AND changes()=1
      AND unixepoch(terminada)-unixepoch(creada)>=300`).bind(yo.partida),
  ]);
  if (!r.meta.changes) fallo(409, "propuesta_invalida");
  if (estado === "terminada") await pagarPendientes(env);
}

async function estado(env, sub) {
  const yo = await miembroDe(env, sub);
  const [miembros, cola] = await env.DB.batch([
    env.DB.prepare("SELECT sub, nick, foto FROM arena_sala_miembros WHERE sala = ? ORDER BY unido, rowid").bind(yo.sala),
    env.DB.prepare(
      `SELECT COUNT(*) AS n FROM arena_sala_miembros m JOIN arena_salas s ON s.id = m.sala
        WHERE s.estado = 'buscando' AND s.modo = ? AND s.region = ?`
    ).bind(yo.modo, yo.region),
  ]);
  let partida = null;
  if (yo.estado === "emparejada" && yo.partida) {
    const [p, jugadores] = await env.DB.batch([
      env.DB.prepare("SELECT modo, region, mapa, estado, puntos_a, puntos_b, reportada_por, creada FROM arena_partidas WHERE id = ?").bind(yo.partida),
      env.DB.prepare("SELECT sub, equipo, nick, foto FROM arena_partida_jugadores WHERE partida = ? ORDER BY equipo, rowid").bind(yo.partida),
    ]);
    const fila = p.results[0];
    if (fila) {
      const equipos = [[], []];
      let tuEquipo = null;
      for (const j of jugadores.results) {
        if (j.sub === sub) tuEquipo = j.equipo;
        equipos[j.equipo === 1 ? 0 : 1].push({ nick: j.nick, foto: j.foto, tu: j.sub === sub });
      }
      partida = {
        id: yo.partida,
        puedeConfirmar: fila.estado === 'pendiente' && jugadores.results.some(j => j.sub === fila.reportada_por && j.equipo !== tuEquipo),
        modo: fila.modo,
        region: fila.region,
        mapa: fila.mapa,
        estado: fila.estado,
        creada: fila.creada,
        equipos,
        tuEquipo,
        resultado: !['pendiente','terminada'].includes(fila.estado) || fila.puntos_a == null ? null : { a: fila.puntos_a, b: fila.puntos_b },
      };
    }
  }
  return {
    ok: true,
    sala: {
      codigo: yo.codigo,
      modo: yo.modo,
      region: yo.region,
      estado: yo.estado,
      plazas: PLAZAS[yo.modo],
      lider: yo.lider === sub,
      buscandoDesde: yo.buscando_desde,
      aviso: yo.aviso,
      miembros: miembros.results.map((m) => ({ nick: m.nick, foto: m.foto, lider: m.sub === yo.lider, tu: m.sub === sub })),
    },
    cola: { buscando: cola.results[0].n },
    partida,
  };
}

const libre = (yo) =>
  yo.estado === "buscando" ? fallo(409, "en_busqueda") : yo.estado === "emparejada" ? fallo(409, "en_partida") : null;
const soloLider = (yo, sub) => (yo.lider !== sub ? fallo(403, "solo_lider") : null);
const puntos = (v) => (Number.isInteger(v) && v >= 0 && v <= 99 ? v : fallo(400, "resultado_invalido"));

const ACCIONES = {
  async sala(env, sub, yo, cuerpo, ahora) {
    soloLider(yo, sub);
    libre(yo);
    const modo = cuerpo.modo ?? yo.modo;
    const region = cuerpo.region ?? yo.region;
    if (!Object.hasOwn(PLAZAS, modo)) fallo(400, "modo_invalido");
    if (!REGIONES.includes(region)) fallo(400, "region_invalida");
    const { n } = await primera(env, "SELECT COUNT(*) AS n FROM arena_sala_miembros WHERE sala = ?", yo.sala);
    if (n > PLAZAS[modo]) fallo(409, "sala_grande");
    await env.DB.prepare("UPDATE arena_salas SET modo = ?, region = ?, actualizada = ? WHERE id = ?")
      .bind(modo, region, ahora, yo.sala).run();
  },

  async unirse(env, sub, yo, cuerpo, ahora, perfil) {
    const codigo = String(cuerpo.codigo ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(codigo)) fallo(400, "codigo_invalido");
    const destino = await primera(env, "SELECT id, modo, estado FROM arena_salas WHERE codigo = ?", codigo);
    libre(yo);
    if (!destino) fallo(404, "sala_no_encontrada");
    if (destino.id === yo.sala) return;
    if (destino.estado !== "formando") fallo(409, "sala_ocupada");
    const { n } = await primera(env, "SELECT COUNT(*) AS n FROM arena_sala_miembros WHERE sala = ?", destino.id);
    if (n >= PLAZAS[destino.modo]) fallo(409, "sala_llena");
    await env.DB.batch([
      ...sentenciasSalida(env, sub, yo.sala),
      env.DB.prepare("INSERT INTO arena_sala_miembros (sub, sala, nick, foto, unido) VALUES (?, ?, ?, ?, ?)").bind(
        sub, destino.id, perfil.nick, perfil.foto, ahora
      ),
    ]);
  },

  async salir(env, sub, yo, _cuerpo, ahora, perfil) {
    libre(yo);
    const { n } = await primera(env, "SELECT COUNT(*) AS n FROM arena_sala_miembros WHERE sala = ?", yo.sala);
    if (n <= 1) return;
    await env.DB.batch(sentenciasSalida(env, sub, yo.sala));
    await crearSala(env, sub, perfil, ahora, { modo: yo.modo, region: yo.region });
  },

  async buscar(env, sub, yo, _cuerpo, ahora) {
    if (yo.estado === "emparejada") fallo(409, "en_partida");
    soloLider(yo, sub);
    if (yo.estado === "formando") {
      const { n } = await primera(env, "SELECT COUNT(*) AS n FROM arena_sala_miembros WHERE sala = ?", yo.sala);
      if (n > PLAZAS[yo.modo]) fallo(409, "sala_grande");
      await env.DB.prepare(
        "UPDATE arena_salas SET estado = 'buscando', buscando_desde = ?, aviso = NULL, actualizada = ? WHERE id = ? AND estado = 'formando'"
      ).bind(ahora, ahora, yo.sala).run();
    }
    await emparejar(env, yo.modo, yo.region, ahora);
  },

  async cancelar(env, _sub, yo, _cuerpo, ahora) {
    await env.DB.prepare(
      "UPDATE arena_salas SET estado = 'formando', buscando_desde = NULL, actualizada = ? WHERE id = ? AND estado = 'buscando'"
    ).bind(ahora, yo.sala).run();
  },

  confirmar: (env, sub, yo, cuerpo, ahora) => responder(env, sub, yo, cuerpo, ahora, 'terminada'),
  disputar: (env, sub, yo, cuerpo, ahora) => responder(env, sub, yo, cuerpo, ahora, 'disputa'),

  async resultado(env, sub, yo, cuerpo) {
    const a = puntos(cuerpo.a);
    const b = puntos(cuerpo.b);
    if (a + b === 0) fallo(400, "resultado_invalido");
    if (yo.estado !== "emparejada" || !yo.partida || cuerpo.partida !== yo.partida) fallo(409, "sin_partida");
    const juega = await primera(env, "SELECT 1 AS si FROM arena_partida_jugadores WHERE partida = ? AND sub = ?", yo.partida, sub);
    if (!juega) fallo(409, "sin_partida");
    const r = await env.DB.prepare(
      "UPDATE arena_partidas SET estado = 'pendiente', puntos_a = ?, puntos_b = ?, reportada_por = ? WHERE id = ? AND estado = 'en_juego'"
    ).bind(a, b, sub, yo.partida).run();
    if (!r.meta.changes) fallo(409, "ya_reportada");
  },

  // Vuelve la sala al lobby (después de la partida, o si nadie la juega).
  async lobby(env, _sub, yo, _cuerpo, ahora) {
    await env.DB.prepare(
      "UPDATE arena_salas SET estado = 'formando', partida = NULL, buscando_desde = NULL, actualizada = ? WHERE id = ? AND estado = 'emparejada'"
    ).bind(ahora, yo.sala).run();
  },
};

// Han cambiado tu nombre o tu foto: también en la sala en la que estás. Las partidas guardan los que tenías.
export async function actualizarEnSala(env, sub, cambios) {
  await asegurarTablas(env);
  const columnas = ["nick", "foto"].filter((c) => c in cambios);
  await env.DB.prepare(`UPDATE arena_sala_miembros SET ${columnas.map((c) => c + " = ?").join(", ")} WHERE sub = ?`)
    .bind(...columnas.map((c) => cambios[c]), sub).run();
}

export async function atenderJugar(request, env, accion) {
  const metodo = request.method.toUpperCase();
  if (accion === "") {
    if (metodo !== "GET") return json({ ok: false, error: "Solo GET" }, 405);
  } else {
    if (!Object.hasOwn(ACCIONES, accion)) return json({ ok: false, error: "no_encontrado" }, 404);
    if (metodo !== "POST") return json({ ok: false, error: "Solo POST" }, 405);
  }

  let user;
  try {
    user = await usuarioDeSesion(request, env);
  } catch (e) {
    console.error("arena jugar: sesión no disponible", e && e.message || e);
    return json({ ok: false, error: "sesion_no_disponible" }, 503);
  }
  if (!user) return json({ ok: false, error: "sin_sesion" }, 401);

  try {
    await asegurarTablas(env);
    const ahora = new Date().toISOString();
    await limpiar(env, ahora);
    let yo = await miembroDe(env, user.sub);
    let perfil = null;
    if (!yo || accion === "unirse" || accion === "salir") perfil = await identidadVisible(env, request, user);
    if (!yo) {
      await crearSala(env, user.sub, perfil, ahora);
      yo = await miembroDe(env, user.sub);
    }
    if (accion === "lobby") await pagarPendientes(env);
    if (accion) {
      const cuerpo = await leerCuerpo(request);
      await ACCIONES[accion](env, user.sub, yo, cuerpo, ahora, perfil);
    } else if (yo.estado === "buscando") {
      // La cola avanza también al consultar: así se forma la partida aunque nadie más pulse Buscar.
      await emparejar(env, yo.modo, yo.region, ahora);
    }
    return json(await estado(env, user.sub));
  } catch (e) {
    if (e instanceof Fallo) return json({ ok: false, error: e.error }, e.status);
    throw e;
  }
}
