// Las fichas de comunidad son vistas del ranking, no cuentas. No copiamos los nombres ni las fotos de Discord.
// Al volver de un acceso o una vinculación solo se asocian dos identificadores públicos, sin mover permisos ni datos.
import { sha16 } from "./huella.js";
import { perfilPublico } from "./ficha-servicio.js";
import { leerValorant } from "./ranking-fuentes.js";

export const COMUNIDAD = /^valorant-[a-f0-9]{16}$/;
const DISCORD = /^\d{5,25}$/;
export const TABLA_VALORANT = `CREATE TABLE IF NOT EXISTS arena_perfiles_valorant (
  origen TEXT PRIMARY KEY, pid TEXT NOT NULL UNIQUE)`;

// El vinculador valida el token. No se acepta un identificador enviado por el navegador.
export async function discordDe(env, request, user) {
  const nativo = /^(?:oauth2\|)?discord\|(\d{5,25})$/.exec(user.sub);
  if (nativo) return nativo[1];
  const r = await env.VANTS_FN.fetch(new Request("https://fn.vants.cc/fn/linker/api/link/mine", {
    headers: { Authorization: request.headers.get("Authorization"), Accept: "application/json" },
    redirect: "manual", signal: AbortSignal.timeout(2500),
  }));
  if (!r.ok) return;
  const d = await r.json().catch(() => null);
  if (!d?.ok || !Array.isArray(d.vinculos)) return;
  const enlaces = d.vinculos.filter(v => v?.platform === "discord");
  if (enlaces.length !== 1) return null;
  const v = enlaces[0];
  if (v.verified != null && ![1, true, "1"].includes(v.verified)) return null;
  const id = v.platform_user_id;
  if (v.verified != null && typeof id === "string" && DISCORD.test(id)) return id;
  // Algunas versiones del vinculador solo devuelven el nombre. Contrastamos con la cuenta que
  // identifica el servicio de perfiles, nunca con un nombre, un correo o una foto parecidos.
  const pid = await sha16(user.sub);
  const { perfil } = await perfilPublico(env, pid, 2500);
  if (perfil?.pid !== pid || !Array.isArray(perfil.cuentas)) return;
  const cuenta = perfil.cuentas.find(c => c?.plataforma === "discord");
  if (typeof cuenta?.id === "string" && DISCORD.test(cuenta.id) && (!id || id === cuenta.id)) return cuenta.id;
}

export async function sincronizarDiscord(env, user, id) {
  if (id === undefined) return; // Un fallo del servicio no equivale a una desvinculación.
  const pid = await sha16(user.sub);
  if (!id) return quitarDiscord(env, pid);
  const origen = "valorant-" + await sha16("valotracker:" + id);
  // Dos accesos simultáneos no pueden apropiarse de un vínculo activo de otra cuenta.
  await env.DB.batch([
    env.DB.prepare("DELETE FROM arena_perfiles_valorant WHERE pid=? AND origen<>?").bind(pid, origen),
    env.DB.prepare("INSERT OR IGNORE INTO arena_perfiles_valorant (origen,pid) VALUES (?,?)").bind(origen, pid),
  ]);
}

export const quitarDiscord = (env, pid) => env.DB.prepare("DELETE FROM arena_perfiles_valorant WHERE pid=?").bind(pid).run();

// El ranking externo puede conservar durante dos minutos la fila anterior a la conexión.
export async function aplicarVinculos(env, jugadores) {
  const ids = jugadores.filter(j => j.soloDiscord && j.pid).map(j => j.pid);
  if (!ids.length) return;
  const { results } = await env.DB.prepare(`SELECT v.origen, f.pid, f.nick, f.foto FROM arena_perfiles_valorant v
    JOIN arena_fichas f ON f.pid=v.pid WHERE v.origen IN (${ids.map(() => "?").join(",")})`).bind(...ids).all();
  const cuentas = new Map(results.map(f => [f.origen, f]));
  for (const j of jugadores) {
    const f = cuentas.get(j.pid);
    if (!f) continue;
    j.pid = f.pid;
    j.nombre = f.nick;
    delete j.soloDiscord;
    if (f.foto) j.avatar = f.foto;
    else delete j.avatar;
  }
}

// Solo mientras se siga publicando el rango. El enlace original lleva a la cuenta incluso
// después de que el servicio cambie el identificador de la fila por el de VANTS.
// null: no tiene rango. undefined: no se ha podido leer el ranking, así que no se sabe.
export async function jugadorValorant(env, direccion) {
  const invitado = COMUNIDAD.test(direccion);
  const asociado = await env.DB.prepare(`SELECT origen,pid FROM arena_perfiles_valorant WHERE ${invitado ? "origen" : "pid"}=?`).bind(direccion).first();
  if (!invitado && !asociado) return null;
  const tabla = await leerValorant(env);
  if (!tabla) return undefined;
  const pid = asociado?.pid ?? direccion;
  const fila = tabla.jugadores.find(j => j.pid === pid)
    ?? (asociado && tabla.jugadores.find(j => j.pid === asociado.origen && j.soloDiscord));
  if (!fila) return null;
  const { rango, icono, region, pos } = fila;
  return { pid, nick: fila.nombre, foto: fila.avatar ?? null, valorant: { rango, icono, region, pos }, soloDiscord: !asociado };
}
