// GET /api/arena/recompensas — lo público de Recompensas en la Arena:
// - Los sorteos que publica VANTS: eventos de tipo «sorteo» de vants-integraciones (/eventos?todos=1,
//   binding VANTS_INT), en próximos y finalizados, con solo lo que se pinta (sin quién los creó).
// - La tabla de créditos de VANTS. Integraciones solo la da con sesión (/recompensas y /creditos),
//   así que aquí va una copia de sus reglas: PREMIOS, CLIPS_DIA de
//   integraciones/src/recompensas.js, y el bono diario por plan y racha de integraciones/src/creditos.js
//   (repo VANTSGAMES/VANTS-web). Si cambian allí, se cambian aquí.
// Lo de cada cuenta (créditos, racha, recompensas cobradas) va por /api/arena/cuenta/* con sesión.
// No se pasan cookies, cabeceras ni parámetros del cliente. Nada de logros ni insignias antiguos.
import { MARCA, publicarNumeros, tickets } from "./tickets.js";
import { PREMIOS, RIVALES } from "./carrera.js";

const MAXIMO = 12;

const REGLAS = {
  premios: [
    { motivo: "inscripcion", creditos: 20 }, // equipo confirmado en un torneo (a quien lo inscribe)
    { motivo: "partido", creditos: 10 }, // cada partido de torneo ganado
    { motivo: "finalista", creditos: 100 }, // perder la final
    { motivo: "campeon", creditos: 250 }, // ganar la final
    { motivo: "clip", creditos: 5 }, // clip publicado
  ],
  clipsDia: 3,
  carrera: { creditos: PREMIOS, rivales: RIVALES }, // la única que no es una copia: es de src/carrera.js
  // Bono diario: de 10 (Gratis) a 50 (Socio) según el plan, +2 por cada día de racha hasta +12.
  bono: { minimo: 10, maximo: 50, racha: 2, rachaMaxima: 12 },
};

const texto = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const fecha = (v) => {
  const ms = typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) ? Date.parse(v) : NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};

function sorteo(e) {
  const id = typeof e.id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(e.id) ? e.id : null;
  const titulo = texto(e.titulo, 120);
  const empieza = fecha(e.empieza);
  if (!id || !titulo || !empieza) return null;
  const enlace = typeof e.url === "string" && e.url.length <= 400 && /^https:\/\/[^\s"'<>]+$/.test(e.url) ? e.url : null;
  const salida = {
    id,
    titulo,
    juego: typeof e.juego === "string" && /^[a-z0-9-]{1,30}$/.test(e.juego) ? e.juego : null,
    descripcion: texto(e.descripcion, 240),
    lugar: texto(e.lugar, 80),
    empieza,
    termina: fecha(e.termina),
    enlace,
  };
  const marca = MARCA.exec(salida.descripcion ?? '');
  if (marca && salida.termina && salida.termina > empieza) {
    salida.tickets = Number(marca[1]);
    salida.descripcion = salida.descripcion.slice(marca[0].length) || null;
  }
  return Object.fromEntries(Object.entries(salida).filter(([, v]) => v !== null));
}

// Todos los eventos de la comunidad (los últimos 200) tal como los da integraciones, o null si falla.
// También los lee Novedades (src/novedades.js).
export async function leerEventos(env) {
  try {
    const r = await env.VANTS_INT.fetch(
      new Request("https://int.vants.cc/eventos?todos=1", {
        headers: { Accept: "application/json" },
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
      }),
    );
    if (!r.ok) return null;
    const datos = await r.json();
    return datos && datos.ok === true && Array.isArray(datos.eventos) ? datos.eventos : null;
  } catch {
    return null;
  }
}

async function publicados(env) {
  const eventos = await leerEventos(env);
  return eventos?.filter(e => e && String(e.tipo ?? '').trim().toLowerCase() === 'sorteo')
    .map(sorteo).filter(Boolean) ?? null;
}

export const atenderTickets = (request,env,accion) => tickets(request,env,accion,publicados);

async function leerSorteos(env) {
  const eventos = await publicados(env);
  if (!eventos) return null;
  const ahora = Date.now();
  const proximos = [], finalizados = [];
  for (const s of eventos) {
    (Date.parse(s.termina ?? s.empieza) <= ahora ? finalizados : proximos).push(s);
  }
  proximos.sort((a, b) => a.empieza.localeCompare(b.empieza));
  finalizados.sort((a, b) => b.empieza.localeCompare(a.empieza));
  const visibles = { proximos: proximos.slice(0, MAXIMO), finalizados: finalizados.slice(0, MAXIMO) };
  await publicarNumeros(env.DB, [...visibles.proximos,...visibles.finalizados], ahora);
  return visibles;
}

export async function leerRecompensas(env) {
  const sorteos = await leerSorteos(env);
  return new Response(JSON.stringify({ ok: true, sorteos, ...REGLAS }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": sorteos && !sorteos.proximos.some(s => s.tickets) ? "public, max-age=60" : "no-store",
    },
  });
}
