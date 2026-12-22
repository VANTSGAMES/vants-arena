// El perfil de un jugador como lo ve cualquiera, con o sin sesión: #u/<dirección>[/pestaña]. Los datos son de
// GET /api/arena/jugador/<dirección> (src/fichas.js) y las piezas, las mismas que las de tu perfil (ficha.js).
import { ponerBotones } from './amigos.js';
import { pedirArena } from './api.js';
import { esc, icono, tabs, vacio } from './base.js';
import { activarCabecera, activarClips, analisis, cabecera, canal, highlights, historial, leerFicha, plural, resumen } from './ficha.js';
import { activarLogrosDe, logrosDe } from './logros.js';

const PESTANAS = [
  ['canal', 'Canal', 'emitir'],
  ['resumen', 'Resumen', 'usuario'],
  ['analisis', 'Análisis', 'datos'],
  ['historial', 'Historial', 'historia'],
  ['highlights', 'Highlights', 'clips'],
  ['logros', 'Logros', 'medalla'],
];
const VISTAS = { canal, resumen, analisis, historial, highlights, logros: (d) => logrosDe(d.logros) };

// { quien, vista } si la ruta es la de un perfil; si no, null.
export function rutaJugador(ruta) {
  const m = ruta.match(/^u\/([a-z0-9-]{3,24})(?:\/([a-z]+))?$/i);
  return m ? { quien: m[1].toLowerCase(), vista: m[2] } : null;
}

const aviso = (icon, titulo, texto, boton) =>
  `<h1 class="va-rk-oculto">Perfil</h1><div class="va-fi-nadie">${vacio(icon, titulo, texto)}<p class="va-pf-entrar">${boton}</p></div>`;
const AVISOS = {
  no_encontrado: ['usuario', 'No hay ningún jugador en esta dirección', 'Puede que la haya cambiado. Búscalo en el ranking o en su equipo.'],
  perfil_oculto: ['seguridad', 'Este jugador tiene su perfil oculto', 'Solo lo ve su dueño.'],
};

// Seguirle, agregarle o escribirle, y cuántos le siguen.
async function relacionar(el, { pid, alias, nick, foto }, usuario, signal) {
  const caja = el.querySelector('[data-relacion]');
  const seguidores = (n) => {
    let linea = el.querySelector('.va-fi-seguidores');
    if (!linea && n) {
      linea = Object.assign(document.createElement('p'), { className: 'va-pf-linea va-fi-seguidores' });
      el.querySelector('.va-pf-datos').append(linea);
    }
    if (linea) linea.textContent = n ? plural(n, 'seguidor', 'seguidores') : '';
  };
  let d;
  try {
    d = usuario.conSesion ? await pedirArena('tarjeta/' + pid, { signal }) : await (await fetch('/api/arena/tarjeta/' + pid, { signal })).json();
  } catch {
    return;
  }
  if (signal.aborted || !d.ok) return;
  let total = d.jugador.seguidores ?? 0;
  let sigue = d.relacion?.sigue;
  seguidores(total);
  if (d.relacion?.propia) return;
  ponerBotones(caja, { pid, nick, foto, volver: 'u/' + (alias ?? pid) }, usuario.conSesion ? (d.relacion ?? null) : null, {
    alCambiar: (r) => {
      total += r.sigue - sigue;
      sigue = r.sigue;
      seguidores(total);
    },
    alFallar: (texto) => (el.querySelector('.va-fi-aviso').textContent = texto),
  });
}

export async function jugador(el, { quien, vista }, usuario, signal) {
  el.innerHTML = '<h1 class="va-rk-oculto">Perfil</h1><p class="va-pf-cargando va-fi-cargando" role="status">Cargando el perfil…</p>';
  let d;
  try {
    d = await leerFicha(quien);
  } catch (error) {
    if (signal.aborted) return;
    if (AVISOS[error.codigo]) {
      el.innerHTML = aviso(...AVISOS[error.codigo], `<a class="va-btn" href="#ranking">Ver el ranking ${icono('ir')}</a>`);
      return;
    }
    el.innerHTML = aviso('alerta', 'No se pudo cargar este perfil', 'Vuelve a intentarlo en un momento.', '<button type="button" class="va-btn">Reintentar</button>');
    el.querySelector('button').onclick = () => jugador(el, { quien, vista }, usuario, signal);
    return;
  }
  if (signal.aborted) return;
  const j = d.jugador;
  const base = '#u/' + (j.alias ?? j.pid);
  const pestanas = PESTANAS.filter(([id]) => id !== 'canal' || j.creador);
  const activa = pestanas.some(([id]) => id === vista) ? vista : pestanas[0][0];
  const mia = !!j.alias && usuario.datos?.ficha?.alias === j.alias;
  el.innerHTML =
    cabecera(j, { propia: mia }) +
    tabs(pestanas.map(([id, ...resto]) => [`${base.slice(1)}/${id}`, ...resto]), `${base.slice(1)}/${activa}`, `Perfil de ${esc(j.nick)}`).replace('<nav', '<nav class="va-pf-nav"') +
    `<div class="va-fi-vista">${VISTAS[activa](d, { base })}</div>`;
  document.title = 'VANTS · ' + j.nick;
  activarCabecera(el);
  if (!mia) relacionar(el, j, usuario, signal);
  activarClips(el);
  if (activa === 'logros') activarLogrosDe(el);
  el.querySelector('nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
