// Tablas del chat (src/chat.js). Van aparte porque src/fichas.js también las toca: al juntarse dos cuentas de la misma persona
// cambia su `pid`, y lo que escribió se va con ella.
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
];
export const crearTablasChat = (env) => TABLAS.map((sql) => env.DB.prepare(sql));

// Lo de `antes` pasa a `ahora`, si ya no queda ningún acceso con el de antes.
const SUYO = [["arena_mensajes", "autor"], ["arena_chat_imagenes", "autor"], ["arena_chat_leidos", "pid"], ["arena_denuncias", "pid"], ["arena_bloqueos", "pid"], ["arena_bloqueos", "bloqueado"], ["arena_silencios", "pid"]];
export const mudarChat = (env, antes, ahora) =>
  SUYO.map(([tabla, campo]) =>
    env.DB.prepare(`UPDATE OR IGNORE ${tabla} SET ${campo} = ?2 WHERE ${campo} = ?1 AND NOT EXISTS (SELECT 1 FROM arena_accesos WHERE pid = ?1)`).bind(antes, ahora));
