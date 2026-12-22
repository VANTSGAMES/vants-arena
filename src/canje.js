// /api/arena/canje — gastar créditos y canjear códigos sin salir de Recompensas. Lo hace vants-integraciones con la
// sesión del jugador; aquí se le pide y se devuelve solo lo que se enseña.
// - GET: { saldo, pase: { coste, dias, estado, hasta? } }. `estado` dice si se puede cambiar créditos por días de
//   PASE S4 ahora, y `hasta`, cuándo se acaban los que ya salieron de créditos (los nuevos se suman).
// - POST /pase → { dias, hasta, saldo }.
// - POST /codigo { codigo } → { creditos }: los que ha sumado, o null si el código no daba créditos.
import { fallo, leerCuerpo, pedirServicio, repartir } from "./acciones.js";

const INT = "https://int.vants.cc";
const ERRORES_PASE = ["creditos_insuficientes", "owner_sin_coste", "plan_superior", "pase_comprado"];
const ERRORES_CODIGO = ["codigo_invalido", "codigo_no_existe", "codigo_caducado", "codigo_agotado", "ya_canjeado", "demasiados_intentos", "sin_perfil"];

// El servicio guarda las fechas en UTC sin decirlo: "2026-12-29 10:00:00".
function fecha(v) {
  const ms = typeof v === "string" ? Date.parse(/[TZ]/.test(v) ? v : v.replace(" ", "T") + "Z") : NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function estadoPase({ saldo, plan }, coste) {
  if (plan?.owner) return "acceso_total";
  if (plan?.activo && plan.id !== "pase") return "plan_superior";
  if (plan?.activo && plan.origen !== "creditos") return "pase_comprado";
  return saldo >= coste ? "disponible" : "faltan_creditos";
}

async function leer(request, env) {
  const [cuenta, { pase }] = await Promise.all(["/creditos", "/recompensas"].map((ruta) => pedirServicio(env.VANTS_INT, INT + ruta, request)));
  if (!Number.isFinite(cuenta.saldo) || !Number.isFinite(pase?.coste) || !Number.isFinite(pase?.dias)) fallo(503, "servicio_no_disponible");
  const estado = estadoPase(cuenta, pase.coste);
  const hasta = estado !== "acceso_total" && cuenta.plan?.activo && cuenta.plan.origen === "creditos" && fecha(cuenta.plan.caduca);
  return { saldo: cuenta.saldo, pase: { coste: pase.coste, dias: pase.dias, estado, ...(hasta ? { hasta } : {}) } };
}

// «vants ab12 cd34» → «VANTS-AB12-CD34», igual que hace el servicio (normalizarCodigo en integraciones/src/codigos.js).
// Lo que no puede ser un código se para aquí: allí cada fallo gasta uno de los intentos de esa hora.
function normalizar(v) {
  const c = typeof v === "string" && v.length <= 40 ? v.toUpperCase().replace(/[\s_-]+/g, "-").replace(/[^A-Z0-9-]/g, "").replace(/^-+|-+$/g, "") : "";
  return /^[A-Z0-9][A-Z0-9-]{3,31}$/.test(c) ? c : fallo(400, "codigo_invalido");
}

const acciones = {
  async pase(request, env) {
    const d = await pedirServicio(env.VANTS_INT, INT + "/recompensas/pase", request, { cuerpo: {}, errores: ERRORES_PASE });
    return { dias: d.dias, hasta: fecha(d.hasta), saldo: d.saldo };
  },
  async codigo(request, env) {
    const codigo = normalizar((await leerCuerpo(request)).codigo);
    const d = await pedirServicio(env.VANTS_INT, INT + "/codigos/canjear", request, { cuerpo: { codigo }, errores: ERRORES_CODIGO });
    return { creditos: d.tipo === "creditos" && Number.isFinite(d.valor) ? d.valor : null };
  },
};

export const atenderCanje = (request, env, accion) => repartir(request, env, accion, { leer, acciones });
