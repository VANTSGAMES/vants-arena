// Equipos de Arena con datos reales (GET /api/arena/equipos y, con sesión, la lectura de cuenta
// «equipos»), con la forma de la web de referencia: cabecera, pestañas, «Crear equipo», tarjetas de
// equipo y los jugadores de las plantillas. Textos y diseño propios. Crear un equipo, unirse con
// código y gestionarlo sigue en la web anterior: /mi-equipo.
// Reutiliza piezas de Torneos (va-tn-cabeza, va-tn-tabs, va-tn-filas), de Inicio (va-in-cabeza) y
// de Ranking (va-rk-vacio, va-rk-nivel, va-rk-esqueleto).
import { esc } from './base.js';
import { leerCuenta } from './torneos.js';

const trazo = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;

const ICONOS = {
  escudo: 'M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z',
  crear: 'M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z M12 9v6 M9 12h6',
  descubrir: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M15.5 8.5l-2 5-5 2 2-5z',
  mios: 'M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2 M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  jugadores: 'M3 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1 M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 11a3 3 0 1 0-1-5.8 M21 20v-1a4 4 0 0 0-3-3.9',
  aviso: 'M12 3 2 20h20z M12 10v4m0 3v.1',
};

const CREAR = '/mi-equipo';
const JUEGO = { cs2: 'CS2', valorant: 'VALORANT' };
const ARTE = { cs2: '/ui/cs2.webp', valorant: '/ui/valorant.webp' };
const ROSTER = 5;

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

let regiones = null;
function pais(codigo) {
  try {
    regiones ??= new Intl.DisplayNames(['es'], { type: 'region' });
    return regiones.of(codigo) || codigo;
  } catch {
    return codigo;
  }
}
const bandera = (codigo) => String.fromCodePoint(...[...codigo].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));

const vacio = (icono, titulo, texto, extra = '', rol = '') =>
  `<div class="va-rk-vacio"${rol ? ` role="${rol}"` : ''}>
    <div class="va-rk-fondo" aria-hidden="true"><span></span><span></span></div>
    <span class="va-rk-icono">${trazo(ICONOS[icono])}</span>
    <h2>${titulo}</h2><i class="va-rk-raya" aria-hidden="true"></i>
    <p>${texto}</p>${extra}
  </div>`;

const cabeza = (icono, titulo, texto) =>
  `<div class="va-in-cabeza"><span class="va-in-ico">${trazo(ICONOS[icono])}</span>
    <div><h2>${titulo}</h2><p>${texto}</p></div></div>`;

function tarjeta(e) {
  const meta = [e.juego ? nombreJuego(e.juego) : '', e.region ? esc(e.region) : ''].filter(Boolean).join(' · ');
  const roster = e.plantilla.slice(0, ROSTER);
  const resto = e.plantilla.length - roster.length + Math.max(0, (e.miembros ?? 0) - e.plantilla.length);
  const cuenta =
    Number.isInteger(e.miembros) ? `<span class="va-eq-cuenta">${trazo(ICONOS.jugadores)}${e.miembros} ${e.miembros === 1 ? 'jugador' : 'jugadores'}</span>` : '';
  return `<li><article class="va-eq-tarjeta">
    <div class="va-eq-arte" aria-hidden="true">${ARTE[e.juego] ? `<img src="${ARTE[e.juego]}" alt="" loading="lazy" decoding="async">` : ''}</div>
    <div class="va-eq-cuerpo">
      ${
        e.logo
          ? `<img class="va-eq-logo" src="${esc(e.logo)}" alt="" loading="lazy" decoding="async">`
          : `<span class="va-eq-logo va-eq-iniciales" aria-hidden="true">${iniciales(e.tag || e.nombre)}</span>`
      }
      <h3><span>${esc(e.nombre)}</span>${e.tag ? `<span class="va-eq-tag">${esc(e.tag)}</span>` : ''}</h3>
      ${meta ? `<p class="va-eq-meta">${meta}</p>` : ''}
      ${
        roster.length
          ? `<ul class="va-eq-roster" aria-label="Plantilla">${roster
              .map((j) => `<li><b>${esc(j.nombre)}</b>${j.rol ? ` · ${esc(j.rol)}` : ''}</li>`)
              .join('')}${resto > 0 ? `<li class="va-eq-mas">+${resto}</li>` : ''}</ul>`
          : '<p class="va-eq-sin">Todavía no ha publicado su plantilla.</p>'
      }
    </div>
    <div class="va-eq-pie">
      <span class="va-eq-paises">${e.paises
        .map((c) => `<span data-pais="${esc(c)}" title="${esc(pais(c))}" role="img" aria-label="${esc(pais(c))}">${bandera(c)}</span>`)
        .join('')}</span>
      ${cuenta}
    </div>
  </article></li>`;
}

function jugador(j) {
  const nivel = j.nivel
    ? `<span class="va-rk-nivel" data-nivel="${j.nivel}" title="Nivel ${j.nivel} de FACEIT"><span class="va-rk-oculto">Nivel </span>${j.nivel}</span>`
    : '';
  return `<li class="va-eq-jugador">
    <span class="va-eq-avatar">${
      j.avatar
        ? `<img src="${esc(j.avatar)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
        : `<span aria-hidden="true">${iniciales(j.nombre)}</span>`
    }</span>
    <span class="va-eq-quien">${nivel}<b>${esc(j.nombre)}</b></span>
    <span class="va-eq-tag">${esc(j.equipo)}</span>
    ${j.rol ? `<small>${esc(j.rol)}</small>` : ''}
  </li>`;
}

function filaMia(e) {
  const detalle = [e.tag ? esc(e.tag) : '', e.juego ? nombreJuego(e.juego) : '', e.region ? esc(e.region) : '']
    .filter(Boolean)
    .join(' · ');
  return `<li><a class="va-tn-mia" href="${CREAR}">
    <span><strong>${esc(e.nombre || e.slug || 'Equipo')}</strong>${detalle ? `<small>${detalle}</small>` : ''}</span>
    <span class="va-tn-chip"${e.capitan ? ' data-estado="confirmado"' : ''}>${e.capitan ? 'Capitán' : 'Miembro'}</span>
  </a></li>`;
}

export function equipos(page, usuario, signal) {
  const pestanas = [['descubrir', 'Descubrir equipos'], ...(usuario.conSesion ? [['mios', 'Mis equipos']] : [])];
  let actual = 'descubrir';
  let estado = 'cargando';
  let datos = null;
  let mios = null; // la lectura de cuenta, una vez por visita; si falla, otra al volver a la pestaña

  page.innerHTML = `<section class="va-eq">
    <div class="va-tn-cabeza"><span class="va-tn-insignia">${trazo(ICONOS.escudo)}</span>
      <div><p>CS2 · VALORANT</p><h1>Equipos de VANTS</h1></div></div>
    <div class="va-tn-barra va-eq-barra">
      <div class="va-tn-tabs" role="tablist" aria-label="Equipos">${pestanas
        .map(
          ([id, texto]) =>
            `<button type="button" role="tab" id="va-eq-tab-${id}" aria-controls="va-eq-panel" aria-selected="${id === actual}" tabindex="${id === actual ? 0 : -1}">${trazo(ICONOS[id])}<span>${texto}</span></button>`,
        )
        .join('')}</div>
      <a class="va-rk-cta va-eq-crear" href="${CREAR}">${trazo(ICONOS.crear)}<span>Crear equipo</span></a>
    </div>
    <div class="va-eq-panel" id="va-eq-panel" role="tabpanel" aria-labelledby="va-eq-tab-${actual}"></div>
  </section>`;
  const panel = page.querySelector('#va-eq-panel');
  const botones = [...page.querySelectorAll('[role="tab"]')];

  function descubrir() {
    if (estado === 'cargando') {
      return `<div class="va-rk-esqueleto va-eq-esqueleto" aria-hidden="true">${'<span></span>'.repeat(4)}</div><p class="va-rk-oculto" role="status">Cargando los equipos…</p>`;
    }
    if (estado === 'error') {
      return vacio('aviso', 'No se pudieron cargar los equipos', 'Vuelve a intentarlo en un momento.',
        '<button type="button" class="va-rk-secundario" data-reintentar>Reintentar</button>', 'alert');
    }
    if (!datos.equipos.length) {
      return vacio('escudo', 'Todavía no hay equipos',
        'Crea el tuyo, invita a tus compañeros con un código y apuntaos juntos a los torneos de VANTS.',
        `<a class="va-rk-secundario" href="${CREAR}">Crear equipo</a>`);
    }
    return `<div class="va-in-fila" data-bloque="equipos">
        ${cabeza('escudo', 'Equipos de la comunidad', 'Primero los que tienen más jugadores en su plantilla.')}
        <ul class="va-eq-lista">${datos.equipos.map(tarjeta).join('')}</ul>
      </div>
      ${
        datos.jugadores.length
          ? `<div class="va-in-fila" data-bloque="jugadores">
          ${cabeza('jugadores', 'Jugadores de los equipos', 'Los de nivel de FACEIT más alto van primero.')}
          <ul class="va-eq-jugadores">${datos.jugadores.map(jugador).join('')}</ul>
        </div>`
          : ''
      }`;
  }

  function misEquipos() {
    return `<div class="va-tn-bloque"><h2>Tus equipos</h2>
      <ul class="va-tn-filas" data-lista="mios" aria-busy="true"><li class="va-tn-nota">Cargando…</li></ul>
      <p class="va-eq-gestion">Para invitar con un código, cambiar el logo o salir de un equipo, entra en <a href="${CREAR}">Mi equipo</a>.</p></div>`;
  }

  function rellenarMios() {
    const pedido = (mios ??= leerCuenta('equipos'));
    pedido.then(
      (items) =>
        pintarMios(
          items.length
            ? items.map(filaMia).join('')
            : `<li class="va-tn-nota">Todavía no tienes equipo. <a href="${CREAR}">Crea uno o únete con un código</a>.</li>`,
        ),
      () => {
        if (mios === pedido) mios = null;
        pintarMios('<li class="va-tn-nota" role="alert">No se pudieron cargar tus equipos. Vuelve a abrir la pestaña para intentarlo.</li>');
      },
    );
  }

  function pintarMios(html) {
    const ul = panel.querySelector('[data-lista="mios"]');
    if (!ul || signal.aborted) return;
    ul.innerHTML = html;
    ul.setAttribute('aria-busy', 'false');
  }

  function pintar() {
    panel.innerHTML = actual === 'mios' ? misEquipos() : descubrir();
    panel.querySelector('[data-reintentar]')?.addEventListener('click', cargar);
    if (actual === 'mios') rellenarMios();
  }

  function elegir(id, foco = false) {
    actual = id;
    for (const b of botones) {
      const si = b.id === 'va-eq-tab-' + id;
      b.setAttribute('aria-selected', String(si));
      b.tabIndex = si ? 0 : -1;
      if (si && foco) b.focus();
    }
    panel.setAttribute('aria-labelledby', 'va-eq-tab-' + id);
    pintar();
  }

  botones.forEach((b, i) => {
    b.addEventListener('click', () => elegir(pestanas[i][0]));
    b.addEventListener('keydown', (e) => {
      const destino = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: pestanas.length - 1 }[e.key];
      if (destino === undefined) return;
      e.preventDefault();
      elegir(pestanas[(destino + pestanas.length) % pestanas.length][0], true);
    });
  });

  async function cargar() {
    estado = 'cargando';
    if (actual === 'descubrir') pintar();
    try {
      const r = await fetch('/api/arena/equipos', { headers: { Accept: 'application/json' }, signal });
      const j = r.ok ? await r.json() : null;
      if (!j?.ok || !Array.isArray(j.equipos) || !Array.isArray(j.jugadores)) throw new Error('equipos');
      datos = j;
      estado = 'listo';
    } catch {
      if (signal.aborted) return;
      estado = 'error';
    }
    if (actual === 'descubrir') pintar();
  }

  pintar();
  cargar();
}
