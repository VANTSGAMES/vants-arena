// GET /api/arena/ranking — ranking real de la comunidad para la Arena.
// Lee las dos tablas públicas de vants-integraciones (FACEIT de CS2 y rango de VALORANT) y la carrera
// de Jugar (src/carrera.js), y devuelve solo lo que se muestra. La XP antigua, los identificadores internos y los equipos
// no salen. Al servicio no se le pasan cookies, cabeceras ni parámetros del cliente.
import { leerCarrera, pagarSemana } from "./carrera.js";
import { json } from "./http.js";

const MAXIMO = 100;
const FUENTES = {
  cs2: ["https://int.vants.cc/ranking", "faceit", jugadorCs2],
  valorant: ["https://int.vants.cc/valorant/ranking", "jugadores", jugadorValorant],
};

const PID = /^[0-9a-f]{16}$/; // identificador público de un jugador, para abrir su perfil
const texto = (v, max = 40) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const enRango = (v, min, max) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null);
const entero = (v, min, max) => (Number.isInteger(v) ? enRango(v, min, max) : null);
const enlace = (v, prefijo) =>
  typeof v === "string" && v.length <= 500 && v.startsWith(prefijo) ? v : null;

function sinVacios(objeto) {
  return Object.fromEntries(Object.entries(objeto).filter(([, v]) => v !== null));
}

function jugadorCs2(j) {
  const faceit = texto(j.nick);
  const nombre = texto(j.vants) || faceit;
  if (!nombre) return null;
  return {
    nombre,
    pid: typeof j.pid === "string" && PID.test(j.pid) ? j.pid : null,
    faceit,
    avatar: enlace(j.avatar, "https://"),
    pais: typeof j.pais === "string" && /^[a-z]{2}$/.test(j.pais) ? j.pais : null,
    nivel: entero(j.nivel, 1, 10),
    elo: entero(j.elo, 0, 10000),
    partidas: entero(j.partidas, 0, 1000000),
    winrate: enRango(j.winrate, 0, 100),
    kd: enRango(j.kd, 0, 50),
    url: enlace(j.url, "https://www.faceit.com/"),
  };
}

function jugadorValorant(j) {
  const nombre = texto(j.nick);
  if (!nombre) return null;
  const soloDiscord = j.cuenta === false; // miembro del Discord de VANTS sin cuenta en la web: no tiene perfil
  return {
    nombre,
    pid: !soloDiscord && typeof j.pid === "string" && PID.test(j.pid) ? j.pid : null,
    soloDiscord: soloDiscord || null,
    avatar: enlace(j.avatar, "https://"),
    rango: texto(j.tier, 30),
    icono: enlace(j.icono, "https://media.valorant-api.com/"),
    region: typeof j.region === "string" && /^[a-z-]{2,12}$/.test(j.region) ? j.region : null,
  };
}

// SQLite guarda "2026-12-21 04:02:51" (UTC); valorant da ISO. Se devuelve la más reciente en ISO.
function fecha(v) {
  if (typeof v !== "string") return null;
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v) ? v.replace(" ", "T") + "Z" : v;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) && /^\d{4}-\d{2}-\d{2}T/.test(iso) ? ms : null;
}

async function leerFuente(env, [url, clave, elegir]) {
  try {
    const r = await env.VANTS_INT.fetch(
      new Request(url, { headers: { Accept: "application/json" }, redirect: "manual", signal: AbortSignal.timeout(8000) }),
    );
    if (!r.ok) return null;
    const datos = await r.json();
    if (!datos || datos.ok !== true || !Array.isArray(datos[clave])) return null;
    const jugadores = [];
    let ultima = null;
    for (const fila of datos[clave]) {
      if (jugadores.length >= MAXIMO) break;
      const jugador = fila && typeof fila === "object" ? elegir(fila) : null;
      if (!jugador) continue;
      jugadores.push({ pos: jugadores.length + 1, ...sinVacios(jugador) });
      const ms = fecha(fila.actualizado);
      if (ms !== null && (ultima === null || ms > ultima)) ultima = ms;
    }
    return { actualizado: ultima === null ? null : new Date(ultima).toISOString(), jugadores };
  } catch {
    return null;
  }
}

export async function leerRanking(env, ctx) {
  const [cs2, valorant, carrera] = await Promise.all([
    leerFuente(env, FUENTES.cs2),
    leerFuente(env, FUENTES.valorant),
    leerCarrera(env).catch((e) => {
      console.error("arena carrera", (e && e.stack) || e);
      return null;
    }),
  ]);
  if (carrera) ctx.waitUntil(pagarSemana(env).catch((e) => console.error("arena premios", (e && e.stack) || e)));
  if (!cs2 && !valorant && !carrera) return json({ ok: false, error: "servicio_no_disponible" }, 503);
  return new Response(JSON.stringify({ ok: true, cs2, valorant, carrera }), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60" },
  });
}
