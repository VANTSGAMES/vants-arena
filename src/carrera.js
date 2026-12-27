// La carrera de la semana y la del día, con las partidas terminadas en Jugar: va dentro de GET /api/arena/ranking.
//
// Jugar suma 1 punto y ganar, 3. Las dos cuentas de una persona suman juntas. Una partida apuntada nada más formarse no
// se ha jugado, así que no cuenta. Nunca sale un `sub`: solo el nombre, la foto y el `pid` de quien no tiene el perfil oculto.
//
// La semana da créditos VANTS a los tres primeros que se han enfrentado a RIVALES personas distintas: los dos equipos
// confirman el resultado. Quien juega siempre con el mismo amigo suma, pero no cobra. Los créditos son de
// vants-integraciones: al cerrar la semana se le pide que los abone (cada puesto, una sola vez).
import { asegurarTablas as tablasDeFichas } from "./fichas.js";
import { asegurarTablas as tablasDeJugar } from "./jugar.js";

const DIA = 86400000;
const ZONA = -4 * 3600000; // la hora de Venezuela
const MAXIMO = 100;
const PODIO = 3;
const JUGADA_S = 300; // lo mínimo entre que se forma y se apunta
export const PREMIOS = [150, 100, 50]; // créditos del primero, el segundo y el tercero
export const RIVALES = 3;
const PRIMERA = "2026-12-21T04:00:00.000Z"; // la primera semana con premios

// El día y la semana (de lunes a domingo) en los que cae `ahora`.
export function tramos(ahora) {
  const hoy = Math.floor((ahora + ZONA) / DIA);
  const lunes = hoy - ((hoy + 3) % 7);
  const tramo = (desde, dias) => ({ desde: new Date(desde * DIA - ZONA).toISOString(), hasta: new Date((desde + dias) * DIA - ZONA).toISOString() });
  return { dia: tramo(hoy, 1), semana: tramo(lunes, 7) };
}

// A igual puntos, quien más ha ganado; después, quien llegó antes.
const BASE = `WITH suyas AS (
    SELECT COALESCE(a.pid, j.sub) AS quien, p.id AS partida, j.equipo, j.sub, a.pid, j.nick, j.foto, p.terminada,
      CASE WHEN p.creada >= '2026-12-27T22:00:00.000Z' AND strftime('%H', p.creada) IN ('22','23')
        THEN 3 ELSE 0 END AS extra,
      p.puntos_a <> p.puntos_b AND (p.puntos_a > p.puntos_b) = (j.equipo = 1) AS ganada
    FROM arena_partidas p JOIN arena_partida_jugadores j ON j.partida = p.id LEFT JOIN arena_accesos a ON a.sub = j.sub
    WHERE p.estado = 'terminada' AND p.terminada >= ?1 AND p.terminada < ?2 AND (?3 IS NULL OR p.modo = ?3)
      AND unixepoch(p.terminada) - unixepoch(p.creada) >= ${JUGADA_S}
  )`;
const PUNTOS = "COUNT(*) + SUM((2 + extra) * ganada)";
const TABLA = `${BASE}, cuentas AS (
    SELECT quien, sub, pid, nick, foto, MAX(terminada) AS ultima, COUNT(*) AS jugadas, SUM(ganada) AS ganadas, ${PUNTOS} AS puntos
    FROM suyas GROUP BY quien
  ), enfrente AS (
    SELECT s.quien, COUNT(DISTINCT r.quien) AS rivales
    FROM suyas s JOIN suyas r ON r.partida = s.partida AND r.equipo <> s.equipo AND r.quien <> s.quien GROUP BY s.quien
  )
  SELECT CASE WHEN f.oculta = 0 THEN f.pid END AS pid, COALESCE(f.nick, c.nick) AS nombre, CASE WHEN f.pid IS NULL THEN c.foto ELSE f.foto END AS avatar,
    c.sub, c.puntos, c.jugadas, c.ganadas, COALESCE(e.rivales, 0) AS rivales, COUNT(*) OVER () AS total
  FROM cuentas c LEFT JOIN enfrente e ON e.quien = c.quien LEFT JOIN arena_fichas f ON f.pid = c.pid
  ORDER BY c.puntos DESC, c.ganadas DESC, c.ultima, c.quien LIMIT ?4`;

const tabla = (env, { desde, hasta }, modo, cuantos) => env.DB.prepare(TABLA).bind(desde, hasta, modo, cuantos);
const fila = ({ pid, avatar, nombre, puntos, jugadas, ganadas, premio, faltan }, i) => ({ pos: i + 1, nombre, ...(pid && { pid }), ...(avatar && { avatar }), puntos, jugadas, ganadas, ...(premio && { premio }), ...(faltan && { faltan }) });

// `faltan`: los rivales que le quedan a alguien para poder cobrar.
function conPremio(filas) {
  let puesto = 0;
  return filas.map((f) => (f.rivales < RIVALES ? { ...f, faltan: RIVALES - f.rivales } : { ...f, premio: PREMIOS[puesto++] }));
}

// Rachas y enfrentamientos semanales. Solo se envían nombres, nunca las claves de agrupación.
const RACHAS = `${BASE}, series AS (
  SELECT *, SUM(1-ganada) OVER (PARTITION BY quien ORDER BY terminada, partida) AS serie FROM suyas
), bloques AS (
  SELECT quien, pid, nick, COUNT(*) AS racha FROM series WHERE ganada GROUP BY quien,serie
)
SELECT COALESCE(f.nick,b.nick) AS nombre, MAX(racha) AS racha
FROM bloques b LEFT JOIN arena_fichas f ON b.pid=f.pid
GROUP BY quien ORDER BY racha DESC,nombre LIMIT 30`;

const RIVALES_SEMANA = `${BASE}
SELECT COALESCE(f.nick,a.nick) AS nombre, COALESCE(g.nick,b.nick) AS rival,
  COUNT(*) AS jugadas, SUM(a.ganada) AS victorias, SUM(b.ganada) AS derrotas
FROM suyas a JOIN suyas b ON a.partida=b.partida AND a.equipo<>b.equipo AND a.quien<b.quien
LEFT JOIN arena_fichas f ON f.pid=a.pid LEFT JOIN arena_fichas g ON g.pid=b.pid
GROUP BY a.quien,b.quien ORDER BY jugadas DESC, MAX(a.terminada) DESC, nombre, rival LIMIT 30`;

// Clasificamos con el mismo desempate que la tabla diaria y solo tras cerrar el día.
const CAMPEONES = `${BASE}, dias AS (
  SELECT date(terminada,'-4 hours') AS fecha, quien,pid,nick, ${PUNTOS} AS puntos,
    SUM(ganada) AS ganadas, MAX(terminada) AS ultima FROM suyas GROUP BY fecha,quien
), puestos AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY fecha ORDER BY puntos DESC,ganadas DESC,ultima,quien) AS pos FROM dias
)
SELECT fecha, quien, COALESCE(f.nick,p.nick) AS nombre, puntos
FROM puestos p LEFT JOIN arena_fichas f ON f.pid=p.pid WHERE pos=1 ORDER BY fecha DESC`;

const ACTIVIDAD = `SELECT modo, mapa, estado, creada, terminada,
  CASE WHEN estado='terminada' THEN puntos_a END AS a,
  CASE WHEN estado='terminada' THEN puntos_b END AS b
  FROM arena_partidas WHERE (estado='en_juego' AND creada>=?1) OR
  (estado='terminada' AND terminada>=?2 AND unixepoch(terminada)-unixepoch(creada)>=300)
  ORDER BY estado='en_juego' DESC, COALESCE(terminada,creada) DESC LIMIT 8`;

function palmares(dias) {
  const porJugador = new Map();
  for (const { quien, nombre } of dias) {
    const ficha = porJugador.get(quien) ?? { nombre, titulos: 0 };
    ficha.titulos++;
    porJugador.set(quien, ficha);
  }
  return [...porJugador.values()].sort((a,b) => b.titulos-a.titulos).slice(0,30);
}

export async function leerCarrera(env, ahora = Date.now()) {
  await Promise.all([tablasDeFichas(env), tablasDeJugar(env)]);
  const { dia, semana } = tramos(ahora);
  const hace = ms => new Date(ahora - ms).toISOString();
  const [deLaSemana, duelos, delDia, rachas, rivales, dias, actividad] = (
    await env.DB.batch([tabla(env, semana, null, MAXIMO), tabla(env, semana, "duelo", PODIO), tabla(env, dia, null, MAXIMO),
      env.DB.prepare(RACHAS).bind(semana.desde, semana.hasta, null),
      env.DB.prepare(RIVALES_SEMANA).bind(semana.desde, semana.hasta, null),
      env.DB.prepare(CAMPEONES).bind(new Date(Date.parse(dia.desde)-90*DIA).toISOString(), dia.desde, null),
      env.DB.prepare(ACTIVIDAD).bind(hace(4*3600000), hace(7*DIA)),
    ])
  ).map((r) => r.results);
  const total = (filas) => filas[0]?.total ?? 0;
  return {
    actividad, rachas, rivales, fama: palmares(dias),
    campeones: dias.map(({ fecha, nombre, puntos }) => ({ fecha, nombre, puntos })),
    premios: { creditos: PREMIOS, rivales: RIVALES },
    semana: { ...semana, total: total(deLaSemana), jugadores: conPremio(deLaSemana).map(fila), duelos: duelos.map(fila) },
    dia: { ...dia, total: total(delDia), jugadores: delDia.map(fila) },
  };
}

// Paga la semana que acaba de cerrar, si no se ha hecho ya. La llama cada visita al ranking, cuando ya ha respondido.
let pagada = null; // la última que este proceso sabe pagada, para no preguntarlo en cada visita
export async function pagarSemana(env, ahora = Date.now()) {
  const { semana } = tramos(Date.parse(tramos(ahora).semana.desde) - 1);
  const lunes = semana.desde.slice(0, 10);
  if (semana.desde < PRIMERA || pagada === lunes) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS arena_carrera_pagos (semana TEXT PRIMARY KEY, ganadores TEXT NOT NULL, pagada TEXT NOT NULL)").run();
  if (await env.DB.prepare("SELECT 1 FROM arena_carrera_pagos WHERE semana = ?").bind(lunes).first()) {
    pagada = lunes;
    return;
  }
  const { results } = await tabla(env, semana, null, MAXIMO).all();
  const ganadores = conPremio(results).filter((f) => f.premio).map((f) => ({ sub: f.sub, creditos: f.premio }));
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
