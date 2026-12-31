// GET /api/arena/ranking — ranking real de la comunidad para la Arena.
// Lee las dos tablas públicas de vants-integraciones (FACEIT de CS2 y rango de VALORANT) y devuelve solo lo que se muestra. La XP antigua, los identificadores internos y los equipos
// no salen. Al servicio no se le pasan cookies, cabeceras ni parámetros del cliente.
import { pagarSemana } from "./carrera.js";
import { json } from "./http.js";
import { leerFaceit, leerValorant } from "./ranking-fuentes.js";
import { aplicarVinculos } from "./valorant.js";

export async function leerRanking(env, ctx) {
  const [cs2, valorant] = await Promise.all([leerFaceit(env), leerValorant(env)]);
  if (valorant) await aplicarVinculos(env, valorant.jugadores).catch(() => console.error("arena ranking: vínculos de VALORANT no disponibles"));
  ctx.waitUntil(pagarSemana(env).catch((e) => console.error("arena premios", (e && e.stack) || e)));
  if (!cs2 && !valorant) return json({ ok: false, error: "servicio_no_disponible" }, 503);
  return new Response(JSON.stringify({ ok: true, cs2, valorant }), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": valorant?.jugadores.some(j => j.soloDiscord) ? "no-store" : "public, max-age=60" },
  });
}
