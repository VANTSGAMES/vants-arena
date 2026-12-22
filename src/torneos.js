// GET /api/arena/torneos — torneos publicados para la Arena: próximos, en curso y finalizados.
// Los lee de la API pública del Worker antiguo (/api/tournaments, binding VANTS_WEB), que tiene la
// tabla de torneos, y devuelve solo lo que se muestra: sin los de ejemplo, sin identificadores
// internos, descripciones ni reglas. No se pasan cookies, cabeceras ni parámetros del cliente.
import { json } from "./http.js";

const MAXIMO = 100;
const LISTAS = { proximos: "upcoming", enCurso: "ongoing", finalizados: "archive" };
const ESTADOS = new Set(["upcoming", "ongoing", "live", "archive", "finished"]);

export const texto = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
export const fecha = (v) => {
  const ms = typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) ? Date.parse(v) : NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};

function premio(p) {
  if (!p || typeof p !== "object") return null;
  const valor = p.value;
  const ok = typeof valor === "number" && Number.isFinite(valor) && valor > 0 && valor <= 10_000_000;
  return ok && typeof p.currency === "string" && /^[A-Z]{3}$/.test(p.currency)
    ? { valor, moneda: p.currency }
    : null;
}

// Lo que se enseña de un torneo. También lo usa su ficha (src/torneo.js).
export function elegir(t) {
  const slug = typeof t.slug === "string" && /^[a-z0-9][a-z0-9-]{0,139}$/.test(t.slug) ? t.slug : null;
  const nombre = texto(t.nombre, 80);
  if (!slug || !nombre) return null;
  const juego = t.game && typeof t.game === "object" ? t.game : {};
  const cuota = typeof t.fee === "number" && Number.isFinite(t.fee) && t.fee >= 0 && t.fee <= 100_000 ? t.fee : null;
  const plazas = Number.isInteger(t.max_teams) && t.max_teams >= 1 && t.max_teams <= 1024 ? t.max_teams : null;
  const salida = {
    slug,
    nombre,
    juego: typeof juego.slug === "string" && /^[a-z0-9-]{1,30}$/.test(juego.slug) ? juego.slug : null,
    nombreJuego: texto(juego.nombre, 40),
    estado: ESTADOS.has(t.estado) ? t.estado : null,
    region: texto(t.region, 40),
    modalidad: t.location_type === "lan" ? "lan" : "online",
    premio: premio(t.prize),
    cuota,
    plazas,
    empieza: fecha(t.starts_at),
    termina: fecha(t.ends_at),
    logo: typeof t.logo_url === "string" && t.logo_url.length <= 500 && t.logo_url.startsWith("https://") ? t.logo_url : null,
    formato: texto(t.formato, 80),
    major: t.major === true ? true : null,
  };
  return Object.fromEntries(Object.entries(salida).filter(([, v]) => v !== null));
}

// Una lista de torneos ya limpia, o null si falla. También la usa Novedades (src/novedades.js).
export async function leerLista(env, estado) {
  try {
    const r = await env.VANTS_WEB.fetch(
      new Request(`https://vants.cc/api/tournaments?estado=${estado}&porPagina=100`, {
        headers: { Accept: "application/json" },
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
      }),
    );
    if (!r.ok) return null;
    const datos = await r.json();
    const items = datos && datos.ok === true && datos.data && datos.data.items;
    if (!Array.isArray(items)) return null;
    const torneos = [];
    for (const t of items) {
      if (torneos.length >= MAXIMO) break;
      if (!t || typeof t !== "object" || t.is_demo !== false) continue;
      const torneo = elegir(t);
      if (torneo) torneos.push(torneo);
    }
    return torneos;
  } catch {
    return null;
  }
}

export async function leerTorneos(env) {
  const claves = Object.keys(LISTAS);
  const listas = await Promise.all(claves.map((c) => leerLista(env, LISTAS[c])));
  if (listas.every((l) => l === null)) return json({ ok: false, error: "servicio_no_disponible" }, 503);
  const cuerpo = { ok: true };
  claves.forEach((c, i) => (cuerpo[c] = listas[i]));
  return new Response(JSON.stringify(cuerpo), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60" },
  });
}
