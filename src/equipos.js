// GET /api/arena/equipos — equipos reales de VANTS para la vista de Equipos.
// - La lista sale de la API pública de vants-integraciones (/api/teams), sin los de
//   demostración, y se muestran como mucho MAXIMO equipos.
// - La plantilla de cada equipo sale de /api/teams/<slug> (nombre, rol y país) y se completa con
//   /int/equipos/<slug> o /int/roster-oficial para VANTS TEAM (cuenta, foto y nivel de FACEIT).
// - Se devuelve solo lo que se pinta, y el `pid` público de cada jugador para abrir su perfil: sin identificadores
//   internos, slugs de jugador, biografías ni países escritos a mano. El logo se sirve desde vants.cc/int (int.vants.cc ya no es público).
// No se pasan cookies, cabeceras ni parámetros del cliente.
import { json } from "./http.js";

const MAXIMO = 12;
const PLANTILLA = 10;
const JUGADORES = 6;
const SLUG = /^[a-z0-9][a-z0-9-]{0,47}$/;

const texto = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const entero = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : null);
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

// Solo el logo propio del equipo, servido por vants-integraciones a través de vants.cc/int.
export function logo(url, slug) {
  if (typeof url !== "string") return null;
  const m = url.match(/^https:\/\/(?:int\.vants\.cc|vants\.cc\/int)\/equipos\/logo\/([a-z0-9-]{1,80})(\?v=[A-Za-z0-9]{1,24})?$/);
  return m && m[1] === slug ? `/int/equipos/logo/${slug}${m[2] ?? ""}` : null;
}

function plantilla(detalle, miembros) {
  const lista = detalle && detalle.data && Array.isArray(detalle.data.plantilla) ? detalle.data.plantilla : null;
  if (!lista) return null;
  const porSlug = new Map();
  if (miembros && miembros.vants === true && Array.isArray(miembros.miembros)) {
    for (const m of miembros.miembros) if (m && typeof m.slug === "string") porSlug.set(m.slug, m);
  }
  const jugadores = [];
  const paises = new Set();
  for (const p of lista) {
    if (!p || typeof p !== "object" || p.is_demo === true) continue;
    const nombre = texto(p.nombre, 32);
    if (!nombre) continue;
    const pais = typeof p.pais === "string" && /^[A-Za-z]{2}$/.test(p.pais) ? p.pais.toUpperCase() : null;
    if (pais) paises.add(pais);
    const m = porSlug.get(p.slug) ?? {};
    const avatar = typeof m.avatar === "string" && m.avatar.length <= 500 && m.avatar.startsWith("https://") ? m.avatar : null;
    jugadores.push(limpio({ nombre, rol: texto(p.rol, 24), nivel: entero(m.nivel, 1, 10), elo: entero(m.elo, 1, 6000), avatar, pid: typeof m.pid === "string" && /^[0-9a-f]{16}$/.test(m.pid) ? m.pid : null }));
  }
  return { jugadores, paises: [...paises].slice(0, 6) };
}

// La plantilla publicada de un equipo ({ jugadores, paises }), sin sus fotos ni sus niveles, o null si no responde.
export const plantillaDe = async (env, slug) => plantilla(await leer(env.VANTS_INT, "https://vants.cc/api/teams/" + slug), null);
// La bandera de un equipo: el país del primero de su plantilla que lo tenga puesto.
export const paisDeEquipo = async (env, slug) => (await plantillaDe(env, slug))?.paises[0] ?? null;

// El equipo oficial lleva su propia plantilla verificada. La lista de /api/teams solo
// trae el texto del cargo y puede conservar el nombre anterior al cambio de cuenta.
function plantillaOficial(datos) {
  if (!Array.isArray(datos?.jugadores) || !datos.jugadores.length) return null;
  const filas = datos.jugadores.filter(j => j && typeof j === "object");
  return plantilla(
    { data: { plantilla: filas.map((j, i) => ({ slug: String(i), nombre: texto(j.cuenta, 32) ?? j.nombre, rol: j.rol, pais: j.pais })) } },
    { vants: true, miembros: filas.map((j, i) => ({ slug: String(i), pid: j.pid, avatar: j.avatar, nivel: j.faceit?.nivel, elo: j.faceit?.elo })) },
  );
}

// El identificador lo da el servicio de equipos. Nunca se busca una cuenta por apodo.
async function completar(env, jugadores) {
  const ids = [...new Set(jugadores.map(j => j.pid).filter(Boolean))].slice(0, 80);
  if (!ids.length) return;
  const { results } = await env.DB.prepare(
    `SELECT pid, nick, foto, oculta FROM arena_fichas WHERE pid IN (${ids.map(() => "?").join(",")})`
  ).bind(...ids).all();
  const cuentas = new Map(results.map(f => [f.pid, f]));
  for (const j of jugadores) {
    const f = cuentas.get(j.pid);
    if (!f) continue;
    if (f.oculta) {
      delete j.avatar;
      delete j.pid;
      continue;
    }
    j.nombre = f.nick;
    if (f.foto?.startsWith("https://")) j.avatar = f.foto;
  }
}

async function detallar(env, e) {
  const [detalle, miembros] = await Promise.all([
    leer(env.VANTS_INT, "https://vants.cc/api/teams/" + e.slug),
    leer(env.VANTS_INT, e.slug === "vants" ? "https://int.vants.cc/roster-oficial" : "https://int.vants.cc/equipos/" + e.slug),
  ]);
  const p = e.slug === "vants" ? plantillaOficial(miembros) ?? plantilla(detalle, null) : plantilla(detalle, miembros);
  if (p) await completar(env, p.jugadores);
  const tag = typeof e.tag === "string" && /^[A-Za-z0-9]{1,6}$/.test(e.tag) ? e.tag.toUpperCase() : null;
  const equipo = limpio({
    slug: e.slug,
    nombre: texto(e.nombre, 40),
    tag,
    juego: typeof e.game === "string" && /^[a-z0-9-]{1,30}$/.test(e.game) ? e.game : null,
    region: texto(e.region, 40),
    logo: logo(e.logo_url, e.slug),
    miembros: p ? p.jugadores.length : null,
  });
  equipo.paises = p ? p.paises : [];
  equipo.plantilla = p ? p.jugadores.slice(0, PLANTILLA) : [];
  // Para la lista de jugadores: la plantilla entera con la etiqueta (o el nombre) del equipo.
  const todos = p ? p.jugadores.map((j) => ({ ...j, equipo: tag ?? equipo.nombre })) : [];
  return { equipo, todos };
}

export async function leerEquipos(env) {
  const lista = await leer(env.VANTS_INT, "https://vants.cc/api/teams");
  if (!lista || !Array.isArray(lista.data)) return json({ ok: false, error: "servicio_no_disponible" }, 503);
  const validos = lista.data
    .filter((e) => e && typeof e === "object" && e.is_demo === false && typeof e.slug === "string" && SLUG.test(e.slug) && texto(e.nombre, 40))
    .slice(0, MAXIMO);
  const detallados = await Promise.all(validos.map((e) => detallar(env, e)));
  // Primero los equipos con más jugadores; a igualdad, el orden de la lista.
  const equipos = detallados
    .map((d, i) => ({ ...d, i }))
    .sort((a, b) => (b.equipo.miembros ?? -1) - (a.equipo.miembros ?? -1) || a.i - b.i);
  // Jugadores: primero los de ELO de FACEIT más alto; los demás, en el orden de los equipos.
  const jugadores = equipos
    .flatMap((d) => d.todos)
    .map((j, i) => ({ j, i }))
    .sort((a, b) => (b.j.elo ?? -1) - (a.j.elo ?? -1) || a.i - b.i)
    .slice(0, JUGADORES)
    .map(({ j }) => j);
  const cuerpo = { ok: true, equipos: equipos.map((d) => d.equipo), jugadores };
  return new Response(JSON.stringify(cuerpo), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=120" },
  });
}
