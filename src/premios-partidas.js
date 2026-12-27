// La confirmación y el aviso de pago se guardan en el mismo lote de D1.
// El saldo lo lleva Integraciones, que deduplica por partida y cuenta y decide la cantidad.
export const TABLA_PREMIOS = `CREATE TABLE IF NOT EXISTS arena_premios_partida (
  id TEXT PRIMARY KEY, jugadores TEXT, creado TEXT NOT NULL DEFAULT (datetime('now')))`;

export async function pagarPendientes(env) {
  try {
    const { results } = await env.DB.prepare(
      "SELECT id, jugadores FROM arena_premios_partida ORDER BY creado LIMIT 4"
    ).all();
    for (const fila of results) {
      let jugadores = fila.jugadores && JSON.parse(fila.jugadores);
      if (!jugadores) {
        const filas = await env.DB.prepare(
          `SELECT j.sub, CASE WHEN j.equipo=1 THEN p.puntos_a>p.puntos_b ELSE p.puntos_b>p.puntos_a END AS gana
           FROM arena_partida_jugadores j JOIN arena_partidas p ON p.id=j.partida
           WHERE j.partida=? AND p.estado='terminada'`
        ).bind(fila.id).all();
        jugadores = filas.results.map(j => ({ sub: j.sub, ganada: !!j.gana }));
      }
      const r = await env.VANTS_INT.fetch(new Request("https://interno/premios/partida", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(3500),
        body: JSON.stringify({ id: fila.id, jugadores }),
      }));
      if (r.ok && (await r.json()).ok) await env.DB.prepare("DELETE FROM arena_premios_partida WHERE id=?").bind(fila.id).run();
      else if (r.status >= 500) break;
    }
  } catch {
    // El siguiente acceso a la sala o a torneos volverá a intentarlo.
    console.warn("Pago de partida pendiente");
  }
}
