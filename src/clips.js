// /api/arena/clips — los clips de tus partidas de CS2, que crea y guarda Allstar (con sesión):
//   GET                 → { limite, usados, steam, vuelve?, clips }: cuántos puedes pedir cada siete días (0 sin plan de pago),
//                         cuántos llevas, si tienes Steam vinculado, cuándo recuperas el siguiente y los que has pedido, del más nuevo al más viejo.
//   POST /pedir { demo } → pide el de tu mejor jugada en una partida, con el enlace de descarga que da Steam.
// El plan, el límite y el enlace los comprueba vants-integraciones (integraciones/src/allstar.js de VANTS-web).
import { campo, fechaDeServicio, leerCuerpo, pedirServicio, repartir } from "./acciones.js";
import { clipAllstar } from "./highlights.js";

const ALLSTAR = "https://int.vants.cc/allstar/";
const ERRORES = ["demo_invalida", "plan_requerido", "steam_requerido", "ya_pedida", "limite_semanal", "demo_caducada", "demo_rechazada"];
const entero = (v) => (Number.isInteger(v) && v > 0 ? v : 0);

function uno(c) {
  const fecha = fechaDeServicio(c?.creado);
  if (c?.estado === "creando" || c?.estado === "fallo") return { estado: c.estado, fecha };
  const listo = c?.estado === "listo" ? clipAllstar(c) : null;
  return listo && { estado: "listo", fecha, titulo: listo.titulo, poster: listo.poster, enlace: listo.enlace, id: listo.id };
}

async function leer(request, env) {
  const d = await pedirServicio(env.VANTS_INT, ALLSTAR + "mios", request, { valida: (r) => r.ok === true && Array.isArray(r.clips) });
  const vuelve = fechaDeServicio(d.vuelve);
  return { limite: entero(d.limite), usados: entero(d.usados), steam: d.steam === true, ...(vuelve ? { vuelve } : {}), clips: d.clips.map(uno).filter(Boolean) };
}

async function pedir(request, env) {
  const { demo } = await leerCuerpo(request);
  // Allstar puede hacer esperar unos segundos si tiene cola.
  await pedirServicio(env.VANTS_INT, ALLSTAR + "pedir", request, { cuerpo: { demo: campo(demo, 300) }, errores: ERRORES, espera: 30000 });
  return {};
}

export const atenderClips = (request, env, accion) => repartir(request, env, accion, { leer, acciones: { pedir } });
