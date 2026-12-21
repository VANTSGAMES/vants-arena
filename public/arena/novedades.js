// Novedades de Arena con datos reales y la forma de la web de referencia: cabecera, pestañas por tipo
// y la lista por meses (fecha, imagen, etiqueta, título, resumen y firma). Textos e imágenes propios.
// - Lista: GET /api/arena/novedades (mejoras de la web nueva, anuncios de VANTS, torneos y eventos).
// - Un anuncio entero: #novedades?<slug> → GET /api/arena/novedades/<slug>.
// Los torneos abren su página de la web anterior (/torneos/<slug>) y los eventos su enlace.
// Comparte con Torneos va-tn-cabeza, va-tn-insignia y va-tn-tabs, y con Ranking va-rk-vacio y
// va-rk-esqueleto (interfaz.css). Nada de logros ni insignias antiguos.
import { esc } from './base.js';

const trazo = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;

const ICONOS = {
  periodico: 'M4 5h13v14H6a2 2 0 0 1-2-2z M17 9h3v8a2 2 0 0 1-2 2 M7 9h7M7 12h7M7 15h4',
  todo: 'M4 5h16M4 12h16M4 19h16',
  mejora: 'M5 15c-1 1-1.5 3.5-1.5 5.5 2 0 4.5-.5 5.5-1.5 M9 15l-3-3 6-8c2-2 6-2 8-2 0 2 0 6-2 8l-8 6z M14.5 9.5h.01',
  anuncio: 'M3 10v4h4l6 4V6L7 10z M16.5 8.5a5 5 0 0 1 0 7 M19 6a8.5 8.5 0 0 1 0 12',
  torneo: 'M8 4h8v5a4 4 0 0 1-8 0z M8 6H5a3 3 0 0 0 3 4 M16 6h3a3 3 0 0 1-3 4 M12 13v4 M8 21h8 M9 17h6v4H9z',
  evento: 'M4 6h16v14H4z M4 10h16 M8 3v4M16 3v4',
  aviso: 'M12 3 2 20h20z M12 10v4m0 3v.1',
  volver: 'M20 12H4m6-6-6 6 6 6',
};

const PESTANAS = [
  ['todo', 'Todo'],
  ['mejora', 'Mejoras'],
  ['anuncio', 'Anuncios'],
  ['torneo', 'Torneos'],
  ['evento', 'Eventos'],
];
const ETIQUETA = { mejora: 'Mejora', anuncio: 'Anuncio', torneo: 'Torneo', evento: 'Evento' };
const JUEGO = { cs2: 'CS2', valorant: 'VALORANT', lol: 'League of Legends', freefire: 'Free Fire', fortnite: 'Fortnite' };
const ARTE_JUEGO = { cs2: 'counter', valorant: 'agent' };
const ARTES = new Set(['arena', 'core', 'crown', 'duo', 'formats', 'live', 'player', 'store', 'team', 'venue', 'vs']);
const SLUG = /^[a-z0-9][a-z0-9-]{0,139}$/;

const formato = (opciones) => new Intl.DateTimeFormat('es-ES', opciones);
const DIA = formato({ day: '2-digit' });
const SEMANA = formato({ weekday: 'short' });
const MES_CORTO = formato({ month: 'short' });
const MES = formato({ month: 'long' });
const ANIO = formato({ year: 'numeric' });
const LARGA = formato({ day: 'numeric', month: 'long', year: 'numeric' });
const corto = (f, ms) => f.format(ms).replace('.', '');
const clave = (ms) => {
  const d = new Date(ms);
  return [d.getFullYear(), d.getMonth(), d.getDate()];
};
const mayuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const vacio = (icono, texto, detalle, extra = '', rol = '') =>
  `<div class="va-rk-vacio"${rol ? ` role="${rol}"` : ''}>
    <div class="va-rk-fondo" aria-hidden="true"><span></span><span></span></div>
    <span class="va-rk-icono">${trazo(ICONOS[icono])}</span>
    <h2>${texto}</h2><i class="va-rk-raya" aria-hidden="true"></i>
    <p>${detalle}</p>${extra}
  </div>`;
const reintentar = '<button type="button" class="va-rk-secundario" data-reintentar>Reintentar</button>';
const esqueleto = (texto) =>
  `<div class="va-rk-esqueleto va-nv-esqueleto" aria-hidden="true">${'<span></span>'.repeat(3)}</div><p class="va-rk-oculto" role="status">${texto}</p>`;

// Adónde lleva cada novedad, con qué imagen, qué resumen y qué firma.
function destino(n) {
  if (n.tipo === 'mejora') return { href: n.enlace };
  if (n.tipo === 'anuncio') return { href: '#novedades?' + n.slug };
  if (n.tipo === 'torneo') return SLUG.test(n.slug ?? '') ? { href: '/torneos/' + n.slug } : null;
  if (n.tipo === 'evento' && n.enlace) return { href: n.enlace, externo: true };
  return null;
}
function arte(n) {
  if (n.tipo === 'mejora') return ARTES.has(n.arte) ? n.arte : 'arena';
  if (n.tipo === 'anuncio') return ARTE_JUEGO[n.juego] ?? 'arena';
  return n.tipo === 'torneo' ? 'masters' : 'venue';
}
function resumen(n) {
  if (n.tipo !== 'torneo') return n.resumen ? esc(n.resumen) : '';
  const partes = [`Torneo de ${JUEGO[n.juego] ?? 'VANTS'}`, n.modalidad === 'lan' ? 'Presencial' : 'Online'];
  if (Number.isInteger(n.plazas)) partes.push(`${n.plazas} equipos`);
  if (n.estado === 'ongoing') partes.push('En curso');
  return partes.join(' · ');
}
const firma = (n) => (n.tipo === 'evento' ? esc(n.lugar || 'Comunidad VANTS') : n.tipo === 'torneo' ? 'Torneos VANTS' : 'Equipo VANTS');

function enlace(d, contenido, extra = '') {
  if (!d) return contenido;
  return `<a href="${esc(d.href)}"${d.externo ? ' target="_blank" rel="noopener noreferrer"' : ''}${extra}>${contenido}</a>`;
}

function fila(n, conDia) {
  const ms = Date.parse(n.fecha);
  const d = destino(n);
  const dia = conDia
    ? `<p class="va-nv-dia"><b>${DIA.format(ms)}</b><small>${corto(SEMANA, ms)} · ${corto(MES_CORTO, ms)}</small></p>`
    : '<p class="va-nv-dia" aria-hidden="true"></p>';
  const imagen = `<img src="/ui/${arte(n)}.webp" alt="" loading="lazy" decoding="async">`;
  const texto = resumen(n);
  return `<li><article class="va-nv-item">${dia}
    ${d ? enlace(d, imagen, ' class="va-nv-arte" tabindex="-1" aria-hidden="true"') : `<span class="va-nv-arte">${imagen}</span>`}
    <div class="va-nv-cuerpo">
      <span class="va-nv-chip" data-tipo="${n.tipo}">${trazo(ICONOS[n.tipo])}${ETIQUETA[n.tipo]}</span>
      <h3>${enlace(d, esc(n.titulo))}</h3>
      ${texto ? `<p class="va-nv-resumen">${texto}</p>` : ''}
      <p class="va-nv-firma"><span aria-hidden="true">V</span>${firma(n)}</p>
    </div>
  </article></li>`;
}

// Agrupa por mes (en la hora del navegador) y deja la fecha solo en la primera novedad de cada día.
function lista(novedades) {
  const grupos = [];
  for (const n of novedades) {
    const ms = Date.parse(n.fecha);
    if (!Number.isFinite(ms) || !ETIQUETA[n.tipo]) continue;
    const [a, m] = clave(ms);
    let g = grupos.at(-1);
    if (!g || g.a !== a || g.m !== m) grupos.push((g = { a, m, ms, filas: [], ultimo: null }));
    const dia = clave(ms).join('-');
    g.filas.push(fila(n, dia !== g.ultimo));
    g.ultimo = dia;
  }
  return grupos
    .map(
      (g, i) => `<section class="va-nv-mes" aria-labelledby="va-nv-mes-${i}">
      <header><h2 id="va-nv-mes-${i}">${mayuscula(MES.format(g.ms))} <span>${ANIO.format(g.ms)}</span></h2>
        <p class="va-nv-cuenta">${g.filas.length === 1 ? '1 entrada' : `${g.filas.length} entradas`}</p></header>
      <ol class="va-nv-lista">${g.filas.join('')}</ol>
    </section>`,
    )
    .join('');
}

const NOMBRE_FUENTE = { anuncios: 'los anuncios', torneos: 'los torneos', eventos: 'los eventos' };
const FUENTE_DE = { anuncio: 'anuncios', torneo: 'torneos', evento: 'eventos' };
const unir = (partes) => (partes.length > 1 ? partes.slice(0, -1).join(', ') + ' y ' + partes.at(-1) : partes[0]);

const VACIO = {
  anuncio: ['anuncio', 'Sin anuncios', 'VANTS no ha publicado anuncios todavía. Cuando lo haga, los leerás aquí.'],
  torneo: ['torneo', 'Sin torneos abiertos', 'No hay torneos abiertos ahora. <a href="#torneos">Ver torneos</a>'],
  evento: ['evento', 'Sin eventos', 'No hay eventos programados. Cuando VANTS anuncie uno aparecerá aquí.'],
  todo: ['periodico', 'Sin novedades', 'Todavía no hay nada que contar.'],
};

export function novedades(page, usuario, signal) {
  const slug = decodeURIComponent(location.hash.split('?')[1] ?? '');
  if (slug) return anuncio(page, slug, signal);

  let actual = 'todo';
  let estado = 'cargando';
  let datos = null;

  page.innerHTML = `<section class="va-nv">
    <div class="va-tn-cabeza va-nv-cabeza"><span class="va-tn-insignia">${trazo(ICONOS.periodico)}</span>
      <div><p>Novedades</p><h1>Lo nuevo en VANTS</h1></div></div>
    <div class="va-tn-tabs va-nv-tabs" role="tablist" aria-label="Tipos de novedad">${PESTANAS.map(
      ([id, texto]) =>
        `<button type="button" role="tab" id="va-nv-tab-${id}" aria-controls="va-nv-panel" aria-selected="${id === actual}" tabindex="${id === actual ? 0 : -1}">${trazo(ICONOS[id])}<span>${texto}</span></button>`,
    ).join('')}</div>
    <div class="va-nv-panel" id="va-nv-panel" role="tabpanel" aria-labelledby="va-nv-tab-${actual}"></div>
  </section>`;
  const panel = page.querySelector('#va-nv-panel');
  const botones = [...page.querySelectorAll('[role="tab"]')];

  function pintar() {
    if (estado === 'cargando') panel.innerHTML = esqueleto('Cargando las novedades…');
    else if (estado === 'error') {
      panel.innerHTML = vacio('aviso', 'No se pudieron cargar las novedades', 'Vuelve a intentarlo en un momento.', reintentar, 'alert');
    } else {
      const fallidas = Object.keys(NOMBRE_FUENTE).filter(
        (f) => datos.fuentes?.[f] === false && (actual === 'todo' || FUENTE_DE[actual] === f),
      );
      const aviso = fallidas.length
        ? `<div class="va-nv-aviso" role="alert">${trazo(ICONOS.aviso)}<p>No se pudieron cargar ${unir(fallidas.map((f) => NOMBRE_FUENTE[f]))}.</p>${reintentar}</div>`
        : '';
      const elegidas = datos.novedades.filter((n) => actual === 'todo' || n.tipo === actual);
      const contenido = elegidas.length
        ? lista(elegidas)
        : fallidas.length
          ? ''
          : vacio(...VACIO[actual]);
      panel.innerHTML = aviso + contenido;
    }
    for (const b of panel.querySelectorAll('[data-reintentar]')) b.addEventListener('click', cargar);
  }

  function elegir(id, foco = false) {
    actual = id;
    for (const b of botones) {
      const si = b.id === 'va-nv-tab-' + id;
      b.setAttribute('aria-selected', String(si));
      b.tabIndex = si ? 0 : -1;
      if (si && foco) b.focus();
    }
    panel.setAttribute('aria-labelledby', 'va-nv-tab-' + id);
    pintar();
  }

  botones.forEach((b, i) => {
    b.addEventListener('click', () => elegir(PESTANAS[i][0]));
    b.addEventListener('keydown', (e) => {
      const salto = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: PESTANAS.length - 1 }[e.key];
      if (salto === undefined) return;
      e.preventDefault();
      elegir(PESTANAS[(salto + PESTANAS.length) % PESTANAS.length][0], true);
    });
  });

  async function cargar() {
    estado = 'cargando';
    pintar();
    try {
      const r = await fetch('/api/arena/novedades', { headers: { Accept: 'application/json' }, signal });
      const j = r.ok ? await r.json() : null;
      if (!j?.ok || !Array.isArray(j.novedades)) throw new Error('novedades');
      datos = j;
      estado = 'listo';
    } catch {
      if (signal.aborted) return;
      estado = 'error';
    }
    pintar();
  }

  cargar();
}

// Un anuncio entero. El cuerpo es texto: párrafos separados por una línea en blanco.
function anuncio(page, slug, signal) {
  page.innerHTML = `<section class="va-nv va-nv-detalle">
    <a class="va-nv-volver" href="#novedades">${trazo(ICONOS.volver)}<span>Volver a novedades</span></a>
    <article class="va-nv-anuncio" aria-busy="true"><h1>Cargando el anuncio…</h1></article>
  </section>`;
  const caja = page.querySelector('.va-nv-anuncio');

  async function cargar() {
    caja.setAttribute('aria-busy', 'true');
    caja.innerHTML = `<h1>Cargando el anuncio…</h1>${esqueleto('Cargando el anuncio…')}`;
    let r;
    try {
      r = await fetch('/api/arena/novedades/' + encodeURIComponent(slug), { headers: { Accept: 'application/json' }, signal });
      if (r.status === 404) {
        caja.innerHTML = `<h1 class="va-rk-oculto">Anuncio no encontrado</h1>${vacio(
          'anuncio',
          'Este anuncio ya no está',
          'Puede que VANTS lo haya retirado.',
          '<a class="va-rk-secundario va-nv-todas" href="#novedades">Ver todas las novedades</a>',
        )}`;
      } else {
        const j = r.ok ? await r.json() : null;
        const a = j?.ok ? j.anuncio : null;
        if (!a?.titulo) throw new Error('anuncio');
        const ms = Date.parse(a.fecha);
        const parrafos = (a.cuerpo ?? '')
          .split(/\n\s*\n/)
          .map((p) => p.trim())
          .filter(Boolean)
          .map((p) => `<p>${esc(p)}</p>`)
          .join('');
        caja.innerHTML = `<p class="va-nv-meta"><span class="va-nv-chip" data-tipo="anuncio">${trazo(ICONOS.anuncio)}Anuncio</span>
            ${Number.isFinite(ms) ? `<time datetime="${esc(a.fecha)}">${LARGA.format(ms)}</time>` : ''}
            ${JUEGO[a.juego] ? `<span>${JUEGO[a.juego]}</span>` : ''}</p>
          <h1>${esc(a.titulo)}</h1>
          ${a.resumen ? `<p class="va-nv-entradilla">${esc(a.resumen)}</p>` : ''}
          ${parrafos ? `<div class="va-nv-texto">${parrafos}</div>` : ''}
          <p class="va-nv-firma"><span aria-hidden="true">V</span>Equipo VANTS</p>`;
      }
    } catch {
      if (signal.aborted) return;
      caja.innerHTML = `<h1 class="va-rk-oculto">Anuncio</h1>${vacio('aviso', 'No se pudo cargar el anuncio', 'Vuelve a intentarlo en un momento.', reintentar, 'alert')}`;
      caja.querySelector('[data-reintentar]').addEventListener('click', cargar);
    }
    if (signal.aborted) return;
    caja.setAttribute('aria-busy', 'false');
    document.title = 'VANTS · ' + caja.querySelector('h1').textContent.trim();
  }

  cargar();
}
