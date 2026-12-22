// /api/arena/difusion — con sesión. GET: tu difusión abierta, tus canales, cómo has puesto el overlay y las de los últimos
// 30 días. POST /abrir, /cerrar, /overlay y /entendido (el aviso de que se cerró sola): hacen el cambio y devuelven lo
// mismo que el GET.
// GET /api/arena/overlay/<clave> — sin sesión: lo que pinta la página /overlay que se pone en OBS. La clave es del jugador
// y no cambia, para no tener que tocar OBS en cada directo. No sale el identificador de cuenta ni el de FACEIT.
import { fallo, leerCuerpo, pedirServicio, repartir } from "./acciones.js";
import { asegurarTablas, ESPERA_MS, revisarUna, urlCanal } from "./difusiones.js";
import { json } from "./http.js";
import { despertarRevisor } from "./revisor.js";
import { cuadroDe, inscripciones, publicado } from "./torneo.js";
import { identidadVisible, jugadorConSesion } from "./yo.js";

const CANAL = /^[a-z0-9_]{2,25}$/;
const FACEIT = /^[0-9a-f-]{36}$/i;
const REVISION_MS = 45000; // con el panel abierto, cada cuánto se vuelve a mirar
const PARADA_MS = 5 * 60000; // más tiempo sin mirarse es que la revisión de cada dos minutos no está corriendo
const COPA_MS = 5 * 60000;
const ANTES_DEL_TORNEO_MS = 30 * 60000;
// Lo que se puede elegir en el overlay. `partidas` y `torneo` son los diseños de cada uno.
const AJUSTES = {
  modo: ["partidas", "torneo", "auto"],
  partidas: ["barra", "compacto", "ficha"],
  torneo: ["recorrido", "cuadro"],
  idioma: ["es", "en", "pt"],
};
// ELO de FACEIT en CS2 con el que empieza cada nivel (el 1, el 2...).
const NIVELES = [100, 501, 751, 901, 1051, 1201, 1351, 1531, 1751, 2001];

const primera = (env, sql, ...valores) => env.DB.prepare(sql).bind(...valores).first();
// Las que se cerraron solas sin llegar a emitir: se avisa una vez y se borran.
const sinSenalDe = (env, sub) => primera(env, "SELECT 1 FROM arena_difusiones WHERE sub = ? AND estado = 'terminada' AND vivo_desde IS NULL", sub);
const olvidarSinSenal = (env, sub) => env.DB.prepare("DELETE FROM arena_difusiones WHERE sub = ? AND estado = 'terminada' AND vivo_desde IS NULL").bind(sub).run();
const abiertaDe = (env, sub) => primera(env, "SELECT * FROM arena_difusiones WHERE sub = ? AND estado <> 'terminada'", sub);

async function overlayDe(env, request, user) {
  const buscar = () => primera(env, "SELECT * FROM arena_overlays WHERE sub = ?", user.sub);
  const fila = await buscar();
  if (fila) return fila;
  const { nick } = await identidadVisible(env, request, user);
  await env.DB.prepare("INSERT OR IGNORE INTO arena_overlays (sub, clave, nick) VALUES (?, ?, ?)").bind(user.sub, crypto.randomUUID().replaceAll("-", ""), nick).run();
  return buscar();
}

// Tus canales y tu FACEIT, de vants-integraciones.
async function cuentasDe(env, request) {
  const d = await pedirServicio(env.VANTS_INT, "https://int.vants.cc/yo", request);
  const canal = (v) => (typeof v === "string" && CANAL.test(v) ? v : null);
  const j = (d.faceit && d.faceit.jugador) || {};
  const numero = (v) => (Number.isInteger(v) ? v : null);
  return {
    canales: { twitch: canal(d.canales?.twitch), kick: canal(d.canales?.kick) },
    faceit: FACEIT.test(j.id) ? { id: j.id, elo: numero(j.elo), nivel: numero(j.nivel) } : null,
  };
}

// El torneo que se juega ahora o, si no, el siguiente, de entre los que ha apuntado a su equipo.
async function actualizarCopa(env, request, sub) {
  const mias = (await inscripciones(env, request)).filter((i) => ["pendiente", "confirmado"].includes(i.estado)).slice(0, 8);
  const vivas = (await Promise.all(mias.map((i) => publicado(env, request, i.torneo).then(({ torneo }) => ({ ...i, ficha: torneo }), () => null))))
    .filter((i) => i && ["ongoing", "upcoming"].includes(i.ficha.estado))
    .sort((a, b) => a.ficha.estado.localeCompare(b.ficha.estado) || String(a.ficha.empieza).localeCompare(String(b.ficha.empieza)));
  const [copa] = vivas;
  await env.DB.prepare("UPDATE arena_overlays SET copa = ?, equipo = ?, confirmado = ?, copa_revisada = ? WHERE sub = ?")
    .bind(copa?.torneo ?? null, copa?.equipo ?? null, copa?.estado === "confirmado" ? 1 : 0, new Date().toISOString(), sub).run();
}

function marcador({ elo, nivel }, partidas) {
  let racha = 0;
  let mejorRacha = 0;
  let victorias = 0;
  for (const p of partidas) {
    racha = p.victoria ? racha + 1 : 0;
    mejorRacha = Math.max(mejorRacha, racha);
    victorias += p.victoria;
  }
  const base = NIVELES[nivel - 1];
  const tope = NIVELES[nivel];
  const conElo = Number.isInteger(elo) && base !== undefined;
  return {
    elo, nivel,
    faltan: conElo && tope ? Math.max(0, tope - elo) : null,
    avance: conElo ? (tope ? Math.min(1, Math.max(0, Math.round(((elo - base) / (tope - base)) * 100) / 100)) : 1) : null,
    victorias, derrotas: partidas.length - victorias, racha, mejorRacha,
  };
}

// El torneo del overlay: el recorrido del equipo del jugador y el cuadro. null si ya no se juega o no se puede leer.
async function torneoDe(env, request, { copa, equipo }) {
  if (!copa) return null;
  try {
    const [{ torneo }, cuadro] = await Promise.all([publicado(env, request, copa), cuadroDe(env, request, copa)]);
    if (!["upcoming", "ongoing"].includes(torneo.estado)) return null;
    const llaves = cuadro ? cuadro.llaves : [];
    const soy = (nombre) => !!nombre && !!equipo && nombre.toLowerCase() === equipo.toLowerCase();
    return {
      nombre: torneo.nombre, estado: torneo.estado, empieza: torneo.empieza ?? null, equipo,
      recorrido: llaves.filter((l) => soy(l.a) || soy(l.b)).map((l) => {
        const enA = soy(l.a);
        return {
          ronda: l.ronda, rival: enA ? l.b : l.a, puntos: enA ? l.puntosA : l.puntosB, contra: enA ? l.puntosB : l.puntosA,
          resultado: l.ganador ? ((l.ganador === "a") === enA ? "gana" : "pierde") : null,
        };
      }),
      cuadro: llaves,
    };
  } catch {
    return null;
  }
}

async function vistaDe(env, request, difusion, overlay) {
  const { modo, idioma, nick } = overlay;
  const base = { activa: true, idioma, nick };
  const torneo = modo === "partidas" ? null : await torneoDe(env, request, overlay);
  const toca = torneo && (torneo.estado === "ongoing" || (torneo.empieza && Date.parse(torneo.empieza) - Date.now() <= ANTES_DEL_TORNEO_MS));
  // En automático cada uno sale en su formato de 900 × 90: así la fuente de OBS no cambia de tamaño.
  if (modo === "torneo" || (modo === "auto" && toca)) return { ...base, muestra: "torneo", diseno: modo === "auto" ? "recorrido" : overlay.torneo, torneo };
  const { results } = await env.DB.prepare("SELECT victoria FROM arena_difusion_partidas WHERE difusion = ? ORDER BY fecha, partida").bind(difusion.id).all();
  return { ...base, muestra: "partidas", diseno: modo === "auto" ? "barra" : overlay.partidas, marcador: marcador(difusion, results) };
}

async function historialDe(env, sub) {
  const { results } = await env.DB.prepare(
    `SELECT d.plataforma, d.canal, d.vivo_desde, d.terminada, d.espectadores_max, COUNT(p.partida) AS jugadas, COALESCE(SUM(p.victoria), 0) AS victorias
      FROM arena_difusiones d LEFT JOIN arena_difusion_partidas p ON p.difusion = d.id
      WHERE d.sub = ? AND d.estado = 'terminada' AND d.vivo_desde IS NOT NULL GROUP BY d.id ORDER BY d.creada DESC LIMIT 50`,
  ).bind(sub).all();
  return results.map((d) => ({
    plataforma: d.plataforma, canal: d.canal, desde: d.vivo_desde,
    minutos: Math.max(0, Math.round((Date.parse(d.terminada) - Date.parse(d.vivo_desde)) / 60000)),
    espectadores: d.espectadores_max, victorias: d.victorias, derrotas: d.jugadas - d.victorias,
  }));
}

async function estado(env, request, user) {
  let [difusion, overlay] = await Promise.all([abiertaDe(env, user.sub), overlayDe(env, request, user)]);
  const ahora = new Date().toISOString();
  if (difusion && Date.parse(ahora) - Date.parse(difusion.revisada) > REVISION_MS) {
    if (!difusion.faceit) {
      const cuentas = await cuentasDe(env, request).catch(() => null);
      if (cuentas?.faceit) {
        await env.DB.prepare("UPDATE arena_difusiones SET faceit = ? WHERE id = ?").bind(cuentas.faceit.id, difusion.id).run();
        difusion.faceit = cuentas.faceit.id;
      }
    }
    if (Date.parse(ahora) - Date.parse(difusion.revisada) > PARADA_MS) await despertarRevisor(env);
    await revisarUna(env, difusion, ahora);
    difusion = await abiertaDe(env, user.sub);
  }
  if (difusion && !(Date.parse(ahora) - Date.parse(overlay.copa_revisada) < COPA_MS)) {
    await actualizarCopa(env, request, user.sub).catch((e) => console.error("arena difusión: torneo", (e && e.error) || e));
    overlay = await overlayDe(env, request, user);
  }
  const [vista, cuentas, historial, sinSenal] = await Promise.all([
    difusion ? vistaDe(env, request, difusion, overlay) : null,
    difusion ? null : cuentasDe(env, request).catch((e) => (e.status === 401 ? Promise.reject(e) : null)),
    historialDe(env, user.sub),
    difusion ? null : sinSenalDe(env, user.sub),
  ]);
  return {
    difusion: difusion && {
      plataforma: difusion.plataforma, canal: difusion.canal, url: urlCanal(difusion.plataforma, difusion.canal), estado: difusion.estado,
      ...(difusion.estado === "esperando"
        ? { cierra: new Date(Date.parse(difusion.creada) + ESPERA_MS).toISOString() }
        : { desde: difusion.vivo_desde, senal: difusion.senal === 1, espectadores: difusion.espectadores }),
    },
    canales: cuentas && cuentas.canales,
    sinSenal: !!sinSenal,
    overlay: { clave: overlay.clave, modo: overlay.modo, partidas: overlay.partidas, torneo: overlay.torneo, idioma: overlay.idioma },
    vista,
    historial,
  };
}

const conTablas = (hacer) => async (request, env) => {
  const [user] = await Promise.all([jugadorConSesion(request, env), asegurarTablas(env)]);
  await hacer?.(request, env, user);
  return estado(env, request, user);
};

const acciones = {
  abrir: conTablas(async (request, env, user) => {
    const c = await leerCuerpo(request);
    if (c.plataforma !== "twitch" && c.plataforma !== "kick") fallo(400, "datos_invalidos");
    if (c.retraso !== true) fallo(400, "falta_retraso");
    const { canales, faceit } = await cuentasDe(env, request);
    const canal = canales[c.plataforma] ?? fallo(409, "canal_no_vinculado");
    const ahora = new Date().toISOString();
    try {
      await env.DB.prepare("INSERT INTO arena_difusiones (id, sub, plataforma, canal, creada, faceit, elo, nivel, revisada) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), user.sub, c.plataforma, canal, ahora, faceit && faceit.id, faceit && faceit.elo, faceit && faceit.nivel, ahora).run();
    } catch (e) {
      if (/UNIQUE/i.test(String(e && e.message))) fallo(409, "ya_abierta");
      throw e;
    }
    await Promise.all([despertarRevisor(env), olvidarSinSenal(env, user.sub)]);
    // Cada difusión sale con el nombre que tengas al abrirla y vuelve a mirar en qué torneo estás.
    const [{ nick }] = await Promise.all([identidadVisible(env, request, user), overlayDe(env, request, user)]);
    await env.DB.prepare("UPDATE arena_overlays SET nick = ?, copa_revisada = NULL WHERE sub = ?").bind(nick, user.sub).run();
  }),

  cerrar: conTablas(async (request, env, user) => {
    const difusion = (await abiertaDe(env, user.sub)) ?? fallo(409, "sin_difusion");
    const ahora = new Date().toISOString();
    await revisarUna(env, difusion, ahora).catch((e) => console.error("arena difusión: última revisión", (e && e.message) || e));
    await env.DB.batch([
      env.DB.prepare("DELETE FROM arena_difusiones WHERE id = ? AND estado = 'esperando'").bind(difusion.id),
      env.DB.prepare("UPDATE arena_difusiones SET estado = 'terminada', terminada = CASE WHEN senal = 1 THEN ?1 ELSE COALESCE(ultima_senal, ?1) END WHERE id = ?2 AND estado <> 'terminada'")
        .bind(ahora, difusion.id),
    ]);
  }),

  entendido: conTablas((request, env, user) => olvidarSinSenal(env, user.sub)),

  overlay: conTablas(async (request, env, user) => {
    const c = await leerCuerpo(request);
    const cambios = Object.keys(AJUSTES).filter((k) => c[k] !== undefined);
    if (!cambios.length || cambios.some((k) => !AJUSTES[k].includes(c[k]))) fallo(400, "datos_invalidos");
    await overlayDe(env, request, user);
    await env.DB.prepare(`UPDATE arena_overlays SET ${cambios.map((k) => k + " = ?").join(", ")} WHERE sub = ?`).bind(...cambios.map((k) => c[k]), user.sub).run();
  }),
};

export const atenderDifusion = (request, env, accion) => repartir(request, env, accion, { leer: conTablas(), acciones });

export async function leerOverlay(request, env, clave) {
  if (!/^[0-9a-f]{32}$/.test(clave)) return json({ ok: false, error: "no_encontrado" }, 404);
  await asegurarTablas(env);
  const overlay = await primera(env, "SELECT * FROM arena_overlays WHERE clave = ?", clave);
  if (!overlay) return json({ ok: false, error: "no_encontrado" }, 404);
  const difusion = await abiertaDe(env, overlay.sub);
  return json({ ok: true, ...(difusion ? await vistaDe(env, request, difusion, overlay) : { activa: false }) });
}
