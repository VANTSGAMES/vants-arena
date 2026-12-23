// Mi perfil (#perfil) con la forma del perfil de la web de referencia: la misma cabecera y las mismas pestañas que ven los
// demás (ficha.js) y, en el Resumen, además lo que solo ves tú: tu cuenta, tus créditos y tus movimientos. Los datos son de
// /api/arena/yo (créditos, movimientos y equipos), /api/arena/ficha (partidas, sello, clips y copas) y
// /api/arena/cuenta/<recurso> (conexiones y tus clips). Los logros tienen su pestaña (logros.js).
import { pedirArena } from './api.js';
import { esc, icono, vacio } from './base.js';
import {
  accion, activarCabecera, activarClips, actividad, analisis, cabecera, cabeza, canal, clips, enElAnio, historial, leerFicha, numero,
  olvidarFicha, partidas, plural, redes, sello,
} from './ficha.js';
import { consultar } from './lecturas.js';
import { nombreRed } from './redes.js';

const JUEGOS = { cs2: 'CS2', valorant: 'VALORANT', lol: 'LoL', fortnite: 'Fortnite', freefire: 'Free Fire', 'free-fire': 'Free Fire', warzone: 'Warzone', bloodstrike: 'Blood Strike', 'blood-strike': 'Blood Strike' };
const ROLES = { capitan: 'Capitán', miembro: 'Miembro', suplente: 'Suplente', coach: 'Coach', entrenador: 'Entrenador' };
// Portadas propias de cada juego (public/ui).
const ARTE = { cs2: 'cs2', 'counter-strike 2': 'cs2', valorant: 'valorant', lol: 'lol', 'league of legends': 'lol', fortnite: 'fortnite', freefire: 'freefire', 'free fire': 'freefire', 'free-fire': 'freefire', warzone: 'warzone' };

const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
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
const fallo = (texto) => `<p class="va-pf-fallo" role="alert">${texto} Vuelve a abrir tu perfil para intentarlo.</p>`;

// ── Portada ── Sale con lo que ya trae /api/arena/yo; las redes llegan con la ficha.
export const portada = (u) => cabecera({ nick: u.nick, foto: u.foto, redes: [], ...u.datos?.ficha }, { propia: true });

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
      ? `<p class="va-pf-bienvenida">¡Bienvenido a VANTS, ${esc(u.nick)}! Tu cuenta está lista: juega y únete a un equipo para llenar tu perfil.</p>`
      : '';
  const cifra = (nombre, valor, nota = '') => `<div><dt>${nombre}</dt><dd>${valor}</dd>${nota ? `<small>${nota}</small>` : ''}</div>`;

  const principal = `
    <section class="va-pf-bloque" data-bloque="jugadas">
      ${cabeza('clips', 'Tus mejores jugadas', 'Los clips de tu cuenta de VANTS.', accion('#cs2/clips/manage', 'Ver todos'))}
      <div data-pf="allstar"></div>
      <div data-pf="jugadas"><p class="va-pf-cargando">Cargando tus jugadas…</p></div>
    </section>
    <section class="va-pf-bloque" data-bloque="sello">
      ${cabeza('chispa', 'Tu sello', 'El mapa, el modo y el día en los que más juegas.')}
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
      ${cabeza('historia', 'Partidas recientes', 'Lo último que has jugado en VANTS y en FACEIT.', accion('#perfil/historial', 'Ver historial'))}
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

// ── Lo que llega de /api/arena/cuenta/<recurso> y de /api/arena/ficha ──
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
    caja.innerHTML = '<p class="va-pf-vacio">Todavía no tienes clips.</p><p><a class="va-btn" href="#cs2/clips">Ver highlights</a></p>';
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

// La ficha se pinta otra vez al ponerse al día: solo cambia lo que es distinto, para no cortar el clip que se esté viendo.
const pintadas = new WeakMap();
function ponerEn(caja, html) {
  if (!caja || pintadas.get(caja) === html) return;
  pintadas.set(caja, html);
  caja.innerHTML = html;
}
// Lo que sale de la ficha: tus partidas de VANTS y de FACEIT, tu sello, tu año y tus clips de Allstar.
function pintarFicha(el, d) {
  const poner = (nombre, html) => ponerEn(el.querySelector(`[data-pf="${nombre}"]`), html);
  poner('sello', sello(d, true));
  poner('total', `${plural(enElAnio(d.dias), 'partida', 'partidas')} en los últimos 12 meses`);
  poner('actividad', actividad(d.dias));
  const deAllstar = d.clips.filter((c) => c.fuente === 'allstar');
  poner('allstar', deAllstar.length ? clips(deAllstar, { tope: 3 }) : '');
  poner('partidas', d.partidas.length ? partidas(d.partidas, 5) : '<p class="va-pf-vacio">Aún no has jugado partidas en VANTS.</p>');
}
const VISTAS = { 'perfil/canal': canal, 'perfil/analisis': analisis, 'perfil/historial': historial };
export const huecoFicha = '<div class="va-pf" data-pf="vista"><p class="va-pf-cargando">Cargando tu perfil…</p></div>';

let revisado = false; // los logros se ponen al día una vez por visita: de ahí salen las partidas de FACEIT
async function cargarFicha(el, ruta, u, signal, repintar) {
  let d;
  try {
    d = await leerFicha();
  } catch {
    if (signal.aborted) return;
    const vista = el.querySelector('[data-pf="vista"]');
    if (vista) {
      vista.innerHTML = '<div class="va-pf-aviso" role="alert"><p>No se pudo cargar esta parte de tu perfil.</p><button class="va-btn" type="button">Reintentar</button></div>';
      vista.querySelector('button').onclick = repintar;
      return;
    }
    const aviso = fallo('No se pudieron cargar tus partidas.');
    for (const nombre of ['sello', 'actividad', 'partidas']) {
      const caja = el.querySelector(`[data-pf="${nombre}"]`);
      if (caja) caja.innerHTML = aviso;
    }
    const total = el.querySelector('[data-pf="total"]');
    if (total) total.textContent = 'Tus partidas de los últimos 12 meses.';
    return;
  }
  if (signal.aborted) return;
  // La cabecera y las pestañas se pintaron con lo último que se sabía: si ha cambiado algo, se ponen al día.
  const { alias, frase, pais, portada: imagen, desde, creador, fundador, plan } = d.jugador;
  const ahora = { alias, frase, pais, portada: imagen, desde, creador: !!creador, fundador, plan };
  const antes = u.datos?.ficha;
  if (u.datos && Object.keys(ahora).some((k) => ahora[k] !== antes?.[k])) {
    u.datos.ficha = ahora;
    if (ahora.creador !== (antes?.creador === true)) return repintar(); // aparece o desaparece su Canal
    el.querySelector('.va-pf-portada').outerHTML = portada(u);
    activarCabecera(el);
  }
  el.querySelector('.va-pf-redes').innerHTML = redes(d.jugador.redes);
  const pintar = (datos) => {
    const vista = el.querySelector('[data-pf="vista"]');
    if (vista) ponerEn(vista, VISTAS[ruta](datos, { propia: true }));
    else pintarFicha(el, datos);
  };
  pintar(d);
  if (!d.revisar || revisado || ruta === 'perfil/logros') return;
  revisado = true;
  try {
    await pedirArena('logros', { espera: 30000 });
    olvidarFicha();
    d = await leerFicha();
    if (!signal.aborted) pintar(d);
  } catch {
    // Se queda lo que ya se ve; en la próxima visita se vuelve a intentar.
  }
}

// Pide a la vez lo que el perfil necesita de la cuenta y pinta cada bloque cuando llega.
export function cargarPerfil(el, ruta, u, signal, repintar) {
  if (!el.querySelector('.va-pf-portada')) return;
  activarCabecera(el);
  const vista = el.querySelector('[data-pf="vista"]');
  if (vista) activarClips(vista);
  cargarFicha(el, ruta, u, signal, repintar);
  if (!el.querySelector('.va-pf-cols')) return;
  const conexiones = el.querySelector('[data-pf="conexiones"]');
  consultar(
    el,
    'conexiones',
    (items) => {
      conexiones.textContent = items.length ? lista([...new Set(items.map((i) => nombreRed(i.platform)))]) : 'Ninguna todavía';
    },
    () => {
      conexiones.textContent = 'No se pudieron cargar';
    },
  );
  activarClips(el.querySelector('[data-pf="allstar"]'));
  const jugadas = el.querySelector('[data-pf="jugadas"]');
  consultar(el, 'clips', (items) => pintarJugadas(jugadas, items), () => {
    jugadas.innerHTML = fallo('No se pudieron cargar tus jugadas.');
  });
}
