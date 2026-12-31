// Lo que se enseña en la ficha de un jugador y está en D1: sus partidas de Jugar y de FACEIT, sus mapas, sus días, sus logros y
// sus amigos. De los demás solo sale quien tiene su perfil a la vista: nunca un `sub`, ni el nombre de quien no lo tiene.
import { TOTALES_VANTS } from "./progreso-vants.js";
import { LOGROS } from "../public/arena/logros-catalogo.js";
import { limpio, lista } from "./ficha-servicio.js";
import { mapaDe } from "./logros.js";
import secretos from "./logros-secretos.js";

const PARTIDAS = 100;
const AMIGOS = 60;
const TOTALES = [
  "partidas", "victorias", "nivel", "elo", "kd", "adr", "cabezaMedia", "racha", "bajas", "cabezas", "asistencias", "mvps", "dobles", "triples",
  "cuatros", "aces", "unoContraUno", "unoContraDos", "entradas", "maxBajas", "maxAdr",
];
const DE_CATALOGO = new Set(LOGROS.map((l) => l.id));
const RETIRADOS = new Set(LOGROS.filter((l) => l.retirado).map((l) => l.id)); // se enseñan a quien los tiene, pero no suman
const SECRETOS = new Set(secretos.map((l) => l.id));

// Todas las partidas terminadas de la persona (de cualquiera de sus accesos), de VANTS y de FACEIT.
const SUYAS = `WITH suyas AS (
  SELECT 'vants' AS origen, p.id, p.modo, LOWER(p.mapa) AS mapa, p.terminada AS fecha, CASE j.equipo WHEN 1 THEN p.puntos_a ELSE p.puntos_b END AS propias,
    CASE j.equipo WHEN 1 THEN p.puntos_b ELSE p.puntos_a END AS rivales, NULL AS gano, NULL AS bajas, NULL AS muertes, NULL AS asistencias, NULL AS adr, NULL AS hs
  FROM arena_accesos a JOIN arena_partida_jugadores j ON j.sub = a.sub JOIN arena_partidas p ON p.id = j.partida
  WHERE a.pid = ?1 AND p.estado = 'terminada' GROUP BY p.id
  UNION ALL
  SELECT 'faceit', f.partida, NULL, f.mapa, f.fecha, f.propias, f.rivales, f.victoria, f.bajas, f.muertes, f.asistencias, f.adr, f.hs
  FROM arena_accesos a JOIN arena_partidas_faceit f ON f.sub = a.sub WHERE a.pid = ?1 GROUP BY f.partida)`;
const GANO = "CASE origen WHEN 'faceit' THEN gano = 1 ELSE propias > rivales END";
const QUIEN = "f.pid, f.alias, f.nick, f.foto, f.publico ->> 'nivel' AS nivel";
const SALA = /^[0-9a-z-]{3,80}$/i; // la de FACEIT, para enlazarla

// Los mapas por modo. De FACEIT valen las cifras de toda su carrera, si las hay (`carrera`: mapa → [partidas, victorias]); de lo
// que se ha visto partida a partida sale el K/D.
function mapasDe(filas, carrera) {
  const mapas = new Map(filas.map((f) => {
    const mapa = mapaDe(f.mapa);
    return [f.modo + "/" + mapa, { modo: f.modo, mapa, jugadas: f.jugadas, ganadas: f.ganadas, ...(f.muertes > 0 && { kd: Math.round((f.bajas / f.muertes) * 100) / 100 }) }];
  }));
  for (const [mapa, [jugadas, ganadas]] of Object.entries(carrera)) {
    const visto = mapas.get("faceit/" + mapa);
    if (jugadas > (visto?.jugadas ?? 0)) mapas.set("faceit/" + mapa, { modo: "faceit", mapa, ...visto, jugadas, ganadas });
  }
  return [...mapas.values()].sort((a, b) => b.jugadas - a.jugadas || b.ganadas - a.ganadas || a.mapa.localeCompare(b.mapa));
}

export async function deArena(env, pid) {
  const s = (sql, ...v) => env.DB.prepare(sql).bind(pid, ...v);
  const [partidas, cuantas, contra, dias, mapas, niveles, datos, amigos, sinAmigos] = (
    await env.DB.batch([
      s(`${SUYAS} SELECT * FROM suyas ORDER BY fecha DESC LIMIT ${PARTIDAS}`),
      s(`${SUYAS}${TOTALES_VANTS}`),
      s(`SELECT DISTINCT p.id, ${QUIEN} FROM arena_accesos a JOIN arena_partida_jugadores j ON j.sub = a.sub JOIN arena_partidas p ON p.id = j.partida AND p.estado = 'terminada'
          JOIN arena_partida_jugadores o ON o.partida = p.id AND o.equipo <> j.equipo JOIN arena_accesos b ON b.sub = o.sub JOIN arena_fichas f ON f.pid = b.pid AND f.oculta = 0
        WHERE a.pid = ?1 ORDER BY p.terminada DESC, f.nick LIMIT ${PARTIDAS * 5}`),
      // El día, en hora de Venezuela, como en los logros.
      s(`${SUYAS} SELECT substr(datetime(fecha, '-4 hours'), 1, 10) AS dia, COUNT(*) AS n FROM suyas WHERE fecha > ?2 GROUP BY dia`, new Date(Date.now() - 372 * 86400000).toISOString()),
      s(`${SUYAS} SELECT COALESCE(modo, 'faceit') AS modo, mapa, COUNT(*) AS jugadas, SUM(${GANO}) AS ganadas, SUM(bajas) AS bajas, SUM(muertes) AS muertes
          FROM suyas WHERE mapa IS NOT NULL GROUP BY 1, 2 ORDER BY jugadas DESC LIMIT 80`),
      s("SELECT l.logro, MAX(l.nivel) AS nivel FROM arena_accesos a JOIN arena_logros l ON l.sub = a.sub WHERE a.pid = ?1 GROUP BY l.logro"),
      s("SELECT d.datos FROM arena_accesos a JOIN arena_logros_datos d ON d.sub = a.sub WHERE a.pid = ?1"),
      // Los que se enseñan: los dos con el perfil a la vista y sin haber quitado sus amigos.
      s(`SELECT ${QUIEN}, COUNT(*) OVER () AS total FROM arena_amistades a JOIN arena_fichas f ON f.pid = CASE a.de WHEN ?1 THEN a.para ELSE a.de END
          WHERE a.estado = 'amigos' AND (a.de = ?1 OR a.para = ?1) AND f.oculta = 0 AND NOT EXISTS (SELECT 1 FROM arena_sin_amigos WHERE pid IN (?1, f.pid))
          ORDER BY nivel IS NULL, nivel DESC, f.nick LIMIT ${AMIGOS}`),
      s("SELECT 1 FROM arena_sin_amigos WHERE pid = ?1"),
    ])
  ).map((r) => r.results);

  const totales = {};
  const carrera = {};
  for (const f of datos) {
    const { mejores = {}, memoria = {} } = JSON.parse(f.datos);
    for (const k of TOTALES) if (mejores[k] > (totales[k] ?? 0)) totales[k] = mejores[k];
    for (const [mapa, [jugadas, ganadas]] of Object.entries(memoria.mapas ?? {})) if (jugadas > (carrera[mapa]?.[0] ?? 0)) carrera[mapa] = [jugadas, ganadas];
  }
  const rivales = Map.groupBy(contra, (c) => c.id);
  const deCatalogo = niveles.filter((n) => DE_CATALOGO.has(n.logro));
  const descubiertos = niveles.filter((n) => SECRETOS.has(n.logro)).length;
  return {
    partidas: partidas.map(({ gano, mapa, id, ...p }) =>
      limpio({
        ...p, mapa: mapaDe(mapa), resultado: gano === null ? Math.sign(p.propias - p.rivales) : gano ? 1 : -1,
        sala: p.origen === "faceit" && SALA.test(id) ? id : null, contra: rivales.get(id)?.map(({ id: _, ...f }) => f),
      })),
    totalPartidas: cuantas[0].n,
    progresoVants: { jugadas: cuantas[0].jugadas, ganadas: cuantas[0].ganadas },
    dias: Object.fromEntries(dias.map((d) => [d.dia, d.n])),
    mapas: mapasDe(mapas, carrera),
    totales,
    logros: { conseguidos: deCatalogo.filter((n) => !RETIRADOS.has(n.logro)).length + descubiertos, secretos: descubiertos, niveles: Object.fromEntries(deCatalogo.map((n) => [n.logro, n.nivel])) },
    amigos: sinAmigos.length ? null : { total: amigos[0]?.total ?? 0, lista: amigos.map(({ total, ...f }) => f) },
  };
}
