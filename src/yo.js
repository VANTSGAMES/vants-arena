// GET /api/arena/yo — perfil, créditos y equipos del jugador que ha iniciado sesión.
//
// La sesión la valida vants-integraciones (GET /auth/me con el mismo Bearer). Los créditos, los equipos y la foto
// se leen allí en vivo (/creditos, /mis-equipos y /perfil/foto); si los créditos o los equipos fallan sale null,
// nunca una copia antigua. El nombre sale de vantsgg-data-v1 y solo de subjects que pertenecen con certeza a la
// cuenta: su propio sub y los google-oauth2|<id> de sus vínculos de Google. Nunca se devuelven emails, vínculos ni
// identificadores. Logros e insignias no se leen (dataset 'ach' nunca se consulta).
import { fallo, pedirServicio } from "./acciones.js";
import { discordDe, sincronizarDiscord } from "./valorant.js";
import { resumenDeFicha } from "./fichas.js";
import { json } from "./http.js";
import { sha16 } from "./huella.js";
import { equiposDeCuenta } from "./mis-equipos.js";
import { esDueno, estrenarNombre } from "./nombres.js";

const MOVIMIENTOS = 10;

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

// Lo mismo para las rutas con acciones: sin sesión, 401; si no se puede saber, 503.
export async function jugadorConSesion(request, env) {
  const user = await usuarioDeSesion(request, env).catch((e) => {
    console.error("arena: sesión no disponible", (e && e.message) || e);
    return fallo(503, "sesion_no_disponible");
  });
  return user ?? fallo(401, "sin_sesion");
}

// Fila de arena_migration_rows (dataset 'main') de una entidad cuyo campo `campo` está en `valores`.
function filasDe(env, entidad, campo, valores) {
  const huecos = valores.map(() => "?").join(",");
  return env.DB.prepare(
    `SELECT payload FROM arena_migration_rows
      WHERE dataset = 'main' AND entity = ? AND json_extract(payload, '$.${campo}') IN (${huecos})`
  ).bind(entidad, ...valores);
}
const payloads = (res) => (res.results || []).map((f) => JSON.parse(f.payload));

async function darDeAlta(env, user) {
  const alta = await env.DB.prepare("INSERT OR IGNORE INTO arena_accounts (id) VALUES (?)").bind(user.sub).run();
  return alta.meta.changes === 1;
}

// GET /perfil/foto: { avatar, propia }. `propia` es que la subió el jugador; si no, sale de una cuenta vinculada.
export const leerFoto = (env, request) => pedirServicio(env.VANTS_INT, "https://int.vants.cc/perfil/foto", request, { espera: 5000 });

const https = (v) => (typeof v === "string" && v.startsWith("https://") ? v : null);
// La foto que se ve: la que subió; si no, la de la cuenta con la que entra; y si no hay, la de una vinculada.
export function fotoVisible(foto, user) {
  const avatar = https(foto && foto.avatar);
  return (foto && foto.propia === true && avatar) || https(user.picture) || avatar;
}

// Nick y foto que ve el jugador (y los demás). El nombre es solo suyo (src/nombres.js).
export async function identidadVisible(env, request, user, subjects = [user.sub]) {
  const huecos = subjects.map(() => "?").join(",");
  const [[perfilArena, perfilPublico], suFoto, pid] = await Promise.all([
    env.DB.batch([
      env.DB.prepare(
        `SELECT nickname FROM arena_profiles WHERE legacy_subject IN (${huecos}) AND nickname IS NOT NULL AND nickname <> ''
          ORDER BY updated_at DESC LIMIT 1`
      ).bind(...subjects),
      filasDe(env, "perfiles_publicos", "auth0_sub", subjects),
    ]),
    leerFoto(env, request).catch(() => null),
    sha16(user.sub),
  ]);
  // El servicio junta las cuentas que comparten un vínculo y contesta con la foto de la principal: si no es esta, no vale.
  const foto = /^[0-9a-f]{16}$/.test(suFoto?.pid) && suFoto.pid !== pid ? null : suFoto;
  const nickPublico = payloads(perfilPublico)
    .filter((p) => p.nickname)
    .sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")))[0];
  const nick = (perfilArena.results[0] && perfilArena.results[0].nickname) || (await estrenarNombre(env, user.sub, (nickPublico && nickPublico.nickname) || user.name));
  return { nick: String(nick).slice(0, 40), foto: fotoVisible(foto, user) };
}

async function creditosDeCuenta(env, request) {
  const d = await pedirServicio(env.VANTS_INT, "https://int.vants.cc/creditos", request, { espera: 5000 });
  return {
    saldo: Number(d.saldo) || 0,
    racha: Number(d.racha) || 0,
    movimientos: (Array.isArray(d.movimientos) ? d.movimientos : [])
      .slice(0, MOVIMIENTOS)
      .map((m) => ({ delta: Number(m.delta) || 0, motivo: String(m.motivo || ""), creado: String(m.creado || "") })),
  };
}

const sinFicha = (e) => {
  console.error("arena yo: sin ficha", (e && e.message) || e);
  return null;
};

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

  const [{ nick, foto, ficha }, creditos, equipos, discord] = await Promise.all([
    identidadVisible(env, request, user, subjectsDeCuenta(user.sub, links)).then(async (i) => ({ ...i, ficha: await resumenDeFicha(env, user, i).catch(sinFicha) })),
    creditosDeCuenta(env, request).catch(() => null),
    equiposDeCuenta(env, request).catch(() => null),
    discordDe(env, request, user).catch(() => undefined),
  ]);

  if (ficha) await sincronizarDiscord(env, user, discord).catch(() => console.error("arena yo: no se pudo actualizar el vínculo de VALORANT"));
  const organiza = esDueno(env, await sha16(user.sub)); // solo entonces sale en la respuesta: abre «Organizar» en los torneos
  return json({ ok: true, nuevo, jugador: { nick, foto, correoVerificado: user.email_verified === true }, ficha, creditos, equipos, ...(organiza && { organiza }) });
}
