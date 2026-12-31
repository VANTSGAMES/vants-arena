// /api/arena/conexiones — tus cuentas de otras plataformas y los canales de directo que vigila VANTS.
// GET: cada plataforma con su estado (vinculada, libre, no_disponible o desconocido) y tus canales (null si no se
// pueden leer). POST /<acción>: vincular (devuelve la página del proveedor), desconectar, allstar (da o retira el permiso
// para leer tus clips de Allstar, que no tiene página para autorizarlo) y canales.
//
// Casi todas las lleva el vinculador de vants-functions; Epic Games, Riot y YouTube, vants-integraciones. Las claves y el
// estado de cada autorización viven allí. Al terminar, el proveedor vuelve a /es/settings/connections o a
// /perfil/cuentas, que abren Conexiones con el resultado (src/antiguas.js). YouTube vuelve a /youtube, que comparte con
// VANTS PC (public/arena/youtube.js).
import { fallo, leerCuerpo, pedirServicio, repartir } from "./acciones.js";
import { fichaDeSesion } from "./fichas.js";
import { quitarDiscord } from "./valorant.js";
import { conexionDe } from "./clips.js";
import { olvidarGuardado } from "./ficha-servicio.js";

const INT = "https://int.vants.cc";
const LINKER = "https://fn.vants.cc/fn/linker/";
const VUELTA = "https://vants.cc/es/settings/connections";
// Página oficial de cada proveedor: nunca se manda al jugador a otra. El orden es el de la vista.
const PROVEEDORES = {
  steam: "https://steamcommunity.com/openid/login",
  faceit: "https://accounts.faceit.com/",
  discord: "https://discord.com/oauth2/authorize",
  epic: "https://www.epicgames.com/id/authorize",
  riot: "https://auth.riotgames.com/authorize",
  twitch: "https://id.twitch.tv/oauth2/authorize",
  kick: "https://id.kick.com/oauth/authorize",
  tiktok: "https://www.tiktok.com/v2/auth/authorize/",
  youtube: "https://accounts.google.com/o/oauth2/v2/auth",
};
const PROPIOS = {
  epic: { estado: "/epic/yo", vincular: "/epic/inicio", desconectar: "/epic/desvincular" },
  riot: { estado: "/riot/estado", vincular: "/riot/conectar", desconectar: "/riot/desconectar" },
  youtube: { estado: "/youtube/estado", vincular: "/youtube/conectar", desconectar: "/youtube/desconectar" },
};
const CANAL = /^[a-z0-9_]{2,25}$/;

const elegida = (red) => (typeof red === "string" && Object.hasOwn(PROVEEDORES, red) ? red : fallo(400, "datos_invalidos"));

function paginaOficial(red, direccion) {
  try {
    const u = new URL(direccion);
    if (!u.username && !u.password && u.origin + u.pathname === PROVEEDORES[red]) return u.href;
  } catch {}
  console.error("arena conexiones: página inesperada para", red);
  return fallo(503, "servicio_no_disponible");
}

// Nombre o enlace del canal → nombre. Vacío: sin canal.
function canal(plataforma, dominio, valor) {
  if (valor === undefined || valor === null || valor === "") return "";
  const enlace = new RegExp(`^(?:https?://)?(?:www\\.|m\\.)?${dominio.replace(".", "\\.")}/`, "i");
  const nombre = typeof valor === "string" ? valor.trim().replace(enlace, "").replace(/[/?#].*$/, "").toLowerCase() : "-";
  return nombre === "" || CANAL.test(nombre) ? nombre : fallo(400, "canal_invalido", { canal: plataforma });
}

function estadoDe(red, d) {
  if (!d) return { red, estado: "desconocido" };
  if (!d.vinculada) return { red, estado: d.disponible === false ? "no_disponible" : "libre" };
  return { red, estado: "vinculada", cuenta: typeof d.cuenta === "string" ? d.cuenta.trim().slice(0, 60) : "" };
}

// Cada plataforma con su estado y la respuesta de /yo (canales y FACEIT), o null si no respondió. Sin YouTube, que solo
// sirve para publicar clips: los logros (src/logros.js) cuentan estas.
export async function cuentasVinculadas(request, env) {
  // Lo que no responde sale como desconocido. Si vants-integraciones no admite la sesión, no hay sesión; el
  // vinculador contesta lo mismo (401) cuando falla por dentro, así que el suyo no cuenta.
  const pedir = (binding, url) =>
    pedirServicio(binding, url, request, { espera: 7000 }).catch((e) => (e.status === 401 && binding === env.VANTS_INT ? Promise.reject(e) : null));
  const [mias, proveedores, epic, riot, yo] = await Promise.all([
    pedir(env.VANTS_FN, LINKER + "api/link/mine"),
    pedir(env.VANTS_FN, LINKER),
    pedir(env.VANTS_INT, INT + PROPIOS.epic.estado),
    pedir(env.VANTS_INT, INT + PROPIOS.riot.estado),
    pedir(env.VANTS_INT, INT + "/yo"),
  ]);
  const vinculos = mias && Array.isArray(mias.vinculos) ? mias.vinculos : null;
  const cuentas = Object.keys(PROVEEDORES).filter((red) => red !== "youtube").map((red) => {
    if (red === "epic") return estadoDe(red, epic && { vinculada: epic.vinculada === true, cuenta: epic.nombre });
    if (red === "riot") return estadoDe(red, riot && { vinculada: riot.conectado === true, cuenta: riot.riot, disponible: riot.disponible === true });
    const v = vinculos && vinculos.find((x) => x && x.platform === red);
    // El vinculador dice "ok" o lo que le falta a cada una. Si no contesta o no nombra una, se ofrece: el error, si lo hay, sale al pulsar.
    const aviso = proveedores?.plataformas?.[red];
    const disponible = typeof aviso !== "string" || aviso === "ok";
    return estadoDe(red, vinculos && { vinculada: !!v, cuenta: v && v.handle, disponible });
  });
  return { cuentas, yo };
}

async function leer(request, env) {
  const pedir = (ruta) => pedirServicio(env.VANTS_INT, INT + ruta, request, { espera: 7000 }).catch(() => null);
  const [{ cuentas, yo }, youtube, clips] = await Promise.all([cuentasVinculadas(request, env), pedir(PROPIOS.youtube.estado), pedir("/allstar/mios")]);
  // El nombre del canal no se sabe hasta que se publica el primer clip.
  cuentas.push(estadoDe("youtube", youtube && { vinculada: youtube.conectado === true, cuenta: youtube.canal?.titulo }));
  const c = yo && yo.canales;
  const nombre = (v) => (typeof v === "string" && CANAL.test(v) ? v : null);
  return { cuentas, allstar: conexionDe(clips?.conexion), canales: c ? { twitch: nombre(c.twitch), kick: nombre(c.kick) } : null };
}

const acciones = {
  async vincular(request, env) {
    const c = await leerCuerpo(request);
    const red = elegida(c.red);
    // Riot exige que el jugador acepte antes que sus estadísticas se verán en su perfil.
    if (red === "riot" && c.acepto !== true) fallo(400, "falta_permiso");
    const d = PROPIOS[red]
      ? await pedirServicio(env.VANTS_INT, INT + PROPIOS[red].vincular, request, { cuerpo: {} })
      : await pedirServicio(env.VANTS_FN, LINKER + "api/link/start", request, { cuerpo: { platform: red, return_to: VUELTA }, valida: (r) => typeof r.url === "string" });
    return { url: paginaOficial(red, d.url) };
  },

  async desconectar(request, env) {
    const red = elegida((await leerCuerpo(request)).red);
    if (PROPIOS[red]) await pedirServicio(env.VANTS_INT, INT + PROPIOS[red].desconectar, request, { cuerpo: {} });
    else await pedirServicio(env.VANTS_FN, LINKER + "api/link/unlink", request, { cuerpo: { platform: red } });
    if (red === "discord") await quitarDiscord(env, (await fichaDeSesion(request, env)).pid);
    await olvidarGuardado(request, env, "redes", "faceit", "fortnite", "creador", "nivel", "clips");
    return { red };
  },

  async allstar(request, env) {
    const { conectar } = await leerCuerpo(request);
    if (typeof conectar !== "boolean") fallo(400, "datos_invalidos");
    // Al conectar se buscan los clips, y Allstar puede tardar.
    const d = await pedirServicio(env.VANTS_INT, INT + (conectar ? "/allstar/conectar" : "/allstar/desconectar"), request, { cuerpo: {}, errores: ["no_cumple"], espera: 45000 });
    await olvidarGuardado(request, env, "clips");
    return { conexion: conexionDe(d.conexion) };
  },

  async canales(request, env) {
    const c = await leerCuerpo(request);
    const canales = { twitch: canal("twitch", "twitch.tv", c.twitch), kick: canal("kick", "kick.com", c.kick) };
    const d = await pedirServicio(env.VANTS_INT, INT + "/canales", request, { cuerpo: canales, errores: ["canal_invalido"] });
    return { canales: { twitch: d.twitch || null, kick: d.kick || null } };
  },
};

export const atenderConexiones = (request, env, accion) => repartir(request, env, accion, { leer, acciones });
