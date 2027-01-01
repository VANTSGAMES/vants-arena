// vants-web — Worker de la web nueva de VANTS (vants.cc, www.vants.cc y arena.vants.cc).
// Corre para todas las rutas menos los archivos de public/arena y public/ui (run_worker_first en wrangler.toml).
import { json } from "./http.js";
import { atenderAjustes } from "./ajustes.js";
import { atenderAmigos, buscar, leerTarjeta } from "./amigos.js";
import { atenderCanje } from "./canje.js";
import { atenderChat } from "./chat.js";
import { atenderClips } from "./clips.js";
import { atenderConexiones } from "./conexiones.js";
import { atenderDifusion, leerOverlay } from "./difusion.js";
import { asegurarTablas as prepararFichas, atenderFicha, leerJugador, servirPortada } from "./fichas.js";
import { atenderCopas } from "./copas.js";
import { atenderLogros } from "./logros.js";
import { atenderMisEquipos } from "./mis-equipos.js";
import { salud, stats } from "./salud.js";
import { atenderPlanes } from "./planes.js";
import { atenderSoporte } from "./soporte.js";
import { esRutaAuth, reenviarAuth } from "./auth-proxy.js";
import { inyectarSesion } from "./inyectar.js";
import { renovar } from "./renovar.js";
import { manejarYo } from "./yo.js";
import { conexiones, destinoAntiguo, redireccionWww } from "./antiguas.js";

import { leerCuenta } from "./cuenta.js";
import { leerRanking } from "./ranking.js";
import { atenderCompetir, leerTorneo } from "./torneo.js";
import { leerTorneos } from "./torneos.js";
import { leerInicio } from "./inicio.js";
import { leerEquipos } from "./equipos.js";
import { leerHighlights } from "./highlights.js";
import { atenderOrganizar } from "./organizar.js";
import { atenderTickets, leerRecompensas } from "./recompensas.js";
import { leerAnuncio, leerNovedades } from "./novedades.js";

// Las secciones dentro de Arena se navegan por fragmento. La raíz de los assets no cambia.
// Estas direcciones con idioma ya se han repartido y la vuelta de entrar con Steam usa una: se conservan. Las propias, en antiguas.js.
const enlaces = new Map([
  ["/es", "inicio"],
  ["/es/cs2/play", "plataformas"],
  ["/es/cs2/rankings", "ranking"],
  ["/es/cs2/tournaments", "torneos"],
  ["/es/cs2/crews", "equipos"],
  ["/es/cs2/clips", "cs2/clips"],
  ["/es/raffles", "recompensas"],
  ["/es/news", "novedades"],
  ["/es/settings", "configuracion"],
  ["/es/settings/preferences", "configuracion/preferencias"],
  ["/es/settings/billing", "configuracion/plan"],
  ["/es/settings/security", "configuracion/seguridad"],
  ["/es/cs2/clips/manage", "cs2/clips/manage"],
]);

const CON_ACCIONES = [
  ["/api/arena/ficha", atenderFicha],
  ["/api/arena/copas", atenderCopas],
  ["/api/arena/tickets", atenderTickets],
  ["/api/arena/mis-equipos", atenderMisEquipos],
  ["/api/arena/ajustes", atenderAjustes],
  ["/api/arena/amigos", atenderAmigos],
  ["/api/arena/canje", atenderCanje],
  ["/api/arena/chat", atenderChat],
  ["/api/arena/clips", atenderClips],
  ["/api/arena/competir", atenderCompetir],
  ["/api/arena/conexiones", atenderConexiones],
  ["/api/arena/difusion", atenderDifusion],
  ["/api/arena/logros", atenderLogros],
  ["/api/arena/organizar", atenderOrganizar],
  ["/api/arena/planes", atenderPlanes],
  ["/api/arena/soporte", atenderSoporte],
];

// Una dirección que no existe: la página lo dice y lleva al inicio.
async function noEncontrada(request, env) {
  const pagina = await env.ASSETS.fetch(new URL("/no-encontrada", request.url));
  const headers = new Headers(pagina.headers);
  headers.set("cache-control", "no-store");
  headers.delete("etag");
  return new Response(request.method === "HEAD" ? null : pagina.body, { status: 404, headers });
}

export { RevisorDifusiones } from "./revisor.js";
export { SalaChat } from "./sala.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const metodo = request.method.toUpperCase();

    const www = redireccionWww(url);
    if (www) return www;

    if (metodo === "GET" || metodo === "HEAD") {
      const ruta = url.pathname.replace(/\/$/, "");
      const seccion = enlaces.get(ruta);
      const destino = seccion ? "/#" + seccion : ruta === "/es/settings/connections" ? conexiones(url) : destinoAntiguo(url);
      if (destino) return Response.redirect(new URL(destino, url), 302);
    }

    if (url.pathname === "/auth/refresh" && metodo === "POST") return renovar(request, env, ctx);
    if (esRutaAuth(url.pathname)) return reenviarAuth(request, env);

    // Rutas de la cuenta que también hacen cosas: consulta GET y acciones POST, con la sesión en Authorization.
    for (const [base, atender] of CON_ACCIONES) {
      if (url.pathname !== base && !url.pathname.startsWith(base + "/")) continue;
      if (url.hostname.endsWith(".workers.dev")) return json({ ok: false, error: "no_encontrado" }, 404);
      try {
        return await atender(request, env, url.pathname.slice(base.length + 1));
      } catch (e) {
        console.error("arena", url.pathname, e && e.stack || e);
        return json({ ok: false, error: "error_interno" }, 500);
      }
    }

    if (url.pathname.startsWith("/api/arena/")) {
      if (metodo !== "GET") return json({ ok: false, error: "Solo GET" }, 405);
      try {
        if (url.pathname.startsWith("/api/arena/cuenta/")) {
          if (url.hostname.endsWith(".workers.dev")) return json({ok:false,error:"no_encontrado"},404);
          return await leerCuenta(request, env, url.pathname.slice("/api/arena/cuenta/".length));
        }
        if (url.pathname.startsWith("/api/arena/novedades/")) {
          return await leerAnuncio(env, url.pathname.slice("/api/arena/novedades/".length));
        }
        if (url.pathname.startsWith("/api/arena/jugador/")) {
          return await leerJugador(env, url.pathname.slice("/api/arena/jugador/".length), { ahora: url.searchParams.has("ahora") });
        }
        if (url.pathname.startsWith("/api/arena/tarjeta/")) {
          return await leerTarjeta(request, env, url.pathname.slice("/api/arena/tarjeta/".length));
        }
        if (url.pathname.startsWith("/api/arena/portada/")) {
          return await servirPortada(env, url.pathname.slice("/api/arena/portada/".length));
        }
        if (url.pathname.startsWith("/api/arena/overlay/")) {
          return await leerOverlay(request, env, url.pathname.slice("/api/arena/overlay/".length));
        }
        if (url.pathname.startsWith("/api/arena/torneos/")) {
          return await leerTorneo(request, env, url.pathname.slice("/api/arena/torneos/".length));
        }
        switch (url.pathname) {
          case "/api/arena/salud":
            return await salud(env);
          case "/api/arena/stats":
            return await stats(env);
          case "/api/arena/yo":
            return await manejarYo(request, env);
          case "/api/arena/buscar":
            return await buscar(env, url.searchParams.get("q"));
          case "/api/arena/ranking":
            return await leerRanking(env, ctx);
          case "/api/arena/torneos":
            return await leerTorneos(env);
          case "/api/arena/inicio":
            return await leerInicio(env);
          case "/api/arena/equipos":
            await prepararFichas(env);
            return await leerEquipos(env);
          case "/api/arena/highlights":
            return await leerHighlights(env, url.searchParams.get("antes"));
          case "/api/arena/recompensas":
            return await leerRecompensas(env);
          case "/api/arena/novedades":
            return await leerNovedades(env);
          default:
            return json({ ok: false, error: "no_encontrado" }, 404);
        }
      } catch (e) {
        console.error("arena api", url.pathname, e && e.stack || e);
        return json({ ok: false, error: "error_interno" }, 500);
      }
    }

    // Tu perfil se ve dentro de Arena: la antigua página suelta lleva allí.
    if ((metodo === "GET" || metodo === "HEAD") && (url.pathname === "/perfil" || url.pathname === "/perfil.html")) {
      return new Response(null, { status: 302, headers: { Location: "/#perfil", "Cache-Control": "no-store" } });
    }

    // La portada se sirve con el script de sesión insertado.
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return inyectarSesion(await env.ASSETS.fetch(request));
    }

    // Archivos y páginas de la web (public/).
    if (metodo !== "GET" && metodo !== "HEAD") return json({ ok: false, error: "no_encontrado" }, 404);
    // Search Console pide su archivo con el .html y sin redirecciones; los assets redirigen a la dirección sin él.
    const google = url.pathname.match(/^(\/google[0-9a-f]{16})\.html$/);
    const archivo = await env.ASSETS.fetch(google ? new Request(new URL(google[1], url), request) : request);
    return archivo.status === 404 ? noEncontrada(request, env) : archivo;
  },
};
