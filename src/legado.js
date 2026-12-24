// Paso de la web vieja a la nueva (vants-web).
// vants-web atiende sus propias páginas, archivos y API. Todo lo demás (la API, los webhooks,
// los pagos y las páginas que la web nueva aún no tiene) pasa tal cual al Worker `vants`
// antiguo por la binding VANTS_WEB: así vants.cc puede apuntar a vants-web sin que nada deje de
// funcionar, y sin copiar aquí sus claves ni sus datos. Cuando cada ruta tenga su versión nueva,
// deja de pasar; `vants` solo se puede borrar cuando ya no pase nada.
import { json } from "./http.js";

// Las únicas páginas de la web anterior que se siguen abriendo (docs/web-anterior.md dice qué falta en cada una).
// `vants` contesta 200 con su diseño a cualquier dirección, así que lo que no esté aquí es un 404 de la web nueva.
// «comprobacion-despliegue» la mira el despliegue de `vants` (web-deploy.yml de VANTS-web): si no le llega, se revierte.
const PAGINAS = /^\/(?:control|publicar|ai|lxic|comprobacion-despliegue)(?:\/|$)/;
const VERIFICACION = /^\/[\w-]+\.html$/; // La de Google Search Console.
const esPaginaVieja = ({ pathname, searchParams }) =>
  PAGINAS.test(pathname) || VERIFICACION.test(pathname) || (pathname === "/perfil/creditos" && searchParams.has("youtube"));

// Si `vants` ha contestado con una página que ya no se abre, la 404 de la web nueva en su lugar.
export async function sinPaginaVieja(request, respuesta, env) {
  const html = /^text\/html\b/i.test(respuesta.headers.get("content-type") || "");
  if (respuesta.status !== 200 || !html || esPaginaVieja(new URL(request.url))) return respuesta;
  await respuesta.body?.cancel();
  const pagina = await env.ASSETS.fetch(new URL("/no-encontrada", request.url));
  const headers = new Headers(pagina.headers);
  headers.set("cache-control", "no-store");
  headers.delete("etag");
  return new Response(request.method === "HEAD" ? null : pagina.body, { status: 404, headers });
}

const CANONICO = "vants.cc";
// Hosts que el Worker antiguo recibe tal cual. Cualquier otro (workers.dev, la URL que usa otra
// binding) llega como vants.cc, porque el antiguo redirige a vants.cc lo que no conoce.
const HOSTS_PROPIOS = new Set(["vants.cc", "arena.vants.cc"]);

// www.vants.cc → vants.cc con 301, conservando ruta y consulta (lo mismo que hacía `vants`).
export function redireccionWww(url) {
  if (url.hostname !== "www.vants.cc") return null;
  return new Response(null, {
    status: 301,
    headers: { location: `https://${CANONICO}${url.pathname}${url.search}` },
  });
}

// Clasificar solo mediante nombres fijos. Nunca incluir rutas dinámicas, parámetros,
// identificadores, cuerpos, cabeceras o mensajes de error en este registro.
const grupos = [
  [/^\/int\/descargas(?:\/|$)/, 'descargas'],
  [/^\/fn\/linker(?:\/|$)/, 'vinculos'],
  [/^\/fn\/mm(?:\/|$)/, 'partidas'],
  [/^\/(?:fn\/stripe-(?:webhook|checkout)|int\/pagos)(?:\/|$)/, 'pagos'],
  [/^\/(?:int\/clips|clipper\/v1)(?:\/|$)/, 'clips'],
  [/^\/api\//, 'api'],
  [/^\/fn\//, 'funciones'],
  [/^\/int\//, 'integraciones'],
];
const metodos = new Set(['HEAD', 'GET', 'OPTIONS', 'POST', 'PUT', 'PATCH', 'DELETE']);

export async function reenviarLegado(request, env) {
  const url = new URL(request.url);
  let destino = request;
  if (!HOSTS_PROPIOS.has(url.hostname)) {
    url.protocol = "https:";
    url.hostname = CANONICO;
    url.port = "";
    destino = new Request(url, request);
  }
  let respuesta;
  try {
    respuesta = await env.VANTS_WEB.fetch(destino);
  } catch {
    respuesta = json({ ok: false, error: "legado_no_disponible" }, 502);
  }
  const grupo = grupos.find(([patron]) => patron.test(url.pathname))?.[1] ?? 'otros';
  const metodo = metodos.has(request.method) ? request.method : 'OTRO';
  console.info({ evento: 'arena_legado', grupo, metodo, estado: respuesta.status });
  return respuesta;
}
