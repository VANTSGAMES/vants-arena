// vants-web — Worker de la web nueva de VANTS (vants.cc, www.vants.cc y arena.vants.cc).
// Corre para todas las rutas (run_worker_first = true): atiende la web nueva y lo que esta no
// tiene pasa al Worker `vants` antiguo (src/legado.js).
import { json } from "./http.js";
import { salud, stats } from "./salud.js";
import { esRutaAuth, reenviarAuth } from "./auth-proxy.js";
import { inyectarSesion } from "./inyectar.js";
import { manejarYo } from "./yo.js";
import { redireccionWww, reenviarLegado } from "./legado.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const metodo = request.method.toUpperCase();

    const www = redireccionWww(url);
    if (www) return www;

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

    // Archivos y páginas de la web nueva (public/). Lo que no está aquí pasa al Worker antiguo.
    if (metodo === "GET" || metodo === "HEAD") {
      const archivo = await env.ASSETS.fetch(request);
      if (archivo.status !== 404) return archivo;
    }
    return reenviarLegado(request, env);
  },
};
