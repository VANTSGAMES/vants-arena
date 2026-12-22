// Mi perfil (#perfil) con la forma del perfil de la web de referencia: portada con la foto, el nombre y
// las conexiones; y, en el Resumen, dos columnas de bloques. Los datos son de tu cuenta VANTS:
// /api/arena/yo (créditos, movimientos y equipos) y /api/arena/cuenta/<recurso> (conexiones, historial
// de partidas y tus clips). Sin logros, insignias, amigos ni comentarios: VANTS no los tiene.
import { esc, icono, vacio } from './base.js';
import { consultar } from './lecturas.js';

const JUEGOS = { cs2: 'CS2', valorant: 'VALORANT', lol: 'LoL', fortnite: 'Fortnite', freefire: 'Free Fire', 'free-fire': 'Free Fire', warzone: 'Warzone', bloodstrike: 'Blood Strike', 'blood-strike': 'Blood Strike' };
const ROLES = { capitan: 'Capitán', miembro: 'Miembro', suplente: 'Suplente', coach: 'Coach', entrenador: 'Entrenador' };
const PLATAFORMAS = { steam: 'Steam', twitch: 'Twitch', discord: 'Discord', kick: 'Kick', faceit: 'FACEIT', youtube: 'YouTube', riot: 'Riot', epic: 'Epic Games', google: 'Google', x: 'X', instagram: 'Instagram', tiktok: 'TikTok' };
// Portadas propias de cada juego (public/ui).
const ARTE = { cs2: 'cs2', 'counter-strike 2': 'cs2', valorant: 'valorant', lol: 'lol', 'league of legends': 'lol', fortnite: 'fortnite', freefire: 'freefire', 'free fire': 'freefire', 'free-fire': 'freefire', warzone: 'warzone' };
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const SEMANAS = 53;

const numero = (n) => Number(n || 0).toLocaleString('es-ES');
const plural = (n, uno, varios) => `${numero(n)} ${n === 1 ? uno : varios}`;
const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const nombrePlataforma = (p) => PLATAFORMAS[String(p || '').toLowerCase()] || mayuscula(String(p || 'Cuenta'));
const arte = (juego) => ARTE[String(juego || '').trim().toLowerCase()];
const lista = (nombres) => (nombres.length < 2 ? nombres.join('') : nombres.slice(0, -1).join(', ') + ' y ' + nombres.at(-1));

function fecha(s) {
  const texto = String(s || '');
  const d = new Date(texto.replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(texto) || !/\d:\d/.test(texto) ? '' : 'Z'));
  return isNaN(d) ? null : d;
}
function fechaCorta(s) {
  const d = fecha(s);
  return d ? d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : String(s || '');
}
function haceCuanto(s) {
  const d = fecha(s);
  if (!d) return String(s || '');
  const dias = Math.round((d - Date.now()) / 86400000);
  const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  if (Math.abs(dias) < 30) return rtf.format(dias, 'day');
  if (Math.abs(dias) < 365) return rtf.format(Math.round(dias / 30), 'month');
  return rtf.format(Math.round(dias / 365), 'year');
}
const claveDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Cabecera de cada bloque: icono, título, una línea de explicación y, a la derecha, su acción.
const cabeza = (icon, titulo, detalle, accion = '') =>
  `<div class="va-pf-cabeza"><span class="va-pf-sim">${icono(icon)}</span><div><h2>${titulo}</h2><p>${detalle}</p></div>${accion}</div>`;
const accion = (href, texto) => `<a class="va-pf-accion" href="${href}">${texto}${icono('ir')}</a>`;
const fallo = (texto) => `<p class="va-pf-fallo" role="alert">${texto} Vuelve a abrir tu perfil para intentarlo.</p>`;

// ── Portada ──
export function portada(u) {
  const d = u.datos;
  const c = d?.creditos;
  const equipos = Array.isArray(d?.equipos) ? d.equipos.length : null;
  const racha = Number(c?.racha) || 0;
  const linea = [c ? `${icono('historia')}Racha de ${plural(racha, 'día', 'días')}` : '', equipos != null ? `${icono('grupo')}${plural(equipos, 'equipo', 'equipos')}` : '']
    .filter(Boolean)
    .map((t) => `<span>${t}</span>`)
    .join('');
  return `<div class="va-pf-portada">
    <div class="va-pf-id">
      <span class="va-pf-foto"><img alt="" src="${esc(u.foto || '/ui/vants-emblema-v.png')}"></span>
      <div class="va-pf-datos">
        <h1>${esc(u.nick)}</h1>
        <p class="va-pf-linea"><b>Cuenta VANTS</b><span>${d?.jugador?.correoVerificado ? `${icono('seguridad')}Correo verificado` : `${icono('mail')}Correo sin confirmar`}</span></p>
        ${linea ? `<p class="va-pf-linea">${linea}</p>` : ''}
      </div>
    </div>
    <div class="va-pf-acciones">
      <a class="va-pf-editar" href="#configuracion">${icono('usuario')}Editar perfil</a>
      <span class="va-pf-redes"></span>
      <a class="va-pf-icono" href="#configuracion/preferencias" aria-label="Preferencias" title="Preferencias">${icono('ajustes')}</a>
    </div>
  </div>`;
}

// ── Resumen ──
function movimiento(m) {
  const delta = Number(m.delta) || 0;
  const signo = delta >= 0 ? 'mas' : 'menos';
  return `<li data-signo="${signo}"><i class="va-pf-punto"></i><span class="va-pf-ficha">${icono(delta >= 0 ? 'regalo' : 'pagos')}</span>
    <div><b>${esc(String(m.motivo || 'Movimiento').replace(/_/g, ' '))}</b><small>${esc(fechaCorta(m.creado))}</small></div>
    <span class="va-pf-delta">${delta >= 0 ? '+' : '−'}${numero(Math.abs(delta))}</span></li>`;
}
function equipo(e) {
  const juego = String(e.juego || '').toLowerCase();
  const rol = String(e.rol || '').toLowerCase();
  const nombre = String(e.nombre || e.slug || 'Equipo');
  return `<li><span class="va-pf-escudo">${e.logo ? `<img src="${esc(e.logo)}" alt="" loading="lazy" decoding="async">` : esc(nombre.charAt(0).toUpperCase())}</span>
    <div><b>${esc(nombre)}</b><p>${juego ? `<span class="va-pf-chip">${esc(JUEGOS[juego] || juego.toUpperCase())}</span>` : ''}${e.unido ? `<small>desde ${esc(fechaCorta(e.unido))}</small>` : ''}</p></div>
    ${rol ? `<span class="va-pf-rol" data-rol="${esc(rol)}">${esc(ROLES[rol] || mayuscula(rol))}</span>` : ''}</li>`;
}

export function resumen(u) {
  if (!u.conSesion)
    return `<div class="va-pf">${vacio('usuario', 'Entra para ver tu perfil', 'Tus créditos, tu racha y tus equipos están en tu cuenta VANTS.')}
      <p class="va-pf-entrar"><a class="va-btn va-accent" href="/entrar">Entrar</a></p></div>`;
  const d = u.datos;
  if (!d)
    return `<div class="va-pf"><div class="va-pf-aviso" role="alert"><p>No se pudieron cargar los datos de tu cuenta.</p>
      <button class="va-btn" type="button" data-reintentar>Reintentar</button></div></div>`;
  const c = d.creditos;
  // Créditos y equipos llegan en vivo de su servicio: null es que no respondió, no que estén vacíos.
  const equipos = Array.isArray(d.equipos) ? d.equipos : null;
  const movimientos = c && Array.isArray(c.movimientos) ? c.movimientos : [];
  const racha = Number(c?.racha) || 0;
  const ganado = movimientos.reduce((s, m) => s + Math.max(0, Number(m.delta) || 0), 0);
  const gastado = movimientos.reduce((s, m) => s + Math.max(0, -(Number(m.delta) || 0)), 0);
  const bienvenida =
    d.nuevo || (c && !c.saldo && !movimientos.length && equipos?.length === 0)
      ? `<p class="va-pf-bienvenida">¡Bienvenido a VANTS, ${esc(u.nick)}! Tu cuenta está lista: juega, sube tus jugadas y únete a un equipo para llenar tu perfil.</p>`
      : '';
  const cifra = (nombre, valor, nota = '') => `<div><dt>${nombre}</dt><dd>${valor}</dd>${nota ? `<small>${nota}</small>` : ''}</div>`;

  const principal = `
    <section class="va-pf-bloque" data-bloque="jugadas">
      ${cabeza('clips', 'Tus mejores jugadas', 'Lo último que has subido a VANTS.', accion('#cs2/clips/manage', 'Ver todos'))}
      <div data-pf="jugadas"><p class="va-pf-cargando">Cargando tus jugadas…</p></div>
    </section>
    <section class="va-pf-bloque" data-bloque="sello">
      ${cabeza('chispa', 'Tu sello', 'Tu juego, tu modo y tu día de juego más habituales en VANTS.')}
      <div data-pf="sello"><p class="va-pf-cargando">Cargando tus partidas…</p></div>
    </section>
    <section class="va-pf-bloque" data-bloque="actividad">
      ${cabeza('datos', 'Tu año en VANTS', '<span data-pf="total">Cargando tus partidas…</span>')}
      <div data-pf="actividad"></div>
    </section>`;

  const lateral = `
    <section class="va-pf-bloque" data-bloque="cuenta">
      ${cabeza('seguridad', 'Tu cuenta', 'Lo que hace de fiar tu perfil.')}
      <dl class="va-pf-filas">
        <div><dt>Correo</dt><dd>${d.jugador?.correoVerificado ? '<b data-ok>Verificado</b>' : '<b>Sin confirmar</b>'}</dd></div>
        <div><dt>Conexiones</dt><dd><b data-pf="conexiones">Cargando…</b><a href="#configuracion/conexiones">Vincular</a></dd></div>
        <div><dt>Equipos</dt><dd><b>${equipos ? numero(equipos.length) : '—'}</b></dd></div>
      </dl>
    </section>
    <section class="va-pf-bloque" data-bloque="creditos">
      ${cabeza('pagos', 'Créditos VANTS', 'Tu saldo, tu racha y lo último que ha pasado en tu billetera.', accion('#recompensas', 'Ganar créditos'))}
      <div class="va-pf-saldo">
        <div class="va-pf-emblema">${c ? `<b>${numero(c.saldo)}</b><span>créditos</span>` : '<b>—</b><span>No disponible</span>'}</div>
        <dl class="va-pf-cifras">
          ${cifra('Racha', c ? plural(racha, 'día', 'días') : '—', 'bono diario seguido')}
          ${cifra('Ganado', !c ? '—' : ganado ? '+' + numero(ganado) : '0', 'en tus últimos movimientos')}
          ${cifra('Gastado', !c ? '—' : gastado ? '−' + numero(gastado) : '0', 'en tus últimos movimientos')}
          ${cifra('Último', movimientos.length ? esc(fechaCorta(movimientos[0].creado)) : '—', 'movimiento')}
        </dl>
      </div>
      <h3 id="va-pf-movimientos" tabindex="-1">Últimos movimientos</h3>
      ${movimientos.length ? `<ol class="va-pf-movimientos va-pf-linea-tiempo">${movimientos.map(movimiento).join('')}</ol>` : c ? '<p class="va-pf-vacio">Todavía no hay movimientos.</p>' : fallo('No se pudieron cargar tus créditos.')}
    </section>
    <section class="va-pf-bloque" data-bloque="partidas">
      ${cabeza('historia', 'Partidas recientes', 'Lo último que has jugado en el buscador.', accion('#perfil/historial', 'Ver historial'))}
      <div data-pf="partidas"><p class="va-pf-cargando">Cargando tus partidas…</p></div>
    </section>
    <section class="va-pf-bloque" data-bloque="equipos">
      ${cabeza('grupo', 'Tus equipos', 'Los equipos de VANTS en los que juegas.', equipos?.length ? accion('#equipos?mios', 'Gestionar') : accion('#equipos', 'Ver equipos'))}
      ${
        !equipos
          ? fallo('No se pudieron cargar tus equipos.')
          : equipos.length
            ? `<ul class="va-pf-equipos">${equipos.map(equipo).join('')}</ul>`
            : '<p class="va-pf-vacio">Aún no estás en ningún equipo.</p><p><a class="va-btn" href="#equipos?mios">Crear o unirme a un equipo</a></p>'
      }
    </section>`;

  return `<div class="va-pf">${bienvenida}<div class="va-pf-cols"><div class="va-pf-principal">${principal}</div><div class="va-pf-lateral">${lateral}</div></div></div>`;
}

// ── Lo que llega de /api/arena/cuenta/<recurso> ──
function pintarConexiones(el, items) {
  const redes = el.querySelector('.va-pf-redes');
  if (redes)
    redes.innerHTML = items
      .slice(0, 6)
      .map((i) => {
        const nombre = nombrePlataforma(i.platform);
        const etiqueta = esc(`${nombre}: ${i.handle || ''}`.replace(/: $/, ''));
        return `<a class="va-pf-icono" href="#configuracion/conexiones" aria-label="${etiqueta}" title="${etiqueta}">${esc(nombre.charAt(0))}</a>`;
      })
      .join('');
  const fila = el.querySelector('[data-pf="conexiones"]');
  if (fila) fila.textContent = items.length ? lista([...new Set(items.map((i) => nombrePlataforma(i.platform)))]) : 'Ninguna todavía';
}

// Los controles del vídeo salen al darle a ver, para que no tapen el título de la tarjeta.
function ver(boton) {
  const tarjeta = boton.closest('li');
  const video = tarjeta.querySelector('video');
  tarjeta.classList.add('va-pf-viendo');
  boton.remove();
  video.controls = true;
  video.play().catch(() => {});
}

function pintarJugadas(caja, items) {
  if (!items.length) {
    caja.innerHTML = '<p class="va-pf-vacio">Todavía no has subido jugadas.</p><p><a class="va-btn" href="#cs2/clips/manage">Subir una jugada</a></p>';
    return;
  }
  caja.innerHTML = `<ul class="va-pf-clips">${items
    .slice(0, 6)
    .map((i) => {
      const fondo = arte(i.juego);
      const poster = fondo ? ` poster="/ui/${fondo}.webp"` : '';
      // Solo vídeos que la API ha dado por buenos (archivos de VANTS); nunca otra dirección.
      const video = typeof i.url === 'string' && i.url.startsWith('https://vants.cc/')
        ? `<video preload="none" playsinline${poster} src="${esc(i.url)}"></video><button class="va-pf-play" type="button" aria-label="Ver ${esc(i.titulo || 'jugada')}">${icono('play')}</button>`
        : `<span class="va-pf-sin-video"${fondo ? ` style="background-image:url('/ui/${fondo}.webp')"` : ''}>${icono('play')}</span>`;
      return `<li>${video}<div><small>${esc([i.juego, i.origen].filter(Boolean).join(' · '))}</small><b>${esc(i.titulo || 'Jugada')}</b></div></li>`;
    })
    .join('')}</ul>`;
  for (const b of caja.querySelectorAll('.va-pf-play')) b.onclick = () => ver(b);
}

function masComun(items, clave) {
  const cuenta = new Map();
  for (const i of items) {
    const k = clave(i);
    if (k) cuenta.set(k, (cuenta.get(k) || 0) + 1);
  }
  return [...cuenta].sort((a, b) => b[1] - a[1])[0] || null;
}

function pintarSello(caja, partidas) {
  if (!partidas.length) {
    caja.innerHTML = '<p class="va-pf-vacio">Juega en el buscador de VANTS para descubrir tu sello.</p><p><a class="va-btn va-accent" href="#cs2/play">Jugar</a></p>';
    return;
  }
  const total = partidas.length;
  const tarjeta = (icon, nombre, par, detalle) => {
    if (!par) return '';
    const p = Math.round((par[1] / total) * 100);
    return `<li><span class="va-pf-anillo" style="--p:${p}"><b>${p} %</b></span><small>${icono(icon)}${nombre}</small>
      <strong>${esc(par[0])}</strong><span>${detalle(par[1])}</span></li>`;
  };
  const juego = masComun(partidas, (i) => String(i.game || '').trim());
  const modo = masComun(partidas, (i) => String(i.mode || '').trim());
  const dia = masComun(partidas, (i) => {
    const d = fecha(i.played_at);
    return d ? DIAS[d.getDay()] : '';
  });
  const enPartidas = (n) => plural(n, 'partida', 'partidas');
  caja.innerHTML = `<ul class="va-pf-sello">${[
    tarjeta('datos', 'Juego', juego, enPartidas),
    tarjeta('grupo', 'Modo', modo, enPartidas),
    tarjeta('historia', 'Día', dia, enPartidas),
  ].join('')}</ul>`;
}

function pintarActividad(caja, total, partidas) {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const desde = Date.now() - 365 * 86400000;
  const porDia = new Map();
  let delAnio = 0;
  for (const i of partidas) {
    const d = fecha(i.played_at);
    if (!d || d.getTime() < desde || d.getTime() > Date.now() + 86400000) continue;
    delAnio++;
    porDia.set(claveDia(d), (porDia.get(claveDia(d)) || 0) + 1);
  }
  total.textContent = `${plural(delAnio, 'partida', 'partidas')} en los últimos 12 meses`;
  // La rejilla empieza el lunes de hace 52 semanas: 53 columnas de lunes a domingo.
  const inicio = new Date(hoy);
  inicio.setDate(inicio.getDate() - ((inicio.getDay() + 6) % 7) - (SEMANAS - 1) * 7);
  const maximo = Math.max(1, ...porDia.values());
  let celdas = '';
  let meses = '';
  let mesAnterior = -1;
  for (let s = 0; s < SEMANAS; s++) {
    const lunes = new Date(inicio);
    lunes.setDate(inicio.getDate() + s * 7);
    if (lunes.getMonth() !== mesAnterior) {
      meses += `<span style="grid-column:${s + 1}">${lunes.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}</span>`;
      mesAnterior = lunes.getMonth();
    }
    for (let dSemana = 0; dSemana < 7; dSemana++) {
      const dia = new Date(lunes);
      dia.setDate(lunes.getDate() + dSemana);
      const n = porDia.get(claveDia(dia)) || 0;
      const nivel = n ? Math.min(4, Math.ceil((n / maximo) * 4)) : 0;
      const titulo = `${plural(n, 'partida', 'partidas')} el ${dia.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;
      celdas += `<i class="va-pf-dia" data-n="${n}" data-nivel="${nivel}"${dia > hoy ? ' data-futuro' : ''} title="${titulo}"></i>`;
    }
  }
  caja.innerHTML = `<div class="va-pf-calendario" role="img" aria-label="${esc(total.textContent)}">
      <div class="va-pf-meses">${meses}</div>
      <div class="va-pf-semana"><span>lun</span><span></span><span>mié</span><span></span><span>vie</span><span></span><span>dom</span></div>
      <div class="va-pf-dias">${celdas}</div>
    </div>
    <p class="va-pf-leyenda">Menos <i data-nivel="0"></i><i data-nivel="1"></i><i data-nivel="2"></i><i data-nivel="3"></i><i data-nivel="4"></i> Más</p>`;
}

function pintarPartidas(caja, partidas) {
  if (!partidas.length) {
    caja.innerHTML = '<p class="va-pf-vacio">Aún no has jugado partidas en VANTS.</p>';
    return;
  }
  caja.innerHTML = `<ol class="va-pf-partidas va-pf-linea-tiempo">${partidas
    .slice(0, 5)
    .map((i) => {
      const fondo = arte(i.game);
      return `<li><i class="va-pf-punto"></i><span class="va-pf-ficha"${fondo ? ` style="background-image:url('/ui/${fondo}.webp')"` : ''}>${fondo ? '' : icono('datos')}</span>
        <div><b>${esc(i.game || 'Partida')}${i.mode ? ` <span class="va-pf-chip">${esc(i.mode)}</span>` : ''}</b><small>${esc(haceCuanto(i.played_at))}</small></div></li>`;
    })
    .join('')}</ol>`;
}

// Pide a la vez lo que el perfil necesita de la cuenta y pinta cada bloque cuando llega.
export function cargarPerfil(el, ruta) {
  if (el.querySelector('.va-pf-portada')) {
    consultar(el, 'conexiones', (items) => pintarConexiones(el, items), () => {
      const fila = el.querySelector('[data-pf="conexiones"]');
      if (fila) fila.textContent = 'No se pudieron cargar';
    });
  }
  if (ruta !== 'perfil' || !el.querySelector('.va-pf-cols')) return;
  const jugadas = el.querySelector('[data-pf="jugadas"]');
  consultar(el, 'clips', (items) => pintarJugadas(jugadas, items), () => {
    jugadas.innerHTML = fallo('No se pudieron cargar tus jugadas.');
  });
  const sello = el.querySelector('[data-pf="sello"]');
  const actividad = el.querySelector('[data-pf="actividad"]');
  const total = el.querySelector('[data-pf="total"]');
  const partidas = el.querySelector('[data-pf="partidas"]');
  consultar(
    el,
    'historial',
    (items) => {
      const ordenadas = items
        .filter((i) => fecha(i.played_at))
        .sort((a, b) => fecha(b.played_at) - fecha(a.played_at));
      pintarSello(sello, ordenadas);
      pintarActividad(actividad, total, ordenadas);
      pintarPartidas(partidas, ordenadas);
    },
    () => {
      const aviso = fallo('No se pudo cargar tu historial de partidas.');
      sello.innerHTML = aviso;
      actividad.innerHTML = aviso;
      partidas.innerHTML = aviso;
      total.textContent = 'Tus partidas de los últimos 12 meses.';
    },
  );
}
