// Inicio del circuito. Las tres consultas de Arena son independientes y el filtro trabaja en memoria.
import { esc, icono } from './base.js';
import { actividad, clasificacion } from './competicion.js';
import { carrera } from './carrera.js';
import { ENTRAR_CON_STEAM, STEAM_ICONO } from './invitado.js';
import { tarjeta } from './torneos.js';

const trazo = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;

const ICONOS = {
  jugadores: 'M2 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 3 0 6m1 4q4 0 4 6',
  directo:
    'M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10 M4 4a11 11 0 0 0 0 16M20 4a11 11 0 0 1 0 16',
  meta: 'M5 21V4 M5 4q4-2 7 0t7 0v10q-4 2-7 0t-7 0',
  trofeo: 'M8 4h8v5a4 4 0 0 1-8 0z M8 6H5a3 3 0 0 0 3 4 M16 6h3a3 3 0 0 1-3 4 M12 13v4 M8 21h8 M9 17h6v4H9z',
  modos: 'M14.5 17.5 3 6V3h3l11.5 11.5 M13 19l6-6 M16 16l4 4 M19 21l2-2 M9.5 14.5 3 21 M6 18l-2-2',
  clips: 'M3 7l17-5 1 4L4 11Zm1 4h17v10H4zM8 6l3 3m3-5 3 3',
  ranking: 'M3 3v18h18 M8 16v-4m5 4V6m5 10v-7',
  corona: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z',
  flecha: 'M5 12h14m-6-6 6 6-6 6',
  atras: 'M15 6l-6 6 6 6',
  adelante: 'M9 6l6 6-6 6',
  play: 'M8 5v14l11-7z',
  aviso: 'M12 3 2 20h20z M12 10v4m0 3v.1',
};

const MODOS = [
  ['Duelo', '1v1', 'Un rival, un arma y toda tu puntería. Gana ronda a ronda.', 'Preparar partida', 'duelo'],
  ['Pareja', '2v2', 'Coordina las compras y defiende el punto con tu compañero.', 'Preparar partida', 'pareja'],
  ['Escuadra', '5v5', 'Dos equipos de cinco. Entra con tu plantilla o completa tu grupo.', 'Preparar partida', 'equipo'],
  ['Retake', '5v5', 'Recupera el punto en equipo. Aún no hay servidor disponible.', 'Próximamente'],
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

const cabecera = (icono, titulo, texto, enlace = '') =>
  `<div class="va-in-cabeza"><span class="va-in-ico">${trazo(ICONOS[icono])}</span>
    <div><h2>${titulo}</h2><p>${texto}</p></div>${enlace}</div>`;
const ver = (href, texto) => `<a class="va-in-ver" href="${href}">${texto}${trazo(ICONOS.flecha)}</a>`;
const cargando = (n, alto) =>
  `<div class="va-in-cargando" aria-busy="true"><div class="va-rk-esqueleto va-in-esqueleto" style="--alto:${alto}px" aria-hidden="true">${'<span></span>'.repeat(n)}</div><p class="va-rk-oculto" role="status">Cargando…</p></div>`;
const vacio = (icono, titulo, texto, extra = '') =>
  `<div class="va-in-vacio" aria-busy="false"><span class="va-rk-icono">${trazo(ICONOS[icono])}</span>
    <h3>${titulo}</h3><p>${texto}</p>${extra}</div>`;
const fallo = (titulo, fuente) =>
  `<div class="va-in-vacio" role="alert" aria-busy="false"><span class="va-rk-icono">${trazo(ICONOS.aviso)}</span>
    <h3>${titulo}</h3><p>Vuelve a intentarlo en un momento.</p>
    <button type="button" class="va-rk-secundario" data-reintentar="${fuente}">Reintentar</button></div>`;

function heroe(usuario) {
  return `<div class="va-in-heroe">
    <div class="va-in-heroe-texto">
      <small class="vc-kicker"><img alt="" src="/ui/banderas/ve.svg" width="22" height="15"> Desde Venezuela</small>
      <h1>Circuito <em>VANTS</em></h1>
      <p>${usuario.conSesion ? 'Hola, ' + esc(usuario.nick) + '. ' : ''}Compite en CS2 y VALORANT con tu equipo y guarda tus mejores jugadas.</p>
      <div class="vc-botones">
        <a class="vc-boton vc-rojo" href="#torneos">${icono('trofeo')}Explorar torneos</a>
        ${usuario.conSesion
          ? `<a class="vc-boton" href="#cs2/play">${icono('diana')}Jugar CS2</a>`
          : `<a class="vc-boton" href="${ENTRAR_CON_STEAM}">${STEAM_ICONO}Conecta con Steam</a>`}
      </div>
    </div>
  </div>`;
}

function agenda() {
  return `<div class="vc-agenda" data-bloque="torneos">
    <div class="vc-filtros">
      <h2>Agenda competitiva</h2>
      <div role="group" aria-label="Filtrar agenda">
        <button type="button" data-juego="" aria-pressed="true">Todos</button>
        <button type="button" data-juego="cs2" aria-pressed="false">CS2</button>
        <button type="button" data-juego="valorant" aria-pressed="false">VALORANT</button>
      </div>
      <a href="#torneos">Ver torneos</a>
    </div>
    <div data-cuerpo aria-live="polite">${cargando(3, 260)}</div>
  </div>`;
}

function herramientas(usuario) {
  return `<div class="vc-productos">
    <div><small class="vc-kicker">VANTS PC · Windows</small>
      <h2>Tus jugadas, con VANTS Clipper</h2>
      <p>Guarda un momento por voz o con una tecla. Decide qué clips quieres mostrar en tu perfil.</p>
      <div class="vc-botones"><a class="vc-boton vc-rojo" href="/descargas">${icono('descargar')}Descargar VANTS PC</a>
        <a class="vc-boton" href="${usuario.conSesion ? '#cs2/clips/manage' : '#guia'}">${usuario.conSesion ? 'Tus clips' : 'Ver la guía'}</a></div>
    </div>
  </div>`;
}

function modos() {
  return `<div class="va-in-modos" data-bloque="modos">${MODOS.map(
    ([nombre, formato, texto, accion, modo], i) => `<${modo ? 'a href="#cs2/play?modo=' + modo + '"' : 'div aria-disabled="true"'} class="va-in-modo" data-arte="${i}">
      <span class="va-in-modo-arte" aria-hidden="true">${i < 3 ? '<b>VS</b>' : ''}</span>
      <span class="va-in-modo-texto">
        <span class="va-in-modo-nombre"><h3>${nombre}</h3><span>${formato}</span></span>
        <span class="va-in-modo-detalle">${texto}</span>
        <span class="va-in-modo-accion">${accion}${modo ? trazo(ICONOS.flecha) : ''}</span>
      </span>
    </${modo ? 'a' : 'div'}>`,
  ).join('')}</div>`;
}

function plantilla(usuario) {
  return `<section class="va-in" aria-label="Inicio">
    ${heroe(usuario)}
    ${agenda()}
    <div class="va-in-cifras" data-bloque="cifras">${cargando(1, 70)}</div>
    <div class="va-in-dos">
      <div>
        ${cabecera('modos', 'Elige cómo competir', 'Partidas de CS2. Elige tu formato y prepara tu sala.')}
        ${modos()}
      </div>
      <div>
        ${cabecera('directo', 'En directo', 'Canales de Twitch y Kick de la comunidad de VANTS.')}
        <div data-bloque="directos">${cargando(2, 74)}</div>
      </div>
    </div>
    ${herramientas(usuario)}
    <div class="va-in-fila" data-bloque="jugadas">
      ${cabecera('clips', 'Highlights', 'Las últimas jugadas de la comunidad.', ver('#cs2/clips', 'Ver todos'))}
      <div data-cuerpo>${cargando(1, 300)}</div>
    </div>
    <div class="vc-progreso" aria-label="Progreso en VANTS">
      <a href="#equipos">${icono('grupo')}Equipos</a>
      <a href="#perfil">${icono('usuario')}Mi perfil</a>
      <a href="#perfil/logros">${icono('medalla')}Logros</a>
      <a href="#recompensas">${icono('regalo')}Recompensas</a>
    </div>
    <div class="va-in-fila" data-bloque="carrera">
      ${cabecera('meta', 'Carrera de la semana', 'De lunes a domingo, con las partidas que juegas en VANTS. Cada lunes se empieza de cero.')}
      <div data-cuerpo>${cargando(1, 300)}</div>
    </div>
    <div class="va-in-dos">
      <div data-bloque="actividad">
        ${cabecera('modos', 'Partidas en curso y recientes', 'CS2 · Resultados de los últimos siete días · Hora de Venezuela', ver('#cs2/play', 'Jugar'))}
        <div data-cuerpo>${cargando(2, 54)}</div>
      </div>
      <div data-bloque="rachas">
        ${cabecera('corona', 'Mejores rachas', 'Victorias consecutivas de esta semana', ver('#ranking?rachas', 'Ver rachas'))}
        <div data-cuerpo>${cargando(2, 54)}</div>
      </div>
    </div>

    <div class="va-in-dos va-in-rankings">
      <div data-bloque="ranking-cs2">
        ${cabecera('ranking', 'Global · CS2', 'Los 10 primeros de la comunidad por ELO de FACEIT.')}
        <div data-cuerpo>${cargando(4, 54)}</div>
      </div>
      <div data-bloque="ranking-valorant">
        ${cabecera('corona', 'Global · VALORANT', 'Los 10 primeros de la comunidad por rango competitivo.')}
        <div data-cuerpo>${cargando(4, 54)}</div>
      </div>
    </div>
  </section>`;
}

/* ------------------------------------------------------------------ bloques */

function cifras({ inicio, torneos }) {
  if (inicio === undefined || torneos === undefined) return cargando(1, 70);
  const directos = inicio?.directos ? inicio.directos.filter((d) => d.enVivo).length : null;
  const abiertos = torneos && Array.isArray(torneos.enCurso) && Array.isArray(torneos.proximos)
    ? torneos.enCurso.length + torneos.proximos.length
    : null;
  const cifra = (clave, icono, valor, etiqueta) =>
    `<div data-cifra="${clave}"><i>${trazo(ICONOS[icono])}</i><span><b>${valor == null ? '—' : numero(valor)}</b><small>${etiqueta}</small></span></div>`;
  return `<div class="va-in-pulso" aria-busy="false">
    ${cifra('jugadores', 'jugadores', inicio?.jugadores ?? null, 'jugadores en VANTS')}
    ${cifra('directos', 'directo', directos, 'en directo ahora')}
    ${cifra('torneos', 'trofeo', abiertos, 'torneos abiertos')}
    ${ver('#ranking', 'Ver ranking')}
  </div>`;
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
    return vacio('directo', 'Todavía no hay canales', 'Cuando un miembro de VANTS conecte su canal de Twitch o Kick, sus directos saldrán aquí.');
  }
  return `<ul class="va-in-canales" aria-busy="false">${inicio.directos.slice(0, MAX_DIRECTOS).map(canal).join('')}</ul>`;
}

function torneos({ torneos: datos, juego }) {
  if (datos === undefined) return cargando(1, 260);
  if (!datos || !Array.isArray(datos.enCurso) || !Array.isArray(datos.proximos)) {
    return fallo('No se pudieron cargar los torneos', 'torneos');
  }
  const lista = [...datos.enCurso, ...datos.proximos]
    .filter(t => !juego || t.juego === juego).slice(0, MAX_TORNEOS);
  if (!lista.length) {
    return vacio(
      'trofeo',
      'No hay torneos abiertos ahora',
      juego ? 'Prueba con otro juego o consulta todos los torneos.' : 'Los próximos torneos aparecerán aquí.',
      '<a class="vc-boton" href="#equipos">Explorar equipos</a>',
    );
  }
  return `<div aria-busy="false"><ul class="va-tn-lista va-in-torneos">${lista.map(tarjeta).join('')}</ul></div>`;
}

function jugada(j) {
  const youtube = j.fuente === 'youtube';
  const pie = (youtube ? [fecha(j.fecha)] : [j.autor ? esc(j.autor) : '', fecha(j.fecha)]).filter(Boolean).join(' · ');
  return `<li><a class="va-in-jugada" href="${esc(j.url)}" target="_blank" rel="noopener noreferrer">
    <span class="va-in-jugada-arte">${j.miniatura ? imagen(j.miniatura, '', 320, 400) : ''}</span>
    <span class="va-in-sello">${trazo(ICONOS.clips)}${youtube ? 'YouTube' : 'Clip'}</span>
    <span class="va-in-play" aria-hidden="true">${trazo(ICONOS.play)}</span>
    <span class="va-in-jugada-pie"><strong>${esc(j.titulo)}</strong>${pie ? `<small>${pie}</small>` : ''}</span>
  </a></li>`;
}

function jugadas({ inicio }) {
  if (inicio === undefined) return cargando(1, 300);
  if (!inicio?.jugadas) return fallo('No se pudieron cargar las jugadas', 'inicio');
  if (!inicio.jugadas.length) {
    return vacio('clips', 'Todavía no hay jugadas', 'Los clips que publique la comunidad y los vídeos del canal de VANTS saldrán aquí.');
  }
  return `<div class="va-in-carrusel" aria-busy="false">
    <ul class="va-in-jugadas">${inicio.jugadas.map(jugada).join('')}</ul>
    <button type="button" class="va-in-flecha" data-mover="-1" aria-label="Ver anteriores">${trazo(ICONOS.atras)}</button>
    <button type="button" class="va-in-flecha" data-mover="1" aria-label="Ver siguientes">${trazo(ICONOS.adelante)}</button>
  </div>`;
}

const nombre = j => j.pid && /^[a-z0-9-]+$/i.test(j.pid)
  ? `<a href="#u/${j.pid}" data-jugador="${j.pid}">${esc(j.nombre)}</a>` : esc(j.nombre);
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

function podio(id, lista) {
  const puesto = (pos) => {
    const j = lista[pos - 1];
    if (!j) {
      return `<div class="va-in-puesto" data-libre data-orden="${pos}"><span class="va-in-avatar va-in-hueco" aria-hidden="true"></span><span class="va-in-libre">Puesto libre</span></div>`;
    }
    return `<div class="va-in-puesto" data-puesto="${pos}" data-orden="${pos}">
      ${pos === 1 ? `<span class="va-in-corona">${trazo(ICONOS.corona)}</span>` : ''}
      ${avatar(j, pos === 1 ? 64 : 48)}
      <strong>${nombre(j)}</strong>${insignia(id, j)}
    </div>`;
  };
  return `<div class="va-in-podio">${puesto(2)}${puesto(1)}${puesto(3)}</div>`;
}

function ranking(id, { ranking: datos }) {
  if (datos === undefined) return cargando(4, 54);
  const fuente = datos?.[id];
  if (!fuente || !Array.isArray(fuente.jugadores)) return fallo('No se pudo cargar el ranking', 'ranking');
  const lista = fuente.jugadores.slice(0, MAX_RANKING);
  if (!lista.length) {
    return vacio(
      'ranking',
      'Nadie en la tabla todavía',
      id === 'cs2'
        ? 'Vincula FACEIT a tu cuenta VANTS y estrena el ranking de la comunidad.'
        : 'Cuando el bot de VANTS lea tu rango en Discord, aparecerás aquí.',
    );
  }
  const resto = lista.slice(3).map(
    (j, i) => `<li data-puesto="${i + 4}"><span class="va-in-pos">${i + 4}</span>${avatar(j, 32)}<span class="va-in-nombre">${nombre(j)}</span>${insignia(id, j)}</li>`,
  );
  return `<div aria-busy="false">${podio(id, lista)}
    ${resto.length ? `<ol class="va-in-tabla">${resto.join('')}</ol>` : ''}
    <p class="va-in-completo">${ver(id === 'valorant' ? '#ranking?valorant' : '#ranking', 'Ver ranking completo')}</p></div>`;
}

/* ------------------------------------------------------------------ vista */

function deLaSemana({ ranking: datos }) {
  if (datos === undefined) return cargando(1, 300);
  return datos?.carrera ? carrera(datos.carrera.semana, datos.carrera.premios) : fallo('No se pudo cargar la carrera', 'ranking');
}

const deCompeticion = pintar => ({ranking}) => ranking === undefined ? cargando(2,54)
  : ranking?.carrera ? pintar(ranking.carrera) : fallo('No se pudo cargar la actividad', 'ranking');

const BLOQUES = {
  actividad: deCompeticion(c => actividad(c.actividad)),
  rachas: deCompeticion(c => clasificacion('rachas', c.rachas?.slice(0,5))),
  carrera: deLaSemana,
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
  ranking: ['actividad', 'rachas', 'carrera', 'ranking-cs2', 'ranking-valorant'],
};

async function leer(url, signal) {
  const r = await fetch(url, { headers: { Accept: 'application/json' }, signal });
  const d = r.ok ? await r.json() : null;
  if (!d?.ok) throw new Error('datos');
  return d;
}

export function inicio(page, usuario, signal) {
  page.innerHTML = plantilla(usuario);
  // undefined: cargando · null: falló · objeto: datos
  const estado = { juego: '', inicio: undefined, torneos: undefined, ranking: undefined };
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
      const filtro = ev.target.closest('.vc-filtros [data-juego]');
      if (filtro) {
        estado.juego = filtro.dataset.juego;
        for (const b of page.querySelectorAll('.vc-filtros button')) b.setAttribute('aria-pressed', String(b === filtro));
        pintar('torneos');
      }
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
