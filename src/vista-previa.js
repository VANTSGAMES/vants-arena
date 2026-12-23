// Entrada de la vista previa (wrangler.preview.toml → main): la misma web que producción en
// vants-arena-preview.vants.workers.dev, para probar una rama antes de publicarla.
// Tiene su propia base (vants-preview-db, sin datos reales) y su propio vants-integraciones. Los demás servicios
// son los de producción y no se conectan: lo que dependa de ellos responde 503.
import arena from "./worker.js";
import { json } from "./http.js";

const CERRADO = { fetch: async () => json({ ok: false, error: "no_disponible_en_la_vista_previa" }, 503) };
const SIN_CONECTAR = Object.fromEntries(
  ["VANTS_WEB", "VANTS_FN", "VANTS_TRACK", "VANTS_RECURSOS", "VANTS_BUS", "VANTS_AI", "VANTS_GATEWAY", "VANTS_COMMAND"].map((b) => [b, CERRADO]),
);

export { RevisorDifusiones, SalaChat } from "./worker.js";

export default {
  async fetch(request, env, ctx) {
    const r = await arena.fetch(request, { ...env, ...SIN_CONECTAR, VISTA_PREVIA: true }, ctx);
    if (r.status === 101) return r; // el chat en directo
    const copia = new Response(r.body, r);
    copia.headers.set("X-Robots-Tag", "noindex, nofollow");
    return copia;
  },
};
