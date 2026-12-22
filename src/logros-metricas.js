// Lo que se cuenta para los logros. Cuentas puras: src/logros.js reúne los datos y aquí se convierten en métricas, las que
// nombra cada logro en public/arena/logros-catalogo.js.
import { GRUPOS, LOGROS, MAPAS } from "../public/arena/logros-catalogo.js";
import secretos from "./logros-secretos.js";

const DIA = 86400000;
const ZONA = -4 * 3600000; // los días y las madrugadas, con la hora de Venezuela
const ANIO = 365.25 * DIA;
const FIN_2026 = Date.parse("2027-01-01T04:00:00Z");
const PARTIDAS_MEDIA = 20; // con menos, un porcentaje de FACEIT no dice nada
const RONDAS = { equipo: 12, pareja: 8 }; // las que se ganan antes de ir a la prórroga

// De FACEIT, tal cual: métrica → campo suyo.
const DIRECTAS = {
  nivel: "nivel", elo: "elo", bajas: "kills", cabezas: "headshots", asistencias: "asistencias", mvps: "mvps",
  dobles: "dobles", triples: "triples", cuatros: "quadros", aces: "aces", unoContraUno: "clutch_1v1", unoContraDos: "clutch_1v2",
  entradas: "entry", maxBajas: "max_kills", maxAdr: "max_adr", maxCabeza: "max_hs", cuchillo: "cuchillo", zeus: "zeus",
  cegados: "flashes", danoGranadas: "utilidad", francotirador: "sniper", pistola: "pistola",
};

const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const si = (v) => (v ? 1 : 0);
const contar = (lista, cumple) => lista.reduce((t, x) => t + si(cumple(x)), 0);
const distintos = (lista) => new Set(lista).size;
const local = (p) => p.ms + ZONA;
const diaDe = (p) => Math.floor(local(p) / DIA);

// La vez que más seguidas hubo.
function seguidas(lista, cumple) {
  let mejor = 0;
  let van = 0;
  for (const x of lista) {
    van = cumple(x) ? van + 1 : 0;
    mejor = Math.max(mejor, van);
  }
  return mejor;
}
function semanasSeguidas(dias) {
  const semanas = [...new Set(dias.map((d) => Math.floor((d + 3) / 7)))].sort((a, b) => a - b);
  return semanas.length ? 1 + seguidas(semanas.slice(1).map((s, i) => s - semanas[i]), (salto) => salto === 1) : 0;
}

const enProrroga = (p) => {
  const limite = RONDAS[p.modo ?? "equipo"];
  return !!limite && Math.min(p.propias, p.rivales) >= limite && Math.max(p.propias, p.rivales) > limite + 1;
};

function contarSecretos(partidas) {
  const porDia = new Map();
  for (const p of partidas) porDia.set(diaDe(p), [...(porDia.get(diaDe(p)) ?? []), p]);
  const dias = [...porDia.values()];
  const cuando = (p) => new Date(local(p));
  const fecha = (p) => `${cuando(p).getUTCMonth() + 1}-${cuando(p).getUTCDate()}`;
  let derrotas = 0;
  const remonta = partidas.some((p) => {
    const ya = p.victoria && derrotas >= 5;
    derrotas = p.victoria === false ? derrotas + 1 : 0;
    return ya;
  });
  return {
    lechuza: partidas.some((p) => [3, 4].includes(cuando(p).getUTCHours())),
    maraton: dias.some((d) => d.length >= 8),
    "dia-perfecto": dias.some((d) => d.length >= 5 && d.every((p) => p.victoria)),
    "cinco-mapas": dias.some((d) => distintos(d.map((p) => p.mapa)) >= 5),
    "mismo-mapa": partidas.length >= 5 && seguidas(partidas.slice(1).map((p, i) => p.mapa === partidas[i].mapa), Boolean) >= 4,
    regreso: partidas.some((p, i) => i > 0 && p.ms - partidas[i - 1].ms >= 30 * DIA),
    "contra-viento": remonta,
    "empate-personal": partidas.some((p) => p.bajas >= 15 && p.bajas === p.muertes),
    "apoyo-moral": partidas.some((p) => p.victoria && p.bajas === 0),
    "perder-asi": partidas.some((p) => p.victoria === false && p.bajas >= 30),
    "no-quiero-irme": dias.some((d) => contar(d, enProrroga) >= 2),
    "martes-trece": partidas.some((p) => p.victoria && cuando(p).getUTCDay() === 2 && cuando(p).getUTCDate() === 13),
    nochebuena: partidas.some((p) => fecha(p) === "12-24"),
    "primer-dia": partidas.some((p) => fecha(p) === "1-1"),
  };
}

// Lo que hizo un equipo en un torneo, a partir de sus llaves ({ ronda, a, b, puntosA, puntosB, estado, ganador }).
export function resumirCopa(llaves, equipo) {
  const mias = llaves.filter((l) => l.estado === "final" && (l.a === equipo || l.b === equipo));
  const gana = (l) => l.ganador === (l.a === equipo ? "a" : "b");
  const en = (...rondas) => mias.some((l) => rondas.includes(l.ronda));
  const titulo = mias.some((l) => l.ronda === "f" && gana(l));
  // Con marcadores de hasta tres, lo que se apunta son mapas; con más, las rondas del único mapa.
  const mapasPerdidos = (l) => (Math.max(l.puntosA, l.puntosB) <= 3 ? (l.a === equipo ? l.puntosB : l.puntosA) : si(!gana(l)));
  const invicto = titulo && mias.every(gana);
  return {
    jugada: mias.length > 0,
    ganadas: contar(mias, gana),
    semifinal: en("s", "f"),
    podio: en("f", "lf"),
    final: en("f"),
    titulo,
    invicto,
    sinMapas: invicto && mias.every((l) => l.puntosA !== null && l.puntosB !== null && mapasPerdidos(l) === 0),
  };
}

// Todas las métricas menos las de la vitrina. Lo que no se sabe cuenta como cero.
// · faceit: los totales de su cuenta. recientes: sus partidas guardadas, con bajas y muertes.
// · jugar: las terminadas en Jugar. rivales, companeros, invitados y salas: con quién las jugó.
export function medir({
  faceit = {}, recientes = [], jugar = [], rivales = [], companeros = 0, invitados = 0, salas = [], copas = [], propuestos = 0,
  perfil = {}, cuentas = {}, equipos = {}, creditos = {}, recompensas = {}, clips = 0, difusiones = {}, desde = null, memoria = {}, ahora = Date.now(),
} = {}) {
  const ordenar = (lista) => lista.map((p) => ({ ...p, ms: Date.parse(p.fecha) })).filter((p) => !Number.isNaN(p.ms)).sort((a, b) => a.ms - b.ms);
  const partidas = ordenar([...recientes, ...jugar]);
  const enJugar = ordenar(jugar);
  const ganadas = partidas.filter((p) => p.victoria);
  const dias = partidas.map(diaDe);

  const enMapa = (mapa, que) => n(faceit[`mapa_${mapa}_${que}`]);
  const victoriasEn = Object.fromEntries(Object.keys(MAPAS).map((m) => [m, enMapa(m, "victorias") + contar(enJugar, (p) => p.victoria && p.mapa === m)]));
  const jugadasEn = Object.keys(MAPAS).filter((m) => enMapa(m, "partidas") || partidas.some((p) => p.mapa === m));

  const jugadas = copas.filter((c) => c.jugada).sort((a, b) => String(a.inicio).localeCompare(String(b.inicio)));
  const cuantas = (que) => contar(jugadas, (c) => c[que]);
  const juntos = salas.reduce((t, s) => t + s.partidas, 0);
  const anfitrion = salas.reduce((t, s) => t + (s.lider ? s.partidas : 0), 0);
  const medias = n(faceit.partidas) >= PARTIDAS_MEDIA;
  const alta = Date.parse(memoria.alta);
  const registro = Date.parse(typeof desde === "string" ? desde.replace(" ", "T") : NaN);

  return {
    ...Object.fromEntries(Object.entries(DIRECTAS).map(([metrica, campo]) => [metrica, n(faceit[campo])])),
    partidas: n(faceit.partidas) + enJugar.length,
    victorias: n(faceit.victorias) + contar(enJugar, (p) => p.victoria),
    racha: Math.max(n(faceit.mejor_racha), seguidas(enJugar, (p) => p.victoria), seguidas(partidas, (p) => p.victoria)),
    rachaActiva: Math.max(n(faceit.racha), seguidas(enJugar, (p) => p.victoria)),
    cabezaMedia: medias ? n(faceit.hs) : 0,
    kd: medias ? n(faceit.kd) : 0,
    adr: medias ? n(faceit.adr) : 0,

    modosGanados: distintos(enJugar.filter((p) => p.victoria).map((p) => p.modo)),
    parejas: contar(enJugar, (p) => p.modo === "pareja"),
    deEquipo: contar(enJugar, (p) => p.modo === "equipo"),
    regiones: distintos(enJugar.map((p) => p.region)),
    cerradas: enJugar.length,
    reportes: contar(enJugar, (p) => p.reporto),

    aCero: contar(ganadas, (p) => p.rivales === 0),
    mapasACero: distintos(ganadas.filter((p) => p.rivales === 0).map((p) => p.mapa)),
    justas: contar(ganadas, (p) => p.propias - p.rivales <= 2),
    prorrogas: contar(ganadas, enProrroga),
    sinMorir: contar(ganadas, (p) => p.muertes === 0),
    rachaPositiva: seguidas(partidas.filter((p) => p.bajas !== undefined), (p) => p.bajas > p.muertes),

    ...Object.fromEntries(Object.entries(victoriasEn).map(([m, v]) => ["mapa:" + m, v])),
    mapasJugados: jugadasEn.length,
    mapasGanados: contar(Object.values(victoriasEn), (v) => v > 0),
    mejorMapa: Math.max(...Object.values(victoriasEn)),

    eloGanado: memoria.eloBase && faceit.elo ? n(faceit.elo - memoria.eloBase) : 0,
    recuperado: si(memoria.bajo && n(faceit.nivel) >= memoria.nivelMax),

    rivalesVencidos: contar(rivales, (r) => r.ganadas > 0),
    mismoRival: Math.max(0, ...rivales.map((r) => r.ganadas)),
    revanchas: contar(rivales, (r) => r.revancha),
    companeros,
    enGrupo: juntos,
    anfitrion,
    invitados,
    deInvitado: juntos - anfitrion,
    repetidas: salas.reduce((t, s) => t + s.partidas - 1, 0),

    copas: jugadas.length,
    eliminatorias: jugadas.reduce((t, c) => t + c.ganadas, 0),
    semifinales: cuantas("semifinal"),
    podios: cuantas("podio"),
    finales: cuantas("final"),
    titulos: cuantas("titulo"),
    invicto: cuantas("invicto"),
    sinMapas: cuantas("sinMapas"),
    titulosSeguidos: seguidas(jugadas, (c) => c.titulo),
    organizados: propuestos,

    dias: distintos(dias),
    semanas: semanasSeguidas(dias),
    bono: n(creditos.racha),
    anios: Number.isNaN(registro) ? 0 : Math.max(0, Math.floor((ahora - registro) / ANIO)),
    pionero: si(alta < FIN_2026),

    presentado: si(perfil.correo) + si(perfil.foto) + si(perfil.redes),
    redes: n(perfil.redes),
    fondo: si(perfil.portada),
    frase: si(perfil.frase),
    fichaCompleta: si(perfil.foto && perfil.redes && perfil.portada && perfil.frase && perfil.pais),
    diasDeChat: n(perfil.diasDeChat),
    amigos: n(perfil.amigos),
    discord: si(cuentas.discord),
    cuentas: n(cuentas.total),
    creditos: si(creditos.ganados),
    equiposCreados: n(equipos.creados),
    plantilla: n(equipos.plantilla),
    clips: n(clips),
    clipsPremiados: n(recompensas.clips),
    directosMes: n(difusiones.directos),
    espectadores: n(difusiones.espectadores),

    ...Object.fromEntries(Object.entries(contarSecretos(partidas)).map(([id, ya]) => ["secreto:" + id, si(ya)])),
  };
}

// Los logros que se consiguen con otros logros. `niveles`: Map de id → nivel alcanzado.
const EN_VITRINA = new Set(GRUPOS.find((g) => g.id === "vitrina").logros.map((l) => l.id));
export function vitrina(niveles) {
  const tiene = (l) => (niveles.get(l.id) ?? 0) > 0;
  const demas = [...LOGROS, ...secretos].filter((l) => !EN_VITRINA.has(l.id) && tiene(l));
  return {
    logros: demas.length,
    legendarios: contar(demas, (l) => l.niveles.slice(0, niveles.get(l.id)).some((x) => x.rareza === "legendario")),
    secretos: contar(secretos, tiene),
    ...Object.fromEntries(GRUPOS.map((g) => ["grupo:" + g.id, si(g.logros.every(tiene))])),
  };
}

export const METRICAS = new Set([...Object.keys(medir()), ...Object.keys(vitrina(new Map()))]);

// Cuántos niveles de un logro cubren esas métricas.
export const alcanzado = (logro, metricas) => contar(logro.niveles, (x) => (metricas[logro.metrica] ?? 0) >= x.meta);
