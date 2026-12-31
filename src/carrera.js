// Los premios que se debían de la carrera de la semana, que se retiró con la cola de partidas el 31/12/2026: la última semana en
// la que se jugó se paga igual al cerrarse. No hay partidas nuevas, así que después de esa ya no hay nada que pagar.
//
// Jugar sumaba 1 punto y ganar, 3 (6 en la hora doble, de 18 a 20 h de Venezuela). Cobran los tres primeros que se enfrentaron a
// RIVALES personas distintas. Las dos cuentas de una persona suman juntas. Los créditos son de vants-integraciones: aquí se le
// pide que los abone (cada puesto, una sola vez).
import { asegurarTablas as tablasDeFichas } from "./fichas.js";
import { asegurarTablas as tablasDePartidas } from "./partidas-tablas.js";

const DIA = 86400000;
const ZONA = -4 * 3600000; // la hora de Venezuela
const JUGADA_S = 300; // lo mínimo entre que se forma y se apunta
const PREMIOS = [15, 10, 5]; // créditos del primero, el segundo y el tercero
const RIVALES = 3;
const PRIMERA = "2026-12-21T04:00:00.000Z"; // la primera semana con premios

// La semana (de lunes a domingo) en la que cae `ahora`.
export function semanaDe(ahora) {
  const hoy = Math.floor((ahora + ZONA) / DIA);
  const lunes = hoy - ((hoy + 3) % 7);
  return { desde: new Date(lunes * DIA - ZONA).toISOString(), hasta: new Date((lunes + 7) * DIA - ZONA).toISOString() };
}

// A igual puntos, quien más ha ganado; después, quien llegó antes.
const GANADORES = `WITH suyas AS (
    SELECT COALESCE(a.pid, j.sub) AS quien, p.id AS partida, j.equipo, j.sub, p.terminada,
      CASE WHEN p.creada >= '2026-12-27T22:00:00.000Z' AND strftime('%H', p.creada) IN ('22','23') THEN 3 ELSE 0 END AS extra,
      p.puntos_a <> p.puntos_b AND (p.puntos_a > p.puntos_b) = (j.equipo = 1) AS ganada
    FROM arena_partidas p JOIN arena_partida_jugadores j ON j.partida = p.id LEFT JOIN arena_accesos a ON a.sub = j.sub
    WHERE p.estado = 'terminada' AND p.terminada >= ?1 AND p.terminada < ?2 AND unixepoch(p.terminada) - unixepoch(p.creada) >= ${JUGADA_S}
  ), cuentas AS (
    SELECT quien, sub, MAX(terminada) AS ultima, SUM(ganada) AS ganadas, COUNT(*) + SUM((2 + extra) * ganada) AS puntos FROM suyas GROUP BY quien
  )
  SELECT c.sub FROM cuentas c WHERE ${RIVALES} <= (
    SELECT COUNT(DISTINCT r.quien) FROM suyas s JOIN suyas r ON r.partida = s.partida AND r.equipo <> s.equipo AND r.quien <> s.quien WHERE s.quien = c.quien)
  ORDER BY c.puntos DESC, c.ganadas DESC, c.ultima, c.quien LIMIT ${PREMIOS.length}`;

// Paga la semana que acaba de cerrar, si no se ha hecho ya. La llama cada visita al ranking, cuando ya ha respondido.
let pagada = null; // la última que este proceso sabe pagada, para no preguntarlo en cada visita
export async function pagarSemana(env, ahora = Date.now()) {
  const semana = semanaDe(Date.parse(semanaDe(ahora).desde) - 1);
  const lunes = semana.desde.slice(0, 10);
  if (semana.desde < PRIMERA || pagada === lunes) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS arena_carrera_pagos (semana TEXT PRIMARY KEY, ganadores TEXT NOT NULL, pagada TEXT NOT NULL)").run();
  if (await env.DB.prepare("SELECT 1 FROM arena_carrera_pagos WHERE semana = ?").bind(lunes).first()) {
    pagada = lunes;
    return;
  }
  await Promise.all([tablasDeFichas(env), tablasDePartidas(env)]);
  const { results } = await env.DB.prepare(GANADORES).bind(semana.desde, semana.hasta).all();
  const ganadores = results.map(({ sub }, puesto) => ({ sub, creditos: PREMIOS[puesto] }));
  if (ganadores.length) {
    const r = await env.VANTS_INT.fetch(
      new Request("https://interno/premios/carrera", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ semana: lunes, ganadores }),
        signal: AbortSignal.timeout(8000),
      }),
    );
    if (!r.ok) throw new Error("premios de la carrera: " + r.status);
  }
  await env.DB.prepare("INSERT OR IGNORE INTO arena_carrera_pagos (semana, ganadores, pagada) VALUES (?, ?, ?)")
    .bind(lunes, JSON.stringify(ganadores), new Date(ahora).toISOString()).run();
}
