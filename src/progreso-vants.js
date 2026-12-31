// Únicamente para resultados finales de torneos VANTS con participantes identificados.
// El servidor que conoce la alineación aporta el acceso del jugador y el ID estable del encuentro.
// No hay ruta de escritura para el navegador. Las que se jugaron en la cola de VANTS cuentan desde arena_partidas.
import { JUEGOS } from "../public/arena/juegos.js";

export const TABLA_TORNEOS = `CREATE TABLE IF NOT EXISTS arena_resultados_torneo (
  sub TEXT NOT NULL, juego TEXT NOT NULL, partida TEXT NOT NULL,
  resultado TEXT NOT NULL CHECK (resultado IN ('victoria','empate','derrota')),
  PRIMARY KEY (sub, juego, partida))`;

export async function registrarTorneo(env, { sub, juego, partida, resultado }) {
  if (typeof sub !== "string" || !sub.trim() || sub.length > 255 ||
      typeof juego !== "string" || !Object.hasOwn(JUEGOS, juego) ||
      typeof partida !== "string" || !/^[a-zA-Z0-9:_-]{1,128}$/.test(partida) ||
      !["victoria", "derrota", "empate"].includes(resultado)) throw new TypeError("Resultado de torneo inválido");
  const [, r] = await env.DB.batch([
    env.DB.prepare(TABLA_TORNEOS),
    env.DB.prepare(`INSERT INTO arena_resultados_torneo (sub, juego, partida, resultado)
      VALUES (?1,?2,?3,?4) ON CONFLICT(sub,juego,partida) DO NOTHING`).bind(sub, juego, partida, resultado),
  ]);
  return r.meta.changes === 1;
}

// Los accesos que pertenecen a una sola cuenta pueden compartir partida. Si discrepan, no acreditar una victoria.
// El historial de FACEIT y las estadísticas externas de por vida no otorgan progreso en VANTS.
export const TOTALES_VANTS = `, torneo AS (
  SELECT t.juego, t.partida, MIN(t.resultado='victoria') AS victoria
  FROM arena_accesos a JOIN arena_resultados_torneo t ON t.sub=a.sub
  WHERE a.pid=?1 AND NOT EXISTS (SELECT 1 FROM suyas s WHERE s.origen='vants' AND s.id=t.partida AND t.juego='cs2')
  GROUP BY t.juego,t.partida
)
SELECT COUNT(*) AS n,
  COUNT(*) FILTER (WHERE origen='vants') + (SELECT COUNT(*) FROM torneo) AS jugadas,
  COUNT(*) FILTER (WHERE origen='vants' AND propias>rivales) + (SELECT COUNT(*) FROM torneo WHERE victoria=1) AS ganadas
FROM suyas`;
