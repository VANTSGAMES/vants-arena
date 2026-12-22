// GET /api/arena/highlights — el muro de Highlights con datos reales:
// - Primero los clips públicos que sube la comunidad desde VANTS PC (vants-integraciones
//   /clips/comunidad). Solo se aceptan archivos de VANTS (/clips/archivo/<id>) y se sirven desde
//   /int de la web (int.vants.cc ya no es público). La portada, solo si es la del mismo clip.
// - Detrás, los últimos vídeos del YouTube de VANTS (Worker antiguo, /api/youtube/ultimos).
// Solo los campos que se pintan. No se pasan cookies, cabeceras ni parámetros del cliente.
import { json } from "./http.js";

const MAXIMO = 24;
const ARCHIVO = /^https:\/\/(?:vants\.cc\/int|int\.vants\.cc)\/clips\/archivo\/([0-9a-f]{32})$/;
const PORTADA = /^https:\/\/(?:vants\.cc\/int|int\.vants\.cc)\/clips\/mini\/([0-9a-f]{32})$/;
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

async function leer(binding, url) {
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

export async function leerHighlights(env) {
  const [clips, youtube] = await Promise.all([
    leer(env.VANTS_INT, "https://int.vants.cc/clips/comunidad"),
    leer(env.VANTS_WEB, "https://vants.cc/api/youtube/ultimos"),
  ]);
  if (!clips && !youtube) return json({ ok: false, error: "servicio_no_disponible" }, 503);
  const vistos = new Set();
  const highlights = [
    ...(Array.isArray(clips?.clips) ? clips.clips.map(clip) : []),
    ...(Array.isArray(youtube?.videos) ? youtube.videos.map(videoYoutube) : []),
  ]
    .filter((h) => h && !vistos.has(h.id) && vistos.add(h.id))
    .slice(0, MAXIMO);
  return new Response(JSON.stringify({ ok: true, highlights }), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60" },
  });
}
