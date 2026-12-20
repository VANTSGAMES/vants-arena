// VANTS Arena — Worker de la web nueva (formato ES module).
// Los assets estáticos (public/) los sirve la capa de assets directamente; este código
// solo corre para las rutas de run_worker_first en wrangler.toml.
import { json } from "./http.js";
import { salud, stats } from "./salud.js";
import { esRutaAuth, reenviarAuth } from "./auth-proxy.js";
import { inyectarSesion } from "./inyectar.js";
import { manejarYo } from "./yo.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const metodo = request.method.toUpperCase();

    if (esRutaAuth(url.pathname)) return reenviarAuth(request, env);

    if (url.pathname.startsWith("/api/arena/")) {
      if (metodo !== "GET") return json({ ok: false, error: "Solo GET" }, 405);
      try {
        switch (url.pathname) {
          case "/api/arena/salud":
            return await salud(env);
          case "/api/arena/stats":
            return await stats(env);
          case "/api/arena/yo":
            return await manejarYo(request, env);
          default:
            return json({ ok: false, error: "no_encontrado" }, 404);
        }
      } catch (e) {
        console.error("arena api", url.pathname, e && e.stack || e);
        return json({ ok: false, error: "error_interno" }, 500);
      }
    }

    // Portada de la demo: se sirve con el script de sesión insertado.
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return inyectarSesion(await env.ASSETS.fetch(request));
    }

    // Todo lo demás: la web estática.
    return env.ASSETS.fetch(request);
  },
};
