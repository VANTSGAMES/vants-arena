// /api/arena/mis-equipos — tus equipos y su gestión, sin salir de Arena.
// GET: tus equipos con su plantilla. POST /<acción>: crear, unirse, salir, expulsar, codigo y logo; cada una
// devuelve también la lista ya actualizada (`equipos`, o null si se hizo pero no se pudo releer).
// Lo hace todo vants-integraciones (/mis-equipos y /equipos/...), que valida la sesión y los permisos. Aquí se
// filtra lo que entra y lo que sale: nunca se devuelve el identificador de cuenta (sub) de nadie. A los
// jugadores que el capitán puede retirar se les da un id propio de ese equipo, y el servidor lo resuelve.
import { campo, fallo, leerConImagen, leerCuerpo, pedirServicio, repartir } from "./acciones.js";
import { logo } from "./equipos.js";
import { sha16 } from "./huella.js";

const INT = "https://int.vants.cc";
const SLUG = /^[a-z0-9][a-z0-9-]{0,47}$/;
export const JUEGOS = ["cs2", "valorant", "lol", "fortnite", "freefire", "warzone", "fc27", "wildrift", "mlbb", "smash", "clashroyale"];
const ERRORES = [
  "nombre_invalido", "tag_invalido", "juego_invalido", "ya_tienes_equipo", "nombre_en_uso", "codigo_invalido", "codigo_no_existe",
  "ya_eres_miembro", "equipo_lleno", "equipo_no_existe", "no_eres_miembro", "solo_capitan", "datos_invalidos", "imagen_grande", "imagen_invalida",
];
const IMAGEN_MAX = 700_000; // caracteres en base64, el tope de vants-integraciones

const texto = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const entero = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : null);
const presentes = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
const pedir = (env, request, ruta, cuerpo, espera) => pedirServicio(env.VANTS_INT, INT + ruta, request, { cuerpo, errores: ERRORES, espera });

const idJugador = (slug, sub) => sha16(slug + "|" + sub);

// Lo que devuelve /mis-equipos tal cual (lleva los sub de la plantilla si eres capitán): solo para el servidor.
async function propios(env, request, espera) {
  const d = await pedir(env, request, "/mis-equipos", undefined, espera);
  return (Array.isArray(d.equipos) ? d.equipos : [])
    .filter((e) => e && typeof e === "object" && typeof e.slug === "string" && SLUG.test(e.slug) && Array.isArray(e.miembros))
    .slice(0, JUEGOS.length);
}

// Nivel de FACEIT y foto de la plantilla (ficha pública del equipo), por nick. Si falla o hay dos iguales, sin ellos.
async function fichas(env, slug) {
  const por = new Map();
  try {
    const r = await env.VANTS_INT.fetch(new Request(INT + "/equipos/" + slug, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) }));
    const d = r.ok ? await r.json() : null;
    for (const m of Array.isArray(d && d.miembros) ? d.miembros : []) por.set(m.nick, por.has(m.nick) ? {} : m);
  } catch {}
  return por;
}

const resumido = (e) => ({
  slug: e.slug,
  nombre: texto(e.nombre, 40) ?? e.slug,
  tag: texto(e.tag, 6),
  juego: typeof e.juego === "string" && /^[a-z0-9-]{1,30}$/.test(e.juego) ? e.juego : null,
  region: texto(e.region, 40),
  logo: logo(e.logo_url, e.slug),
});

async function publico(env, e) {
  const capitan = e.capitan === true;
  const ficha = await fichas(env, e.slug);
  const miembros = await Promise.all(
    e.miembros.filter((m) => m && typeof m === "object").slice(0, 20).map(async (m) => {
      const f = ficha.get(m.nick) ?? {};
      return presentes({
        id: capitan && m.yo !== true && typeof m.id === "string" ? await idJugador(e.slug, m.id) : null,
        nick: texto(m.nick, 32) ?? "Jugador",
        rol: m.rol === "capitan" ? "capitan" : "jugador",
        unido: texto(m.unido, 30),
        yo: m.yo === true,
        nivel: entero(f.nivel, 1, 10),
        elo: entero(f.elo, 1, 6000),
        avatar: typeof f.avatar === "string" && f.avatar.startsWith("https://") && f.avatar.length <= 500 ? f.avatar : null,
      });
    }),
  );
  return { ...resumido(e), capitan, ...(capitan && /^[A-Z0-9]{8}$/.test(e.codigo) ? { codigo: e.codigo } : {}), miembros };
}

const lista = async (env, request) => Promise.all((await propios(env, request)).map((e) => publico(env, e)));

// La acción ya está hecha: si la lista no se puede releer, se dice con null y la vista la vuelve a pedir.
const conLista = async (env, request, extra = {}) => ({ ...extra, equipos: await lista(env, request).catch(() => null) });

const elegido = (cuerpo) => (typeof cuerpo.slug === "string" && SLUG.test(cuerpo.slug) ? cuerpo.slug : fallo(400, "datos_invalidos"));

const acciones = {
  async crear(request, env) {
    const c = await leerCuerpo(request);
    const equipo = {
      nombre: campo(c.nombre, 32),
      tag: campo(c.tag, 8).toUpperCase(),
      juego: JUEGOS.includes(c.juego) ? c.juego : fallo(400, "juego_invalido"),
      region: campo(c.region, 40),
    };
    const { slug } = await pedir(env, request, "/equipos", equipo);
    return conLista(env, request, { slug });
  },

  async unirse(request, env) {
    const { codigo } = await leerCuerpo(request);
    const { slug } = await pedir(env, request, "/equipos/unirse", { codigo: campo(codigo, 20).toUpperCase() });
    return conLista(env, request, { slug });
  },

  async salir(request, env) {
    const slug = elegido(await leerCuerpo(request));
    const { disuelto } = await pedir(env, request, "/equipos/salir", { slug });
    return conLista(env, request, { disuelto: disuelto === true });
  },

  async expulsar(request, env) {
    const c = await leerCuerpo(request);
    const slug = elegido(c);
    if (typeof c.id !== "string" || !/^[0-9a-f]{16}$/.test(c.id)) fallo(400, "datos_invalidos");
    const equipo = (await propios(env, request)).find((e) => e.slug === slug) ?? fallo(404, "equipo_no_existe");
    if (equipo.capitan !== true) fallo(403, "solo_capitan");
    for (const m of equipo.miembros) {
      if (typeof m.id !== "string" || m.yo === true || (await idJugador(slug, m.id)) !== c.id) continue;
      await pedir(env, request, "/equipos/expulsar", { slug, id: m.id });
      return conLista(env, request);
    }
    return fallo(404, "jugador_no_encontrado");
  },

  async codigo(request, env) {
    const slug = elegido(await leerCuerpo(request));
    await pedir(env, request, "/equipos/codigo", { slug });
    return conLista(env, request);
  },

  async logo(request, env) {
    const c = await leerConImagen(request, IMAGEN_MAX);
    const slug = elegido(c);
    await pedir(env, request, "/equipos/logo", c.imagen ? { slug, imagen: c.imagen } : { slug, quitar: true });
    return conLista(env, request);
  },
};

export const atenderMisEquipos = (request, env, accion) =>
  repartir(request, env, accion, { leer: async (r, e) => ({ equipos: await lista(e, r) }), acciones });

// Para inscribirse en un torneo: tus equipos, con el nick de su capitán.
export async function equiposPropios(env, request) {
  return (await propios(env, request)).map((e) => {
    const { nombre, tag, juego, region } = resumido(e);
    return { nombre, tag, juego, region, capitan: texto((e.miembros.find((m) => m && m.rol === "capitan") ?? {}).nick, 32) };
  });
}

// Para los logros: cuántos equipos lleva como capitán y cuánta gente hay en el que más.
export async function plantillas(env, request) {
  const lista = await propios(env, request);
  return { creados: lista.filter((e) => e.capitan === true).length, plantilla: Math.max(0, ...lista.map((e) => e.miembros.length)) };
}

// Para /api/arena/yo: en qué equipos estás y con qué rol. Sin plantilla ni código.
export async function equiposDeCuenta(env, request) {
  return (await propios(env, request, 5000)).map((e) => {
    const yo = e.miembros.find((m) => m && m.yo === true) ?? {};
    return { ...resumido(e), rol: e.capitan === true ? "capitan" : "jugador", unido: texto(yo.unido, 30) };
  });
}
