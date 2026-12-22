// /api/arena/soporte — consultas al equipo de VANTS. Las guarda vants-integraciones, que avisa al canal del equipo en Discord.
// - GET: { consultas: [{ id, categoria, asunto, mensaje, estado, creado }] }, de la más reciente a la más antigua.
//   `estado`: abierta | en_revision | resuelta.
// - POST /enviar { categoria, asunto, mensaje } → { id }.
import { campo, fallo, leerCuerpo, pedirServicio, repartir } from "./acciones.js";

const INT = "https://int.vants.cc/soporte";
// Las mismas que admite el servicio (integraciones/src/soporte.js). Las muestra public/arena/soporte.js.
const CATEGORIAS = ["Cuenta y acceso", "Cuentas vinculadas", "Torneos y equipos", "Planes y pagos", "Reportar jugador", "Otro"];
const ESTADOS = ["abierta", "en_revision", "resuelta"];
const ERRORES = ["categoria_invalida", "asunto_corto", "mensaje_corto", "demasiadas_consultas"];

const fecha = (v) => {
  const ms = typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};

async function leer(request, env) {
  const { consultas } = await pedirServicio(env.VANTS_INT, INT + "/mios", request);
  return {
    consultas: (Array.isArray(consultas) ? consultas : [])
      .filter((c) => c && typeof c.id === "string" && c.id)
      .map((c) => ({
        id: c.id,
        categoria: campo(c.categoria, 60),
        asunto: campo(c.asunto, 120),
        mensaje: campo(c.mensaje, 1200),
        estado: ESTADOS.includes(c.estado) ? c.estado : "abierta",
        creado: fecha(c.creado),
      })),
  };
}

const acciones = {
  async enviar(request, env) {
    const c = await leerCuerpo(request, 8000);
    const consulta = { categoria: c.categoria, asunto: campo(c.asunto, 120), mensaje: campo(c.mensaje, 1200) };
    if (!CATEGORIAS.includes(c.categoria)) fallo(400, "categoria_invalida");
    if (consulta.asunto.length < 4) fallo(400, "asunto_corto");
    if (consulta.mensaje.length < 10) fallo(400, "mensaje_corto");
    // Además de guardarla, el servicio escribe en Discord: se le espera más, porque si no se enviaría dos veces.
    const { id } = await pedirServicio(env.VANTS_INT, INT, request, { cuerpo: consulta, errores: ERRORES, espera: 18000 });
    return { id: campo(id, 20) };
  },
};

export const atenderSoporte = (request, env, accion) => repartir(request, env, accion, { leer, acciones });
