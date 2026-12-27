// Participación gratuita en los sorteos que VANTS habilita expresamente.
// No publica identidades ni mueve créditos. Una fila por número y otra restricción por cuenta.
import { fallo, leerCuerpo, repartir } from "./acciones.js";
import { jugadorConSesion } from "./yo.js";

export const MARCA = /^\[tickets:([1-9]\d?|100)\]\s*/i;

async function preparar(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS arena_tickets (
      sorteo TEXT NOT NULL, numero INTEGER NOT NULL CHECK(numero BETWEEN 1 AND 100),
      sub TEXT NOT NULL, reservado TEXT NOT NULL, PRIMARY KEY(sorteo,numero), UNIQUE(sorteo,sub))`),
    db.prepare("CREATE INDEX IF NOT EXISTS arena_tickets_cuenta ON arena_tickets(sub,reservado)"),
    db.prepare("CREATE TABLE IF NOT EXISTS arena_sorteos_cerrados (sorteo TEXT PRIMARY KEY, ganador INTEGER, cerrado TEXT NOT NULL)"),
  ]);
}

// El primer lector tras el cierre deja un único resultado estable, incluso con peticiones simultáneas.
export async function publicarNumeros(db, sorteos, ahora) {
  const propios = sorteos.filter(s => s.tickets);
  if (!propios.length) return;
  await preparar(db);
  const cerrados = propios.filter(s => Date.parse(s.termina) <= ahora);
  const marcas = propios.map(() => '?').join(',');
  const ids = propios.map(s => s.id);
  const resultados = await db.batch([
    ...cerrados.map(s => db.prepare(
      `INSERT OR IGNORE INTO arena_sorteos_cerrados (sorteo,ganador,cerrado)
       SELECT ?1, (SELECT numero FROM arena_tickets WHERE sorteo=?1 ORDER BY random() LIMIT 1), datetime('now')
       WHERE NOT EXISTS (SELECT 1 FROM arena_sorteos_cerrados WHERE sorteo=?1)`
    ).bind(s.id)),
    db.prepare(`SELECT sorteo,numero FROM arena_tickets WHERE sorteo IN (${marcas}) ORDER BY numero`).bind(...ids),
    db.prepare(`SELECT sorteo,ganador FROM arena_sorteos_cerrados WHERE sorteo IN (${marcas})`).bind(...ids),
  ]);
  for (const s of propios) {
    const cierre = resultados.at(-1).results.find(r => r.sorteo === s.id);
    if (cierre) s.ganador = cierre.ganador;
    s.ocupados = resultados.at(-2).results.filter(r => r.sorteo === s.id).map(r => r.numero);
  }
}

async function leer(request, env) {
  const { sub } = await jugadorConSesion(request, env);
  await preparar(env.DB);
  const { results } = await env.DB.prepare(
    "SELECT sorteo AS id, numero FROM arena_tickets WHERE sub=? ORDER BY reservado DESC LIMIT 200"
  ).bind(sub).all();
  return { tickets: results };
}

async function elegir(request, env, eventos) {
  const { sub } = await jugadorConSesion(request, env);
  const { id, numero } = await leerCuerpo(request);
  if (typeof id !== 'string' || !Number.isInteger(numero) || numero < 1 || numero > 100) fallo(400,'numero_invalido');
  const publicados = await eventos(env);
  if (!publicados) fallo(503,'servicio_no_disponible');
  const s = publicados.find(e => e.id === id && e.tickets);
  if (!s) fallo(404,'sorteo_desconocido');
  if (numero > s.tickets) fallo(400,'numero_invalido');
  if (Date.now() < Date.parse(s.empieza) || Date.now() >= Date.parse(s.termina)) fallo(409,'sorteo_cerrado');
  const db = env.DB;
  await preparar(db);
  // La fecha, el cierre y los dos límites se comprueban en la propia escritura.
  const [, propio] = await db.batch([
    db.prepare(`INSERT OR IGNORE INTO arena_tickets (sorteo,numero,sub,reservado)
      SELECT ?1,?2,?3,datetime('now') WHERE julianday('now') >= julianday(?4) AND julianday('now') < julianday(?5)
      AND NOT EXISTS (SELECT 1 FROM arena_sorteos_cerrados WHERE sorteo=?1)`)
      .bind(id,numero,sub,s.empieza,s.termina),
    db.prepare("SELECT numero FROM arena_tickets WHERE sorteo=? AND sub=?").bind(id,sub),
  ]);
  if (propio.results[0]?.numero === numero) return { id, numero };
  if (propio.results.length) fallo(409,'ya_participas');
  if (await db.prepare("SELECT 1 FROM arena_sorteos_cerrados WHERE sorteo=?").bind(id).first()) fallo(409,'sorteo_cerrado');
  fallo(409,'numero_ocupado');
}

export const tickets = (request, env, accion, eventos) =>
  repartir(request, env, accion, { leer, acciones: { elegir: (r,e) => elegir(r,e,eventos) } });
