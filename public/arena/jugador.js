// El perfil de un jugador como lo ve cualquiera, con o sin sesión: #u/<dirección>[/pestaña]. Los datos son de
// GET /api/arena/jugador/<dirección> (src/fichas.js) y las vistas, las mismas que las de tu perfil (ficha.js). Se pinta con lo
// último que se supo de él y, si no estaba al día, otra vez cuando llega lo nuevo.
import { ponerBotones } from './amigos.js';
import { pedirArena } from './api.js';
import { entrarYVolver, esc, icono, tabs, vacio } from './base.js';
import { activarCabecera, activarClips, cabecera, cabeceraHueco, canal, rangoValorant, resumen } from './ficha.js';
import { analisis } from './ficha-analisis.js';
import { seguirFicha } from './ficha-datos.js';
import { highlights, historial } from './ficha-historial.js';
import { activarEstado, hueco, pintarEn, plural } from './ficha-piezas.js';
import { activarLogrosDe, logrosDe } from './logros.js';

const PESTANAS = [
  ['canal', 'Canal', 'emitir'],
  ['resumen', 'Resumen', 'rejilla'],
  ['analisis', 'Análisis', 'datos'],
  ['historial', 'Historial', 'historia'],
  ['highlights', 'Highlights', 'clips'],
  ['logros', 'Logros', 'medalla'],
];
const VISTAS = { canal, resumen, analisis, historial, highlights, logros: (d) => (d ? logrosDe(d.logros) : hueco(300)) };

// { quien, vista } si la ruta es la de un perfil; si no, null.
export function rutaJugador(ruta) {
  const m = ruta.match(/^u\/(valorant-[a-f0-9]{16}|[a-z0-9-]{3,24})(?:\/([a-z]+))?$/i);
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
    const linea = el.querySelector('.va-fi-seguidores');
    linea.hidden = !n;
    linea.innerHTML = n ? icono('grupo') + plural(n, 'seguidor', 'seguidores') : '';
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

const NAV_HUECO = `<nav class="va-pf-nav va-pf-esperando" aria-hidden="true">${hueco(18).repeat(5)}</nav>`;
export async function jugador(el, { quien, vista }, usuario, signal) {
  el.innerHTML = cabeceraHueco + NAV_HUECO + '<div class="va-fi-vista"></div>';
  const estado = {};
  const pintada = { cabecera: '', nav: '' };
  const caja = el.querySelector('.va-fi-vista');
  let activa = Object.hasOwn(VISTAS, vista ?? '') ? vista : null;
  let d = null;
  caja.innerHTML = VISTAS[activa ?? 'canal'](null, {});

  const pintarVista = () => pintarEn(caja, VISTAS[activa](d, { base: '#u/' + (d.jugador.alias ?? d.jugador.pid), estado }));
  function pintar(nueva) {
    d = nueva;
    const j = d.jugador;
    if (j.soloDiscord) {
      document.title = 'VANTS · ' + j.nick;
      el.innerHTML = cabecera({ ...j, frase: 'Miembro del Discord de VANTS' }) +
        `<div class="va-pf va-va-comunidad">
          ${rangoValorant(j.valorant)}
          <div class="va-va-vincular">
            <h2>¿Es tu perfil?</h2>
            <p>${usuario.conSesion
              ? 'Vincula tu Discord en Conexiones. Si es el de esta ficha, aparecerá tu perfil de VANTS.'
              : 'Entra con Discord para asociar tu perfil. Si usas Steam o Google, vincula este Discord en Conexiones.'}</p>
            <a class="va-btn va-accent" href="${usuario.conSesion ? '#configuracion/conexiones?discord' : esc(entrarYVolver())}">${usuario.conSesion ? 'Vincular Discord' : 'Entrar en VANTS'}</a>
          </div>
        </div>`;
      return;
    }
    const base = 'u/' + (j.alias ?? j.pid);
    const mia = !!j.alias && usuario.datos?.ficha?.alias === j.alias;
    const pestanas = PESTANAS.filter(([id]) => id !== 'canal' || j.creador);
    if (!pestanas.some(([id]) => id === activa)) activa = pestanas[0][0];
    const arriba = cabecera(j, { propia: mia });
    if (arriba !== pintada.cabecera) {
      pintada.cabecera = arriba;
      el.querySelector('.va-pf-portada').outerHTML = arriba;
      document.title = 'VANTS · ' + j.nick;
      activarCabecera(el);
      if (!mia) relacionar(el, j, usuario, signal);
    }
    const nav = tabs(pestanas.map(([id, ...resto]) => [`${base}/${id}`, ...resto]), `${base}/${activa}`, `Perfil de ${esc(j.nick)}`).replace('<nav', '<nav class="va-pf-nav"');
    if (nav !== pintada.nav) {
      pintada.nav = nav;
      el.querySelector('.va-pf-nav').outerHTML = nav;
      el.querySelector('.va-pf-nav [aria-current]').scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    pintarVista();
  }
  activarClips(caja);
  activarEstado(caja, estado, pintarVista);
  if (activa === 'logros') activarLogrosDe(caja);
  try {
    await seguirFicha(quien, pintar, signal);
  } catch (error) {
    if (signal.aborted) return;
    if (AVISOS[error.codigo]) {
      el.innerHTML = aviso(...AVISOS[error.codigo], `<a class="va-btn" href="#ranking">Ver el ranking ${icono('ir')}</a>`);
      return;
    }
    if (!error.codigo) throw error;
    el.innerHTML = aviso('alerta', 'No se pudo cargar este perfil', 'Vuelve a intentarlo en un momento.', '<button type="button" class="va-btn">Reintentar</button>');
    el.querySelector('button').onclick = () => jugador(el, { quien, vista }, usuario, signal);
  }
}
