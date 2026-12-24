// GET /api/arena/torneos/<slug> — la ficha de un torneo: sus datos, los equipos confirmados, el cuadro y los partidos.
// /api/arena/competir — con sesión. GET: tus inscripciones, los equipos con los que puedes inscribirte y si tienes plan
// (hace falta para proponer un torneo); lo que no responde va a null. POST /inscribir y POST /proponer.
//
// Los torneos y las inscripciones los guarda el Worker `vants` (/api/tournaments/<slug>, /api/torneos/bracket, /api/matches y
// /api/torneos/inscribir) y las propuestas, vants-integraciones (/torneos/crear). `vants` no comprueba si el torneo existe,
// está abierto o tiene plazas: se comprueba aquí antes de inscribir. No sale el nick de los capitanes ni ningún identificador.
import { campo, fallo, Fallo, leerCuerpo, pedirServicio, repartir } from "./acciones.js";
import { directosDeTorneo } from "./difusiones.js";
import { json } from "./http.js";
import { equiposPropios, JUEGOS } from "./mis-equipos.js";
import { elegir, fecha, texto } from "./torneos.js";

const VANTS = "https://vants.cc";
const INT = "https://int.vants.cc";
const SLUG = /^[a-z0-9][a-z0-9-]{0,39}$/; // `vants` corta en 40 el torneo de una inscripción
const RONDAS = ["q", "s", "f", "l1", "l2", "lf"]; // cuartos, semifinales, final y las tres del repechaje
const EN_PARTIDOS = ["live", "upcoming", "finished"];

// Los límites de `vants` son por conexión: se le dice la del jugador para que no los compartan todos.
const ipDe = (request) => {
  const ip = request?.headers.get("CF-Connecting-IP");
  return ip ? { "CF-Connecting-IP": ip } : {};
};

async function pedirVants(env, request, ruta) {
  const r = await env.VANTS_WEB.fetch(
    new Request(VANTS + ruta, { headers: { Accept: "application/json", ...ipDe(request) }, redirect: "manual", signal: AbortSignal.timeout(8000) }),
  );
  return { status: r.status, d: await r.json().catch(() => null) };
}

// El torneo y sus equipos confirmados. Los de ejemplo y los que no están publicados no existen para la Arena.
export async function publicado(env, request, slug) {
  if (typeof slug !== "string" || !SLUG.test(slug)) return fallo(404, "torneo_no_existe");
  const { status, d } = await pedirVants(env, request, "/api/tournaments/" + slug).catch(() => ({ status: 0 }));
  if (status === 404) fallo(404, "torneo_no_existe");
  if (status !== 200 || !d || d.ok !== true || !d.data || typeof d.data !== "object") fallo(503, "servicio_no_disponible");
  // Las propuestas avisan a la organización con un enlace a su ficha, que no existe hasta que la aprueban.
  if (d.data.is_demo === false && d.data.estado === "pendiente") fallo(404, "torneo_en_revision");
  const torneo = d.data.is_demo === false ? elegir(d.data) : null;
  if (!torneo || !torneo.estado || torneo.slug !== slug) fallo(404, "torneo_no_existe");
  const descripcion = texto(d.data.descripcion, 4000);
  return {
    torneo: descripcion ? { ...torneo, descripcion } : torneo,
    equipos: (Array.isArray(d.data.participantes) ? d.data.participantes : [])
      .filter((e) => e && texto(e.name, 32))
      .map((e) => ({ nombre: texto(e.name, 32), tag: texto(e.tag, 4), region: texto(e.region, 40) })),
  };
}

const puntos = (v) => (Number.isInteger(v) && v >= 0 && v <= 999 ? v : null);

// `request`, la del jugador que lo pide, si la hay.
export async function cuadroDe(env, request, slug) {
  try {
    const { status, d } = await pedirVants(env, request, "/api/torneos/bracket?torneo=" + slug);
    if (status !== 200 || !d || !Array.isArray(d.equipos) || !Array.isArray(d.bracket)) return null;
    // Según cómo se generó, cada llave guarda el nombre del equipo o su identificador.
    const nombres = new Map(d.equipos.map((e) => [e.id, texto(e.name, 32)]));
    const equipo = (v) => nombres.get(v) ?? (typeof v === "string" && /^[0-9a-f-]{32,36}$/i.test(v) ? null : texto(v, 32));
    const llaves = d.bracket
      .filter((l) => l && RONDAS.includes(l.ronda) && Number.isInteger(l.slot))
      .sort((x, y) => RONDAS.indexOf(x.ronda) - RONDAS.indexOf(y.ronda) || x.slot - y.slot)
      .map((l) => ({
        ronda: l.ronda,
        a: equipo(l.team_a),
        b: equipo(l.team_b),
        puntosA: puntos(l.score_a),
        puntosB: puntos(l.score_b),
        estado: ["en_curso", "final"].includes(l.estado) ? l.estado : "pendiente",
        ganador: !l.ganador ? null : l.ganador === l.team_a ? "a" : l.ganador === l.team_b ? "b" : null,
      }));
    return { llaves, pendientes: d.equipos.filter((e) => e.status === "pendiente").length, equipos: d.equipos.filter((e) => e.status === "confirmado").map((e) => texto(e.name, 32)).filter(Boolean) };
  } catch {
    return null;
  }
}

async function partidosDe(env, request, { slug, juego }) {
  try {
    const listas = await Promise.all(
      EN_PARTIDOS.map(async (estado) => {
        const { status, d } = await pedirVants(env, request, `/api/matches?estado=${estado}&porPagina=50${juego ? "&juego=" + juego : ""}`);
        return status === 200 && Array.isArray(d?.data?.items) ? d.data.items : fallo(503, "servicio_no_disponible");
      }),
    );
    return listas.flat().flatMap((p) => {
      const a = texto(p?.equipos?.a, 40);
      const b = texto(p?.equipos?.b, 40);
      if (!a || !b || p.is_demo !== false || p.tournament_slug !== slug) return [];
      const salida = {
        a, b,
        puntosA: puntos(p.score?.a), puntosB: puntos(p.score?.b),
        estado: p.estado,
        empieza: fecha(p.empieza_at),
        mejorDe: Number.isInteger(p.best_of) && p.best_of >= 1 && p.best_of <= 9 ? p.best_of : null,
      };
      return [Object.fromEntries(Object.entries(salida).filter(([, v]) => v !== null))];
    });
  } catch {
    return null;
  }
}

export async function leerTorneo(request, env, slug) {
  try {
    const ficha = await publicado(env, request, slug);
    const [cuadro, partidos, directos] = await Promise.all([
      cuadroDe(env, request, slug),
      partidosDe(env, request, ficha.torneo),
      // Los de quien juega y tiene una difusión abierta. Si fallan, la ficha sale igual.
      directosDeTorneo(env, slug).catch(() => []),
    ]);
    const cuerpo = { ok: true, ...ficha, pendientes: cuadro && cuadro.pendientes, cuadro: cuadro && cuadro.llaves, partidos, directos };
    return new Response(JSON.stringify(cuerpo), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cuadro && partidos ? "public, max-age=15" : "no-store" },
    });
  } catch (e) {
    if (e instanceof Fallo) return json({ ok: false, error: e.error }, e.status);
    throw e;
  }
}

export async function inscripciones(env, request) {
  const { inscripciones: lista } = await pedirServicio(env.VANTS_INT, INT + "/mis-inscripciones", request);
  return (Array.isArray(lista) ? lista : [])
    .filter((i) => i && typeof i.slug === "string")
    .map((i) => ({ torneo: i.slug, equipo: texto(i.name, 32), tag: texto(i.tag, 4), estado: i.status }));
}

async function leer(request, env) {
  const oNull = (promesa) => promesa.catch((e) => (e.status === 401 ? fallo(401, "sin_sesion") : null));
  const [mias, equipos, plan] = await Promise.all([
    oNull(inscripciones(env, request)),
    oNull(equiposPropios(env, request)),
    oNull(pedirServicio(env.VANTS_INT, INT + "/membresia", request).then((d) => d.activo === true)),
  ]);
  return { inscripciones: mias, equipos, plan };
}

const NOMBRE = /^[^<>\\]{3,32}$/; // `vants` quita esos signos del nombre: mejor decirlo que cambiarlo
const FORMATOS = ["Eliminación simple", "Doble eliminación", "Todos contra todos", "Liga"];
const REGIONES = ["LATAM", "NA", "EU", "Global"];
const PLAZAS = [4, 8, 16, 32, 64];

const acciones = {
  async inscribir(request, env) {
    const c = await leerCuerpo(request);
    const datos = { equipo: campo(c.equipo, 40), tag: campo(c.tag, 8).toUpperCase(), capitan: campo(c.capitan, 40), region: campo(c.region, 40) };
    if (!NOMBRE.test(datos.equipo)) fallo(400, "equipo_invalido");
    if (!/^[A-Z0-9]{2,4}$/.test(datos.tag)) fallo(400, "tag_invalido");
    if (!datos.capitan || /[<>\\]/.test(datos.capitan)) fallo(400, "capitan_invalido");
    const [{ torneo, equipos }, mias] = await Promise.all([publicado(env, request, c.torneo), inscripciones(env, request)]);
    if (torneo.estado !== "upcoming") fallo(409, "inscripciones_cerradas");
    if (torneo.plazas && equipos.length >= torneo.plazas) fallo(409, "torneo_lleno");
    if (mias.some((i) => i.torneo === torneo.slug && i.estado !== "rechazado")) fallo(409, "ya_inscrito");
    await pedirServicio(env.VANTS_WEB, VANTS + "/api/torneos/inscribir", request, {
      cuerpo: { torneo: torneo.slug, juego: torneo.juego, ...datos },
      errores: ["equipo_ya_inscrito", "cuenta_bloqueada_anticheat"],
      cabeceras: { Origin: VANTS, ...ipDe(request) }, // solo admite el origen de VANTS
    });
    // El correo de confirmación lo manda vants-integraciones, una vez por inscripción. Si falla, la inscripción vale igual.
    await pedirServicio(env.VANTS_INT, INT + "/email/inscripcion", request, { cuerpo: { torneo: torneo.slug }, espera: 5000 }).catch(() => null);
    return { inscripcion: { torneo: torneo.slug, equipo: datos.equipo, tag: datos.tag, estado: "pendiente" } };
  },

  async proponer(request, env) {
    const c = await leerCuerpo(request, 8000);
    const inicio = fecha(c.inicio);
    const p = {
      nombre: campo(c.nombre, 80),
      juego: JUEGOS.includes(c.juego) ? c.juego : fallo(400, "juego_invalido"),
      formato: c.formato, region: c.region, plazas: c.plazas,
      premio: campo(c.premio, 60) || null,
      inicio,
      reglas: campo(c.reglas, 2000) || null,
    };
    if (p.nombre.length < 3) fallo(400, "nombre_invalido");
    if (!FORMATOS.includes(p.formato) || !REGIONES.includes(p.region) || !PLAZAS.includes(p.plazas)) fallo(400, "datos_invalidos");
    if (!inicio || Date.parse(inicio) <= Date.now()) fallo(400, "fecha_invalida");
    try {
      // El servicio avisa al equipo en Discord y manda un correo antes de contestar: se le espera más.
      await pedirServicio(env.VANTS_INT, INT + "/torneos/crear", request, { cuerpo: p, errores: ["sin_plan", "datos_invalidos"], espera: 18000 });
      return { via: "revision" };
    } catch (e) {
      if (e.error !== "datos_invalidos") throw e;
    }
    // Los datos son buenos: lo que ha fallado es guardarla (el servicio contesta lo mismo si la base la rechaza). Para que no
    // se pierda, le llega al equipo como consulta de soporte.
    console.error("arena proponer: el servicio no ha guardado la propuesta, va por soporte");
    const datos = [
      ["Juego", p.juego.toUpperCase()], ["Formato", p.formato], ["Región", p.region], ["Equipos", p.plazas], ["Premio", p.premio ?? "Sin premio"],
      ["Inicio", inicio.slice(0, 16).replace("T", " ") + " UTC"], ...(p.reglas ? [["Reglas", p.reglas]] : []),
    ].map(([k, v]) => `${k}: ${v}`).join("\n");
    const { id } = await pedirServicio(env.VANTS_INT, INT + "/soporte", request, {
      cuerpo: { categoria: "Torneos y equipos", asunto: "Propuesta de torneo: " + p.nombre, mensaje: datos.length > 1200 ? datos.slice(0, 1199) + "…" : datos },
      errores: ["demasiadas_consultas"],
      espera: 18000,
    });
    return { via: "soporte", id: campo(id, 20) };
  },
};

export const atenderCompetir = (request, env, accion) => repartir(request, env, accion, { leer, acciones });
