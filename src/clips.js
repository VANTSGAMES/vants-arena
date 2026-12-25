// /api/arena/clips — tus clips de Allstar (con sesión):
//   GET                 → propios: los que ya tienes en Allstar, también los ocultos, y conexion: cómo está esa conexión.
//                         Y los que pides aquí: { limite, usados, steam, vuelve?, clips }: cuántos puedes pedir cada siete días
//                         (0 sin plan de pago), cuántos llevas, si tienes Steam vinculado, cuándo recuperas el siguiente y los pedidos.
//   POST /pedir { demo } → pide el de tu mejor jugada en una partida, con el enlace de descarga que da Steam.
//   POST /revisar        → busca ahora en Allstar los clips nuevos.
//   POST /visible { visible, clip? } → oculta o enseña uno de los propios, o todos.
// El plan, el límite, el enlace y de quién es cada clip los comprueba vants-integraciones (allstar.js y clipsAllstar.js).
import { campo, fallo, fechaDeServicio, leerCuerpo, pedirServicio, repartir } from "./acciones.js";
import { olvidarGuardado } from "./ficha-servicio.js";
import { clipAllstar } from "./highlights.js";

const ALLSTAR = "https://int.vants.cc/allstar/";
const ERRORES = ["demo_invalida", "plan_requerido", "steam_requerido", "allstar_requerido", "ya_pedida", "limite_semanal", "demo_caducada", "demo_rechazada"];
const entero = (v) => (Number.isInteger(v) && v > 0 ? v : 0);

function uno(c) {
  const fecha = fechaDeServicio(c?.creado);
  if (c?.estado === "creando" || c?.estado === "fallo") return { estado: c.estado, fecha };
  const listo = c?.estado === "listo" ? clipAllstar(c) : null;
  return listo && { estado: "listo", fecha, titulo: listo.titulo, poster: listo.poster, enlace: listo.enlace, id: listo.id };
}

const ESTADOS = ["sin_steam", "sin_discord", "fuera_servidor", "otra_cuenta", "desconectado", "pendiente", "conectado", "sin_clips", "error"];
export function conexionDe(c) {
  if (!ESTADOS.includes(c?.estado)) return null;
  const revisado = fechaDeServicio(c.revisado);
  return { estado: c.estado, conectada: c.conectada === true, visible: c.visible !== false, clips: entero(c.clips), ...(revisado && { revisado }) };
}
function propio(c) {
  const a = clipAllstar(c);
  return a && { id: a.id, titulo: a.titulo, poster: a.poster, enlace: a.enlace, fecha: a.fecha, visible: c.visible !== false };
}

async function leer(request, env) {
  const d = await pedirServicio(env.VANTS_INT, ALLSTAR + "mios", request, { valida: (r) => r.ok === true && Array.isArray(r.clips) });
  const vuelve = fechaDeServicio(d.vuelve);
  const propios = (Array.isArray(d.propios) ? d.propios : []).map(propio).filter(Boolean);
  const suyos = new Set(propios.map((c) => c.id));
  const clips = d.clips.map(uno).filter((c) => c && !suyos.has(c.id));
  return { limite: entero(d.limite), usados: entero(d.usados), steam: d.steam === true, ...(vuelve ? { vuelve } : {}), conexion: conexionDe(d.conexion), propios, clips };
}

async function pedir(request, env) {
  const { demo } = await leerCuerpo(request);
  // Allstar puede hacer esperar unos segundos si tiene cola.
  await pedirServicio(env.VANTS_INT, ALLSTAR + "pedir", request, { cuerpo: { demo: campo(demo, 300) }, errores: ERRORES, espera: 30000 });
  return {};
}

async function revisar(request, env) {
  const d = await pedirServicio(env.VANTS_INT, ALLSTAR + "revisar", request, { cuerpo: {}, errores: ["muy_pronto", "no_cumple"], espera: 45000 });
  return { nuevos: entero(d.nuevos), conexion: conexionDe(d.conexion) };
}

async function visible(request, env) {
  const c = await leerCuerpo(request);
  const clip = c.clip === undefined ? undefined : /^allstar-([A-Za-z0-9]{1,40})$/.exec(c.clip)?.[1] ?? fallo(400, "datos_invalidos");
  if (typeof c.visible !== "boolean") fallo(400, "datos_invalidos");
  await pedirServicio(env.VANTS_INT, ALLSTAR + "visible", request, { cuerpo: { clip, visible: c.visible }, errores: ["no_encontrado"] });
  await olvidarGuardado(request, env, "clips");
  return {};
}

export const atenderClips = (request, env, accion) => repartir(request, env, accion, { leer, acciones: { pedir, revisar, visible } });
