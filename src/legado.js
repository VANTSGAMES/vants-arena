// Paso de la web vieja a la nueva (vants-web).
// vants-web atiende sus propias páginas, archivos y API. Todo lo demás (la API, los webhooks,
// los pagos y las páginas que la web nueva aún no tiene) pasa tal cual al Worker `vants`
// antiguo por la binding VANTS_WEB: así vants.cc puede apuntar a vants-web sin que nada deje de
// funcionar, y sin copiar aquí sus claves ni sus datos. Cuando cada ruta tenga su versión nueva,
// deja de pasar; `vants` solo se puede borrar cuando ya no pase nada.
import { json } from "./http.js";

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

export async function reenviarLegado(request, env) {
  const url = new URL(request.url);
  let destino = request;
  if (!HOSTS_PROPIOS.has(url.hostname)) {
    url.protocol = "https:";
    url.hostname = CANONICO;
    url.port = "";
    destino = new Request(url, request);
  }
  try {
    return await env.VANTS_WEB.fetch(destino);
  } catch (e) {
    console.error("legado", url.pathname, e && e.stack || e);
    return json({ ok: false, error: "legado_no_disponible" }, 502);
  }
}
