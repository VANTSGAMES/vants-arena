// /api/arena/planes — el plan de la cuenta (GET, con sesión): { plan: { id, hasta?, renueva?, total? } }.
// `id` es gratis, pase, pro, creator o socio; `hasta`, cuándo se acaba; `renueva`, si es una suscripción; `total`, la cuenta
// de la organización, que lo tiene todo. Lo dice vants-integraciones (/membresia). Lo que da cada plan se pinta en
// public/arena/planes.js, y las compras se leen en /api/arena/cuenta/pagos.
import { fechaDeServicio, pedirServicio, repartir } from "./acciones.js";

const PLANES = ["pase", "pro", "creator", "socio"];

async function leer(request, env) {
  const m = await pedirServicio(env.VANTS_INT, "https://int.vants.cc/membresia", request);
  if (m.activo !== true || !PLANES.includes(m.plan)) return { plan: { id: "gratis" } };
  const hasta = fechaDeServicio(m.caduca);
  return {
    plan: { id: m.plan, ...(hasta ? { hasta } : {}), renueva: m.periodo === "mo" || m.periodo === "yr", ...(m.todos === true ? { total: true } : {}) },
  };
}

export const atenderPlanes = (request, env, accion) => repartir(request, env, accion, { leer, acciones: {} });
