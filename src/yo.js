// GET /api/arena/yo — perfil, créditos y equipos del jugador que ha iniciado sesión.
//
// La sesión la valida vants-integraciones (GET /auth/me con el mismo Bearer). Los datos salen
// de vantsgg-data-v1 y solo de subjects que pertenecen con certeza a la cuenta: su propio sub
// y los google-oauth2|<id> de sus vínculos de Google. Nunca se devuelven emails ni vínculos.
// Logros e insignias no se leen (dataset 'ach' nunca se consulta).
import { json } from "./http.js";

const MOVIMIENTOS = 10;

// Igual que integraciones/src/perfiles.js: primeros 8 bytes de SHA-256 en hex.
export async function sha16(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s)));
  return [...new Uint8Array(b)].slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join("");
}

export function subjectsDeCuenta(sub, links) {
  const subjects = [sub];
  for (const l of links || []) {
    if (l.provider !== "google" || !l.provider_subject) continue;
    const s = "google-oauth2|" + l.provider_subject;
    if (!subjects.includes(s)) subjects.push(s);
  }
  return subjects;
}

class SesionNoDisponible extends Error {
  constructor(status) {
    super("auth/me respondió " + status);
  }
}

export async function usuarioDeSesion(request, env) {
  const auth = request.headers.get("Authorization") || "";
  if (!/^Bearer \S+/.test(auth)) return null;
  const r = await env.VANTS_INT.fetch(
    new Request(new URL("/auth/me", request.url), { method: "GET", headers: { Authorization: auth } })
  );
  // 5xx: el servicio de sesión falla; no es "sin sesión" (un 401 mandaría a /entrar, que renueva y vuelve aquí).
  if (r.status >= 500) throw new SesionNoDisponible(r.status);
  if (r.status !== 200) return null;
  const d = await r.json().catch(() => null);
  const user = d && d.ok && d.user;
  return user && typeof user.sub === "string" && user.sub ? user : null;
}

// Fila de arena_migration_rows (dataset 'main') de una entidad cuyo campo `campo` está en `valores`.
function filasDe(env, entidad, campo, valores, extra = "") {
  const huecos = valores.map(() => "?").join(",");
  return env.DB.prepare(
    `SELECT payload FROM arena_migration_rows
      WHERE dataset = 'main' AND entity = ? AND json_extract(payload, '$.${campo}') IN (${huecos}) ${extra}`
  ).bind(entidad, ...valores);
}
const payloads = (res) => (res.results || []).map((f) => JSON.parse(f.payload));

async function darDeAlta(env, user) {
  const alta = await env.DB.prepare("INSERT OR IGNORE INTO arena_accounts (id) VALUES (?)").bind(user.sub).run();
  const nuevo = alta.meta.changes === 1;
  if (nuevo) {
    await env.DB.prepare(
      "INSERT OR IGNORE INTO arena_profiles (legacy_subject, nickname, updated_at) VALUES (?, ?, ?)"
    ).bind(user.sub, user.name || null, new Date().toISOString()).run();
  }
  return nuevo;
}

// Nick y foto que ve el jugador (y los demás, p. ej. en la cola de Jugar). La foto solo si es https.
export async function identidadVisible(env, user, subjects = [user.sub]) {
  const huecos = subjects.map(() => "?").join(",");
  const [perfilArena, perfilPublico, foto] = await env.DB.batch([
    env.DB.prepare(
      `SELECT nickname FROM arena_profiles WHERE legacy_subject IN (${huecos}) AND nickname IS NOT NULL AND nickname <> ''
        ORDER BY updated_at DESC LIMIT 1`
    ).bind(...subjects),
    filasDe(env, "perfiles_publicos", "auth0_sub", subjects),
    filasDe(env, "integ_foto", "pid", [await sha16(user.sub)]),
  ]);
  const nickPublico = payloads(perfilPublico)
    .filter((p) => p.nickname)
    .sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")))[0];
  const nick = (perfilArena.results[0] && perfilArena.results[0].nickname) || (nickPublico && nickPublico.nickname) || user.name || "Jugador";
  const fotoPropia = payloads(foto).find((f) => typeof f.url === "string" && f.url.startsWith("https://"));
  const fotoUrl = fotoPropia ? fotoPropia.url : typeof user.picture === "string" && user.picture.startsWith("https://") ? user.picture : null;
  return { nick: String(nick).slice(0, 40), foto: fotoUrl };
}

export async function manejarYo(request, env) {
  let user;
  try {
    user = await usuarioDeSesion(request, env);
  } catch (e) {
    console.error("arena yo: sesión no disponible", e && e.message || e);
    return json({ ok: false, error: "sesion_no_disponible" }, 503);
  }
  if (!user) return json({ ok: false, error: "sin_sesion" }, 401);

  const nuevo = await darDeAlta(env, user);
  const links = (
    await env.DB.prepare("SELECT provider, provider_subject FROM arena_identity_links WHERE account_id = ?")
      .bind(user.sub)
      .all()
  ).results;
  const subjects = subjectsDeCuenta(user.sub, links);

  const [{ nick, foto: fotoUrl }, [creditos, miembros]] = await Promise.all([
    identidadVisible(env, user, subjects),
    env.DB.batch([
      filasDe(env, "integ_creditos", "auth0_sub", subjects),
      filasDe(env, "integ_equipo_miembros", "auth0_sub", subjects),
    ]),
  ]);

  let saldo = null;
  const filasCreditos = payloads(creditos);
  const c = filasCreditos.find((f) => f.auth0_sub === user.sub) || filasCreditos[0];
  if (c) {
    const movs = payloads(
      await filasDe(env, "integ_creditos_mov", "auth0_sub", [c.auth0_sub],
        `ORDER BY json_extract(payload, '$.creado') DESC LIMIT ${MOVIMIENTOS}`).all()
    );
    saldo = {
      saldo: Number(c.saldo) || 0,
      racha: Number(c.racha) || 0,
      actualizado: String(c.actualizado || ""),
      movimientos: movs.map((m) => ({ delta: Number(m.delta) || 0, motivo: String(m.motivo || ""), creado: String(m.creado || "") })),
    };
  }

  const filasMiembro = payloads(miembros).filter((m) => m.team_slug);
  const slugs = [...new Set(filasMiembro.map((m) => m.team_slug))];
  const juegos = new Map();
  if (slugs.length) {
    for (const eq of payloads(await filasDe(env, "integ_equipos", "slug", slugs).all())) juegos.set(eq.slug, eq.juego);
  }
  const vistos = new Set();
  const equipos = [];
  for (const m of filasMiembro) {
    if (vistos.has(m.team_slug)) continue;
    vistos.add(m.team_slug);
    equipos.push({ slug: m.team_slug, juego: String(juegos.get(m.team_slug) || ""), rol: String(m.rol || ""), unido: String(m.unido || "") });
  }

  return json({ ok: true, nuevo, jugador: { nick, foto: fotoUrl, correoVerificado: user.email_verified === true }, creditos: saldo, equipos });
}
