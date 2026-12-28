// Copas 1v1 de la comunidad. Los torneos oficiales conservan su inscripción y sus premios.
import { campo, fallo, leerCuerpo, repartir } from "./acciones.js";
import { json } from "./http.js";
import { sha16 } from "./huella.js";
import { identidadVisible, jugadorConSesion } from "./yo.js";
import { leer as leerPlan } from "./planes.js";
import { TABLA_PREMIOS, pagarPendientes } from "./premios-partidas.js";

let listas;
function preparar(env) {
  listas ||= env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS arena_torneos_comunidad (
      id TEXT PRIMARY KEY, autor TEXT NOT NULL, mes TEXT NOT NULL, creada TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 0, datos TEXT NOT NULL)`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS arena_torneos_comunidad_autor ON arena_torneos_comunidad(autor,mes)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS arena_torneos_comunidad_fecha ON arena_torneos_comunidad(creada)"),
    env.DB.prepare(TABLA_PREMIOS),
  ]).catch(e => { listas = null; throw e; });
  return listas;
}

const limites = pro => pro ? { maximo: 8, plazas: 32 } : { maximo: 1, plazas: 4 };
const mes = () => new Date().toISOString().slice(0, 7);
const plan = async (request, env) => limites((await leerPlan(request, env)).plan.id !== "gratis");

async function listar(env, yo = null) {
  const { results } = await env.DB.prepare(
    `SELECT id, autor, datos FROM arena_torneos_comunidad WHERE creada >= strftime('%Y-%m-%d','now','-90 days')
     ORDER BY (autor=?1 OR EXISTS (SELECT 1 FROM json_each(datos, '$.jugadores')
        WHERE json_extract(value,'$.pid')=?1)) DESC, creada DESC LIMIT 100`
  ).bind(yo).all();
  return results.map(({ id, autor, datos }) => {
    const c = JSON.parse(datos);
    return { id, autor, nombre: c.nombre, juego: c.juego, plazas: c.plazas, estado: c.estado,
      jugadores: c.jugadores.map(({ pid, nick }) => ({ pid, nick })),
      cruces: c.cruces, campeon: c.campeon };
  });
}

async function leer(request, env) {
  const yo = await sha16((await jugadorConSesion(request, env)).sub);
  await preparar(env);
  const [limite, copas, uso] = await Promise.all([
    plan(request, env).catch(() => limites(false)), listar(env, yo),
    env.DB.prepare("SELECT count(*) AS total FROM arena_torneos_comunidad WHERE autor=? AND mes=?").bind(yo, mes()).first(),
  ]);
  return { yo, copas, limite, usados: uso.total };
}

async function crear(request, env) {
  const autor = await sha16((await jugadorConSesion(request, env)).sub);
  const { nombre: valor, juego, plazas } = await leerCuerpo(request);
  const nombre = campo(valor, 60);
  if (nombre.length < 3 || !["cs2", "valorant"].includes(juego) || ![2,4,8,16,32].includes(plazas)) fallo(400, "datos_invalidos");
  const limite = await plan(request, env).catch(() => limites(false));
  if (plazas > limite.plazas) fallo(403, "plazas_plan");
  await preparar(env);
  const id = crypto.randomUUID();
  const datos = { nombre, juego, plazas, estado: "abierta", jugadores: [], cruces: [], campeon: null };
  const r = await env.DB.prepare(
    `INSERT INTO arena_torneos_comunidad(id,autor,mes,creada,datos)
      SELECT ?1,?2,?3,?4,?5 WHERE (SELECT COUNT(*) FROM arena_torneos_comunidad WHERE autor=?2 AND mes=?3) < ?6`
  ).bind(id, autor, mes(), new Date().toISOString(), JSON.stringify(datos), limite.maximo).run();
  if (!r.meta.changes) fallo(409, "limite_mensual");
  return { id };
}

function ronda(c, jugadores, numero) {
  if (jugadores.length === 1) {
    c.campeon = jugadores[0];
    c.estado = "finalizada";
    return;
  }
  for (let i = 0; i < jugadores.length; i += 2) {
    c.cruces.push({ ronda: numero, a: jugadores[i], b: jugadores[i+1], inicio: Date.now(), ganador: null, propuesta: null });
  }
}

function resolver(c, yo, accion, { cruce, ganador }) {
  const p = Number.isInteger(cruce) && c.cruces[cruce];
  if (c.estado !== "en_curso" || !p || p.ganador) fallo(409, "cruce_cerrado");
  if (![p.a,p.b].includes(yo)) fallo(403, "solo_jugadores");
  if (![p.a,p.b].includes(ganador)) fallo(400, "ganador_invalido");
  if (accion === "resultado") {
    if (p.propuesta) fallo(409, "resultado_pendiente");
    p.propuesta = { por: yo, ganador };
    return;
  }
  if (!p.propuesta || p.propuesta.por === yo || p.propuesta.ganador !== ganador) fallo(403, "solo_rival");
  p.propuesta = null;
  if (accion === "rechazar") return;
  p.ganador = ganador;
  const actuales = c.cruces.filter(x => x.ronda === p.ronda);
  if (actuales.every(x => x.ganador)) ronda(c, actuales.map(x => x.ganador), p.ronda + 1);
  if (Date.now() - p.inicio < 300000) return;
  return c.jugadores.filter(j => j.pid === p.a || j.pid === p.b).map(j => ({ sub: j.sub, ganada: j.pid === ganador }));
}

const cambiar = accion => async (request, env) => {
  const user = await jugadorConSesion(request, env);
  const yo = await sha16(user.sub);
  const b = await leerCuerpo(request);
  await preparar(env);
  const id = campo(b.id, 40);
  const fila = await env.DB.prepare("SELECT autor,version,datos FROM arena_torneos_comunidad WHERE id=?").bind(id).first();
  if (!fila) fallo(404, "copa_inexistente");
  const c = JSON.parse(fila.datos);
  let pago;
  if (["resultado","confirmar","rechazar"].includes(accion)) {
    pago = resolver(c, yo, accion, b);
  } else {
    if (c.estado !== "abierta") fallo(409, "copa_cerrada");
    const inscrito = c.jugadores.some(j => j.pid === yo);
    if (accion === "unirse") {
      if (inscrito || c.jugadores.length >= c.plazas) fallo(409, "sin_plazas");
      const { nick } = await identidadVisible(env, request, user);
      c.jugadores.push({ pid: yo, sub: user.sub, nick });
    } else if (accion === "salir") {
      if (!inscrito) fallo(409, "sin_inscripcion");
      c.jugadores = c.jugadores.filter(j => j.pid !== yo);
    } else {
      if (yo !== fila.autor) fallo(403, "solo_organizador");
      if (accion === "cancelar") c.estado = "cancelada";
      else {
        if (c.jugadores.length !== c.plazas) fallo(409, "faltan_jugadores");
        c.estado = "en_curso";
        ronda(c, c.jugadores.map(j => j.pid), 1);
      }
    }
  }
  const lote = [env.DB.prepare("UPDATE arena_torneos_comunidad SET datos=?, version=version+1 WHERE id=? AND version=?")
    .bind(JSON.stringify(c), id, fila.version)];
  if (pago) lote.push(env.DB.prepare("INSERT INTO arena_premios_partida(id,jugadores) SELECT ?,? WHERE changes()=1")
    .bind("copa_" + id + "_" + b.cruce, JSON.stringify(pago)));
  const [r] = await env.DB.batch(lote);
  if (!r.meta.changes) fallo(409, "copa_actualizada");
  await pagarPendientes(env);
  return { id };
};

const acciones = { crear };
for (const accion of ["unirse","salir","iniciar","cancelar","resultado","confirmar","rechazar"]) acciones[accion] = cambiar(accion);
export async function atenderCopas(request, env, accion) {
  if (!accion && request.method === "GET" && !request.headers.has("Authorization")) {
    await preparar(env);
    return json({ ok: true, copas: await listar(env), limite: limites(false) });
  }
  return repartir(request, env, accion, { leer, acciones });
}
