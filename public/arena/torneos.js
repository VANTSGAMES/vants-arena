// Torneos de Arena con datos reales (GET /api/arena/torneos y, con sesión, las lecturas de cuenta
// «inscripciones» y «propuestos»), con la forma de la web de referencia: cabecera, banner para
// creadores, pestañas, filtro por juego y tarjetas. Textos y diseño propios. Cada torneo abre su
// página (inscripción incluida), que sigue en la web anterior: /torneos/<slug>.
// Comparte con Ranking las piezas de interfaz.css va-rk-tabs, va-rk-vacio, va-rk-cta y va-rk-esqueleto.
import { esc } from './base.js';
import { ENTRAR_CON_STEAM, STEAM_ICONO } from './invitado.js';

const trazo = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;

const ICONOS = {
  trofeo: 'M8 4h8v5a4 4 0 0 1-8 0z M8 6H5a3 3 0 0 0 3 4 M16 6h3a3 3 0 0 1-3 4 M12 13v4 M8 21h8 M9 17h6v4H9z',
  descubrir: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M15.5 8.5l-2 5-5 2 2-5z',
  mios: 'M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2 M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  finalizados: 'M8 2h8l-2.5 6h-3z M18 15a6 6 0 1 1-12 0 6 6 0 1 1 12 0 M12 12.5v5',
  calendario: 'M4 5h16v15H4z M4 10h16 M8 3v4M16 3v4',
  aviso: 'M12 3 2 20h20z M12 10v4m0 3v.1',
};

const PESTANAS = [
  ['descubrir', 'Descubrir'],
  ['mios', 'Mis torneos'],
  ['finalizados', 'Finalizados'],
];
const JUEGOS = [
  ['', 'Todos'],
  ['cs2', 'CS2'],
  ['valorant', 'VALORANT'],
];
const ARTE = { cs2: '/ui/cs2.webp', valorant: '/ui/valorant.webp' };
const CORTO = { cs2: 'CS2', valorant: 'VALORANT' };
const ESTADO = {
  upcoming: ['Próximo', 'proximo'],
  ongoing: ['En curso', 'vivo'],
  live: ['En curso', 'vivo'],
  archive: ['Finalizado', 'fin'],
  finished: ['Finalizado', 'fin'],
};
const INSCRIPCION = { pendiente: 'Pendiente de revisión', confirmado: 'Confirmada', rechazado: 'Rechazada' };
const PROPUESTO = {
  pendiente: 'En revisión',
  rechazado: 'No aprobado',
  upcoming: 'Publicado',
  ongoing: 'En curso',
  live: 'En curso',
  archive: 'Finalizado',
  finished: 'Finalizado',
};
const SLUG = /^[a-z0-9][a-z0-9-]{0,139}$/;

const numero = (n) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 });
const dinero = (valor, moneda) => (moneda === 'USD' ? '$' + numero(valor) : `${numero(valor)} ${esc(moneda)}`);
function fecha(iso) {
  const d = new Date(iso ?? '');
  return Number.isFinite(d.getTime())
    ? new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).format(d)
    : '';
}

const vacio = (icono, titulo, texto, extra = '', rol = '') =>
  `<div class="va-rk-vacio"${rol ? ` role="${rol}"` : ''}>
    <div class="va-rk-fondo" aria-hidden="true"><span></span><span></span></div>
    <span class="va-rk-icono">${trazo(ICONOS[icono])}</span>
    <h2>${titulo}</h2><i class="va-rk-raya" aria-hidden="true"></i>
    <p>${texto}</p>${extra}
  </div>`;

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
  return `<li><a class="va-tn-tarjeta" href="/torneos/${t.slug}">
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
  return `<li>${SLUG.test(i.slug ?? '') ? `<a class="va-tn-mia" href="/torneos/${i.slug}">${contenido}</a>` : `<div class="va-tn-mia">${contenido}</div>`}</li>`;
}

function filaPropuesto(p) {
  const publicado = ['upcoming', 'ongoing', 'live', 'archive', 'finished'].includes(p.estado) && SLUG.test(p.slug ?? '');
  const contenido = `<span><strong>${esc(p.nombre || p.slug || 'Torneo')}</strong>${p.juego ? `<small>${CORTO[p.juego] ?? esc(p.juego)}</small>` : ''}</span>
    <span class="va-tn-chip" data-estado="${esc(p.estado)}">${PROPUESTO[p.estado] ?? esc(p.estado ?? '')}</span>`;
  return `<li>${publicado ? `<a class="va-tn-mia" href="/torneos/${p.slug}">${contenido}</a>` : `<div class="va-tn-mia">${contenido}</div>`}</li>`;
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
  // La dirección puede abrir una pestaña: #torneos?mios o #torneos?finalizados.
  const pedida = location.hash.split('?')[1];
  let actual = PESTANAS.some(([id]) => id === pedida) ? pedida : 'descubrir';
  let juego = '';
  let estado = 'cargando';
  let datos = null;
  let mios = null; // lecturas de cuenta, una vez por visita; si fallan, otra al volver a la pestaña
  let fallaronMios = false;

  page.innerHTML = `<section class="va-tn">
    <div class="va-tn-cabeza"><span class="va-tn-insignia">${trazo(ICONOS.trofeo)}</span>
      <div><p>CS2 · VALORANT</p><h1>Torneos de VANTS</h1></div></div>
    <div class="va-tn-banner">
      <p class="va-tn-etiqueta">Creadores de contenido</p>
      <h2>Lleva a tu comunidad a competir</h2><i class="va-rk-raya" aria-hidden="true"></i>
      <p>¿Tienes canal en Twitch, Kick o YouTube? Propón un torneo de CS2 o VALORANT: lo revisamos y lo publicamos en VANTS. Hace falta un plan activo.</p>
      <a class="va-tn-proponer" href="/torneos/crear">${trazo(ICONOS.trofeo)}<span>Proponer torneo</span></a>
    </div>
    <div class="va-tn-barra">
      <div class="va-tn-tabs" role="tablist" aria-label="Torneos">${PESTANAS.map(
        ([id, texto]) =>
          `<button type="button" role="tab" id="va-tn-tab-${id}" aria-controls="va-tn-panel" aria-selected="${id === actual}" tabindex="${id === actual ? 0 : -1}">${trazo(ICONOS[id])}<span>${texto}</span></button>`,
      ).join('')}</div>
      <div class="va-tn-juegos" role="group" aria-label="Filtrar por juego">${JUEGOS.map(
        ([id, texto]) => `<button type="button" data-juego="${id}" aria-pressed="${id === juego}">${texto}</button>`,
      ).join('')}</div>
    </div>
    <div class="va-tn-panel" id="va-tn-panel" role="tabpanel" aria-labelledby="va-tn-tab-${actual}"></div>
  </section>`;
  const panel = page.querySelector('#va-tn-panel');
  const botones = [...page.querySelectorAll('[role="tab"]')];
  const filtros = page.querySelector('.va-tn-juegos');

  function listaPublica() {
    if (estado === 'cargando') {
      return `<div class="va-rk-esqueleto va-tn-esqueleto" aria-hidden="true">${'<span></span>'.repeat(3)}</div><p class="va-rk-oculto" role="status">Cargando los torneos…</p>`;
    }
    const fuentes = actual === 'descubrir' ? [datos?.enCurso, datos?.proximos] : [datos?.finalizados];
    if (estado === 'error' || fuentes.every((f) => !Array.isArray(f))) {
      return vacio('aviso', 'No se pudieron cargar los torneos', 'Vuelve a intentarlo en un momento.',
        '<button type="button" class="va-rk-secundario" data-reintentar>Reintentar</button>', 'alert');
    }
    const lista = fuentes.flatMap((f) => f ?? []).filter((t) => !juego || t.juego === juego);
    if (lista.length) return `<ul class="va-tn-lista">${lista.map(tarjeta).join('')}</ul>`;
    const de = juego ? ` de ${JUEGOS.find(([id]) => id === juego)[1]}` : '';
    return actual === 'descubrir'
      ? vacio('trofeo', `No hay torneos${de} abiertos ahora`,
          'Cuando se publique un torneo de CS2 o VALORANT lo verás aquí, con su fecha, premio y plazas.',
          '<button type="button" class="va-rk-secundario" data-ir="finalizados">Ver finalizados</button>')
      : vacio('finalizados', `Todavía no hay torneos${de} finalizados`, 'Aquí quedarán los torneos ya jugados, con su formato y su premio.');
  }

  function listaMia() {
    if (!usuario.conSesion) {
      return vacio('mios', 'Entra para ver tus torneos', 'Tus inscripciones y los torneos que propongas aparecen aquí.',
        `<a class="va-rk-cta" href="${ENTRAR_CON_STEAM}">${STEAM_ICONO}<span>Conecta con Steam</span></a>
        <p class="va-rk-otros">¿Tienes cuenta con Google, Discord o email? <a href="/entrar">Entra aquí</a>.</p>`);
    }
    return `<div class="va-tn-mios">
      <div class="va-tn-bloque"><h2>Tus inscripciones</h2><ul class="va-tn-filas" data-lista="inscripciones" aria-busy="true"><li class="va-tn-nota">Cargando…</li></ul></div>
      <div class="va-tn-bloque"><h2>Torneos que propusiste</h2><ul class="va-tn-filas" data-lista="propuestos" aria-busy="true"><li class="va-tn-nota">Cargando…</li></ul></div>
    </div>`;
  }

  function rellenarMios() {
    mios ??= [leerCuenta('inscripciones'), leerCuenta('propuestos')];
    const pares = [
      ['inscripciones', filaInscripcion, 'Todavía no te has inscrito en ningún torneo.'],
      ['propuestos', filaPropuesto, 'No has propuesto ningún torneo.'],
    ];
    pares.forEach(([nombre, fila, sinNada], i) => {
      mios[i].then(
        (items) => pintarMio(nombre, items.length ? items.map(fila).join('') : `<li class="va-tn-nota">${sinNada}</li>`),
        () => {
          fallaronMios = true;
          pintarMio(nombre, '<li class="va-tn-nota" role="alert">No se pudo cargar esta lista. Vuelve a abrir la pestaña para intentarlo.</li>');
        },
      );
    });
  }

  function pintarMio(nombre, html) {
    const ul = panel.querySelector(`[data-lista="${nombre}"]`);
    if (!ul || signal.aborted) return;
    ul.innerHTML = html;
    ul.setAttribute('aria-busy', 'false');
  }

  function pintar() {
    filtros.hidden = actual === 'mios';
    panel.innerHTML = actual === 'mios' ? listaMia() : listaPublica();
    panel.querySelector('[data-reintentar]')?.addEventListener('click', cargar);
    panel.querySelector('[data-ir]')?.addEventListener('click', (e) => elegir(e.currentTarget.dataset.ir, true));
    if (actual === 'mios' && usuario.conSesion) {
      if (fallaronMios) {
        mios = null;
        fallaronMios = false;
      }
      rellenarMios();
    }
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
