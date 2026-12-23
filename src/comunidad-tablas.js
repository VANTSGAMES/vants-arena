// Tablas del chat (src/chat.js) y de los amigos (src/amigos.js). Van aparte porque src/fichas.js también las toca: al juntarse dos cuentas de la misma persona
// cambia su `pid`, y lo que escribió y sus amigos se van con ella.
const TABLAS = [
  // `cambio` sube con cada alta, borrado o revisión de su canal: con él, quien vuelve pide solo lo que ha pasado.
  `CREATE TABLE IF NOT EXISTS arena_mensajes (
    id INTEGER PRIMARY KEY AUTOINCREMENT, canal TEXT NOT NULL, autor TEXT NOT NULL, texto TEXT NOT NULL DEFAULT '', imagen TEXT,
    creado TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'visible', revisado INTEGER NOT NULL DEFAULT 0, cambio INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS arena_mensajes_canal ON arena_mensajes (canal, id)`,
  `CREATE INDEX IF NOT EXISTS arena_mensajes_cambio ON arena_mensajes (canal, cambio)`,
  `CREATE INDEX IF NOT EXISTS arena_mensajes_autor ON arena_mensajes (autor, creado)`,
  `CREATE TABLE IF NOT EXISTS arena_chat_imagenes (clave TEXT PRIMARY KEY, mensaje INTEGER, autor TEXT NOT NULL, tipo TEXT NOT NULL, datos TEXT NOT NULL, creada TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS arena_chat_imagenes_autor ON arena_chat_imagenes (autor, creada)`,
  `CREATE TABLE IF NOT EXISTS arena_chat_leidos (pid TEXT NOT NULL, canal TEXT NOT NULL, mensaje INTEGER NOT NULL, PRIMARY KEY (pid, canal))`,
  `CREATE TABLE IF NOT EXISTS arena_denuncias (mensaje INTEGER NOT NULL, pid TEXT NOT NULL, creada TEXT NOT NULL, PRIMARY KEY (mensaje, pid))`,
  `CREATE TABLE IF NOT EXISTS arena_bloqueos (pid TEXT NOT NULL, bloqueado TEXT NOT NULL, creado TEXT NOT NULL, PRIMARY KEY (pid, bloqueado))`,
  `CREATE TABLE IF NOT EXISTS arena_silencios (pid TEXT PRIMARY KEY, hasta TEXT NOT NULL, creado TEXT NOT NULL)`,
  // Una fila por pareja: «pedida» por `de` hasta que `para` la acepta («amigos»).
  `CREATE TABLE IF NOT EXISTS arena_amistades (de TEXT NOT NULL, para TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'pedida', creada TEXT NOT NULL, PRIMARY KEY (de, para))`,
  `CREATE INDEX IF NOT EXISTS arena_amistades_para ON arena_amistades (para)`,
  `CREATE TABLE IF NOT EXISTS arena_seguidos (pid TEXT NOT NULL, seguido TEXT NOT NULL, creado TEXT NOT NULL, PRIMARY KEY (pid, seguido))`,
  `CREATE INDEX IF NOT EXISTS arena_seguidos_seguido ON arena_seguidos (seguido)`,
  // La última vez que entró en la web. Solo se enseña a sus amigos.
  `CREATE TABLE IF NOT EXISTS arena_vistos (pid TEXT PRIMARY KEY, visto TEXT NOT NULL)`,
  // Quien no enseña sus amigos en su perfil.
  `CREATE TABLE IF NOT EXISTS arena_sin_amigos (pid TEXT PRIMARY KEY)`,
];
export const crearTablasComunidad = (env) => TABLAS.map((sql) => env.DB.prepare(sql));

// Lo de `antes` pasa a `ahora`, si ya no queda ningún acceso con el de antes.
const SUYO = [["arena_mensajes", "autor"], ["arena_chat_imagenes", "autor"], ["arena_chat_leidos", "pid"], ["arena_denuncias", "pid"], ["arena_bloqueos", "pid"], ["arena_bloqueos", "bloqueado"], ["arena_silencios", "pid"],
  ["arena_amistades", "de"], ["arena_amistades", "para"], ["arena_seguidos", "pid"], ["arena_seguidos", "seguido"], ["arena_vistos", "pid"], ["arena_sin_amigos", "pid"]];
const SIN_NADIE = "NOT EXISTS (SELECT 1 FROM arena_accesos WHERE pid = ?1)";
// El canal de dos amigos lleva sus dos `pid` ordenados: cambia de nombre con ellos.
const OTRO = "replace(replace(substr(canal, 9), ?1, ''), '-', '')";
export const canalPrivado = (a, b) => "privado-" + [a, b].sort().join("-");
export const mudarComunidad = (env, antes, ahora) => [
  ...SUYO.map(([tabla, campo]) => env.DB.prepare(`UPDATE OR IGNORE ${tabla} SET ${campo} = ?2 WHERE ${campo} = ?1 AND ${SIN_NADIE}`).bind(antes, ahora)),
  ...["arena_mensajes", "arena_chat_leidos"].map((tabla) =>
    env.DB.prepare(`UPDATE OR IGNORE ${tabla} SET canal = 'privado-' || min(${OTRO}, ?2) || '-' || max(${OTRO}, ?2)
      WHERE canal >= 'privado-' AND canal < 'privado.' AND instr(canal, ?1) > 0 AND ${SIN_NADIE}`).bind(antes, ahora)),
  // Si las dos cuentas que se juntan eran amigas, ya no hay nada que guardar.
  env.DB.prepare("DELETE FROM arena_amistades WHERE de = para"),
  env.DB.prepare("DELETE FROM arena_seguidos WHERE pid = seguido"),
];
