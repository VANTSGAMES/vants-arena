// /api/arena/ajustes — tu perfil público: nombre, foto y redes.
// GET: si la foto la subiste tú y qué redes has puesto (null si su servicio no responde).
// POST /<acción>: nombre, foto y redes.
//
// El nombre lo guarda el Worker `vants` (vants-db, de donde lo leen los equipos, los torneos y el ranking) y, si lo
// acepta, Arena actualiza el suyo (arena_profiles). La foto y las redes las guarda vants-integraciones. Cada
// servicio valida la sesión; aquí se filtra lo que entra y lo que sale.
import { campo, fallo, leerConImagen, leerCuerpo, pedirServicio, repartir } from "./acciones.js";
import { olvidarGuardado } from "./ficha-servicio.js";
import { actualizarEnSala } from "./jugar.js";
import { fotoVisible, identidadVisible, jugadorConSesion, leerFoto } from "./yo.js";

const FOTO = "https://int.vants.cc/perfil/foto";
const PUBLICO = "https://int.vants.cc/perfil/publico";
const NOMBRE = /^[A-Za-z0-9_.-]{3,20}$/; // la misma regla que el Worker `vants`
const FOTO_MAX = 400_000; // caracteres en base64, el tope de vants-integraciones
const USUARIO = /^@?[\p{L}\p{N}_.-]{1,60}$/u;
const REDES = {
  twitch: ["twitch.tv"],
  youtube: ["youtube.com", "youtu.be"],
  x: ["x.com", "twitter.com"],
  tiktok: ["tiktok.com"],
  instagram: ["instagram.com"],
};

const texto = (v) => (typeof v === "string" ? v.trim().slice(0, 120) : "");
const soloRedes = (redes) => Object.fromEntries(Object.keys(REDES).map((k) => [k, texto(redes && redes[k])]));

// Usuario (con o sin @) o enlace a esa red, que siempre queda en https. Vacío: quitarla.
function redValida(clave, valor) {
  if (valor === undefined || valor === null) return "";
  const v = typeof valor === "string" ? valor.trim() : null;
  if (v === "" || (v && USUARIO.test(v))) return v;
  try {
    const u = new URL(v.replace(/^(?:https?:\/\/)?/i, "https://"));
    const suya = REDES[clave].some((host) => u.hostname === host || u.hostname.endsWith("." + host));
    if (suya && !u.username && !u.password && !u.port && u.href.length <= 120) return u.href;
  } catch {}
  return fallo(400, "red_invalida", { red: clave });
}

async function guardarNombre(env, request, sub, nombre) {
  const ip = request.headers.get("CF-Connecting-IP");
  await pedirServicio(env.VANTS_WEB, "https://vants.cc/api/account/perfil", request, {
    cuerpo: { nickname: nombre },
    errores: ["nick_invalido", "nick_ocupado"],
    // Solo admite el origen de VANTS, y limita por IP: sin ella todos los jugadores compartirían el límite.
    cabeceras: { Origin: "https://vants.cc", ...(ip ? { "CF-Connecting-IP": ip } : {}) },
  });
  await env.DB.prepare(
    `INSERT INTO arena_profiles (legacy_subject, nickname, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(legacy_subject) DO UPDATE SET nickname = excluded.nickname, updated_at = excluded.updated_at`
  ).bind(sub, nombre, new Date().toISOString()).run();
}

// vants-integraciones solo guarda la foto de quien ya tiene perfil público, y una cuenta estrenada en Arena no lo
// tiene: se crea con el nombre que ya usa. Si VANTS no admite ese nombre, primero hay que elegir otro.
async function crearPerfil(env, request, user) {
  const { nick } = await identidadVisible(env, request, user);
  if (!NOMBRE.test(nick)) fallo(409, "falta_nombre");
  await guardarNombre(env, request, user.sub, nick).catch((e) => fallo(e.status ?? 503, e.error === "nick_ocupado" ? "falta_nombre" : e.error ?? "servicio_no_disponible"));
  // Volver a guardar la ficha tal y como está hace que el servicio la vea ya, sin esperar a su caché.
  const { banner, redes } = await pedirServicio(env.VANTS_INT, PUBLICO, request);
  await pedirServicio(env.VANTS_INT, PUBLICO, request, { cuerpo: { banner: banner ?? null, redes: redes ?? {} } });
}

// El cambio ya está guardado: si la sala no se puede actualizar, no es un error del jugador.
const enSala = (env, sub, cambios) =>
  actualizarEnSala(env, sub, cambios).catch((e) => console.error("arena ajustes: sala sin actualizar", (e && e.message) || e));

const acciones = {
  async nombre(request, env) {
    const nombre = campo((await leerCuerpo(request)).nombre, 40);
    if (!NOMBRE.test(nombre)) fallo(400, "nick_invalido");
    const user = await jugadorConSesion(request, env);
    await guardarNombre(env, request, user.sub, nombre);
    await enSala(env, user.sub, { nick: nombre });
    return { nombre };
  },

  async foto(request, env) {
    const { imagen } = await leerConImagen(request, FOTO_MAX);
    const user = await jugadorConSesion(request, env);
    const guardar = () =>
      pedirServicio(env.VANTS_INT, FOTO, request, { cuerpo: imagen ? { imagen } : { quitar: true }, errores: ["sin_perfil", "imagen_invalida", "imagen_grande"] });
    const { avatar } = await guardar().catch(async (e) => {
      if (e.error !== "sin_perfil") throw e;
      if (!imagen) return { avatar: null }; // no había ninguna que quitar
      await crearPerfil(env, request, user);
      return guardar();
    });
    const foto = fotoVisible({ avatar, propia: !!imagen }, user);
    await enSala(env, user.sub, { foto });
    return { foto, fotoPropia: !!imagen };
  },

  async redes(request, env) {
    const { redes } = await leerCuerpo(request);
    if (!redes || typeof redes !== "object" || Array.isArray(redes)) fallo(400, "datos_invalidos");
    const nuevas = Object.fromEntries(Object.keys(REDES).map((k) => [k, redValida(k, redes[k])]));
    // El servicio guarda el banner y las redes juntos: se le devuelve el banner que ya tiene.
    const { banner } = await pedirServicio(env.VANTS_INT, PUBLICO, request);
    const d = await pedirServicio(env.VANTS_INT, PUBLICO, request, { cuerpo: { banner: banner ?? null, redes: nuevas } });
    await olvidarGuardado(request, env, "redes");
    return { redes: soloRedes(d.redes) };
  },
};

async function leer(request, env) {
  const oNull = (e) => (e.status === 401 ? Promise.reject(e) : null);
  const [foto, publico] = await Promise.all([leerFoto(env, request).catch(oNull), pedirServicio(env.VANTS_INT, PUBLICO, request).catch(oNull)]);
  return { fotoPropia: foto && foto.propia === true, redes: publico && soloRedes(publico.redes) };
}

export const atenderAjustes = (request, env, accion) => repartir(request, env, accion, { leer, acciones });
