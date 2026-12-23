// Entrada de producción de vants-web (wrangler.toml → main). Filtra lo que no es de Arena y
// delega el resto en la Arena de worker.js. Las rutas antiguas pasan solo si están en una
// lista cerrada (SERVICIOS); lo que la web nueva no tiene sigue yendo al Worker `vants`.
import arena from "./worker.js";
import { json } from "./http.js";

const DESCUBRIMIENTO = /^\/(?:auth\/)?\.well-known\/(?:jwks\.json|openid-configuration)$/;
const INSTALADOR_PC = /^\/descargas\/vants-pc\/\d+\.\d+\.\d+(?:-[a-z0-9.]+)?\/VANTS-(?:Setup|Install)-[\d.]+\.exe$/i;
const AUTENTICACION = [
  [/^\/auth\/(?:me|(?:google|discord|steam)\/(?:start|callback)|riot\/(?:callback|listo))$/, "GET"],
  [/^\/auth\/(?:refresh|logout|email\/(?:start|verify)|playgames\/exchange)$/, "POST"],
  [/^\/auth\/userinfo$/, "GET, POST"],
  [/^\/auth\/playgames\/xp$/, "GET, POST, DELETE"],
];

// Prefijos de primer nivel que sirve vants-integraciones y usan la web antigua, Clipper y el lanzador.
// Fuera a propósito: logros e insignias (todo es nuevo en la web nueva), /quien (interno) y /auth
// (tiene su propia lista más abajo). Integraciones valida cada ruta, método y sesión.
const PREFIJOS_INT = [
  "admin", "ai", "appcheck", "canales", "clips", "codigos", "community", "control", "creditos",
  "descargas", "directos", "email", "epic", "equipos", "equipos-faceit", "eventos", "faceit", "foto",
  "jugador", "jugadores", "marcas", "membresia", "mis-equipos", "mis-inscripciones", "mis-torneos",
  "notificaciones", "pagerduty", "pagos", "perfil", "pro", "progreso", "ranking", "recompensas", "riot",
  "rol", "roster-oficial", "salud", "soporte", "torneos", "u", "valorant", "yo", "youtube",
];
const RUTA_INT = new RegExp("^/int/(?:" + PREFIJOS_INT.join("|") + ")(?:/[A-Za-z0-9._~-]+)*/?$");

// Lista cerrada por servicio y método. Los identificadores nunca determinan el destino.
// Las validaciones de usuario, rol, firma y propiedad pertenecen al servicio original.
const SERVICIOS = [
  {
    binding: "VANTS_WEB", // Worker anterior «vants». No apuntar a vants-web.
    origen: "https://vants.cc",
    rutas: [
      [/^\/api\/(?:games|matches|search|teams-live|en-vivo|torneos\/bracket|clips\/featured)$/, "GET"],
      [/^\/api\/(?:tournaments|teams|players|articles)(?:\/[a-z0-9-]+)?$/, "GET"],
      [/^\/api\/(?:twitch\/(?:juegos|directos|creadores)|faceit\/(?:usuario|historia)|youtube\/ultimos)$/, "GET"],
      [/^\/api\/torneos-live\/sala\/[a-zA-Z0-9_-]{1,64}\/(?:ws|estado)$/, "GET"],
      [/^\/api\/torneos\/(?:inscribir|gestionar)$/, "POST"],
      [/^\/api\/account\/perfil$/, "GET, POST"],
      [/^\/api\/account\/progreso$/, "GET"],
      [/^\/(?:bot|clipper)\/salud$/, "GET"],
      [/^\/clipper\/v1\/archivo\/[a-f0-9]{32}$/, "GET, HEAD"],
      [/^\/clipper\/v1\/mini\/[a-f0-9]{32}$/, "GET"],
      [/^\/clipper\/v1\/clips$/, "GET, PUT, POST"],
      [/^\/clipper\/v1\/clips\/[a-f0-9]{32}\/mini$/, "PUT, POST"],
    ],
  },
  {
    binding: "VANTS_FN",
    origen: "https://fn.vants.cc",
    rutas: [
      [/^\/fn\/linker\/(?:api\/link\/(?:mine|callback))?$/, "GET"],
      [/^\/fn\/linker\/api\/link\/(?:start|unlink)$/, "POST"],
      [/^\/fn\/stripe-checkout\/?$/, "GET"],
      [/^\/fn\/(?:stripe-checkout\/api\/checkout\/start|stripe-webhook\/?)$/, "POST"],
    ],
  },
  {
    binding: "VANTS_INT",
    origen: "https://int.vants.cc",
    quitar: "/int",
    rutas: [
      [/^\/int\/auth\/(?:refresh|email\/(?:start|verify))$/, "POST"],
      [/^\/int\/allstar\/webhook$/, "POST"], // Avisos de Allstar: integraciones comprueba su Authorization.
      [RUTA_INT, "GET, HEAD, POST, PUT, PATCH, DELETE"],
    ],
  },
  {
    binding: "VANTS_INT",
    origen: "https://vants.cc",
    quitar: "/api",
    rutas: [
      [/^\/api\/ai\/estado$/, "GET"],
      [/^\/api\/ai\/asistente$/, "POST"],
    ],
  },
];

// La vuelta de vincular una cuenta. FACEIT devuelve al jugador a la dirección que tiene guardada, que es la de
// fn.vants.cc, aunque el vinculador pida la de vants.cc; sin ese dominio la cuenta nunca llegaba a vincularse.
const VUELTA_VINCULAR = "/fn/linker/api/link/callback";

function desconocida() {
  return json({ ok: false, error: "no_encontrado" }, 404);
}

function metodoIncorrecto(permitidos) {
  const r = json({ ok: false, error: "metodo_no_permitido" }, 405);
  r.headers.set("Allow", permitidos);
  return r;
}

async function compatibilidad(request, url, env) {
  for (const { binding, origen, quitar = "", rutas } of SERVICIOS) {
    const regla = rutas.find(([patron]) => patron.test(url.pathname));
    if (!regla) continue;
    const metodos = regla[1] + ", OPTIONS";
    if (!metodos.split(", ").includes(request.method)) return metodoIncorrecto(metodos);

    // La URL conserva la consulta y se envía solo por binding. No decodificar ni
    // reconstruir el cuerpo de una firma, un vídeo o una solicitud de renovación.
    const destino = origen + url.pathname.slice(quitar.length) + url.search;
    const entrada = new Request(request, { redirect: "manual" });
    const respuesta = await env[binding].fetch(new Request(destino, entrada));
    if (binding === "VANTS_WEB" && /^text\/html\b/i.test(respuesta.headers.get("content-type") || "")) {
      return json({ ok: false, error: "respuesta_inesperada" }, 502);
    }
    return respuesta;
  }
  return desconocida();
}

export { RevisorDifusiones, SalaChat } from "./worker.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { hostname, pathname } = url;
    const lectura = request.method === "GET" || request.method === "HEAD";
    if (hostname === "www.vants.cc") {
      if (!lectura) return metodoIncorrecto("GET, HEAD");
      return Response.redirect("https://vants.cc" + pathname + url.search, 301);
    }
    if (hostname === "fn.vants.cc") {
      if (request.method !== "GET" || pathname !== VUELTA_VINCULAR) return desconocida();
      // La consulta lleva un código de un solo uso: ni caché ni Referer.
      return new Response(null, {
        status: 302,
        headers: { Location: "https://vants.cc" + pathname + url.search, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
      });
    }
    const prueba = hostname === "vants-web.vants.workers.dev";
    if (!prueba && hostname !== "vants.cc" && hostname !== "arena.vants.cc") return desconocida();

    if (pathname === "/healthz" || pathname === "/api/health") {
      if (!lectura) return metodoIncorrecto("GET, HEAD");
      return json({ ok: true, servicio: "vants-web", ts: new Date().toISOString() });
    }
    try {
      if (DESCUBRIMIENTO.test(pathname)) {
        if (!lectura) return metodoIncorrecto("GET, HEAD");
        return await env.VANTS_INT.fetch(request);
      }
      // workers.dev sirve los archivos y las comprobaciones públicas. Nunca rota
      // sesiones ni llama a /api/arena/yo, que puede escribir en D1.
      if (prueba && (!lectura || pathname.startsWith("/auth/") || pathname.startsWith("/api/"))) {
        return desconocida();
      }
      if (hostname === "vants.cc" && INSTALADOR_PC.test(pathname)) {
        if (!lectura) return metodoIncorrecto("GET, HEAD");
        return await env.VANTS_INT.fetch(request);
      }
      if (pathname.startsWith("/auth/")) {
        const regla = AUTENTICACION.find(([patron]) => patron.test(pathname));
        if (!regla) return desconocida();
        const metodos = regla[1] + ", OPTIONS";
        if (!metodos.split(", ").includes(request.method)) return metodoIncorrecto(metodos);
        return await arena.fetch(request, env, ctx);
      }
      if (/^\/(?:api|int|fn|bot|clipper)(?:\/|$)/.test(pathname) && !pathname.startsWith("/api/arena/")) {
        // arena.vants.cc también: las páginas de la web anterior que se abren allí llaman a esta API.
        return prueba ? desconocida() : await compatibilidad(request, url, env);
      }
      return await arena.fetch(request, env, ctx);
    } catch {
      // No registrar credenciales, parámetros OAuth ni cuerpos y nunca reintentar escrituras.
      return json({ ok: false, error: "servicio_no_disponible" }, 503);
    }
  },
};
