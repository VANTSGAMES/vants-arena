// Equipos de Arena con datos reales (GET /api/arena/equipos), con la forma de la web de referencia: cabecera,
// pestañas, «Crear equipo», tarjetas de equipo y los jugadores de las plantillas. Textos y diseño propios.
// Con sesión, «Mis equipos» (mis-equipos.js) crea, invita y lleva tus equipos. La dirección puede abrirla:
// #equipos?mios, #equipos?crear o un enlace de invitación, #equipos?codigo=XXXXXXXX.
// Reutiliza piezas de Torneos (va-tn-cabeza, va-tn-tabs), de Inicio (va-in-cabeza) y de Ranking (va-rk-vacio,
// va-rk-nivel, va-rk-esqueleto).
import { entrarYVolver, esc } from './base.js';
import { arteJuego, nombreJuego } from './juegos.js';
import { CODIGO, misEquipos } from './mis-equipos.js';
import { bandera, esPais, nombrePais } from './paises.js';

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

const ROSTER = 5;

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

function miembro(j) {
  const nombre = `<b>${esc(j.nombre)}</b>`;
  const foto = j.avatar ? `<img src="${esc(j.avatar)}" width="18" height="18" alt="" loading="lazy" referrerpolicy="no-referrer">` : '';
  return j.pid ? `<a href="#u/${j.pid}" data-jugador="${j.pid}">${foto}${nombre}</a>` : nombre;
}

function tarjeta(e) {
  const meta = [e.juego ? esc(nombreJuego(e.juego)) : '', e.region ? esc(e.region) : ''].filter(Boolean).join(' · ');
  const roster = e.plantilla.slice(0, ROSTER);
  const resto = e.plantilla.length - roster.length + Math.max(0, (e.miembros ?? 0) - e.plantilla.length);
  const cuenta =
    Number.isInteger(e.miembros) ? `<span class="va-eq-cuenta">${trazo(ICONOS.jugadores)}${e.miembros} ${e.miembros === 1 ? 'jugador' : 'jugadores'}</span>` : '';
  return `<li><article class="va-eq-tarjeta">
    <div class="va-eq-arte" aria-hidden="true">${arteJuego(e.juego) ? `<img src="${arteJuego(e.juego)}" alt="" loading="lazy" decoding="async">` : ''}</div>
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
              .map((j) => `<li>${miembro(j)}${j.rol ? ` · ${esc(j.rol)}` : ''}</li>`)
              .join('')}${resto > 0 ? `<li class="va-eq-mas">+${resto}</li>` : ''}</ul>`
          : '<p class="va-eq-sin">Todavía no ha publicado su plantilla.</p>'
      }
    </div>
    <div class="va-eq-pie">
      <span class="va-eq-paises">${e.paises
        .filter(esPais)
        .map((c) => `<span data-pais="${c}" title="${esc(nombrePais(c))}">${bandera(c, esc(nombrePais(c)))}</span>`)
        .join('')}</span>
      ${cuenta}
    </div>
  </article></li>`;
}

function jugador(j) {
  const nivel = j.nivel
    ? `<span class="va-rk-nivel" data-nivel="${j.nivel}" title="Nivel ${j.nivel} de FACEIT"><span class="va-rk-oculto">Nivel </span>${j.nivel}</span>`
    : '';
  const etiqueta = j.pid ? 'a' : 'span';
  const quien = `<b${j.pid ? ` data-jugador="${j.pid}"` : ''}>${esc(j.nombre)}</b>`;
  return `<li class="va-eq-jugador">
    <${etiqueta} class="va-eq-avatar"${j.pid ? ` href="#u/${j.pid}" data-jugador="${j.pid}" aria-label="Ver perfil de ${esc(j.nombre)}"` : ''}>${
      j.avatar
        ? `<img src="${esc(j.avatar)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
        : `<span aria-hidden="true">${iniciales(j.nombre)}</span>`
    }</${etiqueta}>
    <span class="va-eq-quien">${nivel}${j.pid ? `<a href="#u/${j.pid}">${quien}</a>` : quien}</span>
    <span class="va-eq-tag">${esc(j.equipo)}</span>
    ${j.rol ? `<small>${esc(j.rol)}</small>` : ''}
  </li>`;
}

// Sin sesión, quien llega a «Mis equipos» o con una invitación entra primero y vuelve aquí mismo.
function pideEntrar(consulta, codigo) {
  if (codigo) {
    return `<div class="va-me-invitacion"><div><strong>Te han invitado a un equipo</strong>
      <p>Entra con tu cuenta VANTS y únete con el código <b>${esc(codigo)}</b>.</p></div>
      <a class="va-rk-cta" href="${esc(entrarYVolver())}">Entrar para unirme</a></div>`;
  }
  if (consulta !== 'mios' && consulta !== 'crear') return '';
  return `<div class="va-me-invitacion"><div><strong>Entra para llevar tu equipo</strong>
    <p>Tu plantilla y el código para invitar a tus compañeros están en tu cuenta VANTS.</p></div>
    <a class="va-rk-cta" href="${esc(entrarYVolver())}">Entrar</a></div>`;
}

export function equipos(page, usuario, signal) {
  const pestanas = [['descubrir', 'Descubrir equipos'], ...(usuario.conSesion ? [['mios', 'Mis equipos']] : [])];
  const consulta = location.hash.split('?')[1] ?? '';
  const invitacion = new URLSearchParams(consulta).get('codigo') ?? '';
  const codigo = CODIGO.test(invitacion) ? invitacion.toUpperCase() : '';
  let actual = usuario.conSesion && (codigo || ['mios', 'crear'].includes(consulta)) ? 'mios' : 'descubrir';
  let estado = 'cargando';
  let datos = null;
  const mios = misEquipos(usuario, signal, () => elegir('mios'));
  const crear = usuario.conSesion
    ? (clase) => `<button type="button" class="${clase}" data-crear>${trazo(ICONOS.crear)}<span>Crear equipo</span></button>`
    : (clase) => `<a class="${clase}" href="${esc(entrarYVolver('equipos?crear'))}">${trazo(ICONOS.crear)}<span>Crear equipo</span></a>`;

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
      ${crear('va-rk-cta va-eq-crear')}
    </div>
    ${usuario.conSesion ? '' : pideEntrar(consulta, codigo)}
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
        crear('va-rk-secundario'));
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

  function pintar() {
    mios.desmontar();
    if (actual === 'mios') {
      panel.innerHTML = '<div></div>';
      mios.montar(panel.firstElementChild);
      return;
    }
    panel.innerHTML = descubrir();
    panel.querySelector('[data-reintentar]')?.addEventListener('click', cargar);
    panel.querySelector('[data-crear]')?.addEventListener('click', mios.crear);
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

  page.querySelector('.va-eq-barra [data-crear]')?.addEventListener('click', mios.crear);
  pintar();
  cargar();
  if (!usuario.conSesion) return;
  // Lo que pide la dirección se hace una vez: al cerrar el diálogo queda #equipos?mios y recargar no lo repite.
  const pedido = codigo ? mios.unirse(codigo) : consulta === 'crear' ? mios.crear() : null;
  const { hash } = location;
  pedido?.addEventListener('close', () => {
    // Si se ha cerrado por irse a otra sección (`signal`), la dirección ya no es de esta vista.
    if (!signal.aborted && location.hash === hash) history.replaceState(null, '', location.pathname + location.search + '#equipos?mios');
  });
}
