// La portada de VANTS: el estadio sobre el valle de Caracas (estadio.js lo mueve); lo que se hace aquí (torneos, los que creas tú y
// tu equipo); el cuadro que se arma y se prueba (cuadro.js); torneos,
// rankings, jugadas y directos; y, al final, el ecosistema y lo que queda fuera: la partida suelta, en Overskill (plataformas.js),
// y la puerta para otras plataformas. Lee tres rutas en paralelo:
// /api/arena/inicio (jugadores, directos y jugadas), /api/arena/torneos y /api/arena/ranking.
// Cada bloque se pinta cuando llega su fuente; si una falla, ese bloque ofrece «Reintentar». Las cifras solo salen si dicen algo:
// un cero no se anuncia.
import { esc } from './base.js';
import { ENTRAR_CON_STEAM, STEAM_ICONO } from './invitado.js';
import { alSalir, salida } from './plataformas.js';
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
  ['Torneos', 'Los que organiza VANTS, de CS2 y VALORANT.', 'Ver torneos', 'torneos', 'team'],
  ['1v1', 'Crea el tuyo y que se apunte quien se atreva.', 'Crear un torneo', 'torneos?crear', 'vs'],
  ['Equipos', 'Arma el tuyo, con su chat y su página.', 'Ver equipos', 'equipos', 'duo'],
];
const PLATAFORMA = { twitch: 'Twitch', kick: 'Kick' };
const FUENTES = { inicio: '/api/arena/inicio', torneos: '/api/arena/torneos', ranking: '/api/arena/ranking' };
const MAX_DIRECTOS = 6;
const MAX_TORNEOS = 3;
const MAX_RANKING = 10;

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

function heroe(usuario) {
  const acciones = usuario.conSesion
    ? '<a class="va-btn va-accent" href="#torneos">Ver torneos</a><a class="va-btn va-hueco" href="#torneos?crear">Crear un torneo</a>'
    : `<a class="va-btn va-accent" href="${ENTRAR_CON_STEAM}">${STEAM_ICONO}<span>Entrar con Steam</span></a><a class="va-btn va-hueco" href="#ranking">Mirar sin cuenta</a>`;
  return `<div class="va-in-heroe">
    <img class="va-in-cielo" src="/ui/venue.webp" alt="" width="2172" height="724" fetchpriority="high">
    <div class="va-ancho">
      <h1 data-titulo="Compite en CS2 y VALORANT">Hecho en Venezuela</h1>
      <p>${usuario.conSesion ? `Hola, ${esc(usuario.nick)}. ` : ''}Tu equipo, tus torneos y tus jugadas de CS2 y VALORANT, en un solo sitio.</p>
      <div class="va-in-acciones">${acciones}</div>
      <p class="va-in-cifras" data-bloque="cifras"></p>
    </div>
  </div>`;
}

const competir = () => `<section class="va-in-modos" data-bloque="competir" aria-labelledby="va-in-competir"><div class="va-ancho">
    <header class="va-in-cabeza"><h2 id="va-in-competir">Compite en VANTS</h2></header>
    <div class="va-in-carteles">${COMPETIR.map(([titulo, texto, boton, ruta, arte]) => `<a class="va-in-modo" href="#${ruta}"><img src="/ui/${arte}.webp" alt="" loading="lazy" decoding="async"><span><b>${titulo}</b><span>${texto}</span><i>${boton}</i></span></a>`).join('')}</div>
  </div></section>`;

const ecosistema = () => `<section class="va-in-eco"><img src="/ui/core.webp" alt="" loading="lazy" decoding="async"><div class="va-ancho">
    <h2>La jugada no se pierde</h2>
    <p>VANTS PC guarda tus mejores momentos mientras juegas. Con una tecla, diciendo «saca clip» o solo, en CS2 y VALORANT.</p>
    <div class="va-in-acciones"><a class="va-btn va-accent" href="/descargas">Descargar VANTS PC</a><a class="va-btn va-hueco" href="#ecosistema">Ver el ecosistema</a></div>
  </div></section>`;
// Sin nada que enseñar todavía, la copa espera: qué es y qué se puede hacer.
const vitrina = (titulo, texto, boton) => `<div class="va-in-vitrina" aria-busy="false"><img src="/ui/masters.webp" alt="" loading="lazy" decoding="async"><div><h3>${titulo}</h3><p>${texto}</p>${boton}</div></div>`;

function plantilla(usuario) {
  const bloque = (nombre, cabeza, cuerpo) => `<section data-bloque="${nombre}">${cabeza}<div data-cuerpo>${cuerpo}</div></section>`;
  return `<section class="va-in va-lleno" aria-label="Inicio">
    ${heroe(usuario)}
    ${competir()}
    ${seccionCuadro()}
    <div class="va-ancho va-in-cuerpo">
      ${bloque('torneos', cabecera('Torneos', '', ver('#torneos', 'Ver torneos')), cargando(1, 260))}
      <div class="va-in-dos va-in-rankings">
        ${bloque('ranking-cs2', cabecera('CS2', 'Por ELO de FACEIT.', ver('#ranking', 'Ver ranking completo')), cargando(4, 54))}
        ${bloque('ranking-valorant', cabecera('VALORANT', 'Por rango competitivo.', ver('#ranking?valorant', 'Ver ranking completo')), cargando(4, 54))}
      </div>
      ${bloque('jugadas', cabecera('Jugadas', 'De la comunidad y del canal de VANTS.', ver('#cs2/clips', 'Ver todas')), cargando(1, 300))}
      ${bloque('directos', cabecera('Directos', 'Quien emite desde VANTS sale aquí.'), cargando(2, 74))}
    </div>
    ${ecosistema()}
    <div class="va-in-otras"><div class="va-ancho">
      <section data-bloque="fuera"><h2>¿Solo una partida de CS2?</h2><p>VANTS no busca partidas sueltas. Overskill sí: es una plataforma independiente, sin acuerdo con VANTS.</p>${salida('partida', 'Ir a Overskill')}</section>
      <section><h2>¿Llevas una plataforma o una liga?</h2><p>Sumemos jugadores en los dos lados.</p><a class="va-btn" href="/marcas#contacto">Escribir a VANTS</a></section>
    </div></div>
  </section>`;
}

/* ------------------------------------------------------------------ bloques */

function cifras({ inicio, torneos }) {
  const directos = inicio?.directos?.filter((d) => d.enVivo).length;
  const abiertos = (torneos?.enCurso?.length ?? 0) + (torneos?.proximos?.length ?? 0);
  return [
    ['jugadores', inicio?.jugadores, 'jugador', 'jugadores'],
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
  const lista = [...datos.enCurso, ...datos.proximos].slice(0, MAX_TORNEOS);
  if (!lista.length) {
    return vitrina(
      'No hay torneos abiertos ahora',
      'Crea el tuyo de CS2 o VALORANT y que se apunte quien quiera. Los que publique VANTS también saldrán aquí.',
      '<a class="va-btn va-accent" href="#torneos?crear">Crear un torneo</a>',
    );
  }
  return `<div aria-busy="false"><ul class="va-tn-lista va-in-torneos">${lista.map(tarjeta).join('')}</ul></div>`;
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
  if (!inicio.jugadas.length) {
    return vacio('Todavía no hay jugadas', 'Los clips que publique la comunidad y los vídeos del canal de VANTS saldrán aquí.');
  }
  return `<div class="va-in-carrusel" aria-busy="false">
    <ul class="va-in-jugadas">${inicio.jugadas.map(jugada).join('')}</ul>
    <button type="button" class="va-in-flecha" data-mover="-1" aria-label="Ver anteriores">${trazo(ICONOS.atras)}</button>
    <button type="button" class="va-in-flecha" data-mover="1" aria-label="Ver siguientes">${trazo(ICONOS.adelante)}</button>
  </div>`;
}

const avatar = (j, tam) =>
  j.avatar
    ? imagen(j.avatar, 'va-in-avatar', tam, tam)
    : `<span class="va-in-avatar va-in-inicial" aria-hidden="true">${primera(j.nombre)}</span>`;
const insignia = (id, j) =>
  id === 'cs2'
    ? j.nivel
      ? `<span class="va-rk-nivel" data-nivel="${j.nivel}" title="Nivel ${j.nivel} de FACEIT"><span class="va-rk-oculto">Nivel </span>${j.nivel}</span>`
      : ''
    : `<span class="va-in-rango">${j.icono ? imagen(j.icono, '', 24, 24) : ''}${esc(j.rango ?? 'Sin rango')}</span>`;

function ranking(id, { ranking: datos }) {
  if (datos === undefined) return cargando(4, 54);
  const fuente = datos?.[id];
  if (!fuente || !Array.isArray(fuente.jugadores)) return fallo('No se pudo cargar el ranking', 'ranking');
  const lista = fuente.jugadores.slice(0, MAX_RANKING);
  if (!lista.length) {
    return vacio(
      'Nadie en la tabla todavía',
      id === 'cs2'
        ? 'Vincula FACEIT a tu cuenta VANTS y estrena el ranking de la comunidad.'
        : 'Cuando el bot de VANTS lea tu rango en Discord, aparecerás aquí.',
    );
  }
  return `<ol class="va-in-tabla" aria-busy="false">${lista.map((j, i) =>
    `<li data-puesto="${i + 1}"><b>${i + 1}</b>${avatar(j, 40)}<strong>${esc(j.nombre)}</strong>${insignia(id, j)}</li>`).join('')}${
    lista.length < 5 ? `<li data-libre><b>${lista.length + 1}</b><a href="#${id === 'cs2' ? 'configuracion/conexiones?faceit' : 'ranking?valorant'}">Este puesto es para ti${trazo(ICONOS.flecha)}</a></li>` : ''}</ol>`;
}

/* ------------------------------------------------------------------ vista */

const BLOQUES = {
  cifras: cifras,
  directos: directos,
  torneos: torneos,
  jugadas: jugadas,
  'ranking-cs2': (estado) => ranking('cs2', estado),
  'ranking-valorant': (estado) => ranking('valorant', estado),
};
const DEPENDE = {
  inicio: ['cifras', 'directos', 'jugadas'],
  torneos: ['cifras', 'torneos'],
  ranking: ['ranking-cs2', 'ranking-valorant'],
};

async function leer(url, signal) {
  const r = await fetch(url, { headers: { Accept: 'application/json' }, signal });
  const d = r.ok ? await r.json() : null;
  if (!d?.ok) throw new Error('datos');
  return d;
}

export function inicio(page, usuario, signal) {
  page.innerHTML = plantilla(usuario);
  estadio(page.querySelector('.va-in-heroe'), signal);
  montarCuadro(page, usuario, signal);
  // undefined: cargando · null: falló · objeto: datos
  const estado = { inicio: undefined, torneos: undefined, ranking: undefined };
  const pintar = (bloque) => {
    const caja = page.querySelector(`[data-bloque="${bloque}"]`);
    const destino = caja?.querySelector(':scope > [data-cuerpo]') ?? caja;
    if (destino) destino.innerHTML = BLOQUES[bloque](estado);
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
      alSalir(ev);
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
