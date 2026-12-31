// Las difusiones guardadas en D1 (vantsgg-data-v1) y su revisión. Una difusión acompaña a un directo de Twitch o Kick:
// espera la señal, cuenta las partidas que se terminan mientras dura y se cierra sola. Lo que se abre y se elige está en
// src/difusion.js.
//
// La revisión corre cada dos minutos mientras haya alguna abierta (src/revisor.js) y también cuando el jugador tiene el
// panel abierto. Los canales salen de /directos, que vants-integraciones mira cada dos minutos, y el ELO y las partidas de
// FACEIT, de /faceit/jugador: ninguna de las dos pide sesión. Se guardan 30 días.
import { asegurarTablas as tablasDePartidas } from "./partidas-tablas.js";

const INT = "https://int.vants.cc";
const MINUTO = 60000;
export const ESPERA_MS = 30 * MINUTO; // para empezar a emitir desde que se abre
const CORTE_MS = 10 * MINUTO; // sin señal antes de darla por terminada
const SIN_SABER_MS = 30 * MINUTO; // lo mismo cuando no se sabe si el canal emite
const RECIENTE_MS = 10 * MINUTO; // más vieja, la última revisión de un canal no dice nada
const GUARDADAS_MS = 30 * 1440 * MINUTO;
const POR_VUELTA = 15; // cada una son dos consultas, y el plan gratuito da 50 por ejecución

const TABLAS = [
  `CREATE TABLE IF NOT EXISTS arena_difusiones (
    id TEXT PRIMARY KEY, sub TEXT NOT NULL, plataforma TEXT NOT NULL, canal TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'esperando', creada TEXT NOT NULL, vivo_desde TEXT, ultima_senal TEXT, terminada TEXT,
    senal INTEGER NOT NULL DEFAULT 0, espectadores INTEGER, espectadores_max INTEGER,
    faceit TEXT, elo INTEGER, nivel INTEGER, revisada TEXT NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS arena_difusiones_abierta ON arena_difusiones (sub) WHERE estado <> 'terminada'`,
  `CREATE INDEX IF NOT EXISTS arena_difusiones_sub ON arena_difusiones (sub, creada)`,
  `CREATE INDEX IF NOT EXISTS arena_difusiones_creada ON arena_difusiones (creada)`,
  `CREATE TABLE IF NOT EXISTS arena_difusion_partidas (
    difusion TEXT NOT NULL, partida TEXT NOT NULL, victoria INTEGER NOT NULL, fecha TEXT NOT NULL, PRIMARY KEY (difusion, partida))`,
  `CREATE TABLE IF NOT EXISTS arena_overlays (
    sub TEXT PRIMARY KEY, clave TEXT NOT NULL UNIQUE, nick TEXT NOT NULL,
    modo TEXT NOT NULL DEFAULT 'partidas', partidas TEXT NOT NULL DEFAULT 'barra', torneo TEXT NOT NULL DEFAULT 'recorrido',
    idioma TEXT NOT NULL DEFAULT 'es', copa TEXT, equipo TEXT, confirmado INTEGER NOT NULL DEFAULT 0, copa_revisada TEXT)`,
  `CREATE INDEX IF NOT EXISTS arena_overlays_copa ON arena_overlays (copa) WHERE copa IS NOT NULL`,
];

let listas = null;
export function asegurarTablas(env) {
  listas ||= tablasDePartidas(env)
    .then(() => env.DB.batch(TABLAS.map((sql) => env.DB.prepare(sql))))
    .catch((e) => {
      listas = null;
      throw e;
    });
  return listas;
}

export const urlCanal = (plataforma, canal) => (plataforma === "kick" ? "https://kick.com/" : "https://www.twitch.tv/") + canal;
const entero = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
const mayor = (...fechas) => fechas.filter(Boolean).sort().at(-1);

async function leerJson(env, ruta) {
  try {
    const r = await env.VANTS_INT.fetch(new Request(INT + ruta, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(9000) }));
    const d = r.ok ? await r.json() : null;
    return d && d.ok === true ? d : null;
  } catch (e) {
    console.error("arena difusión", ruta.split("?")[0], (e && e.message) || e);
    return null;
  }
}
const leerDirectos = async (env) => {
  const d = await leerJson(env, "/directos");
  return d && Array.isArray(d.directos) ? d.directos : null;
};

// Lo que se sabe del canal ahora: { enVivo, desde, espectadores }, o null si nadie lo ha mirado hace poco.
function senalDe(directos, { plataforma, canal }, ahora) {
  const c = directos && directos.find((x) => x && x.plataforma === plataforma && String(x.canal).toLowerCase() === canal);
  const mirado = c ? Date.parse(String(c.actualizado).replace(" ", "T") + "Z") : NaN;
  if (!(Date.parse(ahora) - mirado < RECIENTE_MS)) return null;
  const desde = Date.parse(c.desde);
  return { enVivo: c.en_vivo === true, desde: Number.isNaN(desde) ? null : new Date(desde).toISOString(), espectadores: entero(c.espectadores) };
}

// Lo que cambia en la difusión según la señal.
function siguiente(fila, senal, ahora) {
  const t = Date.parse(ahora);
  const limite = Date.parse(fila.creada) + ESPERA_MS;
  if (senal && senal.enVivo && (fila.estado === "en_vivo" || !senal.desde || Date.parse(senal.desde) <= limite)) {
    return {
      estado: "en_vivo", senal: 1, ultima_senal: ahora, espectadores: senal.espectadores,
      vivo_desde: fila.vivo_desde ?? mayor(fila.creada, senal.desde),
      espectadores_max: Math.max(fila.espectadores_max ?? 0, senal.espectadores ?? 0),
    };
  }
  if (fila.estado === "esperando") {
    return t > limite + (senal ? 0 : SIN_SABER_MS) ? { estado: "terminada", terminada: ahora } : {};
  }
  const corte = t - Date.parse(fila.ultima_senal) > (senal ? CORTE_MS : SIN_SABER_MS);
  return { senal: 0, espectadores: null, ...(corte && { estado: "terminada", terminada: fila.ultima_senal }) };
}

// Las partidas que ha terminado desde que abrió la difusión: las de Jugar y las de FACEIT.
async function partidasDe(env, fila, faceit) {
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.terminada AS fecha, CASE WHEN j.equipo = 1 THEN p.puntos_a > p.puntos_b ELSE p.puntos_b > p.puntos_a END AS victoria
      FROM arena_partida_jugadores j JOIN arena_partidas p ON p.id = j.partida
      WHERE j.sub = ? AND p.estado = 'terminada' AND p.terminada >= ? AND p.puntos_a <> p.puntos_b`,
  ).bind(fila.sub, fila.creada).all();
  const suyas = (faceit && Array.isArray(faceit.partidas) ? faceit.partidas : []).flatMap((p) => {
    const fecha = Date.parse(p && p.fecha);
    return typeof p?.id === "string" && fecha >= Date.parse(fila.creada) ? [{ id: "faceit:" + p.id.slice(0, 80), fecha: new Date(fecha).toISOString(), victoria: p.victoria === true ? 1 : 0 }] : [];
  });
  return [...results, ...suyas];
}

// Pone al día una difusión abierta. Lo que no responde se deja como estaba.
export async function revisar(env, fila, { ahora, directos }) {
  const faceit = fila.faceit ? await leerJson(env, "/faceit/jugador?id=" + fila.faceit) : null;
  const partidas = await partidasDe(env, fila, faceit);
  const cambios = {
    ...siguiente(fila, senalDe(directos, fila, ahora), ahora),
    ...(faceit && faceit.jugador && { elo: entero(faceit.jugador.elo) ?? fila.elo, nivel: entero(faceit.jugador.nivel) ?? fila.nivel }),
    revisada: ahora,
  };
  const columnas = Object.keys(cambios);
  await env.DB.batch([
    ...partidas.map((p) => env.DB.prepare("INSERT OR IGNORE INTO arena_difusion_partidas (difusion, partida, victoria, fecha) VALUES (?, ?, ?, ?)").bind(fila.id, p.id, p.victoria, p.fecha)),
    // Si se ha cerrado mientras tanto, se queda cerrada.
    env.DB.prepare(`UPDATE arena_difusiones SET ${columnas.map((c) => c + " = ?").join(", ")} WHERE id = ? AND estado <> 'terminada'`)
      .bind(...columnas.map((c) => cambios[c]), fila.id),
  ]);
}

export const revisarUna = async (env, fila, ahora) => revisar(env, fila, { ahora, directos: await leerDirectos(env) });

// La revisión de todas: primero las que llevan más tiempo sin mirarse. Devuelve cuántas ha encontrado abiertas, si se han
// quedado fuera algunas y si hay guardadas que habrá que borrar.
export async function revisarAbiertas(env) {
  await asegurarTablas(env);
  const ahora = new Date().toISOString();
  const limite = new Date(Date.parse(ahora) - GUARDADAS_MS).toISOString();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM arena_difusion_partidas WHERE difusion IN (SELECT id FROM arena_difusiones WHERE creada < ?)").bind(limite),
    env.DB.prepare("DELETE FROM arena_difusiones WHERE creada < ?").bind(limite),
  ]);
  const { results } = await env.DB.prepare("SELECT * FROM arena_difusiones WHERE estado <> 'terminada' ORDER BY revisada LIMIT ?").bind(POR_VUELTA + 1).all();
  const tocan = results.slice(0, POR_VUELTA);
  const directos = tocan.length ? await leerDirectos(env) : null;
  for (let i = 0; i < tocan.length; i += 5) {
    await Promise.all(
      tocan.slice(i, i + 5).map((fila) => revisar(env, fila, { ahora, directos }).catch((e) => console.error("arena difusión: revisión", (e && e.message) || e))),
    );
  }
  const quedan = await env.DB.prepare("SELECT EXISTS (SELECT 1 FROM arena_difusiones WHERE estado <> 'terminada') AS abiertas, EXISTS (SELECT 1 FROM arena_difusiones) AS guardadas").first();
  return { abiertas: quedan.abiertas === 1, faltan: results.length > POR_VUELTA, guardadas: quedan.guardadas === 1 };
}

// Los directos de los equipos confirmados en un torneo, de más a menos espectadores.
export async function directosDeTorneo(env, slug) {
  await asegurarTablas(env);
  const { results } = await env.DB.prepare(
    `SELECT d.plataforma, d.canal, d.espectadores, o.equipo FROM arena_overlays o JOIN arena_difusiones d ON d.sub = o.sub
      WHERE o.copa = ? AND o.confirmado = 1 AND d.estado = 'en_vivo' AND d.senal = 1 ORDER BY d.espectadores DESC LIMIT 20`,
  ).bind(slug).all();
  return results.map((d) => ({ plataforma: d.plataforma, canal: d.canal, url: urlCanal(d.plataforma, d.canal), equipo: d.equipo, espectadores: d.espectadores }));
}
