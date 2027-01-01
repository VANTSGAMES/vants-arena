// Torneos de Arena con datos reales (GET /api/arena/torneos y, con sesión, la lectura de cuenta
// «inscripciones»): cabecera, pestañas, filtro por juego y tarjetas.
// Los torneos de la comunidad se gestionan en copas.js.
// Cada torneo abre su ficha (#torneos?<slug>, torneo.js), con la inscripción.
// Comparte con Ranking las piezas de interfaz.css va-rk-tabs, va-rk-vacio, va-rk-cta y va-rk-esqueleto.
import { montarCopas } from './copas.js';
import { entrarYVolver, esc } from './base.js';
import { ENTRAR_CON_STEAM, STEAM_ICONO } from './invitado.js';
import { abrirTorneo } from './organizar.js';
import { torneo } from './torneo.js';
import { ARTE, dinero, ESTADO, fichaDe, ICONOS, INSCRIPCION, RESERVADAS, SLUG, trazo, vacio } from './torneos-piezas.js';

const PESTANAS = [
  ['descubrir', 'Descubrir'],
  ['mios', 'Mis torneos'],
  ['finalizados', 'Finalizados'],
];
const JUEGOS = [
  ['', 'Todos'],
  ['valorant', 'VALORANT'],
  ['cs2', 'CS2'],
];
const CORTO = { cs2: 'CS2', valorant: 'VALORANT' };
function fecha(iso) {
  const d = new Date(iso ?? '');
  return Number.isFinite(d.getTime())
    ? new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).format(d)
    : '';
}

// También la usa la portada (inicio.js) para los torneos con premio.
export function tarjeta(t) {
  const [estado, clase] = ESTADO[t.estado] ?? ['', ''];
  const arte = t.logo || ARTE[t.juego];
  const meta = [
    CORTO[t.juego] ?? (t.nombreJuego ? esc(t.nombreJuego) : ''),
    t.region ? esc(t.region) : '',
    t.modalidad === 'lan' ? 'Presencial' : 'Online',
    t.plazas ? `${t.plazas} equipos` : '',
    t.formato ? esc(t.formato) : '',
    t.cuota > 0 ? `Inscripción ${dinero(t.cuota, t.premio?.moneda ?? 'USD')}` : t.cuota === 0 ? 'Inscripción gratis' : '',
  ].filter(Boolean);
  return `<li><a class="va-tn-tarjeta" href="${fichaDe(t.slug)}">
    <span class="va-tn-arte">${arte ? `<img src="${esc(arte)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}
      ${estado ? `<span class="va-tn-estado" data-estado="${clase}">${estado}</span>` : ''}
      ${t.major ? '<span class="va-tn-major">Major</span>' : ''}
    </span>
    <span class="va-tn-cuerpo">
      <span class="va-tn-datos">
        <span class="va-tn-fecha">${trazo(ICONOS.calendario)}${fecha(t.empieza) || 'Fecha por anunciar'}</span>
        ${t.premio ? `<span class="va-tn-premio">${trazo(ICONOS.trofeo)}${dinero(t.premio.valor, t.premio.moneda)}</span>` : ''}
      </span>
      <h3>${esc(t.nombre)}</h3>
      <span class="va-tn-meta">${meta.join(' · ')}</span>
    </span>
  </a></li>`;
}

function filaInscripcion(i) {
  const equipo = [i.name ? esc(i.name) : '', i.tag ? `[${esc(i.tag)}]` : ''].filter(Boolean).join(' ');
  const detalle = [equipo ? 'Equipo ' + equipo : '', fecha(i.starts_at)].filter(Boolean).join(' · ');
  const contenido = `<span><strong>${esc(i.torneo || i.slug || 'Torneo')}</strong>${detalle ? `<small>${detalle}</small>` : ''}</span>
    <span class="va-tn-chip" data-estado="${esc(i.status)}">${INSCRIPCION[i.status] ?? esc(i.status ?? '')}</span>`;
  return `<li>${SLUG.test(i.slug ?? '') ? `<a class="va-tn-mia" href="${fichaDe(i.slug)}">${contenido}</a>` : `<div class="va-tn-mia">${contenido}</div>`}</li>`;
}

// Lecturas de cuenta con el token de la sesión (como lecturas.js). Sin reintentos automáticos.
// También la usa Equipos (equipos.js) para «Mis equipos».
export async function leerCuenta(recurso) {
  const token = window.VantsSesion?.token();
  if (!token) throw new Error('sin_sesion');
  const r = await fetch('/api/arena/cuenta/' + recurso, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
    cache: 'no-store',
  });
  const d = r.ok ? await r.json() : null;
  if (!d?.ok || !Array.isArray(d.items)) throw new Error('cuenta');
  return d.items;
}

export function torneos(page, usuario, signal) {
  // La dirección puede abrir una pestaña (#torneos?mios o #torneos?finalizados) o la ficha de un torneo.
  const pedida = location.hash.split('?')[1];
  const [apartado, elegido] = [pedida?.split('&')[0], new URLSearchParams(pedida?.split('&').slice(1).join('&'))];
  if (SLUG.test(pedida ?? '') && !RESERVADAS.includes(pedida)) return torneo(page, usuario, signal, pedida);
  const organiza = usuario.datos?.organiza === true;
  if (pedida === 'organizar' && organiza) return abrirTorneo(page, signal);
  let actual = PESTANAS.some(([id]) => id === pedida) ? pedida : 'descubrir';
  let juego = '';
  let estado = 'cargando';
  let datos = null;
  let mias = null; // tus inscripciones, una vez por visita; si fallan, otra al volver a la pestaña

  page.innerHTML = `<section class="va-tn">
    <div class="va-title"><h1>Torneos de VANTS</h1>
      ${organiza ? '<a class="va-rk-secundario" href="#torneos?organizar">Abrir torneo oficial</a>' : ''}
      ${usuario.conSesion ? '<button type="button" class="va-rk-cta" data-crear-copa>Crear torneo</button>' : '<a class="va-rk-cta" data-crear-copa href="' + entrarYVolver(apartado === 'crear' ? 'torneos?' + pedida : 'torneos?crear') + '">Crear torneo</a>'}
    </div>
    <dialog class="va-copa-dialogo" aria-labelledby="titulo-copa"></dialog>
    <div class="va-tn-barra">
      <div class="va-tn-tabs" role="tablist" aria-label="Torneos">${PESTANAS.map(
        ([id, texto]) =>
          `<button type="button" role="tab" id="va-tn-tab-${id}" aria-controls="va-tn-panel" aria-selected="${id === actual}" tabindex="${id === actual ? 0 : -1}">${trazo(ICONOS[id])}<span>${texto}</span></button>`,
      ).join('')}</div>
      <div class="va-tn-juegos" role="group" aria-label="Filtrar por juego">${JUEGOS.map(
        ([id, texto]) => `<button type="button" data-juego="${id}" aria-pressed="${id === juego}">${texto}</button>`,
      ).join('')}</div>
    </div>
    <div data-aviso-copas role="status"></div>
    <div data-copas></div>
    <div class="va-tn-panel" id="va-tn-panel" role="tabpanel" aria-labelledby="va-tn-tab-${actual}"></div>
  </section>`;
  const panel = page.querySelector('#va-tn-panel');
  const botones = [...page.querySelectorAll('[role="tab"]')];
  const filtros = page.querySelector('.va-tn-juegos');

  const copas = montarCopas(page, usuario, signal, () => elegir('mios'), elegido);
  // #torneos?crear (y lo elegido en la portada: &juego, &plazas y &nombre): abre el diálogo o, sin sesión, lleva a entrar y vuelve ahí. Al cerrarlo, la dirección queda como estaba
  // para que el mismo enlace lo abra otra vez.
  if (apartado === 'crear') {
    const crear = page.querySelector('[data-crear-copa]');
    if (usuario.conSesion) {
      page.querySelector('.va-copa-dialogo').addEventListener('close', () => {
        if (location.hash.startsWith('#torneos?crear')) history.replaceState(history.state, '', '#torneos');
      });
      crear.click();
    } else page.querySelector('[data-aviso-copas]').innerHTML = `Entra para crear tu torneo. <a href="${esc(crear.getAttribute('href'))}">Entrar</a>`;
  }

  function listaPublica() {
    if (estado === 'cargando') {
      return `<div class="va-rk-esqueleto va-tn-esqueleto" aria-hidden="true">${'<span></span>'.repeat(3)}</div><p class="va-rk-oculto" role="status">Cargando los torneos…</p>`;
    }
    const fuentes = actual === 'descubrir' ? [datos?.enCurso, datos?.proximos] : [datos?.finalizados];
    if (estado === 'error' || fuentes.every((f) => !Array.isArray(f))) {
      return vacio('No se pudieron cargar los torneos', 'Vuelve a intentarlo en un momento.',
        '<button type="button" class="va-rk-secundario" data-reintentar>Reintentar</button>', 'alert');
    }
    const lista = fuentes.flatMap((f) => f ?? []).filter((t) => !juego || t.juego === juego);
    if (lista.length) return `<ul class="va-tn-lista">${lista.map(tarjeta).join('')}</ul>`;
    const de = juego ? ` de ${JUEGOS.find(([id]) => id === juego)[1]}` : '';
    return actual === 'descubrir'
      ? vacio(`No hay torneos${de} abiertos ahora`,
          'Cuando se publique un torneo de CS2 o VALORANT lo verás aquí, con su fecha, premio y plazas.',
          '<button type="button" class="va-rk-secundario" data-ir="finalizados">Ver finalizados</button>')
      : vacio(`Todavía no hay torneos${de} finalizados`, 'Aquí quedarán los torneos ya jugados, con su formato y su premio.');
  }

  function listaMia() {
    if (!usuario.conSesion) {
      return vacio('Entra para ver tus torneos', 'Tus inscripciones aparecen aquí.',
        `<a class="va-rk-cta" href="${ENTRAR_CON_STEAM}">${STEAM_ICONO}<span>Entrar con Steam</span></a>
        <p class="va-rk-otros">¿Tienes cuenta con Google, Discord o email? <a href="/entrar">Entra aquí</a>.</p>`);
    }
    return '<div class="va-tn-bloque"><h2>Tus inscripciones</h2><ul class="va-tn-filas" data-lista="inscripciones" aria-busy="true"><li class="va-tn-nota">Cargando…</li></ul></div>';
  }

  function rellenarMias() {
    mias ??= leerCuenta('inscripciones');
    mias.then(
      (items) => pintarMias(items.length ? items.map(filaInscripcion).join('') : '<li class="va-tn-nota">Todavía no te has inscrito en ningún torneo.</li>'),
      () => {
        mias = null;
        pintarMias('<li class="va-tn-nota" role="alert">No se pudo cargar esta lista. Vuelve a abrir la pestaña para intentarlo.</li>');
      },
    );
  }

  function pintarMias(html) {
    const ul = panel.querySelector('[data-lista="inscripciones"]');
    if (!ul || signal.aborted) return;
    ul.innerHTML = html;
    ul.setAttribute('aria-busy', 'false');
  }

  function pintar() {
    filtros.hidden = actual === 'mios';
    panel.innerHTML = actual === 'mios' ? listaMia() : listaPublica();
    copas(actual, juego);
    panel.querySelector('[data-reintentar]')?.addEventListener('click', cargar);
    panel.querySelector('[data-ir]')?.addEventListener('click', (e) => elegir(e.currentTarget.dataset.ir, true));
    if (actual === 'mios' && usuario.conSesion) rellenarMias();
  }

  function elegir(id, foco = false) {
    actual = id;
    for (const b of botones) {
      const si = b.id === 'va-tn-tab-' + id;
      b.setAttribute('aria-selected', String(si));
      b.tabIndex = si ? 0 : -1;
      if (si && foco) b.focus();
    }
    panel.setAttribute('aria-labelledby', 'va-tn-tab-' + id);
    pintar();
  }

  botones.forEach((b, i) => {
    b.addEventListener('click', () => elegir(PESTANAS[i][0]));
    b.addEventListener('keydown', (e) => {
      const destino = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: PESTANAS.length - 1 }[e.key];
      if (destino === undefined) return;
      e.preventDefault();
      elegir(PESTANAS[(destino + PESTANAS.length) % PESTANAS.length][0], true);
    });
  });
  for (const b of filtros.querySelectorAll('button')) {
    b.addEventListener('click', () => {
      juego = b.dataset.juego;
      for (const otro of filtros.querySelectorAll('button')) otro.setAttribute('aria-pressed', String(otro === b));
      pintar();
    });
  }

  async function cargar() {
    estado = 'cargando';
    if (actual !== 'mios') pintar();
    try {
      const r = await fetch('/api/arena/torneos', { headers: { Accept: 'application/json' }, signal });
      const j = r.ok ? await r.json() : null;
      if (!j?.ok) throw new Error('torneos');
      datos = j;
      estado = 'listo';
    } catch {
      if (signal.aborted) return;
      estado = 'error';
    }
    if (actual !== 'mios') pintar();
  }

  pintar();
  cargar();
}
