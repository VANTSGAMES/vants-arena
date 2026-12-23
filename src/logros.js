// /api/arena/logros — los logros del jugador. GET: revisa sus datos (como mucho cada diez minutos) y devuelve lo que lleva de
// cada uno, con los secretos que ya ha descubierto. POST /visto: los nuevos dejan de salir como nuevos.
//
// Son los de la web nueva: el catálogo está en public/arena/logros-catalogo.js, los secretos en src/logros-secretos.js y las
// cuentas en src/logros-metricas.js. De vants-integraciones se leen los totales de FACEIT (/logros/estado, solo
// `faceit.valores`) y lo que el jugador tiene en su cuenta; los logros antiguos que también manda no se miran. Lo de Jugar y
// las difusiones sale de D1, y los torneos, del cuadro de `vants`. Un nivel conseguido no se pierde, y de cada métrica se
// guarda la mejor marca, así que un servicio que no responde no quita nada. No sale el identificador de nadie.
import { LOGROS } from "../public/arena/logros-catalogo.js";
import { pedirServicio, repartir } from "./acciones.js";
import { cuentasVinculadas } from "./conexiones.js";
import { asegurarTablas as tablasDeDifusion } from "./difusiones.js";
import { alcanzado, medir, resumirCopa, vitrina } from "./logros-metricas.js";
import secretos from "./logros-secretos.js";
import { plantillas } from "./mis-equipos.js";
import { cuadroDe } from "./torneo.js";
import { texto } from "./torneos.js";
import { jugadorConSesion, leerFoto } from "./yo.js";

const INT = "https://int.vants.cc";
const MINUTO = 60000;
const CADA_MS = 10 * MINUTO;
const REINTENTO_MS = 2 * MINUTO; // si algo no ha respondido
const COPAS = 6; // cuadros que se miran en cada revisión; los terminados no se repiten
const REPARTO_MIN = 10; // con menos jugadores, un porcentaje señalaría a alguien
const MIDEN = [...LOGROS, ...secretos].filter((l) => l.metrica);
const DE_VITRINA = MIDEN.filter((l) => l.grupo === "vitrina");
const DEMAS = MIDEN.filter((l) => l.grupo !== "vitrina");

const TABLAS = [
  `CREATE TABLE IF NOT EXISTS arena_logros (
    sub TEXT NOT NULL, logro TEXT NOT NULL, nivel INTEGER NOT NULL, conseguido TEXT, visto INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (sub, logro, nivel))`,
  `CREATE TABLE IF NOT EXISTS arena_logros_datos (sub TEXT PRIMARY KEY, datos TEXT NOT NULL, creada TEXT NOT NULL, revisada TEXT NOT NULL)`,
  // Sus partidas de FACEIT: el servicio solo da las diez últimas, y aquí se van juntando.
  `CREATE TABLE IF NOT EXISTS arena_partidas_faceit (
    sub TEXT NOT NULL, partida TEXT NOT NULL, fecha TEXT NOT NULL, mapa TEXT, victoria INTEGER NOT NULL, propias INTEGER, rivales INTEGER,
    bajas INTEGER, muertes INTEGER, asistencias INTEGER, adr REAL, hs REAL, PRIMARY KEY (sub, partida))`,
  `CREATE INDEX IF NOT EXISTS arena_partidas_faceit_fecha ON arena_partidas_faceit (sub, fecha)`,
];
let listas = null;
export function asegurarTablas(env) {
  listas ||= tablasDeDifusion(env)
    .then(() => env.DB.batch(TABLAS.map((sql) => env.DB.prepare(sql))))
    .catch((e) => {
      listas = null;
      throw e;
    });
  return listas;
}

const numero = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const lista = (v) => (Array.isArray(v) ? v : []);

// «de_mirage» o «Dust II» → mirage, dust2.
export function mapaDe(nombre) {
  const m = typeof nombre === "string" ? nombre.toLowerCase().replace(/^(de|cs)_/, "").replace(/[^a-z0-9]/g, "").slice(0, 30) : "";
  return m === "dustii" ? "dust2" : m || null;
}

export function partidaDeFaceit(p) {
  const fecha = Date.parse(p && p.fecha);
  if (typeof p?.id !== "string" || !p.id || Number.isNaN(fecha)) return null;
  // El marcador va por equipos, sin decir cuál es el suyo: si ganó, el suyo es el más alto.
  const [x, y] = String(p.marcador ?? "").split("/").map((v) => (/^\s*\d{1,3}\s*$/.test(v) ? Number(v) : null));
  const hay = Number.isInteger(x) && Number.isInteger(y);
  const victoria = p.victoria === true;
  return {
    partida: p.id.slice(0, 80), fecha: new Date(fecha).toISOString(), mapa: mapaDe(p.mapa), victoria: victoria ? 1 : 0,
    propias: hay ? (victoria ? Math.max(x, y) : Math.min(x, y)) : null, rivales: hay ? (victoria ? Math.min(x, y) : Math.max(x, y)) : null,
    bajas: numero(p.kills), muertes: numero(p.muertes), asistencias: numero(p.asistencias), adr: numero(p.adr), hs: numero(p.hs),
  };
}

// Lo que tiene en los servicios de VANTS. Lo que no responde se queda sin valor y se apunta en `fallan`.
async function deServicios(env, request, user, memoria) {
  const fallan = [];
  const leer = (nombre, promesa) =>
    promesa.catch((e) => {
      if (e.status === 401) throw e;
      fallan.push(nombre);
      return null;
    });
  const pedir = (ruta) => pedirServicio(env.VANTS_INT, INT + ruta, request, { espera: 7000 });
  const [estado, conexiones, creditos, recompensas, clips, equipos, foto, publico, torneos, copas] = await Promise.all([
    leer("faceit", pedir("/logros/estado")),
    leer("conexiones", cuentasVinculadas(request, env)),
    leer("creditos", pedir("/creditos")),
    leer("recompensas", pedir("/recompensas")),
    leer("clips", pedir("/clips/mios")),
    leer("equipos", plantillas(env, request)),
    leer("foto", leerFoto(env, request)),
    leer("redes", pedir("/perfil/publico")),
    leer("propuestos", pedir("/mis-torneos")),
    leer("torneos", copasDe(env, request, memoria.copas ?? {})),
  ]);
  const { cuentas, yo } = conexiones ?? { cuentas: [], yo: null };
  if (conexiones && (!yo || cuentas.some((c) => c.estado === "desconocido"))) fallan.push("conexiones");
  const f = estado && estado.faceit;
  if (f && f.vinculado && !f.activo) fallan.push("faceit");
  return {
    fallan: [...new Set(fallan)],
    vinculado: f ? f.vinculado === true : null,
    faceit: Object.fromEntries(Object.entries((f && f.activo && f.valores) || {}).filter(([k, v]) => /^[a-z0-9_]{1,40}$/.test(k) && numero(v) !== null)),
    recientes: lista(yo && yo.faceit && yo.faceit.partidas).slice(0, 20).map(partidaDeFaceit).filter(Boolean),
    cuentas: { discord: cuentas.some((c) => c.red === "discord" && c.estado === "vinculada"), total: cuentas.filter((c) => c.estado === "vinculada").length },
    creditos: { ganados: numero(creditos?.saldo) > 0 || lista(creditos?.movimientos).some((m) => m && m.delta > 0), racha: numero(creditos?.racha) },
    recompensas: { clips: lista(recompensas?.ganadas).filter((g) => g && g.motivo === "clip").length },
    clips: lista(clips?.subidos).length,
    equipos: equipos ?? {},
    perfil: { correo: user.email_verified === true, foto: foto?.propia === true, redes: Object.values(publico?.redes ?? {}).filter((v) => typeof v === "string" && v.trim()).length },
    pid: typeof foto?.pid === "string" && /^[0-9a-f]{16}$/.test(foto.pid) ? foto.pid : null,
    propuestos: lista(torneos?.torneos).filter((x) => x && ["live", "finished"].includes(x.estado)).length,
    // Las suyas, para su ficha pública (src/fichas.js). Sin respuesta, las que ya se sabían.
    organizadas: torneos ? lista(torneos.torneos).map((x) => x && x.slug).filter((x) => typeof x === "string" && /^[a-z0-9][a-z0-9-]{0,139}$/.test(x)).slice(0, 100) : memoria.organizadas ?? [],
    copas: copas ?? memoria.copas ?? {},
  };
}

// Los torneos en los que está inscrito, con lo que hizo en cada uno.
async function copasDe(env, request, antes) {
  const d = await pedirServicio(env.VANTS_INT, INT + "/mis-inscripciones", request, { espera: 4000 });
  const mias = lista(d.inscripciones).filter(
    (i) => i && /^[a-z0-9][a-z0-9-]{0,39}$/.test(i.slug) && i.status === "confirmado" && ["live", "finished"].includes(i.estado) && !antes[i.slug]?.cerrada,
  );
  const nuevas = await Promise.all(
    mias.slice(0, COPAS).map(async (i) => {
      const cuadro = await cuadroDe(env, request, i.slug);
      return cuadro ? [[i.slug, { ...resumirCopa(cuadro.llaves, texto(i.name, 32)), inicio: texto(i.starts_at, 30), cerrada: i.estado === "finished" }]] : [];
    }),
  );
  return { ...antes, ...Object.fromEntries(nuevas.flat()) };
}

// La fecha en que se creó su cuenta de VANTS, de su ficha pública. Solo hace falta una vez.
async function registroDe(env, pid) {
  try {
    const r = await env.VANTS_INT.fetch(new Request(INT + "/u/" + pid, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) }));
    const d = r.ok ? await r.json() : null;
    return texto(d?.perfil?.desde, 30);
  } catch {
    return null;
  }
}

// Sus partidas terminadas en Jugar, vistas desde él: r es 1 si ganó, -1 si perdió y 0 si empataron.
const MIAS = `WITH mias AS (
  SELECT p.id, p.modo, p.region, p.mapa, p.terminada AS fecha, p.reportada_por, j.equipo,
    CASE j.equipo WHEN 1 THEN p.puntos_a ELSE p.puntos_b END AS propias, CASE j.equipo WHEN 1 THEN p.puntos_b ELSE p.puntos_a END AS rivales
  FROM arena_partida_jugadores j JOIN arena_partidas p ON p.id = j.partida WHERE j.sub = ?1 AND p.estado = 'terminada')`;
const DE_SU_SALA = `FROM arena_partida_grupos g JOIN arena_partidas p ON p.id = g.partida AND p.estado = 'terminada'
  JOIN arena_partida_grupos o ON o.partida = g.partida AND o.sala = g.sala AND o.sub <> g.sub WHERE g.sub = ?1`;

async function deArena(env, sub, recientes) {
  const s = (sql, ...valores) => env.DB.prepare(sql).bind(sub, ...valores);
  const [, guardadas, jugar, rivales, companeros, salas, invitados, difusiones] = (
    await env.DB.batch([
      s(
        `INSERT OR IGNORE INTO arena_partidas_faceit (sub, partida, fecha, mapa, victoria, propias, rivales, bajas, muertes, asistencias, adr, hs)
          SELECT ?1, ${["partida", "fecha", "mapa", "victoria", "propias", "rivales", "bajas", "muertes", "asistencias", "adr", "hs"].map((c) => `value ->> '${c}'`).join(", ")}
          FROM json_each(?2)`,
        JSON.stringify(recientes),
      ),
      s("SELECT fecha, mapa, victoria, propias, rivales, bajas, muertes FROM arena_partidas_faceit WHERE sub = ?1 ORDER BY fecha DESC LIMIT 1000"),
      s(MIAS + " SELECT fecha, modo, region, mapa, propias, rivales, reportada_por = ?1 AS reporto FROM mias ORDER BY fecha DESC LIMIT 1000"),
      s(
        MIAS + ` SELECT SUM(m.propias > m.rivales) AS ganadas,
          COALESCE(MAX(CASE WHEN m.propias > m.rivales THEN m.fecha END) > MIN(CASE WHEN m.propias < m.rivales THEN m.fecha END), 0) AS revancha
          FROM mias m JOIN arena_partida_jugadores o ON o.partida = m.id AND o.equipo <> m.equipo GROUP BY o.sub`,
      ),
      s(MIAS + " SELECT COUNT(DISTINCT o.sub) AS n FROM mias m JOIN arena_partida_jugadores o ON o.partida = m.id AND o.equipo = m.equipo AND o.sub <> ?1"),
      s(`SELECT g.lider, COUNT(DISTINCT g.partida) AS partidas ${DE_SU_SALA} GROUP BY g.sala, g.lider`),
      s(`SELECT COUNT(DISTINCT o.sub) AS n ${DE_SU_SALA} AND g.lider = 1`),
      s("SELECT COUNT(*) AS directos, MAX(espectadores_max) AS espectadores FROM arena_difusiones WHERE sub = ?1 AND vivo_desde IS NOT NULL"),
    ])
  ).map((r) => r.results);
  // Sin el dato, la partida no lo lleva: un cero sería otra cosa.
  const conDatos = (p) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== null));
  return {
    recientes: guardadas.map((p) => ({ ...conDatos(p), victoria: p.victoria === 1 })),
    jugar: jugar.map((p) => ({ ...p, mapa: mapaDe(p.mapa), reporto: p.reporto === 1, victoria: p.propias === p.rivales ? null : p.propias > p.rivales })),
    rivales,
    companeros: companeros[0].n,
    salas,
    invitados: invitados[0].n,
    difusiones: difusiones[0],
  };
}

async function guardado(env, sub) {
  const [datos, conseguidos] = await env.DB.batch([
    env.DB.prepare("SELECT datos, revisada FROM arena_logros_datos WHERE sub = ?").bind(sub),
    env.DB.prepare("SELECT logro, nivel, conseguido, visto FROM arena_logros WHERE sub = ? ORDER BY conseguido, logro, nivel").bind(sub),
  ]);
  const fila = datos.results[0];
  return { fila, mejores: {}, memoria: {}, ...(fila && JSON.parse(fila.datos)), conseguidos: conseguidos.results };
}

const nivelesDe = (conseguidos) => {
  const niveles = new Map();
  for (const c of conseguidos) niveles.set(c.logro, Math.max(niveles.get(c.logro) ?? 0, c.nivel));
  return niveles;
};

// Lo que ha puesto en su ficha pública y los días que ha escrito en el chat global y sus amigos. Las tablas son de src/fichas.js: si aún no
// existen, es que no hay nada.
async function deFicha(env, sub) {
  const f = await env.DB.prepare(
    `SELECT f.frase, f.pais, f.portada, f.fundador, (SELECT COUNT(DISTINCT substr(datetime(m.creado, '-4 hours'), 1, 10)) FROM arena_mensajes m
        WHERE m.autor = f.pid AND m.canal IN ('es', 'en') AND m.estado = 'visible') AS dias,
        (SELECT COUNT(*) FROM arena_amistades WHERE estado = 'amigos' AND (de = f.pid OR para = f.pid)) AS amigos
      FROM arena_accesos a JOIN arena_fichas f ON f.pid = a.pid WHERE a.sub = ?`,
  ).bind(sub).first().catch(() => null);
  return { frase: f ? !!(f.frase ?? f.fundador) : false, pais: !!f?.pais, portada: !!f?.portada, diasDeChat: f?.dias ?? 0, amigos: f?.amigos ?? 0 };
}

async function revisar(env, request, user, antes, ahora) {
  const [s, ficha] = await Promise.all([deServicios(env, request, user, antes.memoria), deFicha(env, user.sub)]);
  Object.assign(s.perfil, ficha);
  const memoria = { ...antes.memoria, copas: s.copas, organizadas: s.organizadas, faceit: s.vinculado ?? antes.memoria.faceit ?? false };
  memoria.alta ??= ahora;
  if (!memoria.desde && s.pid) memoria.desde = await registroDe(env, s.pid);
  const { nivel, elo } = s.faceit;
  if (elo) memoria.eloBase ??= elo;
  if (nivel) {
    memoria.bajo ||= nivel < (memoria.nivelMax ?? 0);
    memoria.nivelMax = Math.max(memoria.nivelMax ?? 0, nivel);
  }
  // Sus mapas de FACEIT en toda su carrera, para su ficha pública: { mapa: [partidas, victorias] }.
  const mapas = Object.keys(s.faceit).flatMap((k) => {
    const mapa = mapaDe(/^mapa_([a-z0-9_]+)_partidas$/.exec(k)?.[1]);
    return mapa && s.faceit[k] ? [[mapa, [s.faceit[k], s.faceit[k.replace("_partidas", "_victorias")] ?? 0]]] : [];
  });
  if (mapas.length) memoria.mapas = Object.fromEntries(mapas);
  const metricas = medir({ ...s, ...(await deArena(env, user.sub, s.recientes)), copas: Object.values(s.copas), desde: memoria.desde, memoria });

  // La mejor marca de cada cosa, y con ella los niveles. Los de la vitrina se cuentan sobre los demás.
  const mejores = { ...antes.mejores };
  const apuntar = (nuevas) => {
    for (const [k, v] of Object.entries(nuevas)) if (v > (mejores[k] ?? 0)) mejores[k] = v;
  };
  const niveles = nivelesDe(antes.conseguidos);
  const subir = (logros) => {
    for (const l of logros) niveles.set(l.id, Math.max(niveles.get(l.id) ?? 0, alcanzado(l, mejores)));
  };
  apuntar(metricas);
  subir(DEMAS);
  apuntar(vitrina(niveles));
  subir(DE_VITRINA);

  // Lo que ya tenía la primera vez se guarda sin fecha: no se sabe cuándo lo consiguió.
  const primera = !antes.fila;
  const filas = MIDEN.flatMap((l) => Array.from({ length: niveles.get(l.id) ?? 0 }, (_, i) => [l.id, i + 1]));
  const revisada = s.fallan.length ? new Date(Date.parse(ahora) - CADA_MS + REINTENTO_MS).toISOString() : ahora;
  await env.DB.batch([
    env.DB.prepare(
      "INSERT OR IGNORE INTO arena_logros (sub, logro, nivel, conseguido, visto) SELECT ?1, value ->> '$[0]', value ->> '$[1]', ?2, ?3 FROM json_each(?4)",
    ).bind(user.sub, primera ? null : ahora, primera ? 1 : 0, JSON.stringify(filas)),
    env.DB.prepare(
      `INSERT INTO arena_logros_datos (sub, datos, creada, revisada) VALUES (?1, ?2, ?3, ?4)
        ON CONFLICT(sub) DO UPDATE SET datos = excluded.datos, revisada = excluded.revisada`,
    ).bind(user.sub, JSON.stringify({ mejores, memoria }), ahora, revisada),
  ]);
  return s.fallan;
}

// Si a este jugador le toca que se vuelvan a contar los suyos.
export async function tocaRevisar(env, sub) {
  const fila = await env.DB.prepare("SELECT revisada FROM arena_logros_datos WHERE sub = ?").bind(sub).first();
  return !fila || Date.now() - Date.parse(fila.revisada) > CADA_MS;
}

// Qué parte de los jugadores tiene cada logro.
let reparto = { hasta: 0, datos: null };
async function repartoDe(env) {
  if (Date.now() < reparto.hasta) return reparto.datos;
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM arena_logros_datos").first();
  if (n < REPARTO_MIN) return null;
  const { results } = await env.DB.prepare("SELECT logro, COUNT(*) AS n FROM arena_logros WHERE nivel = 1 GROUP BY logro").all();
  reparto = { hasta: Date.now() + CADA_MS, datos: Object.fromEntries(results.map((r) => [r.logro, Math.round((r.n / n) * 1000) / 10])) };
  return reparto.datos;
}

// Lo que se enseña de cada logro empezado.
function progreso(l, { mejores, conseguidos }) {
  const suyos = conseguidos.filter((c) => c.logro === l.id);
  const valor = mejores[l.metrica] ?? 0;
  if (!valor && !suyos.length) return null;
  return { valor, nivel: suyos.length, fechas: suyos.map((c) => c.conseguido), ...(suyos.some((c) => !c.visto) && { nuevo: true }) };
}

async function leer(request, env) {
  const user = await jugadorConSesion(request, env);
  await asegurarTablas(env);
  let g = await guardado(env, user.sub);
  const primera = !g.fila;
  let fallan = [];
  if (primera || Date.now() - Date.parse(g.fila.revisada) > CADA_MS) {
    fallan = await revisar(env, request, user, g, new Date().toISOString());
    g = await guardado(env, user.sub);
  }
  const con = (logros) => logros.map((l) => [l, progreso(l, g)]).filter(([, p]) => p);
  return {
    primera,
    faceit: g.memoria.faceit === true,
    sinRespuesta: fallan.filter((f) => f === "faceit"),
    logros: Object.fromEntries(con(MIDEN.filter((l) => l.grupo !== "secretos")).map(([l, p]) => [l.id, p])),
    secretos: con(secretos).filter(([, p]) => p.nivel).map(([{ id, nombre, texto: t, niveles, dibujo }, p]) => ({ id, nombre, texto: t, niveles, dibujo, ...p })),
    reparto: await repartoDe(env),
  };
}

const acciones = {
  async visto(request, env) {
    const user = await jugadorConSesion(request, env);
    await asegurarTablas(env);
    await env.DB.prepare("UPDATE arena_logros SET visto = 1 WHERE sub = ? AND visto = 0").bind(user.sub).run();
    return {};
  },
};

export const atenderLogros = (request, env, accion) => repartir(request, env, accion, { leer, acciones });
