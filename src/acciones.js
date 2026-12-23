// Piezas comunes de las rutas de la cuenta que hacen cosas (POST): errores con código, cuerpo JSON acotado,
// llamadas a los servicios de VANTS con la sesión del jugador y el reparto por acción.
import { json } from "./http.js";

export class Fallo extends Error {
  constructor(status, error, datos) {
    super(error);
    this.status = status;
    this.error = error;
    this.datos = datos; // lo que acompaña al código en la respuesta, p. ej. qué campo no vale
  }
}
export const fallo = (status, error, datos) => {
  throw new Fallo(status, error, datos);
};

// La sesión que manda el navegador. Aquí solo se mira que venga: la valida cada servicio.
const sesionDe = (request) => {
  const auth = request.headers.get("Authorization") || "";
  return /^Bearer \S+/.test(auth) ? auth : null;
};

// Texto de un formulario: sin espacios a los lados y nunca más largo que `max`.
export const campo = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Los servicios guardan las fechas en UTC sin decirlo ("2026-12-29 10:00:00"). Sale en ISO, o null si no es una fecha.
export function fechaDeServicio(v) {
  const ms = typeof v === "string" ? Date.parse(/[TZ]/.test(v) ? v : v.replace(" ", "T") + "Z") : NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

// Cuerpo JSON (un objeto) de como mucho `max` caracteres.
export async function leerCuerpo(request, max = 4000) {
  if (Number(request.headers.get("Content-Length")) > max * 4) fallo(413, "cuerpo_grande");
  const crudo = await request.text().catch(() => "");
  if (crudo.length > max) fallo(413, "cuerpo_grande");
  let d = null;
  try {
    d = JSON.parse(crudo);
  } catch {}
  return d && typeof d === "object" && !Array.isArray(d) ? d : fallo(400, "cuerpo_invalido");
}

// Cuerpo con una imagen ({ imagen: "data:image/...;base64,..." }) de como mucho `max` caracteres en base64, o con
// { quitar: true }, que sale con imagen: null.
export async function leerConImagen(request, max) {
  const c = await leerCuerpo(request, max + 1000).catch((e) => fallo(e.status, e.error === "cuerpo_grande" ? "imagen_grande" : e.error));
  if (c.quitar === true) return { ...c, imagen: null };
  const datos = typeof c.imagen === "string" && c.imagen.match(/^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!datos) fallo(400, "imagen_invalida");
  if (datos[1].length > max) fallo(413, "imagen_grande");
  return c;
}

// Llama a un servicio de VANTS con la sesión del jugador (el servicio la valida) y devuelve su JSON.
// `errores`: los códigos de error suyos que se enseñan tal cual; cualquier otro sale como no_disponible.
// `valida`: qué respuesta es buena, para el servicio que no manda `ok`.
export async function pedirServicio(binding, url, request, { cuerpo, errores = [], espera = 9000, cabeceras = {}, valida = (d) => d.ok === true } = {}) {
  const auth = sesionDe(request) ?? fallo(401, "sin_sesion");
  let r;
  let d;
  try {
    r = await binding.fetch(
      new Request(url, {
        method: cuerpo ? "POST" : "GET",
        headers: { Authorization: auth, Accept: "application/json", ...(cuerpo ? { "Content-Type": "application/json" } : {}), ...cabeceras },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        redirect: "manual",
        signal: AbortSignal.timeout(espera),
      }),
    );
    d = await r.json().catch(() => null);
  } catch (e) {
    console.error("arena servicio", new URL(url).pathname, (e && e.message) || e);
    return fallo(503, "servicio_no_disponible");
  }
  if (r.status === 401) fallo(401, "sin_sesion");
  if (r.ok && d && typeof d === "object" && valida(d)) return d;
  if (r.status >= 400 && r.status < 500 && d && errores.includes(d.error)) fallo(r.status, d.error);
  if (r.status === 429) fallo(429, "demasiados_intentos");
  console.error("arena servicio", new URL(url).pathname, r.status, d && d.error);
  return fallo(503, "servicio_no_disponible");
}

// Ruta con una lectura (GET, sin acción) y acciones (POST). Cada función devuelve el cuerpo de la respuesta.
export async function repartir(request, env, accion, { leer, acciones }) {
  const metodo = request.method.toUpperCase();
  const hacer = accion === "" ? leer : Object.hasOwn(acciones, accion) ? acciones[accion] : null;
  if (!hacer) return json({ ok: false, error: "no_encontrado" }, 404);
  const pide = accion === "" ? "GET" : "POST";
  if (metodo !== pide) return json({ ok: false, error: "Solo " + pide }, 405);
  if (!sesionDe(request)) return json({ ok: false, error: "sin_sesion" }, 401);
  try {
    return json({ ok: true, ...(await hacer(request, env)) });
  } catch (e) {
    if (e instanceof Fallo) return json({ ok: false, error: e.error, ...e.datos }, e.status);
    throw e;
  }
}
