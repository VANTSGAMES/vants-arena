// /api/arena/planes — el plan de la cuenta (GET, con sesión): { plan: { id, hasta?, renueva?, total? } }.
// `id` es gratis, pase, pro, creator o socio; `hasta`, cuándo se acaba; `renueva`, si es una suscripción; `total`, la cuenta
// de la organización, que lo tiene todo. POST /api/arena/planes/comprar { plan, periodo } → { url }, la página de pago de Stripe:
// la crea vants-functions (stripe-checkout), que activa el plan cuando Stripe avisa de que está pagado. Lo dice vants-integraciones (/membresia). Lo que da cada plan se pinta en
// public/arena/planes.js, y las compras se leen en /api/arena/cuenta/pagos.
import { fallo, fechaDeServicio, leerCuerpo, pedirServicio, repartir } from "./acciones.js";

const PLANES = ["pase", "pro", "creator", "socio"];
const EN_VENTA = ["pase", "pro", "creator"];
const PERIODOS = { mensual: "mo", anual: "yr" };
const COBRO = "https://fn.vants.cc/fn/stripe-checkout/api/checkout/start";
const VUELTA = "https://vants.cc/membresias"; // vuelve con ?paid=…, que abre #planes?pago=… (src/antiguas.js)

async function leer(request, env) {
  const m = await pedirServicio(env.VANTS_INT, "https://int.vants.cc/membresia", request);
  if (m.activo !== true || !PLANES.includes(m.plan)) return { plan: { id: "gratis" } };
  const hasta = fechaDeServicio(m.caduca);
  return {
    plan: { id: m.plan, ...(hasta ? { hasta } : {}), renueva: m.periodo === "mo" || m.periodo === "yr", ...(m.todos === true ? { total: true } : {}) },
  };
}

async function comprar(request, env) {
  const { plan, periodo } = await leerCuerpo(request);
  if (!EN_VENTA.includes(plan)) fallo(400, "plan_invalido");
  if (plan !== "pase" && !Object.hasOwn(PERIODOS, periodo ?? "")) fallo(400, "periodo_invalido");
  // Stripe no sabe qué tiene ya la cuenta: sin esto se podrían pagar dos suscripciones a la vez.
  const actual = (await leer(request, env)).plan.id;
  if (actual !== "gratis" && actual !== "pase") fallo(409, "ya_tienes_plan");
  const cuerpo = { plan, period: plan === "pase" ? "mo" : PERIODOS[periodo], currency: "eur", return_to: VUELTA };
  const { url } = await pedirServicio(env.VANTS_FN, COBRO, request, {
    cuerpo,
    espera: 15000,
    valida: (d) => typeof d.url === "string" && d.url.startsWith("https://checkout.stripe.com/"),
  });
  return { url };
}

export const atenderPlanes = (request, env, accion) => repartir(request, env, accion, { leer, acciones: { comprar } });
