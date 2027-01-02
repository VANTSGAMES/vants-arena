// GET /api/arena/inicio — datos reales de la portada que no tienen ruta propia en la Arena:
// - jugadores: cuántas cuentas tiene la web nueva (arena_accounts en D1). Solo la cifra. No se usa
//   /jugadores de vants-integraciones: evalúa a cada jugador (unos 14 s sin caché) y trae XP antigua.
// - directos: canales de Twitch y Kick de la comunidad (vants-integraciones /directos).
// - jugadas: clips públicos de la comunidad (/clips/comunidad) y, detrás, los últimos vídeos del
//   YouTube oficial de VANTS (/api/youtube/ultimos).
// El ranking y los torneos tienen sus rutas. No se pasan cookies, cabeceras ni parámetros del cliente.
import { json } from "./http.js";

const MAXIMO = 12;
const PLATAFORMAS = {
  twitch: (canal) => "https://www.twitch.tv/" + canal,
  kick: (canal) => "https://kick.com/" + canal,
};

const texto = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const segura = (v) => (typeof v === "string" && v.length <= 500 && v.startsWith("https://") ? v : null);
const fecha = (v) => {
  const ms = typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) ? Date.parse(v) : NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};
const limpio = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null));

async function leer(binding, url) {
  try {
    const r = await binding.fetch(
      new Request(url, { headers: { Accept: "application/json" }, redirect: "manual", signal: AbortSignal.timeout(8000) }),
    );
    if (!r.ok) return null;
    const datos = await r.json();
    return datos && datos.ok === true ? datos : null;
  } catch {
    return null;
  }
}

function directo(d) {
  const enlace = d && Object.hasOwn(PLATAFORMAS, d.plataforma) && PLATAFORMAS[d.plataforma];
  const canal = d && typeof d.canal === "string" && /^[A-Za-z0-9_-]{2,40}$/.test(d.canal) ? d.canal : null;
  if (!enlace || !canal) return null;
  const enVivo = d.en_vivo === true || d.en_vivo === 1;
  const espectadores = Number.isInteger(d.espectadores) && d.espectadores >= 0 && d.espectadores <= 10_000_000
    ? d.espectadores
    : null;
  return limpio({
    plataforma: d.plataforma,
    canal,
    nombre: texto(d.nombre, 40) || canal,
    enVivo,
    titulo: enVivo ? texto(d.titulo, 100) : null,
    juego: enVivo ? texto(d.juego, 40) : null,
    espectadores: enVivo ? espectadores : null,
    miniatura: enVivo ? segura(d.miniatura) : null,
    // La dirección se construye con la plataforma y el canal: no se sigue la que venga guardada.
    url: enlace(canal),
    desde: enVivo ? fecha(d.desde) : null,
  });
}

/* /directos también conserva los canales que dejaron de vigilarse. Nos quedamos con
   las conexiones actuales, con la misma prioridad de Twitch que en /yo. El identificador
   de la cuenta se usa solo en la unión de D1, nunca sale en la respuesta pública. */
async function perfilesDeCanales(db) {
  try {
    const { results } = await db.prepare(`
      SELECT lower(coalesce(nullif(c.twitch, ''), l.handle)) AS twitch, lower(c.kick) AS kick
      FROM integ_canales c
      FULL JOIN (SELECT auth0_sub, handle FROM vants_links WHERE platform = 'twitch') l
        ON l.auth0_sub = c.auth0_sub
      WHERE c.twitch != '' OR c.kick != '' OR l.handle != ''`).all();
    const perfiles = new Map();
    for (const fila of results) {
      for (const red of ["twitch", "kick"]) {
        if (!fila[red]) continue;
        const clave = red + "/" + fila[red];
        // Si más de una cuenta declara el canal, no se le atribuye la otra red de nadie.
        perfiles.set(clave, perfiles.has(clave) ? null : fila);
      }
    }
    return perfiles;
  } catch {
    return null;
  }
}

function porCreador(datos, perfiles) {
  if (!perfiles || !Array.isArray(datos?.directos)) return null;
  const canales = datos.directos.map(directo).filter(Boolean);
  canales.sort((a, b) => b.enVivo - a.enVivo || (b.espectadores ?? 0) - (a.espectadores ?? 0));
  const creadores = new Map();
  for (const d of canales) {
    const clave = d.plataforma + "/" + d.canal.toLowerCase();
    if (!perfiles.has(clave)) continue;
    const perfil = perfiles.get(clave) ?? clave;
    const principal = creadores.get(perfil);
    if (!principal) {
      creadores.set(perfil, d);
    } else if (principal.plataforma !== d.plataforma && !principal.otroCanal) {
      const { plataforma, canal, enVivo, url } = d;
      principal.otroCanal = { plataforma, canal, enVivo, url };
    }
  }
  return [...creadores.values()].slice(0, MAXIMO);
}

function clip(c) {
  const url = c && segura(c.url);
  if (!url) return null;
  return limpio({
    fuente: "clip",
    titulo: texto(c.titulo, 100) || "Clip de la comunidad",
    autor: texto(c.autor, 40),
    juego: typeof c.juego === "string" && /^[a-z0-9-]{1,30}$/.test(c.juego) ? c.juego : null,
    fecha: fecha(c.creado),
    miniatura: segura(c.miniatura),
    url,
  });
}

function videoYoutube(v) {
  const id = v && typeof v.id === "string" && /^[A-Za-z0-9_-]{11}$/.test(v.id) ? v.id : null;
  if (!id) return null;
  return limpio({
    fuente: "youtube",
    titulo: texto(v.titulo, 100) || "Vídeo de VANTS",
    fecha: fecha(v.fecha),
    miniatura: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    url: "https://www.youtube.com/watch?v=" + id,
  });
}

const lista = (items, elegir, max = MAXIMO) =>
  (Array.isArray(items) ? items : []).map(elegir).filter(Boolean).slice(0, max);

// Cuántas cuentas tiene la web nueva. Es una cuenta en D1, sin datos de nadie.
async function contarCuentas(db) {
  try {
    const fila = await db.prepare("SELECT count(*) AS n FROM arena_accounts").first();
    return Number.isInteger(fila?.n) ? fila.n : null;
  } catch {
    return null;
  }
}

export async function leerInicio(env) {
  const [jugadores, directos, clips, youtube, perfiles] = await Promise.all([
    contarCuentas(env.DB),
    leer(env.VANTS_INT, "https://int.vants.cc/directos"),
    leer(env.VANTS_INT, "https://int.vants.cc/clips/comunidad"),
    leer(env.VANTS_INT, "https://vants.cc/api/youtube/ultimos"),
    perfilesDeCanales(env.DB),
  ]);
  if (jugadores === null && !directos && !clips && !youtube) {
    return json({ ok: false, error: "servicio_no_disponible" }, 503);
  }
  const jugadas = clips || youtube
    ? [...lista(clips?.clips, clip), ...lista(youtube?.videos, videoYoutube)].slice(0, MAXIMO)
    : null;
  const cuerpo = {
    ok: true,
    jugadores,
    directos: porCreador(directos, perfiles),
    jugadas,
  };
  return new Response(JSON.stringify(cuerpo), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60" },
  });
}
