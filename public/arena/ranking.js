// Ranking de la comunidad VANTS. Las posiciones se conservan al filtrar.
// El día y la semana son los puntos de las partidas de Jugar.
import { esc } from './base.js';
import { CLASIFICACIONES, clasificacion } from './competicion.js';
import { puntos, quedan } from './carrera.js';
import { ENTRAR_CON_STEAM, STEAM_ICONO } from './invitado.js';

const trazo = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;

const ICONOS = {
  cs2: 'M12 2v5M12 17v5M2 12h5M17 12h5 M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
  valorant: 'M3 5l8 14h3L6 5z M21 5l-6 9h-3.2L18 5z',
  dia: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  semana: 'M4 5h16v15H4z M4 10h16 M8 3v4M16 3v4',
  trofeo: 'M8 4h8v5a4 4 0 0 1-8 0z M8 6H5a3 3 0 0 0 3 4 M16 6h3a3 3 0 0 1-3 4 M12 13v4 M8 21h8 M9 17h6v4H9z',
  medida: 'M3 3v18h18 M8 16v-4m5 4V6m5 10v-7',
  grupo: 'M2 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 3 0 6m1 4q4 0 4 6',
  corona: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z',
  reloj: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
  aviso: 'M12 3 2 20h20z M12 10v4m0 3v.1',
  discord:
    'M8 5.5q4-1.4 8 0l1.6 2.4q2.3 4.3 1.5 9.1l-3 1.5-1.2-1.8q-2.9.8-5.8 0L7.9 18.5l-3-1.5q-.8-4.8 1.5-9.1z M9.6 12.6h.01 M14.4 12.6h.01',
};

const PESTANAS = [
  {
    id: 'cs2', texto: 'CS2 · FACEIT', etiqueta: 'Temporada · Counter-Strike 2', titulo: 'Ranking FACEIT de VANTS',
    detalle: 'Miembros de VANTS con FACEIT vinculado, de mayor a menor ELO. Cada cuenta de FACEIT cuenta una vez.',
  },
  {
    id: 'valorant', texto: 'VALORANT', etiqueta: 'Temporada · VALORANT', titulo: 'Ranking VALORANT de VANTS',
    detalle: 'Miembros del Discord de VANTS ordenados por su rango competitivo actual, de Radiante a Hierro.',
  },
  {
    id: 'dia', texto: 'Día', etiqueta: 'Buscador de VANTS', titulo: 'Ranking del día',
    detalle: 'Puntos por las partidas de hoy en el buscador de VANTS.',
  },
  {
    id: 'semana', texto: 'Semana', etiqueta: 'Buscador de VANTS', titulo: 'Ranking semanal',
    detalle: 'Puntos acumulados de lunes a domingo en el buscador de VANTS.',
  },
  ...CLASIFICACIONES,
];

const PUNTOS = [
  'Jugar suma 1 punto y ganar, 3.',
  'A igual puntos, va delante quien más ha ganado.',
  'Hora doble · Las victorias suman 6 puntos si la partida empieza de 18:00 a 20:00 de Venezuela.',
  'Ambos equipos deben confirmar el resultado. Solo cuentan partidas de al menos cinco minutos.',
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
  dia: ['El día empieza a las 00:00, hora de Venezuela.', ...PUNTOS],
  semana: ['La semana va de lunes a domingo, hora de Venezuela.', ...PUNTOS],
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
  const sub = [j.faceit && j.faceit !== j.nombre ? esc(j.faceit) : '', j.pais ? esc(j.pais.toUpperCase()) : '']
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

const veces = (n, uno, varios) => `${numero(n)} ${n === 1 ? uno : varios}`;
function filaJugar(j) {
  return `<li data-pos="${j.pos}">${contenedor(
    j,
    `<span class="va-rk-pos">${j.pos}</span>${avatar(j)}
    <span class="va-rk-quien"><span class="va-rk-nombre">${esc(j.nombre)}</span><span class="va-rk-sub">${veces(j.jugadas, 'partida', 'partidas')} · ${veces(j.ganadas, 'ganada', 'ganadas')}${j.premio ? ` · <b class="va-rk-premio">+${j.premio} créditos</b>` : j.faltan ? ` · le ${j.faltan === 1 ? 'falta 1 rival' : `faltan ${j.faltan} rivales`}` : ''}</span></span>
    <span class="va-rk-elo va-rk-puntos">${numero(j.puntos)}<small>${puntos(j.puntos)}</small></span>`,
  )}</li>`;
}

const celda = (icono, etiqueta, valor, detalle) =>
  `<div><dt>${trazo(ICONOS[icono])}${etiqueta}</dt><dd><strong>${valor}</strong><span>${detalle}</span></dd></div>`;

function filaDatos(id, fuente) {
  const n = fuente.jugadores.length;
  const primero = fuente.jugadores[0];
  const cuantos = `${n} ${n === 1 ? 'jugador' : 'jugadores'}`;
  if (id === 'cs2') {
    return `<dl class="va-rk-datos">
      ${celda('medida', 'Se mide', 'ELO de FACEIT', 'Nivel del 1 al 10')}
      ${celda('grupo', 'En la tabla', cuantos, 'Con FACEIT vinculado')}
      ${celda('corona', 'Arriba del todo', primero ? esc(primero.nombre) : 'Todavía nadie', primero?.elo != null ? `${numero(primero.elo)} ELO` : '—')}
      ${celda('reloj', 'Actualizado', hace(fuente.actualizado), 'Datos de FACEIT')}
    </dl>`;
  }
  if (enJugar(id)) {
    return `<dl class="va-rk-datos">
      ${celda('medida', 'Se mide', 'Puntos', 'Jugar 1 · Ganar 3')}
      ${celda('grupo', 'En la tabla', veces(fuente.total, 'jugador', 'jugadores'), 'Con partidas en VANTS')}
      ${celda('corona', 'Arriba del todo', primero ? esc(primero.nombre) : 'Todavía nadie', primero ? `${numero(primero.puntos)} ${puntos(primero.puntos)}` : '—')}
      ${celda('reloj', 'Cierra en', quedan(fuente.hasta), 'Hora de Venezuela')}
    </dl>`;
  }
  return `<dl class="va-rk-datos">
    ${celda('medida', 'Se mide', 'Rango competitivo', 'De Hierro a Radiante')}
    ${celda('grupo', 'En la tabla', cuantos, 'Miembros del Discord de VANTS')}
    ${celda('corona', 'Arriba del todo', primero ? esc(primero.nombre) : 'Todavía nadie', primero?.rango ? esc(primero.rango) : '—')}
    ${celda('reloj', 'Actualizado', hace(fuente.actualizado), 'Datos de VALORANT')}
  </dl>`;
}

const vacio = (icono, titulo, texto, extra = '', rol = '') =>
  `<div class="va-rk-vacio"${rol ? ` role="${rol}"` : ''}>
    <div class="va-rk-fondo" aria-hidden="true"><span></span><span></span></div>
    <span class="va-rk-icono">${trazo(ICONOS[icono])}</span>
    <h2>${titulo}</h2><i class="va-rk-raya" aria-hidden="true"></i>
    <p>${texto}</p>${extra}
  </div>`;

const enJugar = (id) => id === 'dia' || id === 'semana';
const fuenteDe = (id, datos) => (enJugar(id) ? datos?.carrera?.[id] : datos?.[id]);

function tabla(id, estado, datos) {
  if (estado === 'cargando') {
    return `<div class="va-rk-esqueleto" aria-hidden="true">${'<span></span>'.repeat(6)}</div><p class="va-rk-oculto" role="status">Cargando el ranking…</p>`;
  }
  const fuente = fuenteDe(id, datos);
  if (estado === 'error' || !fuente) {
    return vacio(
      'aviso',
      'No se pudo cargar el ranking',
      'Vuelve a intentarlo en un momento.',
      '<button type="button" class="va-rk-secundario" data-reintentar>Reintentar</button>',
      'alert',
    );
  }
  if (!fuente.jugadores.length && enJugar(id)) {
    return vacio(
      id,
      `Nadie ha jugado ${id === 'dia' ? 'hoy' : 'esta semana'} todavía`,
      'Juega una partida en VANTS y confirma el marcador con el otro equipo.',
      '<a class="va-rk-secundario" href="#cs2/play">Jugar</a>',
    );
  }
  if (!fuente.jugadores.length) {
    return vacio(
      'trofeo',
      'Nadie en la tabla todavía',
      id === 'cs2'
        ? 'Vincula FACEIT a tu cuenta VANTS y estrena el ranking de la comunidad.'
        : 'Cuando el bot de VANTS lea tu rango en Discord, aparecerás aquí.',
    );
  }
  const fila = enJugar(id) ? filaJugar : id === 'cs2' ? filaCs2 : filaValorant;
  return `<ol class="va-rk-lista">${fuente.jugadores.map(fila).join('')}</ol>`;
}

// La búsqueda es local a la tabla recibida. Nunca recalcula puestos ni envía el texto.
function filtros(panel, id, jugadores) {
  const filas = [...panel.querySelectorAll('.va-rk-lista > li')];
  if (!filas.length || !['cs2', 'valorant'].includes(id)) return;
  const campo = id === 'cs2' ? 'pais' : 'region';
  const zona = j => j[campo]?.toUpperCase() || '';
  const zonas = [...new Set(jugadores.map(zona).filter(Boolean))].sort();
  const barra = document.createElement('div');
  barra.className = 'vc-rk-filtros';
  barra.innerHTML = `<input type="search" aria-label="Buscar jugador" placeholder="Buscar jugador" maxlength="80">
    <select aria-label="${campo === 'pais' ? 'País' : 'Región'}"><option value="">Global VANTS</option>
      ${zonas.map(z => `<option>${esc(z)}</option>`).join('')}</select>
    <output aria-live="polite"></output>`;
  filas[0].parentNode.before(barra);
  const texto = barra.querySelector('input');
  const filtro = barra.querySelector('select');
  filtro.hidden = !zonas.length;
  function aplicar() {
    const q = texto.value.trim().toLowerCase();
    let n = 0;
    filas.forEach((fila, i) => {
      const j = jugadores[i];
      fila.hidden = (filtro.value && filtro.value !== zona(j)) ||
        ![j.nombre, j.faceit].some(alias => (alias || '').toLowerCase().includes(q));
      if (!fila.hidden) n++;
    });
    barra.querySelector('output').textContent = n ? `${n} de ${filas.length}` : 'Sin coincidencias';
  }
  texto.addEventListener('input', aplicar);
  filtro.addEventListener('change', aplicar);
  aplicar();
}

const deLosPremios = ({ creditos: [uno, dos, tres], rivales }) => [
  `El lunes, los tres primeros ganan ${uno}, ${dos} y ${tres} créditos VANTS. Se abonan solos.`,
  `Para cobrar hay que haber tenido ${rivales} rivales distintos; si a alguien le faltan, cobra el siguiente.`,
];

function lateral(id, conSesion, premios) {
  let tarjeta;
  if (enJugar(id) && conSesion) {
    tarjeta = `<h2>Súmate a la carrera</h2>
      <p>Busca partida en VANTS, juégala y confirma el resultado con el rival.</p>
      <a class="va-rk-cta" href="#cs2/play">Jugar</a>`;
  } else if (id === 'valorant') {
    tarjeta = `<h2>¿No sales en la tabla?</h2>
      <p>Entra al Discord de VANTS y consigue tu rol de rango: el bot lo lee y apareces aquí en unos minutos. No hace falta tener cuenta VANTS.</p>
      <a class="va-rk-cta" href="${DISCORD}" target="_blank" rel="noopener noreferrer">${trazo(ICONOS.discord)}<span>Entrar al Discord</span></a>
      ${conSesion ? '' : '<p class="va-rk-otros">Con cuenta VANTS y Discord vinculado sales con tu perfil. <a href="/entrar">Entra aquí</a>.</p>'}`;
  } else if (conSesion) {
    tarjeta = `<h2>¿No sales en la tabla?</h2>
      <p>Vincula tu cuenta de FACEIT y aparecerás con tu ELO en la próxima actualización.</p>
      <a class="va-rk-cta" href="#configuracion/conexiones?faceit">Vincular FACEIT</a>`;
  } else {
    tarjeta = `<h2>Entra para salir en la tabla</h2>
      <p>${enJugar(id) ? 'Con tu cuenta VANTS buscas partida, y cada una que juegues suma aquí.' : 'Con tu cuenta VANTS y FACEIT vinculado apareces aquí con tu ELO.'}</p>
      <a class="va-rk-cta" href="${ENTRAR_CON_STEAM}">${STEAM_ICONO}<span>Conecta con Steam</span></a>
      <p class="va-rk-otros">¿Tienes cuenta con Google, Discord o email? <a href="/entrar">Entra aquí</a>.</p>`;
  }
  return `<aside class="va-rk-lado" aria-label="Cómo entrar en la tabla">
    <div class="va-rk-tarjeta">${tarjeta}</div>
    <div class="va-rk-reglas"><h2>Cómo se ordena</h2><ul>${[...REGLAS[id], ...(id === 'semana' && premios ? deLosPremios(premios) : [])].map((r) => `<li>${r}</li>`).join('')}</ul></div>
  </aside>`;
}

export function ranking(page, usuario, signal) {
  let actual = PESTANAS.find((p) => p.id === location.hash.split('?')[1])?.id ?? 'cs2';
  let estado = 'cargando';
  let datos = null;

  page.innerHTML = `<section class="va-rk">
    <div class="va-rk-tabs" role="tablist" aria-label="Rankings">${PESTANAS.map(
      (p) =>
        `<button type="button" role="tab" id="va-rk-tab-${p.id}" aria-controls="va-rk-panel" aria-selected="${p.id === actual}" tabindex="${p.id === actual ? 0 : -1}">${trazo(ICONOS[p.dibujo ?? p.id])}<span>${p.texto}</span></button>`,
    ).join('')}</div>
    <div class="va-rk-panel" id="va-rk-panel" role="tabpanel" aria-labelledby="va-rk-tab-${actual}"></div>
  </section>`;
  const panel = page.querySelector('#va-rk-panel');
  const botones = [...page.querySelectorAll('[role="tab"]')];

  function pintar() {
    const p = PESTANAS.find((x) => x.id === actual);
    const fuente = fuenteDe(actual, datos);
    const especial = p.dibujo && estado === 'listo' && datos?.carrera;
    const contenido = especial ? clasificacion(actual, datos.carrera[actual]) : tabla(actual, estado, datos);
    // div y no header: la demo fija todos los header arriba al desplazar.
    panel.innerHTML = `<div class="va-rk-cabecera">
        <span class="va-rk-icono">${trazo(ICONOS[actual === 'dia' || actual === 'semana' ? actual : 'trofeo'])}</span>
        <p class="va-rk-etiqueta">${p.etiqueta ?? 'Competición VANTS'}</p>
        <h1>${p.titulo}</h1><i class="va-rk-raya" aria-hidden="true"></i>
        <p>${p.detalle}</p>
      </div>
      ${estado === 'listo' && fuente ? filaDatos(actual, fuente) : ''}
      <div class="va-rk-cuerpo">
        <div class="va-rk-tabla" aria-busy="${estado === 'cargando'}">${contenido}</div>
        ${lateral(p.dibujo ? 'dia' : actual, !!usuario.conSesion, datos?.carrera?.premios)}
      </div>`;
    filtros(panel, actual, fuente?.jugadores);
    panel.querySelector('[data-reintentar]')?.addEventListener('click', cargar);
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
