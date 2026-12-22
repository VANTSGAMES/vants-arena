// La carrera de la semana y la del día, con las partidas terminadas en Jugar: va dentro de GET /api/arena/ranking.
//
// Jugar suma 1 punto y ganar, 3. Las dos cuentas de una persona suman juntas. Una partida apuntada nada más formarse no
// se ha jugado, así que no cuenta. Nunca sale un `sub`: solo el nombre, la foto y el `pid` de quien no tiene el perfil oculto.
import { asegurarTablas as tablasDeFichas } from "./fichas.js";
import { asegurarTablas as tablasDeJugar } from "./jugar.js";

const DIA = 86400000;
const ZONA = -4 * 3600000; // la hora de Venezuela
const MAXIMO = 100;
const PODIO = 3;
const JUGADA_S = 300; // lo mínimo entre que se forma y se apunta

// El día y la semana (de lunes a domingo) en los que cae `ahora`.
export function tramos(ahora) {
  const hoy = Math.floor((ahora + ZONA) / DIA);
  const lunes = hoy - ((hoy + 3) % 7);
  const tramo = (desde, dias) => ({ desde: new Date(desde * DIA - ZONA).toISOString(), hasta: new Date((desde + dias) * DIA - ZONA).toISOString() });
  return { dia: tramo(hoy, 1), semana: tramo(lunes, 7) };
}

// A igual puntos, quien más ha ganado; después, quien llegó antes.
const TABLA = `WITH suyas AS (
    SELECT COALESCE(a.pid, j.sub) AS quien, a.pid, j.nick, j.foto, p.terminada,
      p.puntos_a <> p.puntos_b AND (p.puntos_a > p.puntos_b) = (j.equipo = 1) AS ganada
    FROM arena_partidas p JOIN arena_partida_jugadores j ON j.partida = p.id LEFT JOIN arena_accesos a ON a.sub = j.sub
    WHERE p.estado = 'terminada' AND p.terminada >= ?1 AND (?2 IS NULL OR p.modo = ?2)
      AND unixepoch(p.terminada) - unixepoch(p.creada) >= ${JUGADA_S}
  ), cuentas AS (
    SELECT pid, nick, foto, MAX(terminada) AS ultima, COUNT(*) AS jugadas, SUM(ganada) AS ganadas, COUNT(*) + 2 * SUM(ganada) AS puntos
    FROM suyas GROUP BY quien
  )
  SELECT CASE WHEN f.oculta = 0 THEN f.pid END AS pid, COALESCE(f.nick, c.nick) AS nombre, CASE WHEN f.pid IS NULL THEN c.foto ELSE f.foto END AS avatar,
    c.puntos, c.jugadas, c.ganadas, COUNT(*) OVER () AS total
  FROM cuentas c LEFT JOIN arena_fichas f ON f.pid = c.pid
  ORDER BY c.puntos DESC, c.ganadas DESC, c.ultima LIMIT ?3`;

const fila = ({ pid, avatar, nombre, puntos, jugadas, ganadas }, i) => ({ pos: i + 1, nombre, ...(pid && { pid }), ...(avatar && { avatar }), puntos, jugadas, ganadas });

export async function leerCarrera(env, ahora = Date.now()) {
  await Promise.all([tablasDeFichas(env), tablasDeJugar(env)]);
  const { dia, semana } = tramos(ahora);
  const tabla = (desde, modo, cuantos) => env.DB.prepare(TABLA).bind(desde, modo, cuantos);
  const [deLaSemana, duelos, delDia] = (
    await env.DB.batch([tabla(semana.desde, null, MAXIMO), tabla(semana.desde, "duelo", PODIO), tabla(dia.desde, null, MAXIMO)])
  ).map((r) => r.results);
  const total = (filas) => filas[0]?.total ?? 0;
  return {
    semana: { ...semana, total: total(deLaSemana), jugadores: deLaSemana.map(fila), duelos: duelos.map(fila) },
    dia: { ...dia, total: total(delDia), jugadores: delDia.map(fila) },
  };
}
