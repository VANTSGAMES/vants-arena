// La vista previa de una rama (wrangler.preview.toml → https://vants-arena-preview.vants.workers.dev). Enseña los archivos de la rama
// sin poder tocar producción: no tiene base de datos, ni servicios, ni claves.
// - Los datos públicos (ranking, torneos, equipos...) se leen de vants.cc, con GET y sin mandar ni cookies ni sesión.
// - Aquí no se entra con una cuenta de verdad. /previa/con-sesion enseña las pantallas con un jugador inventado (muestra.json,
//   que genera scripts/muestra.mjs) y /previa/sin-sesion lo quita.
// - Todo lo que escriba responde 503.
import { destinoAntiguo } from "./antiguas.js";
import { json } from "./http.js";
import { SCRIPT_SESION } from "./inyectar.js";
import MUESTRA from "./muestra.json" with { type: "json" };

const PRODUCCION = "https://vants.cc";
const PUBLICAS = /^\/api\/arena\/(?:(?:inicio|ranking|torneos|copas|equipos|highlights|recompensas|novedades|buscar)|(?:torneos|novedades|jugador|tarjeta|portada)\/[\w.-]+)$/;
// Fotos, logos, vídeos y miniaturas públicas: el navegador los pide a vants.cc.
const ARCHIVOS = /^\/int\/(?:clips\/(?:archivo|mini)|foto|equipos\/logo)\/[\w.-]+$/;
const COOKIE = "va_previa";

const conMuestra = (request) => new RegExp(`(?:^|;\\s*)${COOKIE}=1(?:;|$)`).test(request.headers.get("cookie") ?? "");
const galleta = (valor, segundos) => ({ "set-cookie": `${COOKIE}=${valor}; Path=/; Max-Age=${segundos}; HttpOnly; Secure; SameSite=Lax` });
const ir = (url, destino, cabeceras = {}) => new Response(null, { status: 302, headers: { location: new URL(destino, url).href, "cache-control": "no-store", ...cabeceras } });
const pagina = (html) => new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });

// Entre la cabecera y la vista, en el flujo de la página: nunca tapa un enlace, el rango ni los cruces.
const etiqueta = (muestra) => `<div data-previa="${muestra ? "ejemplo" : "visita"}" style="display:flex;flex-wrap:wrap;justify-content:center;gap:4px 14px;padding:7px 8px;background:#17171a;color:#c6cad2;font:600 12px/1.4 Archivo,Arial,sans-serif">Vista previa · solo lectura${muestra ? ' · Jugador de ejemplo' : ''} <a style="color:#fff;text-decoration:underline;text-underline-offset:3px" href="/previa/${muestra ? "sin" : "con"}-sesion">${muestra ? "Ver sin sesión" : "Ver con un jugador de ejemplo"}</a></div>`;

const ENTRAR = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vista previa · VANTS</title>
<link rel="stylesheet" href="/arena/base.css"></head><body style="display:grid;place-content:center;min-height:100vh;padding:24px;background:#0a0a0a;color:#fff">
<h1 style="font:900 44px/.95 Archivo,Arial,sans-serif;font-stretch:125%;letter-spacing:-.05em">Esto es una vista previa</h1>
<p style="max-width:46ch;margin:18px 0 26px">Aquí no se entra con cuentas de verdad ni se guarda nada. Puedes ver las pantallas con sesión con un jugador inventado.</p>
<p style="display:flex;flex-wrap:wrap;gap:12px"><a style="padding:15px 22px;background:#e5092b;font-weight:700" href="/previa/con-sesion">Ver con un jugador de ejemplo</a><a style="padding:15px 22px;outline:2px solid #fff;outline-offset:-2px;font-weight:700" href="/">Volver</a></p></body></html>`;

async function portada(request, env) {
  const res = await env.ASSETS.fetch(request);
  if (res.status !== 200) return res;
  const html = (await res.text()).replace("</head>", SCRIPT_SESION + "\n</head>");
  const aviso = etiqueta(conMuestra(request));
  return pagina(html.includes("</header>") ? html.replace("</header>", "</header>" + aviso) : html.replace("</body>", aviso + "</body>"));
}

async function atender(request, env) {
  const url = new URL(request.url);
  const { pathname } = url;
  const muestra = conMuestra(request);

  if (pathname === "/auth/refresh" && request.method === "POST") {
    return muestra ? json({ ok: true, access_token: "muestra", expires_in: 3600, user: MUESTRA.jugador }) : json({ ok: false, error: "sin_sesion" }, 401);
  }
  if (pathname === "/auth/logout" && request.method === "POST") return Response.json({ ok: true }, { headers: galleta("", 0) });
  if (request.method !== "GET" && request.method !== "HEAD") return json({ ok: false, error: "solo_lectura" }, 503);

  if (pathname === "/previa/con-sesion") return ir(url, "/", galleta("1", 86400));
  if (pathname === "/previa/sin-sesion") return ir(url, "/", galleta("", 0));
  if (pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n");
  if (pathname.startsWith("/auth/")) return pagina(ENTRAR);

  if (pathname.startsWith("/api/arena/")) {
    const recurso = pathname.slice("/api/arena/".length);
    if (muestra && Object.hasOwn(MUESTRA.respuestas, recurso)) return json(MUESTRA.respuestas[recurso]);
    if (!PUBLICAS.test(pathname)) return json({ ok: false, error: "sin_sesion" }, 401);
    const r = await fetch(PRODUCCION + pathname + url.search, { headers: { accept: request.headers.get("accept") ?? "*/*" } });
    return new Response(r.body, { status: r.status, headers: { "content-type": r.headers.get("content-type") ?? "application/json", "cache-control": "no-store" } });
  }
  if (ARCHIVOS.test(pathname)) return ir(url, PRODUCCION + pathname + url.search);

  if (pathname === "/" || pathname === "/index.html") return portada(request, env);
  const destino = pathname === "/perfil" ? "/#perfil" : destinoAntiguo(url);
  if (destino) return ir(url, destino);
  const archivo = await env.ASSETS.fetch(request);
  if (archivo.status !== 404) return archivo;
  const no = await env.ASSETS.fetch(new Request(new URL("/no-encontrada", url)));
  return new Response(no.body, { status: 404, headers: no.headers });
}

export default {
  async fetch(request, env) {
    const res = await atender(request, env);
    const copia = new Response(res.body, res);
    copia.headers.set("x-robots-tag", "noindex, nofollow");
    return copia;
  },
};
