// Datos públicos de las clasificaciones externas, también para las fichas de VALORANT.
const MAXIMO = 100;
const FUENTES = {
  cs2: ["https://int.vants.cc/ranking", "faceit", jugadorCs2],
  valorant: ["https://int.vants.cc/valorant/ranking", "jugadores", jugadorValorant],
};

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
  return {
    nombre,
    soloDiscord: j.cuenta === false || null, // miembro del Discord de VANTS sin cuenta en la web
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
      // La dirección de comunidad ocupa 25 caracteres. Nunca puede coincidir con un alias ni con un pid de cuenta.
      if (typeof fila.pid === "string" && /^[0-9a-f]{16}$/.test(fila.pid)) {
        if (jugador.soloDiscord) jugador.pid = "valorant-" + fila.pid;
        else if (fila.cuenta !== false) jugador.pid = fila.pid;
      }
      jugadores.push({ pos: jugadores.length + 1, ...sinVacios(jugador) });
      const ms = fecha(fila.actualizado);
      if (ms !== null && (ultima === null || ms > ultima)) ultima = ms;
    }
    return { actualizado: ultima === null ? null : new Date(ultima).toISOString(), jugadores };
  } catch {
    return null;
  }
}

export const leerFaceit = env => leerFuente(env, FUENTES.cs2);
export const leerValorant = env => leerFuente(env, FUENTES.valorant);
