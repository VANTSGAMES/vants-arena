// GET /api/arena/highlights — el muro de Highlights con datos reales:
// - Primero los clips públicos que sube la comunidad desde VANTS PC (vants-integraciones
//   /clips/comunidad). Solo se aceptan archivos de VANTS (/clips/archivo/<id>) y se sirven desde
//   /int de la web (int.vants.cc ya no es público). La portada, solo si es la del mismo clip.
// - Con ellos, por fecha, las jugadas de CS2 que los jugadores tienen en Allstar (vants-integraciones
//   /allstar/comunidad): con su autor, los destacados marcados y, si hay más, `siguiente` para pedirlas con ?antes=.
// - Detrás, los últimos vídeos del YouTube de VANTS (Worker antiguo, /api/youtube/ultimos).
// Solo los campos que se pintan. No se pasan cookies, cabeceras ni parámetros del cliente.
import { json } from "./http.js";

const MAXIMO = 24;
const ARCHIVO = /^https:\/\/(?:vants\.cc\/int|int\.vants\.cc)\/clips\/archivo\/([0-9a-f]{32})$/;
const PORTADA = /^https:\/\/(?:vants\.cc\/int|int\.vants\.cc)\/clips\/mini\/([0-9a-f]{32})$/;
const PID = /^[0-9a-f]{16}$/;
const CURSOR = /^[\dTZ:-]{20}_[A-Za-z0-9]{1,40}$/; // el `siguiente` de /allstar/comunidad
const MINIATURA_ALLSTAR = /^https:\/\/media\d*\.allstar\.gg\/[\w./-]+$/;
// El juego de un vídeo de YouTube se deduce del nombre del juego en el título, nada más.
const JUEGOS = [
  ["valorant", /valorant/i],
  ["cs2", /\bcs2\b|counter[- ]?strike/i],
  ["freefire", /free ?fire/i],
];

const texto = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
// Las etiquetas (#shorts, #valorant...) sobran en el título que se pinta. «EP #5» no es una etiqueta.
const sinEtiquetas = (v) =>
  typeof v === "string" ? v.replace(/(^|\s)#\p{L}[\p{L}\p{N}_]*/gu, " ").replace(/\s+/g, " ").trim() : null;
const fecha = (v) => {
  const ms = typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) ? Date.parse(v) : NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};
const limpio = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null));

export async function leer(binding, url) {
  try {
    const r = await binding.fetch(
      new Request(url, { headers: { Accept: "application/json" }, redirect: "manual", signal: AbortSignal.timeout(8000) }),
    );
    if (!r.ok) return null;
    const datos = await r.json();
    return datos && datos.ok === true ? datos : null;
  } catch {
    return null;
  }
}

export function clip(c) {
  const id = c && (ARCHIVO.exec(c.video) || ARCHIVO.exec(c.url))?.[1];
  if (!id) return null;
  const portada = c && PORTADA.exec(c.miniatura)?.[1] === id ? "/int/clips/mini/" + id : null;
  return limpio({
    id: "clip-" + id,
    fuente: "clip",
    titulo: texto(sinEtiquetas(c.titulo), 100) || "Clip de la comunidad",
    autor: texto(c.autor, 40),
    juego: typeof c.juego === "string" && /^[a-z0-9-]{1,30}$/.test(c.juego) && c.juego !== "otro" ? c.juego : null,
    fecha: fecha(c.creado),
    video: "/int/clips/archivo/" + id,
    poster: portada,
  });
}

// `url` es el reproductor que manda Allstar: se usa tal cual. Sin autor si no se sabe de quién es la jugada.
export function clipAllstar(c) {
  if (!c || !URL.canParse(c.url)) return null;
  const url = new URL(c.url);
  const id = url.searchParams.get("clip");
  if (url.origin !== "https://allstar.gg" || url.pathname !== "/iframe" || !/^[A-Za-z0-9]{1,40}$/.test(id)) return null;
  return limpio({
    id: "allstar-" + id,
    fuente: "allstar",
    titulo: texto(c.titulo, 100) || "Jugada de CS2",
    autor: texto(c.autor, 40),
    jugador: PID.test(c.pid) ? c.pid : null, // su perfil
    avatar: typeof c.avatar === "string" && c.avatar.startsWith("https://") ? c.avatar : null,
    juego: "cs2", // VANTS solo lee y pide clips de CS2
    fecha: fecha(c.creado),
    poster: MINIATURA_ALLSTAR.test(c.miniatura) ? c.miniatura : null,
    enlace: url.href,
  });
}

function videoYoutube(v) {
  const id = v && typeof v.id === "string" && /^[A-Za-z0-9_-]{11}$/.test(v.id) ? v.id : null;
  if (!id) return null;
  const titulo = typeof v.titulo === "string" ? v.titulo : "";
  return limpio({
    id: "yt-" + id,
    fuente: "youtube",
    titulo: texto(sinEtiquetas(titulo), 100) || "Vídeo de VANTS",
    juego: JUEGOS.find(([, patron]) => patron.test(titulo))?.[0] ?? null,
    fecha: fecha(v.fecha),
    // La portada y el enlace se construyen con el identificador: no se sigue lo que venga guardado.
    poster: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    youtube: id,
    enlace: "https://www.youtube.com/watch?v=" + id,
  });
}

const deAllstar = (lista) => (Array.isArray(lista) ? lista.map(clipAllstar) : []).filter(Boolean);
export const porFecha = (a, b) => (Date.parse(b.fecha) || Infinity) - (Date.parse(a.fecha) || Infinity) || 0;
const COMUNIDAD = "https://int.vants.cc/allstar/comunidad";

// El nombre y la foto de un jugador son los de su ficha de Arena, y solo hay enlace a su perfil si lo tiene y no está oculto.
async function conFicha(env, highlights) {
  const pids = [...new Set(highlights.map((h) => h.jugador).filter(Boolean))];
  if (!pids.length) return highlights;
  const { results } = await env.DB.prepare("SELECT pid, nick, foto, oculta FROM arena_fichas WHERE pid IN (SELECT value FROM json_each(?))")
    .bind(JSON.stringify(pids)).all().catch(() => ({ results: [] })); // la tabla se crea con la primera ficha
  const fichas = new Map(results.map((f) => [f.pid, f]));
  return highlights.map((h) => {
    if (!h.jugador) return h;
    const f = fichas.get(h.jugador);
    const enlace = f ? !f.oculta : !!h.autor;
    return limpio({ ...h, autor: f?.nick ?? h.autor ?? "Jugador de VANTS", avatar: f ? f.foto : h.avatar ?? null, jugador: enlace ? h.jugador : null });
  });
}

async function responder(env, highlights, siguiente) {
  const vistos = new Set();
  const unicos = await conFicha(env, highlights.filter((h) => h && !vistos.has(h.id) && vistos.add(h.id)));
  return new Response(JSON.stringify({ ok: true, highlights: unicos, ...(CURSOR.test(siguiente) && { siguiente }) }), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60" },
  });
}

// `antes`: el `siguiente` de la página anterior. Solo siguen los de Allstar; de lo demás está todo en la primera.
export async function leerHighlights(env, antes = null) {
  if (CURSOR.test(antes)) {
    const mas = await leer(env.VANTS_INT, `${COMUNIDAD}?antes=${encodeURIComponent(antes)}`);
    return mas ? responder(env, deAllstar(mas.clips), mas.siguiente) : json({ ok: false, error: "servicio_no_disponible" }, 503);
  }
  const [clips, allstar, youtube] = await Promise.all([
    leer(env.VANTS_INT, "https://int.vants.cc/clips/comunidad"),
    leer(env.VANTS_INT, COMUNIDAD),
    leer(env.VANTS_WEB, "https://vants.cc/api/youtube/ultimos"),
  ]);
  if (!clips && !allstar && !youtube) return json({ ok: false, error: "servicio_no_disponible" }, 503);
  const jugadas = [
    ...(Array.isArray(clips?.clips) ? clips.clips.map(clip).slice(0, MAXIMO) : []),
    ...deAllstar(allstar?.destacados).map((c) => ({ ...c, destacado: true })),
    ...deAllstar(allstar?.clips),
  ].filter(Boolean);
  const videos = Array.isArray(youtube?.videos) ? youtube.videos.map(videoYoutube) : [];
  return responder(env, [...jugadas.sort(porFecha), ...videos.slice(0, Math.max(0, MAXIMO - jugadas.length))], allstar?.siguiente);
}
