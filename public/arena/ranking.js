// Ranking de VANTS con datos reales (GET /api/arena/ranking): a la izquierda, las dos tablas (VALORANT por rango y CS2 por FACEIT);
// a la derecha, la elegida. La de CS2 es mundial y se puede ver país a país cuando hay más de uno.
import { esc } from './base.js';
import { bandera, nombrePais } from './paises.js';
import { ENTRAR_CON_STEAM, STEAM_ICONO } from './invitado.js';

const trazo = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;

const DISCORD_ICONO = 'M8 5.5q4-1.4 8 0l1.6 2.4q2.3 4.3 1.5 9.1l-3 1.5-1.2-1.8q-2.9.8-5.8 0L7.9 18.5l-3-1.5q-.8-4.8 1.5-9.1z M9.6 12.6h.01 M14.4 12.6h.01';

const PESTANAS = [
  {
    id: 'valorant', texto: 'VALORANT', titulo: 'Ranking VALORANT de VANTS',
    detalle: 'Miembros del Discord de VANTS ordenados por su rango competitivo actual, de Radiante a Hierro.',
  },
  {
    id: 'cs2', texto: 'CS2 · FACEIT', titulo: 'Ranking FACEIT de VANTS',
    detalle: 'Miembros de VANTS con FACEIT vinculado, de mayor a menor ELO. Cada cuenta de FACEIT cuenta una vez.',
  },
];

const REGLAS = {
  cs2: [
    'Primero el ELO de FACEIT; a igual ELO, el nivel.',
    'Una cuenta de FACEIT cuenta una sola vez, aunque esté vinculada desde dos accesos.',
    'Los datos llegan de FACEIT y se actualizan solos.',
  ],
  valorant: [
    'Primero el rango; a igual rango, por orden alfabético.',
    'Si tienes varias cuentas de Discord vinculadas, cuenta la de mejor rango.',
    'Solo aparecen los miembros que siguen en el Discord de VANTS. Sin cuenta VANTS sales con tu nombre y tu foto de Discord.',
    '¿Prefieres no salir? Pide en el Discord que te quiten el rol de rango.',
  ],
};

const DISCORD = 'https://discord.gg/7HdrQffZUj';
const numero = (n, decimales = 0) =>
  n.toLocaleString('es-ES', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

function hace(iso) {
  const ms = Date.parse(iso ?? '');
  if (!Number.isFinite(ms)) return 'Sin fecha';
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return 'Ahora mismo';
  if (min < 60) return `Hace ${min} min`;
  const horas = Math.round(min / 60);
  if (horas < 48) return `Hace ${horas} h`;
  return `Hace ${Math.round(horas / 24)} días`;
}

const inicial = (nombre) => `<span class="va-rk-avatar va-rk-inicial" aria-hidden="true">${esc([...nombre][0].toUpperCase())}</span>`;
const avatar = (j) =>
  j.avatar
    ? `<img class="va-rk-avatar" src="${esc(j.avatar)}" alt="" width="36" height="36" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-inicial="${esc([...j.nombre][0].toUpperCase())}">`
    : inicial(j.nombre);

// La fila entera abre su perfil de VANTS; si no se sabe quién es, el de FACEIT.
function contenedor(j, contenido) {
  if (j.pid) return `<a class="va-rk-fila" href="#u/${j.pid}" data-jugador="${j.pid}">${contenido}</a>`;
  return j.url
    ? `<a class="va-rk-fila" href="${esc(j.url)}" target="_blank" rel="noopener noreferrer">${contenido}</a>`
    : `<div class="va-rk-fila">${contenido}</div>`;
}

function filaCs2(j) {
  const sub = [j.faceit && j.faceit !== j.nombre ? esc(j.faceit) : '', j.pais ? j.pais.toUpperCase() : '']
    .filter(Boolean)
    .join(' · ');
  const cifras = [
    j.partidas != null ? `${numero(j.partidas)} partidas` : '',
    j.winrate != null ? `${numero(j.winrate)} % victorias` : '',
    j.kd != null ? `K/D ${numero(j.kd, 2)}` : '',
  ].filter(Boolean);
  return `<li data-pos="${j.pos}">${contenedor(
    j,
    `<span class="va-rk-pos">${j.pos}</span>${avatar(j)}
    <span class="va-rk-quien"><span class="va-rk-nombre">${esc(j.nombre)}</span>${sub ? `<span class="va-rk-sub">${sub}</span>` : ''}</span>
    ${j.nivel ? `<span class="va-rk-nivel" data-nivel="${j.nivel}" title="Nivel ${j.nivel} de FACEIT"><span class="va-rk-oculto">Nivel </span>${j.nivel}</span>` : '<span></span>'}
    <span class="va-rk-cifras">${cifras.join(' · ')}</span>
    <span class="va-rk-elo">${j.elo != null ? `${numero(j.elo)}<small>ELO</small>` : '—'}</span>`,
  )}</li>`;
}

function filaValorant(j) {
  return `<li data-pos="${j.pos}">${contenedor(
    j,
    `<span class="va-rk-pos">${j.pos}</span>${avatar(j)}
    <span class="va-rk-quien"><span class="va-rk-nombre">${esc(j.nombre)}</span>${j.soloDiscord ? '<span class="va-rk-sub">Miembro del Discord</span>' : ''}</span>
    <span class="va-rk-rango">${j.icono ? `<img src="${esc(j.icono)}" alt="" width="28" height="28" loading="lazy" referrerpolicy="no-referrer">` : ''}${esc(j.rango ?? 'Sin rango')}</span>
    <span class="va-rk-region">${j.region ? esc(j.region.toUpperCase()) : ''}</span>`,
  )}</li>`;
}

// Una línea: cuántos hay y de cuándo es.
const filaDatos = ({ jugadores, actualizado }) =>
  `<p class="va-rk-datos"><strong>${numero(jugadores.length)} ${jugadores.length === 1 ? 'jugador' : 'jugadores'}</strong><span>Actualizado: ${hace(actualizado).toLowerCase()}</span></p>`;

// Los países que hay en la tabla de CS2, del que más jugadores tiene al que menos.
function paisesDe(jugadores) {
  const cuenta = new Map();
  for (const { pais } of jugadores) if (pais) cuenta.set(pais, (cuenta.get(pais) ?? 0) + 1);
  return [...cuenta].sort((x, y) => y[1] - x[1]).map(([pais]) => pais);
}
const filtroPais = (paises, elegido) =>
  paises.length < 2 ? '' : `<div class="va-rk-paises" role="group" aria-label="País"><button type="button" data-pais="" aria-pressed="${!elegido}">Mundial</button>${paises
    .map((c) => `<button type="button" data-pais="${esc(c)}" aria-pressed="${c === elegido}">${bandera(c.toUpperCase())}${esc(nombrePais(c.toUpperCase()) || c.toUpperCase())}</button>`).join('')}</div>`;

const vacio = (titulo, texto, extra = '', rol = '') =>
  `<div class="va-rk-vacio"${rol ? ` role="${rol}"` : ''}>
    <h2>${titulo}</h2>
    <p>${texto}</p>${extra}
  </div>`;

function tabla(id, estado, datos, pais) {
  if (estado === 'cargando') {
    return `<div class="va-rk-esqueleto" aria-hidden="true">${'<span></span>'.repeat(6)}</div><p class="va-rk-oculto" role="status">Cargando el ranking…</p>`;
  }
  const fuente = datos?.[id];
  if (estado === 'error' || !fuente) {
    return vacio(
      'No se pudo cargar el ranking',
      'Vuelve a intentarlo en un momento.',
      '<button type="button" class="va-rk-secundario" data-reintentar>Reintentar</button>',
      'alert',
    );
  }
  if (!fuente.jugadores.length) {
    return vacio(
      'Nadie en la tabla todavía',
      id === 'cs2'
        ? 'Vincula FACEIT a tu cuenta VANTS y estrena el ranking de la comunidad.'
        : 'Cuando el bot de VANTS lea tu rango en Discord, aparecerás aquí.',
    );
  }
  if (id !== 'cs2') return `<ol class="va-rk-lista">${fuente.jugadores.map(filaValorant).join('')}</ol>`;
  // En un país, el puesto es el que tienes en él.
  const suyos = pais ? fuente.jugadores.filter((j) => j.pais === pais).map((j, i) => ({ ...j, pos: i + 1 })) : fuente.jugadores;
  return `${filtroPais(paisesDe(fuente.jugadores), pais)}<ol class="va-rk-lista">${suyos.map(filaCs2).join('')}</ol>`;
}

function lateral(id, conSesion) {
  let tarjeta;
  if (id === 'valorant') {
    tarjeta = `<h2>¿No sales en la tabla?</h2>
      <p>Entra al Discord de VANTS y consigue tu rol de rango: el bot lo lee y apareces aquí en unos minutos. No hace falta tener cuenta VANTS.</p>
      <a class="va-rk-cta" href="${DISCORD}" target="_blank" rel="noopener noreferrer">${trazo(DISCORD_ICONO)}<span>Entrar al Discord</span></a>
      ${conSesion ? '' : '<p class="va-rk-otros">Con cuenta VANTS y Discord vinculado sales con tu perfil. <a href="/entrar">Entra aquí</a>.</p>'}`;
  } else if (conSesion) {
    tarjeta = `<h2>¿No sales en la tabla?</h2>
      <p>Vincula tu cuenta de FACEIT y aparecerás con tu ELO en la próxima actualización.</p>
      <a class="va-rk-cta" href="#configuracion/conexiones?faceit">Vincular FACEIT</a>`;
  } else {
    tarjeta = `<h2>Entra para salir en la tabla</h2>
      <p>Con tu cuenta VANTS y FACEIT vinculado apareces aquí con tu ELO.</p>
      <a class="va-rk-cta" href="${ENTRAR_CON_STEAM}">${STEAM_ICONO}<span>Entrar con Steam</span></a>
      <p class="va-rk-otros">¿Tienes cuenta con Google, Discord o email? <a href="/entrar">Entra aquí</a>.</p>`;
  }
  return `<aside class="va-rk-lado" aria-label="Cómo entrar en la tabla">
    <div class="va-rk-tarjeta">${tarjeta}</div>
    <div class="va-rk-reglas"><h2>Cómo se ordena</h2><ul>${REGLAS[id].map((r) => `<li>${r}</li>`).join('')}</ul></div>
  </aside>`;
}

export function ranking(page, usuario, signal) {
  let actual = PESTANAS.find((p) => p.id === location.hash.split('?')[1])?.id ?? 'valorant';
  let estado = 'cargando';
  let datos = null;
  let pais = '';
  const boton = (p) => `<button type="button" role="tab" id="va-rk-tab-${p.id}" aria-controls="va-rk-panel" aria-selected="${p.id === actual}" tabindex="${p.id === actual ? 0 : -1}">${p.texto}</button>`;

  page.innerHTML = `<section class="va-rk">
    <div class="va-rk-indice" role="tablist" aria-label="Rankings">${PESTANAS.map(boton).join('')}</div>
    <div class="va-rk-panel" id="va-rk-panel" role="tabpanel" aria-labelledby="va-rk-tab-${actual}"></div>
  </section>`;
  const panel = page.querySelector('#va-rk-panel');
  const botones = [...page.querySelectorAll('[role="tab"]')];

  function pintar() {
    const p = PESTANAS.find((x) => x.id === actual);
    const fuente = datos?.[actual];
    panel.innerHTML = `<div class="va-rk-cabecera">
        <h1>${p.titulo}</h1>
        <p>${p.detalle}</p>
      </div>
      ${estado === 'listo' && fuente ? filaDatos(fuente) : ''}
      <div class="va-rk-cuerpo">
        <div class="va-rk-tabla" aria-busy="${estado === 'cargando'}">${tabla(actual, estado, datos, pais)}</div>
        ${lateral(actual, !!usuario.conSesion)}
      </div>`;
    panel.querySelector('[data-reintentar]')?.addEventListener('click', cargar);
    for (const b of panel.querySelectorAll('[data-pais]')) b.addEventListener('click', () => { pais = b.dataset.pais; pintar(); });
    // Si una foto no carga se ve la inicial del jugador.
    for (const img of panel.querySelectorAll('img.va-rk-avatar')) {
      img.addEventListener('error', () => img.replaceWith(document.createRange().createContextualFragment(inicial(img.dataset.inicial))), { once: true });
    }
    document.title = 'VANTS · ' + p.titulo;
  }

  function elegir(id, foco = false) {
    actual = id;
    for (const b of botones) {
      const si = b.id === 'va-rk-tab-' + id;
      b.setAttribute('aria-selected', String(si));
      b.tabIndex = si ? 0 : -1;
      if (si && foco) b.focus();
    }
    panel.setAttribute('aria-labelledby', 'va-rk-tab-' + id);
    pintar();
  }

  botones.forEach((b, i) => {
    b.addEventListener('click', () => elegir(PESTANAS[i].id));
    b.addEventListener('keydown', (e) => {
      const destino = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: PESTANAS.length - 1 }[e.key];
      if (destino === undefined) return;
      e.preventDefault();
      elegir(PESTANAS[(destino + PESTANAS.length) % PESTANAS.length].id, true);
    });
  });

  async function cargar() {
    estado = 'cargando';
    pintar();
    try {
      const r = await fetch('/api/arena/ranking', { headers: { Accept: 'application/json' }, signal });
      const j = r.ok ? await r.json() : null;
      if (!j?.ok) throw new Error('ranking');
      datos = j;
      estado = 'listo';
    } catch {
      if (signal.aborted) return;
      estado = 'error';
    }
    pintar();
  }

  pintar();
  cargar();
}
