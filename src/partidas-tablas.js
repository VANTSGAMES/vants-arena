// Las partidas que se jugaron en la cola de VANTS, que se retiró el 31/12/2026 (decisión del propietario): ya no se crean, pero
// siguen contando en el perfil, los logros y las difusiones, así que no se borran.
import { TABLA_PREMIOS } from "./premios-partidas.js";

const TABLAS = [
  TABLA_PREMIOS,
  `CREATE TABLE IF NOT EXISTS arena_partidas (
    id TEXT PRIMARY KEY, modo TEXT NOT NULL, region TEXT NOT NULL, mapa TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'en_juego', puntos_a INTEGER, puntos_b INTEGER,
    reportada_por TEXT, creada TEXT NOT NULL, terminada TEXT)`,
  `CREATE INDEX IF NOT EXISTS arena_partidas_abiertas ON arena_partidas (estado,creada)`,
  `CREATE INDEX IF NOT EXISTS arena_partidas_terminadas ON arena_partidas (terminada) WHERE estado = 'terminada'`,
  `CREATE TABLE IF NOT EXISTS arena_partida_jugadores (
    partida TEXT NOT NULL, sub TEXT NOT NULL, equipo INTEGER NOT NULL, nick TEXT NOT NULL, foto TEXT,
    PRIMARY KEY (partida, sub))`,
  `CREATE INDEX IF NOT EXISTS arena_partida_jugadores_sub ON arena_partida_jugadores (sub)`,
  // De qué sala venía cada uno, y si la lideraba.
  `CREATE TABLE IF NOT EXISTS arena_partida_grupos (
    partida TEXT NOT NULL, sub TEXT NOT NULL, sala TEXT NOT NULL, lider INTEGER NOT NULL, PRIMARY KEY (partida, sub))`,
  `CREATE INDEX IF NOT EXISTS arena_partida_grupos_sub ON arena_partida_grupos (sub)`,
];

let listas = null;
export function asegurarTablas(env) {
  listas ||= env.DB.batch(TABLAS.map((sql) => env.DB.prepare(sql))).catch((e) => {
    listas = null;
    throw e;
  });
  return listas;
}
