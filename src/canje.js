// POST /api/arena/canje/codigo { codigo } → { creditos } — canjear un código VANTS sin salir de Recompensas: los créditos que
// ha sumado, o null si el código no daba créditos. Lo hace vants-integraciones con la sesión del jugador. Los créditos por
// días de PASE S4 se retiraron con el pase.
import { fallo, leerCuerpo, pedirServicio, repartir } from "./acciones.js";

const INT = "https://int.vants.cc";
const ERRORES_CODIGO = ["codigo_retirado", "codigo_invalido", "codigo_no_existe", "codigo_caducado", "codigo_agotado", "ya_canjeado", "demasiados_intentos", "sin_perfil"];

// «vants ab12 cd34» → «VANTS-AB12-CD34», igual que hace el servicio (normalizarCodigo en integraciones/src/codigos.js).
// Lo que no puede ser un código se para aquí: allí cada fallo gasta uno de los intentos de esa hora.
function normalizar(v) {
  const c = typeof v === "string" && v.length <= 40 ? v.toUpperCase().replace(/[\s_-]+/g, "-").replace(/[^A-Z0-9-]/g, "").replace(/^-+|-+$/g, "") : "";
  return /^[A-Z0-9][A-Z0-9-]{3,31}$/.test(c) ? c : fallo(400, "codigo_invalido");
}

const acciones = {
  async codigo(request, env) {
    const codigo = normalizar((await leerCuerpo(request)).codigo);
    const d = await pedirServicio(env.VANTS_INT, INT + "/codigos/canjear", request, { cuerpo: { codigo }, errores: ERRORES_CODIGO });
    return { creditos: d.tipo === "creditos" && Number.isFinite(d.valor) ? d.valor : null };
  },
};

export const atenderCanje = (request, env, accion) => repartir(request, env, accion, { acciones });
