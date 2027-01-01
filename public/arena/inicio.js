// La portada de VANTS, con VALORANT por delante: el equipo (la plantilla como ciudad, ciudad.js, y la prueba para entrar) y los
// torneos que organiza (la sala 5v5, el cuadro que se arma y se prueba, cuadro.js, y los abiertos, con el estadio vivo de estadio.js).
// Después, jugadas, directos, VANTS PC y lo de CS2, que sigue en sus secciones. Lee tres rutas en paralelo:
// /api/arena/inicio (jugadores, directos y jugadas), /api/arena/torneos y /api/arena/ranking.
// Cada bloque se pinta cuando llega su fuente; si una falla, ese bloque ofrece «Reintentar». Las cifras solo salen si dicen algo:
// un cero no se anuncia.
import { esc } from './base.js';
import { DISCORD, ciudad } from './ciudad.js';
import { tarjeta } from './torneos.js';
import { estadio } from './estadio.js';
import { montarCuadro, seccionCuadro } from './cuadro.js';

const trazo = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;

const ICONOS = {
  flecha: 'M5 12h14m-6-6 6 6-6 6',
  atras: 'M15 6l-6 6 6 6',
  adelante: 'M9 6l6 6-6 6',
  play: 'M8 5v14l11-7z',
};

// [título, qué es, botón, adónde lleva, dibujo]. Todo es de VANTS.
const COMPETIR = [
  ['Torneos', 'Los de VANTS y los que crea la comunidad.', 'Ver torneos', 'torneos', 'masters'],
  ['Sala 5v5', 'Dos equipos parejos, los mapas por turnos y el cartel.', 'Abrir la sala', 'sala', 'val-sala'],
  ['Equipos', 'Arma el tuyo, con su chat y su página.', 'Ver equipos', 'equipos', 'duo'],
];
const PLATAFORMA = { twitch: 'Twitch', kick: 'Kick' };
const FUENTES = { inicio: '/api/arena/inicio', torneos: '/api/arena/torneos', ranking: '/api/arena/ranking' };
const MAX_DIRECTOS = 6;
const MAX_TORNEOS = 3;

const numero = (n) => n.toLocaleString('es-ES');
const primera = (nombre) => esc([...String(nombre || '?')][0].toUpperCase());
function fecha(iso) {
  const d = new Date(iso ?? '');
  return Number.isFinite(d.getTime())
    ? new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(d)
    : '';
}
const imagen = (src, clase, ancho, alto) =>
  `<img class="${clase}" src="${esc(src)}" alt="" width="${ancho}" height="${alto}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;

const ver = (href, texto) => `<a class="va-in-ver" href="${href}">${texto}${trazo(ICONOS.flecha)}</a>`;
const cabecera = (titulo, texto, enlace = '') => `<div class="va-in-cabeza"><div><h2>${titulo}</h2>${texto ? `<p>${texto}</p>` : ''}</div>${enlace}</div>`;
const cargando = (n, alto) =>
  `<div class="va-in-cargando" aria-busy="true"><div class="va-rk-esqueleto va-in-esqueleto" style="--alto:${alto}px" aria-hidden="true">${'<span></span>'.repeat(n)}</div><p class="va-rk-oculto" role="status">Cargando…</p></div>`;
const vacio = (titulo, texto) => `<div class="va-in-vacio" aria-busy="false"><h3>${titulo}</h3><p>${texto}</p></div>`;
const fallo = (titulo, fuente) =>
  `<div class="va-in-vacio" role="alert" aria-busy="false"><h3>${titulo}</h3><p>Vuelve a intentarlo en un momento.</p>
    <button type="button" class="va-btn" data-reintentar="${fuente}">Reintentar</button></div>`;

// El rango de VALORANT llega por el Discord de VANTS: quien entra con él ya sale en la plantilla.
const ENTRAR_CON_DISCORD = '/auth/discord/start?returnTo=' + encodeURIComponent('/es');
function heroe(usuario) {
  const acciones = usuario.conSesion
    ? '<a class="va-btn va-accent" href="#sala">Abrir una sala 5v5</a><a class="va-btn va-hueco" href="#torneos">Ver torneos</a>'
    : `<a class="va-btn va-accent" href="${ENTRAR_CON_DISCORD}">Entrar con Discord</a><a class="va-btn va-hueco" href="#plantilla">Ver la plantilla</a>`;
  return `<div class="va-in-heroe va-in-entrada">
    <img class="va-in-cielo" src="/ui/val-entrada.webp" alt="" width="2200" height="1228" fetchpriority="high">
    <div class="va-ancho">
      <h1 data-titulo="Equipo y torneos de VALORANT">VANTS juega VALORANT</h1>
      <p>${usuario.conSesion ? `Hola, ${esc(usuario.nick)}. ` : ''}Un equipo hecho en Venezuela y los torneos que organiza. Entra, juega y gánate un puesto.</p>
      <div class="va-in-acciones">${acciones}</div>
      <p class="va-in-cifras" data-bloque="cifras"></p>
    </div>
  </div>`;
}

const competir = () => `<section class="va-in-modos" data-bloque="competir" aria-labelledby="va-in-competir"><div class="va-ancho">
    <header class="va-in-cabeza"><h2 id="va-in-competir">Compite en VALORANT</h2></header>
    <div class="va-in-carteles">${COMPETIR.map(([titulo, texto, boton, ruta, arte]) => `<a class="va-in-modo" href="#${ruta}"><img src="/ui/${arte}.webp" alt="" loading="lazy" decoding="async"><span><b>${titulo}</b><span>${texto}</span><i>${boton}</i></span></a>`).join('')}</div>
  </div></section>`;

const vantsPC = () => `<section class="va-in-eco"><img src="/ui/core.webp" alt="" loading="lazy" decoding="async"><div class="va-ancho">
    <h2>La jugada no se pierde</h2>
    <p>VANTS PC guarda tus mejores momentos mientras juegas. Con una tecla, diciendo «saca clip» o solo, en CS2 y VALORANT.</p>
    <div class="va-in-acciones"><a class="va-btn va-accent" href="/descargas">Descargar VANTS PC</a><a class="va-btn va-hueco" href="#guia">Cómo guardar clips</a></div>
  </div></section>`;
// Un puesto sin dueño: la prueba para el equipo.
const prueba = () => `<section class="va-in-puesto" data-bloque="prueba"><img src="/ui/val-camiseta.webp" alt="" loading="lazy" decoding="async"><div class="va-ancho">
    <h2>Esta camiseta no tiene dueño</h2>
    <p>¿Quieres jugar con VANTS? Elige tu puesto, dinos tu rango y cuándo juegas. El equipo te responde.</p>
    <div class="va-in-acciones"><a class="va-btn va-accent" href="#plantilla?prueba">Pedir una prueba</a></div>
  </div></section>`;
// El estadio de VANTS, vivo, con los torneos abiertos o la invitación a crear el primero.
const sede = () => `<section class="va-in-heroe va-in-sede" data-bloque="torneos" aria-labelledby="va-in-sede"><img class="va-in-cielo" src="/ui/venue.webp" alt="" width="2172" height="724" loading="lazy" decoding="async">
    <div class="va-ancho"><h2 id="va-in-sede">Torneos de VALORANT</h2><div data-cuerpo>${cargando(1, 120)}</div></div></section>`;

function plantilla(usuario) {
  const bloque = (nombre, cabeza, cuerpo) => `<section data-bloque="${nombre}">${cabeza}<div data-cuerpo>${cuerpo}</div></section>`;
  return `<section class="va-in va-lleno" aria-label="Inicio">
    ${heroe(usuario)}
    ${competir()}
    <section class="va-ancho va-in-plantilla" data-bloque="plantilla">${cabecera('La plantilla', 'Cada ventana encendida es alguien que juega VALORANT con VANTS. Toca una torre y mira quién vive ahí.', ver('#plantilla', 'Ver la plantilla'))}
      <div class="va-ci" data-cuerpo>${cargando(1, 420)}</div></section>
    ${prueba()}
    ${seccionCuadro()}
    ${sede()}
    <div class="va-ancho va-in-cuerpo">
      ${bloque('jugadas', cabecera('Jugadas', 'De la comunidad y del canal de VANTS.', ver('#cs2/clips', 'Ver todas')), cargando(1, 300))}
      ${bloque('directos', cabecera('Directos', 'Quien emite desde VANTS sale aquí.'), cargando(2, 74))}
    </div>
    ${vantsPC()}
    <div class="va-in-otras"><div class="va-ancho">
      <section data-bloque="cs2"><h2>¿También juegas CS2?</h2><p>Tu ranking de FACEIT, tus clips y los torneos de CS2 siguen aquí.</p><a class="va-btn" href="#ranking?cs2">Ver el ranking de CS2</a></section>
      <section><h2>¿Llevas una marca o una liga?</h2><p>Sumemos jugadores en los dos lados.</p><a class="va-btn" href="/marcas#contacto">Escribir a VANTS</a></section>
    </div></div>
  </section>`;
}

/* ------------------------------------------------------------------ bloques */

const deValorant = (t) => t.juego === 'valorant';
function cifras({ inicio, torneos, ranking }) {
  const directos = inicio?.directos?.filter((d) => d.enVivo).length;
  const abiertos = [...(torneos?.enCurso ?? []), ...(torneos?.proximos ?? [])].filter(deValorant).length;
  return [
    ['jugadores', ranking?.valorant?.jugadores?.length, 'jugador de VALORANT', 'jugadores de VALORANT'],
    ['directos', directos, 'en directo', 'en directo'],
    ['torneos', abiertos, 'torneo abierto', 'torneos abiertos'],
  ].map(([clave, n, uno, varios]) => (n ? `<span data-cifra="${clave}"><b>${numero(n)}</b> ${n === 1 ? uno : varios}</span>` : '')).join('');
}

function canal(d) {
  const plataforma = PLATAFORMA[d.plataforma] ?? '';
  const detalle = d.enVivo
    ? [`En directo en ${plataforma}`, d.espectadores != null ? `${numero(d.espectadores)} espectadores` : '', d.titulo ? esc(d.titulo) : '']
    : ['Sin directo ahora', plataforma];
  const foto = d.enVivo && d.miniatura
    ? imagen(d.miniatura, 'va-in-canal-foto', 96, 54)
    : `<span class="va-in-canal-foto va-in-inicial" aria-hidden="true">${primera(d.nombre)}</span>`;
  return `<li><a class="va-in-canal" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer"${d.enVivo ? ' data-vivo' : ''}>
    ${foto}
    <span class="va-in-canal-texto"><strong>${esc(d.nombre)}</strong><small>${detalle.filter(Boolean).join(' · ')}</small></span>
    <span class="va-in-ir">${trazo(ICONOS.flecha)}</span>
  </a></li>`;
}

function directos({ inicio }) {
  if (inicio === undefined) return cargando(2, 74);
  if (!inicio?.directos) return fallo('No se pudieron cargar los directos', 'inicio');
  if (!inicio.directos.length) {
    return vacio('Todavía no hay canales', 'Cuando un miembro de VANTS conecte su canal de Twitch o Kick, sus directos saldrán aquí.');
  }
  return `<ul class="va-in-canales" aria-busy="false">${inicio.directos.slice(0, MAX_DIRECTOS).map(canal).join('')}</ul>`;
}

function torneos({ torneos: datos }) {
  if (datos === undefined) return cargando(1, 260);
  if (!datos || !Array.isArray(datos.enCurso) || !Array.isArray(datos.proximos)) {
    return fallo('No se pudieron cargar los torneos', 'torneos');
  }
  const lista = [...datos.enCurso, ...datos.proximos].filter(deValorant).slice(0, MAX_TORNEOS);
  if (!lista.length) {
    return `<div aria-busy="false"><p>No hay ninguno abierto ahora. Crea el tuyo y que se apunte quien quiera.</p>
      <div class="va-in-acciones"><a class="va-btn va-accent" href="#torneos?crear&juego=valorant">Crear un torneo</a><a class="va-btn va-hueco" href="${DISCORD}" target="_blank" rel="noopener noreferrer">Avísame en Discord</a></div></div>`;
  }
  return `<div aria-busy="false"><ul class="va-tn-lista va-in-torneos">${lista.map(tarjeta).join('')}</ul>${ver('#torneos', 'Ver todos los torneos')}</div>`;
}

function jugada(j) {
  const youtube = j.fuente === 'youtube';
  const pie = (youtube ? [fecha(j.fecha)] : [j.autor ? esc(j.autor) : '', fecha(j.fecha)]).filter(Boolean).join(' · ');
  return `<li><a class="va-in-jugada" href="${esc(j.url)}" target="_blank" rel="noopener noreferrer">
    <span class="va-in-jugada-arte">${j.miniatura ? imagen(j.miniatura, '', 320, 400) : ''}</span>
    <span class="va-in-sello">${youtube ? 'YouTube' : 'Clip'}</span>
    <span class="va-in-play" aria-hidden="true">${trazo(ICONOS.play)}</span>
    <span class="va-in-jugada-pie"><strong>${esc(j.titulo)}</strong>${pie ? `<small>${pie}</small>` : ''}</span>
  </a></li>`;
}

function jugadas({ inicio }) {
  if (inicio === undefined) return cargando(1, 300);
  if (!inicio?.jugadas) return fallo('No se pudieron cargar las jugadas', 'inicio');
  const suyas = inicio.jugadas.filter((j) => j.juego !== 'cs2');
  if (!suyas.length) {
    return vacio('Todavía no hay jugadas', 'Los clips que publique la comunidad y los vídeos del canal de VANTS saldrán aquí.');
  }
  return `<div class="va-in-carrusel" aria-busy="false">
    <ul class="va-in-jugadas">${suyas.map(jugada).join('')}</ul>
    <button type="button" class="va-in-flecha" data-mover="-1" aria-label="Ver anteriores">${trazo(ICONOS.atras)}</button>
    <button type="button" class="va-in-flecha" data-mover="1" aria-label="Ver siguientes">${trazo(ICONOS.adelante)}</button>
  </div>`;
}

/* ------------------------------------------------------------------ vista */

const BLOQUES = {
  cifras: cifras,
  directos: directos,
  torneos: torneos,
  jugadas: jugadas,
};
const DEPENDE = {
  inicio: ['cifras', 'directos', 'jugadas'],
  torneos: ['cifras', 'torneos'],
  ranking: ['cifras', 'plantilla'],
};

async function leer(url, signal) {
  const r = await fetch(url, { headers: { Accept: 'application/json' }, signal });
  const d = r.ok ? await r.json() : null;
  if (!d?.ok) throw new Error('datos');
  return d;
}

export function inicio(page, usuario, signal) {
  page.innerHTML = plantilla(usuario);
  estadio(page.querySelector('.va-in-sede'), signal);
  montarCuadro(page, usuario, signal);
  // undefined: cargando · null: falló · objeto: datos
  const estado = { inicio: undefined, torneos: undefined, ranking: undefined };
  const pintar = (bloque) => {
    const caja = page.querySelector(`[data-bloque="${bloque}"]`);
    const destino = caja?.querySelector('[data-cuerpo]') ?? caja;
    if (!destino) return;
    const gente = bloque === 'plantilla' && estado.ranking?.valorant?.jugadores;
    if (gente) return ciudad(destino, gente, signal);
    destino.innerHTML = bloque === 'plantilla' ? (estado.ranking === undefined ? cargando(1, 420) : fallo('No se pudo cargar la plantilla', 'ranking')) : BLOQUES[bloque](estado);
  };
  const cargar = (fuente) => {
    estado[fuente] = undefined;
    DEPENDE[fuente].forEach(pintar);
    leer(FUENTES[fuente], signal)
      .then((d) => (estado[fuente] = d), () => (estado[fuente] = null))
      .then(() => {
        if (!signal.aborted) DEPENDE[fuente].forEach(pintar);
      });
  };
  page.addEventListener(
    'click',
    (ev) => {
      const reintentar = ev.target.closest('[data-reintentar]');
      if (reintentar) cargar(reintentar.dataset.reintentar);
      const mover = ev.target.closest('[data-mover]');
      const lista = mover?.parentElement.querySelector('.va-in-jugadas');
      if (lista) lista.scrollBy({ left: Number(mover.dataset.mover) * lista.clientWidth * 0.8, behavior: 'smooth' });
    },
    { signal },
  );
  Object.keys(FUENTES).forEach(cargar);
}
