// Lo que se enseña en la ficha de un jugador y no está en D1: sus redes, FACEIT, Fortnite, equipos y clips, de vants-integraciones, y las
// copas que ha organizado, de `vants`. Contestan despacio (o no contestan), así que lo último que dijeron se guarda con su
// ficha (`arena_fichas.publico`) y se enseña mientras se vuelve a preguntar (src/fichas.js).
import { esPais } from "../public/arena/paises.js";
import { logo, plantillaDe } from "./equipos.js";
import { clip, clipAllstar, leer as leerServicio, porFecha } from "./highlights.js";
import { cuadroDe } from "./torneo.js";
import { leerLista, texto } from "./torneos.js";
import { jugadorConSesion } from "./yo.js";

const INT = "https://int.vants.cc";
const CLIPS = 12;
const EQUIPOS = 12;
const COPAS_NUEVAS = 6; // cuadros que se miran cada vez
const RANGOS = 6; // modos de Fortnite

export const lista = (v) => (Array.isArray(v) ? v : []);
export const numero = (v, max = 1e9) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
export const limpio = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));

// Cada red con su página oficial. La cuenta vinculada manda sobre la que escribió a mano.
const REDES = {
  steam: { host: "steamcommunity.com" },
  faceit: { host: "www.faceit.com" },
  twitch: { host: "www.twitch.tv", con: (u) => "https://www.twitch.tv/" + u },
  kick: { host: "kick.com", con: (u) => "https://kick.com/" + u },
  youtube: { host: "www.youtube.com", con: (u) => "https://www.youtube.com/@" + u },
  x: { host: "x.com", con: (u) => "https://x.com/" + u },
  tiktok: { host: "www.tiktok.com", con: (u) => "https://www.tiktok.com/@" + u },
  instagram: { host: "www.instagram.com", con: (u) => "https://www.instagram.com/" + u },
};
function pagina(red, url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    const suyo = REDES[red].host.replace(/^www\./, "");
    if (u.protocol !== "https:" || u.username || u.password || u.port || !(host === suyo || (red === "x" && host === "twitter.com") || (red === "youtube" && host === "youtu.be"))) return null;
    return u.pathname.length > 1 && u.href.length <= 200 ? u.href : null;
  } catch {
    return null;
  }
}
export function redesDe(perfil) {
  const cuentas = lista(perfil?.cuentas);
  const redes = [];
  for (const red of Object.keys(REDES)) {
    const c = cuentas.find((x) => x && x.plataforma === red);
    const vinculada = c && pagina(red, c.url);
    if (vinculada) {
      redes.push({ red, usuario: texto(c.handle, 40) ?? red, url: vinculada, verificada: true });
      continue;
    }
    const v = texto(perfil?.redes?.[red], 120);
    if (!v || !REDES[red].con) continue;
    const usuario = v.replace(/^@/, "");
    const url = /^[\p{L}\p{N}_.-]{1,60}$/u.test(usuario) ? REDES[red].con(encodeURIComponent(usuario)) : pagina(red, v);
    if (url) redes.push({ red, usuario: /^https:/.test(v) ? decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() ?? red).slice(0, 40) : v.slice(0, 40), url });
  }
  return redes;
}

export async function perfilPublico(env, pid, espera = 6000) {
  try {
    const r = await env.VANTS_INT.fetch(new Request(`${INT}/u/${pid}`, { headers: { Accept: "application/json" }, redirect: "manual", signal: AbortSignal.timeout(espera) }));
    if (r.status === 404) return { perfil: null, responde: true };
    const d = r.ok ? await r.json() : null;
    return { perfil: d?.ok === true && d.perfil ? d.perfil : null, responde: d?.ok === true };
  } catch {
    return { perfil: null, responde: false };
  }
}

function faceitDe(f) {
  const nick = texto(f?.nick, 40);
  if (!nick) return null;
  return {
    nick, nivel: numero(f.nivel, 10), elo: numero(f.elo, 10000), partidas: numero(f.partidas), victorias: numero(f.winrate, 100), kd: numero(f.kd, 100),
    url: "https://www.faceit.com/es/players/" + encodeURIComponent(nick),
  };
}

// Su Fortnite, si ha vinculado Epic Games: el rango de la temporada en cada modo y lo que lleva jugado. Quien no deja ver sus
// estadísticas (o no tiene) tampoco enseña el rango. Lo que no conteste se queda como estaba.
const SIN_CIFRAS = new Set(["privadas", "sin_datos", "sin_partidas"]);
const rangoDe = (r) => {
  const modo = texto(r?.modo, 40);
  const rango = texto(r?.rango, 40);
  return modo && rango ? limpio({ modo, rango, mejor: texto(r.mejor, 40), progreso: numero(r.progreso, 100), puesto: numero(r.puesto) }) : null;
};
async function fortniteDe(env, pid, f, antes) {
  if (!f) return null;
  const nick = texto(f.nombre, 40);
  if (SIN_CIFRAS.has(f.error_stats)) return limpio({ nick, oculto: true });
  const s = f.stats;
  const d = await leerServicio(env.VANTS_INT, `${INT}/epic/rangos?pid=${pid}`);
  return limpio({
    nick,
    rangos: Array.isArray(d?.rangos) ? d.rangos.map(rangoDe).filter(Boolean).slice(0, RANGOS) : antes?.rangos,
    cifras: s
      ? limpio({ partidas: numero(s.partidas), victorias: numero(s.victorias), porciento: numero(s.winrate, 100), kd: numero(s.kd, 1000), bajas: numero(s.kills), top10: numero(s.top10) })
      : antes?.cifras,
  });
}
const equipoDe = (e) => {
  const slug = typeof e?.slug === "string" && /^[a-z0-9][a-z0-9-]{0,47}$/.test(e.slug) ? e.slug : null;
  const nombre = texto(e?.nombre, 40);
  return slug && nombre
    ? limpio({ slug, nombre, tag: texto(e.tag, 6), juego: /^[a-z0-9-]{1,30}$/.test(e.juego) ? e.juego : null, logo: logo(e.logo_url, slug), rol: texto(e.rol, 24) })
    : null;
};

// Sus equipos, cada uno una vez: en el de VANTS se puede estar por el cargo oficial, que va primero, y por la plantilla.
async function equiposDe(env, perfil, antes) {
  const suyos = [...new Map(lista(perfil?.equipos).map(equipoDe).filter(Boolean).reverse().map((e) => [e.slug, e])).values()].reverse().slice(0, EQUIPOS);
  return Promise.all(
    suyos.map(async (e) => {
      const p = await plantillaDe(env, e.slug);
      const { miembros, paises } = p ? { miembros: p.jugadores.length, paises: p.paises } : lista(antes).find((a) => a.slug === e.slug) ?? {};
      return limpio({ ...e, miembros, paises });
    }),
  );
}

// Las copas que ha organizado y están publicadas, de la más nueva a la más vieja. Sin respuesta, las de antes.
async function copasDe(env, organizadas, antes) {
  if (!organizadas.size) return [];
  const listas = await Promise.all(["upcoming", "ongoing", "archive"].map((estado) => leerLista(env, estado)));
  if (listas.every((l) => l === null)) return lista(antes);
  return listas.flatMap((l) => l ?? []).filter((t) => organizadas.has(t.slug)).sort((a, b) => String(b.empieza).localeCompare(String(a.empieza)));
}

// Quién ganó cada una de las terminadas y qué equipos la jugaron. Lo que ya se sabe está en D1.
async function resultadosDe(env, copas) {
  const terminadas = copas.filter((c) => c.estado === "finished" || c.estado === "archive").map((c) => c.slug);
  if (!terminadas.length) return new Map();
  const { results } = await env.DB.prepare("SELECT slug, campeon, equipos FROM arena_copas WHERE slug IN (SELECT value FROM json_each(?))").bind(JSON.stringify(terminadas)).all();
  const sabidas = new Map(results.map((f) => [f.slug, { campeon: f.campeon, equipos: JSON.parse(f.equipos) }]));
  const nuevas = await Promise.all(
    terminadas.filter((slug) => !sabidas.has(slug)).slice(0, COPAS_NUEVAS).map(async (slug) => {
      const cuadro = await cuadroDe(env, null, slug);
      const final = cuadro?.llaves.find((l) => l.ronda === "f" && l.ganador);
      return cuadro && [slug, { campeon: final?.[final.ganador] ?? null, equipos: cuadro.equipos }];
    }),
  );
  const conGanador = nuevas.filter((n) => n?.[1].campeon);
  if (conGanador.length) {
    await env.DB.batch(conGanador.map(([slug, r]) => env.DB.prepare("INSERT OR IGNORE INTO arena_copas (slug, campeon, equipos) VALUES (?, ?, ?)").bind(slug, r.campeon, JSON.stringify(r.equipos))));
  }
  return new Map([...sabidas, ...nuevas.filter(Boolean)]);
}

// Sus copas con su campeón, y lo que suman: { copas, organizador }.
async function organizadorDe(env, copas) {
  const resultados = await resultadosDe(env, copas);
  const contar = (nombres) => nombres.reduce((m, n) => m.set(n, (m.get(n) ?? 0) + 1), new Map());
  const jugaron = contar([...resultados.values()].flatMap((r) => [...new Set(r.equipos)]));
  const campeones = contar([...resultados.values()].map((r) => r.campeon).filter(Boolean));
  const repartido = new Map();
  for (const c of copas) if (c.premio && resultados.get(c.slug)?.campeon) repartido.set(c.premio.moneda, (repartido.get(c.premio.moneda) ?? 0) + c.premio.valor);
  return {
    copas: copas.map((c) => limpio({ ...c, campeon: resultados.get(c.slug)?.campeon })),
    organizador: copas.length
      ? limpio({
          copas: copas.length, ultima: copas.find((c) => resultados.has(c.slug))?.empieza, equipos: jugaron.size,
          repiten: jugaron.size ? Math.round(([...jugaron.values()].filter((n) => n > 1).length / jugaron.size) * 100) : 0,
          repartido: [...repartido].map(([moneda, valor]) => ({ valor, moneda })), ganadores: campeones.size,
          salon: [...campeones].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([nombre, n]) => ({ nombre, copas: n })),
        })
      : null,
  };
}

export const canalDe = (redes) => {
  const c = redes.find((r) => r.verificada && (r.red === "twitch" || r.red === "kick"));
  return c ? { red: c.red, usuario: c.usuario, url: c.url } : null;
};
export function paisDe(perfil) {
  const pais = String(perfil?.faceit?.pais ?? "").toUpperCase();
  return esPais(pais) ? pais : null;
}

// Si lo guardado de un jugador ya basta para enseñar su ficha.
export const estaCompleta = (publico) => ["cuando", "redes", "equipos", "clips", "copas"].every((k) => publico[k] !== undefined);

// Lo que se sabe de él ahora: { publico, perfil, responde }. `antes` es lo guardado, y lo que no conteste se queda como estaba;
// `arena`, la promesa de lo suyo en D1, que dice qué copas ha organizado.
export async function preguntar(env, pid, antes, arena) {
  const [{ perfil, responde }, allstar, suyas] = await Promise.all([
    perfilPublico(env, pid, 9000), leerServicio(env.VANTS_INT, `${INT}/allstar/comunidad?pid=${pid}`), arena.then(async (a) => organizadorDe(env, await copasDe(env, a.organizadas, antes.copas))),
  ]);
  const deAllstar = allstar ? lista(allstar.clips).map(clipAllstar) : lista(antes.clips).filter((c) => c.fuente === "allstar");
  const subidos = responde ? lista(perfil?.clips).map(clip) : lista(antes.clips).filter((c) => c.fuente !== "allstar");
  const clips = responde || allstar || antes.clips ? [...subidos, ...deAllstar].filter(Boolean).sort(porFecha).slice(0, CLIPS) : undefined;
  if (!responde) return { publico: limpio({ ...antes, ...suyas, clips }), perfil: null, responde };
  const redes = redesDe(perfil);
  const [equipos, fortnite] = await Promise.all([equiposDe(env, perfil, antes.equipos), fortniteDe(env, pid, perfil?.fortnite, antes.fortnite)]);
  const publico = limpio({
    desde: /^\d{4}-\d{2}-\d{2}/.test(perfil?.desde) ? perfil.desde.slice(0, 10) : antes.desde, pais: paisDe(perfil), creador: canalDe(redes), nivel: numero(perfil?.faceit?.nivel, 10) || null,
    redes: redes.map(({ verificada, ...r }) => r), faceit: faceitDe(perfil?.faceit), fortnite, equipos, clips, ...suyas,
    cuando: new Date().toISOString(),
  });
  return { publico, perfil, responde };
}

// Lo que alguien quita de su cuenta deja de salir ya: se borra de lo guardado, y al abrir su ficha se vuelve a preguntar.
// Lo que ha pedido ya está hecho, así que si esto falla no se le dice nada: en un minuto se pone al día solo.
export async function olvidarGuardado(request, env, ...campos) {
  try {
    const { sub } = await jugadorConSesion(request, env);
    await env.DB.prepare(`UPDATE arena_fichas SET publico = json_remove(publico, ${campos.map((c) => `'$.${c}'`).join(", ")}) WHERE pid IN (SELECT pid FROM arena_accesos WHERE sub = ?)`).bind(sub).run();
  } catch (e) {
    console.error("arena ficha: olvidar", (e && e.message) || e);
  }
}
