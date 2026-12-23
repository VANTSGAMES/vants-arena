// Highlights de Arena con datos reales (GET /api/arena/highlights), con la forma de la web de
// referencia: un muro vertical con un highlight por pantalla, el título de la página oculto, el
// reproductor con sus controles, autor y juego, «Compartir» y el enlace al vídeo. Las flechas arriba
// y abajo cambian de highlight, la barra espaciadora pausa y la M quita o pone el sonido.
// Primero van los clips que sube la comunidad desde VANTS PC y los que los jugadores tienen en Allstar (con enlace a su
// perfil), y detrás los vídeos del YouTube de VANTS. Se filtra por destacados y por juego, y al final «Cargar más» trae
// los anteriores de Allstar (`siguiente`). YouTube (youtube-nocookie) y Allstar no se cargan hasta que se pulsa
// reproducir y se quitan al cambiar de vídeo.
// Con sesión, una barra lleva a «Tus clips» (clips.js). Textos y diseño propios.
import { reproductorAllstar } from './allstar.js';
import { esc, tabs } from './base.js';

const trazo = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;

const ICONOS = {
  play: 'M7 4.5v15l12.5-7.5z',
  pausa: 'M8 5v14 M16 5v14',
  repetir: 'M4 12a8 8 0 1 0 2.4-5.7 M4 4v5h5',
  sonido: 'M4 9.5v5h3.5L12 18V6L7.5 9.5z M15.5 9a4 4 0 0 1 0 6 M18 6.5a7.5 7.5 0 0 1 0 11',
  silencio: 'M4 9.5v5h3.5L12 18V6L7.5 9.5z M16 9.5l5 5 M21 9.5l-5 5',
  pantalla: 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5',
  compartir: 'M15 5.5a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M3 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M15 18.5a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M8.6 13.5l6.8 3.6 M15.4 6.9l-6.8 3.6',
  flecha: 'M5 12h14 M13 6l6 6-6 6',
  aviso: 'M12 3 2 20h20z M12 10v4m0 3v.1',
  clips: 'M3 7l17-5 1 4L4 11Zm1 4h17v10H4zM8 6l3 3m3-5 3 3',
  reintentar: 'M20 12a8 8 0 1 1-2.3-5.7 M20 4v5h-5',
};

const JUEGO = { cs2: 'CS2', valorant: 'VALORANT', freefire: 'FREE FIRE', lol: 'LEAGUE OF LEGENDS', fortnite: 'FORTNITE' };
const ARTE = { cs2: '/ui/cs2.webp', valorant: '/ui/valorant.webp', freefire: '/ui/freefire.webp', lol: '/ui/lol.webp', fortnite: '/ui/fortnite.webp' };
// Cómo se presenta cada fuente. Los que no son clips de la comunidad los publica VANTS.
const FUENTES = {
  clip: { origen: 'Clip de la comunidad', verbo: 'Subido', ver: 'Ver vídeo' },
  allstar: { origen: 'Creado con Allstar', verbo: 'Publicado', ver: 'Ver en Allstar' },
  youtube: { origen: 'YouTube de VANTS', verbo: 'Publicado', ver: 'Ver en YouTube' },
};
const AYUDA =
  'Cambia de highlight con las flechas arriba y abajo; pausa con la barra espaciadora y quita o pon el sonido con la M.';

const nombreJuego = (j) => JUEGO[j] ?? esc(String(j).replace(/-/g, ' ').toUpperCase());
const iniciales = (s) =>
  esc(
    String(s)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => [...p][0])
      .join('')
      .toUpperCase(),
  );
const reloj = (s) =>
  Number.isFinite(s) ? `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '—';

let relativo = null;
function hace(iso) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  relativo ??= new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  const seg = (ms - Date.now()) / 1000;
  for (const [unidad, tam] of [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (Math.abs(seg) >= tam) return relativo.format(Math.round(seg / tam), unidad);
  }
  return 'ahora mismo';
}

const vacio = (icono, titulo, texto, extra = '', rol = '') =>
  `<div class="va-rk-vacio"${rol ? ` role="${rol}"` : ''}>
    <div class="va-rk-fondo" aria-hidden="true"><span></span><span></span></div>
    <span class="va-rk-icono">${trazo(ICONOS[icono])}</span>
    <h2>${titulo}</h2><i class="va-rk-raya" aria-hidden="true"></i>
    <p>${texto}</p>${extra}
  </div>`;

const boton = (accion, etiqueta, icono, extra = '') =>
  `<button type="button" class="va-hl-control" data-accion="${accion}" aria-label="${etiqueta}"${extra}>${trazo(ICONOS[icono])}</button>`;

// La portada de un vídeo de YouTube o de Allstar con su botón. Su reproductor solo se pide al pulsarlo.
const fachada = (h) =>
  `${h.poster ? `<img class="va-hl-portada" src="${esc(h.poster)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}
  <button type="button" class="va-hl-reproducir" data-accion="incrustar" aria-label="Reproducir vídeo">${trazo(ICONOS.play)}<span>Ver aquí</span></button>`;

function reproductor(h) {
  if (h.fuente !== 'clip') return `<div class="va-hl-video" data-fuente="${h.fuente}">${fachada(h)}</div>`;
  return `<div class="va-hl-video" data-fuente="clip">
    <video src="${esc(h.video)}"${h.poster ? ` poster="${esc(h.poster)}"` : ''} playsinline muted loop preload="none"></video>
    <div class="va-hl-fallo" hidden><span>${trazo(ICONOS.aviso)}No se pudo cargar el vídeo</span>
      <button type="button" class="va-hl-boton" data-accion="recargar">${trazo(ICONOS.reintentar)}<span>Reintentar</span></button></div>
    <div class="va-hl-controles">
      <input type="range" class="va-hl-avance" min="0" max="1000" step="1" value="0" aria-label="Avance del vídeo">
      <div class="va-hl-botones">
        ${boton('alternar', 'Reproducir', 'play')}
        ${boton('repetir', 'Volver al principio', 'repetir')}
        <span class="va-hl-tiempo">00:00 / —</span>
        <span class="va-hl-hueco"></span>
        ${boton('sonido', 'Activar el sonido', 'silencio', ' aria-pressed="false"')}
        <input type="range" class="va-hl-volumen" min="0" max="1" step="0.05" value="1" aria-label="Volumen">
        ${boton('pantalla', 'Pantalla completa', 'pantalla')}
      </div>
    </div>
  </div>`;
}

const autorDe = (h) => h.autor || (h.fuente === 'clip' ? 'un jugador de VANTS' : 'VANTS');

function highlight(h, i, total) {
  const { origen, verbo, ver } = FUENTES[h.fuente];
  const deVants = h.fuente !== 'clip' && !h.autor;
  const autor = deVants ? 'VANTS' : h.autor || 'Jugador de VANTS';
  const foto = deVants ? '/ui/vants-emblema-v.png' : h.avatar;
  const quien = `<span class="va-hl-avatar">${
    foto ? `<img src="${esc(foto)}" alt="" decoding="async" referrerpolicy="no-referrer">` : `<span aria-hidden="true">${iniciales(autor)}</span>`
  }</span>
            <b>${esc(autor)}</b>`;
  const cuando = hace(h.fecha);
  const meta = [origen, cuando && `${verbo} ${cuando}`].filter(Boolean).join(' · ');
  return `<li class="va-hl-item" id="hl-${esc(h.id)}" data-actual="no" aria-label="Highlight ${i + 1} de ${total}">
    <div class="va-hl-marco">
      ${reproductor(h)}
      <div class="va-hl-info">
        <div class="va-hl-fila">
          <span class="va-hl-autor">
            ${h.jugador ? `<a href="#u/${esc(h.jugador)}" data-jugador="${esc(h.jugador)}">${quien}</a>` : quien}
            ${ARTE[h.juego] ? `<span class="va-hl-arte" aria-hidden="true"><img src="${ARTE[h.juego]}" alt="" loading="lazy" decoding="async"></span>` : ''}
          </span>
          <span class="va-hl-acciones">
            <button type="button" class="va-hl-boton" data-accion="compartir">${trazo(ICONOS.compartir)}<span>Compartir</span></button>
            <a class="va-hl-boton" href="${esc(h.enlace ?? h.video)}" target="_blank" rel="noopener noreferrer"><span>${ver}</span>${trazo(ICONOS.flecha)}</a>
          </span>
        </div>
        <h2 class="va-hl-titulo">${esc(h.titulo)}</h2>
        <div class="va-hl-linea">${h.destacado ? '<span class="va-hl-destacado">Destacado</span>' : ''}${h.juego ? `<span class="va-hl-juego">${nombreJuego(h.juego)}</span>` : ''}<p class="va-hl-meta">${meta}</p></div>
      </div>
    </div>
  </li>`;
}

const esqueleto = `<div class="va-hl-cargando" role="status" aria-label="Cargando highlights">
  <div class="va-hl-marco"><span class="va-hl-video"></span>
    <span class="va-hl-linea-falsa"></span><span class="va-hl-linea-falsa"></span><span class="va-hl-linea-falsa"></span></div>
</div>`;

export function highlights(page, usuario, signal) {
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  page.innerHTML = `<section class="va-hl">
    <h1 class="va-rk-oculto">Highlights</h1>
    ${
      usuario.conSesion
        ? tabs([['cs2/clips', 'Comunidad', 'mundo'], ['cs2/clips/manage', 'Tus clips', 'clips']], 'cs2/clips', 'Secciones de highlights')
        : ''
    }
    <div class="va-tn-juegos va-hl-filtros" role="group" aria-label="Filtrar highlights" hidden></div>
    <div class="va-hl-panel"></div>
    <p class="va-hl-estado va-rk-oculto" aria-live="polite"></p>
    <p class="va-hl-ayuda va-rk-oculto">${AYUDA}</p>
    <p class="va-hl-aviso" role="status"></p>
  </section>`;
  const panel = page.querySelector('.va-hl-panel');
  // Si la portada no carga, mejor el fondo oscuro con el botón que una imagen rota.
  panel.addEventListener('error', (e) => e.target.matches?.('img.va-hl-portada') && (e.target.hidden = true), true);
  const filtros = page.querySelector('.va-hl-filtros');
  const estado = page.querySelector('.va-hl-estado');
  const aviso = page.querySelector('.va-hl-aviso');
  let todos = []; // los que han llegado
  let siguiente = null; // por dónde sigue la lista, si hay más
  let filtro = 'todos';
  let lista = []; // los que se ven: los del filtro
  let items = [];
  let actual = -1;
  let silencio = true;
  let volumen = 1;
  let observador = null;
  let temporizador = 0;

  signal.addEventListener('abort', () => {
    observador?.disconnect();
    clearTimeout(temporizador);
    for (const v of page.querySelectorAll('video')) v.pause();
  }, { once: true });

  const video = (i) => items[i]?.querySelector('video');

  function avisar(texto) {
    aviso.textContent = texto;
    aviso.dataset.visible = 'si';
    clearTimeout(temporizador);
    temporizador = setTimeout(() => (aviso.dataset.visible = 'no'), 2600);
  }

  function pintarSonido() {
    for (const b of page.querySelectorAll('[data-accion="sonido"]')) {
      b.setAttribute('aria-pressed', String(!silencio));
      b.setAttribute('aria-label', silencio ? 'Activar el sonido' : 'Quitar el sonido');
      b.innerHTML = trazo(ICONOS[silencio ? 'silencio' : 'sonido']);
    }
    for (const r of page.querySelectorAll('.va-hl-volumen')) r.value = silencio ? 0 : volumen;
  }

  function reproducir(v) {
    if (!v || v.dataset.fallo === 'si') return;
    v.muted = silencio;
    v.volume = volumen;
    v.preload = 'auto';
    v.play().catch(() => {});
  }

  function quitarMarco(li) {
    const marco = li?.querySelector('iframe');
    if (marco) marco.parentElement.innerHTML = fachada(lista[items.indexOf(li)]);
  }

  function marcoYoutube(h) {
    const marco = document.createElement('iframe');
    marco.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(h.youtube)}?autoplay=1&playsinline=1&rel=0&modestbranding=1`;
    marco.title = h.titulo;
    marco.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    marco.allowFullscreen = true;
    marco.referrerPolicy = 'strict-origin-when-cross-origin';
    return marco;
  }

  function incrustar(i) {
    const h = lista[i];
    const marco = h.fuente === 'allstar' ? reproductorAllstar(h.enlace, { location: 'watchFeed', titulo: h.titulo }) : marcoYoutube(h);
    if (marco) items[i].querySelector('.va-hl-video').replaceChildren(marco);
  }

  function activar(i, { desplazar = false, suave = true } = {}) {
    if (i < 0 || i >= items.length) return;
    if (desplazar) items[i].scrollIntoView({ block: 'start', behavior: suave && !reducido ? 'smooth' : 'auto' });
    if (i === actual) return;
    const previo = actual;
    actual = i;
    items.forEach((li, j) => (li.dataset.actual = j === i ? 'si' : 'no'));
    if (previo >= 0) {
      video(previo)?.pause();
      quitarMarco(items[previo]);
    }
    if (lista[i].fuente === 'clip') reproducir(video(i));
    const h = lista[i];
    estado.textContent = `Highlight ${i + 1} de ${lista.length} · ${h.titulo} de ${autorDe(h)}`;
    history.replaceState(history.state, '', '#cs2/clips?' + h.id);
  }

  function alternar(i) {
    const h = lista[i];
    if (!h) return;
    if (h.fuente !== 'clip') {
      if (!items[i].querySelector('iframe')) incrustar(i);
      return;
    }
    const v = video(i);
    if (v.paused) reproducir(v);
    else v.pause();
  }

  function alternarSonido() {
    silencio = !silencio;
    if (!silencio && volumen === 0) volumen = 1;
    const v = video(actual);
    if (v) v.muted = silencio;
    pintarSonido();
  }

  async function compartir(h) {
    const url = location.origin + '/#cs2/clips?' + h.id;
    try {
      if (navigator.share) {
        await navigator.share({ title: h.titulo, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      avisar('Enlace copiado');
    } catch (err) {
      if (err?.name !== 'AbortError') avisar('No se pudo compartir el enlace');
    }
  }

  function prepararVideo(li, i) {
    const v = li.querySelector('video');
    if (!v) return;
    const caja = li.querySelector('.va-hl-video');
    const fallo = li.querySelector('.va-hl-fallo');
    const avance = li.querySelector('.va-hl-avance');
    const tiempo = li.querySelector('.va-hl-tiempo');
    const play = li.querySelector('[data-accion="alternar"]');
    const marcar = () => {
      tiempo.textContent = `${reloj(v.currentTime)} / ${reloj(v.duration)}`;
      if (Number.isFinite(v.duration) && v.duration > 0) avance.value = String(Math.round((v.currentTime / v.duration) * 1000));
    };
    const estadoPlay = () => {
      play.setAttribute('aria-label', v.paused ? 'Reproducir' : 'Pausar');
      play.innerHTML = trazo(ICONOS[v.paused ? 'play' : 'pausa']);
    };
    v.addEventListener('timeupdate', marcar);
    v.addEventListener('durationchange', marcar);
    v.addEventListener('play', estadoPlay);
    v.addEventListener('pause', estadoPlay);
    v.addEventListener('error', () => {
      v.dataset.fallo = 'si';
      fallo.hidden = false;
      caja.dataset.fallo = 'si';
    });
    v.addEventListener('click', () => alternar(i));
    avance.addEventListener('input', () => {
      if (Number.isFinite(v.duration)) v.currentTime = (Number(avance.value) / 1000) * v.duration;
    });
    li.querySelector('.va-hl-volumen').addEventListener('input', (e) => {
      volumen = Number(e.target.value);
      silencio = volumen === 0;
      v.volume = volumen || 1;
      v.muted = silencio;
      pintarSonido();
    });
  }

  page.addEventListener('click', (e) => {
    const b = e.target.closest('[data-accion]');
    const li = b?.closest('.va-hl-item');
    if (!b || !li) return;
    const i = items.indexOf(li);
    const v = video(i);
    activar(i);
    switch (b.dataset.accion) {
      case 'compartir':
        compartir(lista[i]);
        break;
      case 'incrustar':
        incrustar(i);
        break;
      case 'alternar':
        alternar(i);
        break;
      case 'repetir':
        v.currentTime = 0;
        reproducir(v);
        break;
      case 'sonido':
        alternarSonido();
        break;
      case 'pantalla':
        if (document.fullscreenElement) document.exitFullscreen?.();
        else li.querySelector('.va-hl-video').requestFullscreen?.().catch(() => {});
        break;
      case 'recargar':
        delete v.dataset.fallo;
        li.querySelector('.va-hl-fallo').hidden = true;
        delete li.querySelector('.va-hl-video').dataset.fallo;
        // Otra dirección para que el navegador no devuelva el fallo que ya tiene guardado.
        v.src = lista[i].video + '?reintento=' + Date.now().toString(36);
        reproducir(v);
        break;
    }
  }, { signal });

  document.addEventListener('keydown', (e) => {
    if (!items.length || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (document.querySelector('dialog[open]') || e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') {
      e.preventDefault();
      if (actual === items.length - 1) panel.querySelector('.va-hl-mas')?.scrollIntoView({ block: 'start', behavior: reducido ? 'auto' : 'smooth' });
      else activar(actual + 1, { desplazar: true });
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault();
      activar(Math.max(actual - 1, 0), { desplazar: true });
    } else if (e.key === ' ' && !e.target.closest?.('button, a, summary')) {
      e.preventDefault();
      alternar(actual);
    } else if (e.key === 'm' || e.key === 'M') {
      alternarSonido();
    }
  }, { signal });

  // Solo con algo que separar: un juego más o algún destacado. Los que se cargan después son todos de CS2.
  const pasa = (h) => filtro === 'todos' || (filtro === 'destacados' ? h.destacado : h.juego === filtro);
  const siguen = () => siguiente && ['todos', 'cs2'].includes(filtro);
  function pintarFiltros() {
    const juegos = [...new Set(todos.map((h) => h.juego).filter(Boolean))];
    const opciones = [['todos', 'Todos'], ...(todos.some((h) => h.destacado) ? [['destacados', 'Destacados']] : []), ...juegos.map((j) => [j, nombreJuego(j)])];
    filtros.hidden = opciones.length < 3;
    filtros.innerHTML = filtros.hidden ? '' : opciones.map(([id, nombre]) => `<button type="button" data-filtro="${esc(id)}" aria-pressed="${id === filtro}">${nombre}</button>`).join('');
  }
  filtros.addEventListener('click', (e) => {
    const b = e.target.closest('[data-filtro]');
    if (!b) return;
    filtro = b.dataset.filtro;
    for (const otro of filtros.children) otro.setAttribute('aria-pressed', String(otro === b));
    pintar();
  });

  // `desde`: el highlight por el que se empieza (al llegar, el de la dirección).
  function pintar(desde) {
    observador?.disconnect();
    items = [];
    actual = -1;
    lista = todos.filter(pasa);
    if (!lista.length) {
      panel.innerHTML = vacio('clips', 'Todavía no hay highlights',
        'Los clips que suba la comunidad desde VANTS PC y los vídeos del canal de YouTube de VANTS saldrán aquí.',
        usuario.conSesion ? '<a class="va-rk-secundario" href="#cs2/clips/manage">Ver tus clips</a>' : '');
      estado.textContent = '';
      return;
    }
    panel.innerHTML = `<ol class="va-hl-lista">${lista.map((h, i) => highlight(h, i, lista.length)).join('')}${
      siguen() ? '<li class="va-hl-mas"><button type="button" class="va-hl-boton">Cargar más</button></li>' : ''
    }</ol>`;
    panel.querySelector('.va-hl-mas button')?.addEventListener('click', cargarMas);
    items = [...panel.querySelectorAll('.va-hl-item')];
    items.forEach(prepararVideo);
    pintarSonido();
    const inicio = Math.max(0, lista.findIndex((h) => h.id === desde));
    activar(inicio, { desplazar: inicio > 0, suave: false });
    // El que se ve al desplazarse pasa a ser el actual.
    const raiz = panel.querySelector('.va-hl-lista');
    requestAnimationFrame(() => {
      if (signal.aborted) return;
      observador = new IntersectionObserver(
        (entradas) => {
          for (const en of entradas) if (en.isIntersecting && en.intersectionRatio >= 0.6) activar(items.indexOf(en.target));
        },
        { root: raiz, threshold: 0.6 },
      );
      items.forEach((li) => observador.observe(li));
    });
  }

  // Añade los de una página, sin repetir. Devuelve el primero nuevo.
  async function leer(ruta) {
    const r = await fetch(ruta, { headers: { Accept: 'application/json' }, signal });
    const j = r.ok ? await r.json() : null;
    if (!j?.ok || !Array.isArray(j.highlights)) throw new Error('highlights');
    const nuevos = j.highlights.filter((h) => h && typeof h.id === 'string' && FUENTES[h.fuente] && (h.video || h.enlace) && !todos.some((t) => t.id === h.id));
    todos.push(...nuevos);
    siguiente = j.siguiente ?? null;
    return nuevos[0]?.id;
  }

  async function cargarMas(e) {
    const b = e.currentTarget;
    b.disabled = true;
    b.textContent = 'Cargando…';
    const ultimo = lista.at(-1).id;
    try {
      const primero = await leer('/api/arena/highlights?antes=' + encodeURIComponent(siguiente));
      if (!signal.aborted) pintar(primero ?? ultimo);
    } catch {
      if (signal.aborted) return;
      b.disabled = false;
      b.textContent = 'Cargar más';
      avisar('No se pudieron cargar más. Vuelve a intentarlo.');
    }
  }

  async function cargar() {
    panel.innerHTML = esqueleto;
    try {
      await leer('/api/arena/highlights');
    } catch {
      if (signal.aborted) return;
      panel.innerHTML = vacio('aviso', 'No se pudieron cargar los highlights', 'Vuelve a intentarlo en un momento.',
        '<button type="button" class="va-rk-secundario" data-reintentar>Reintentar</button>', 'alert');
      panel.querySelector('[data-reintentar]').addEventListener('click', cargar);
      return;
    }
    if (signal.aborted) return;
    pintarFiltros();
    pintar(location.hash.split('?')[1]);
  }

  cargar();
}
