// Las pestañas Historial y Highlights del perfil de un jugador. El historial va de veinte en veinte y se puede filtrar por modo,
// resultado y mapa; lo elegido vive en `estado` (ficha-piezas.js).
import { esc, icono, vacio } from './base.js';
import { clips, resultadoDe } from './ficha.js';
import { accion, bloque, cabeza, cara, escena, hueco, MODOS, modoDe, nivel, nombreMapa, numero, plural, poner } from './ficha-piezas.js';

const POR_PAGINA = 20;
const RESULTADOS = { gana: 'Victoria', pierde: 'Derrota', empata: 'Empate' };

const cuando = (fecha) => {
  const d = new Date(fecha);
  return isNaN(d) ? '' : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) }).replace('.', '');
};
// A la derecha, contra quién fue; en las de FACEIT, que no lo dicen, lo que hizo él.
function derecha(p) {
  if (p.contra?.length) {
    const [uno] = p.contra;
    return `<a class="va-hi-lado" href="#u/${esc(uno.alias ?? uno.pid)}">${nivel(uno.nivel)}${cara(uno.foto, uno.nick)}<b>${esc(uno.nick)}${p.contra.length > 1 ? ` <small>y ${p.contra.length - 1} más</small>` : ''}</b></a>`;
  }
  if (p.bajas === undefined) return '<span class="va-hi-lado"></span>';
  return `<span class="va-hi-lado va-hi-cifras"><b title="Bajas, muertes y asistencias">${p.bajas} / ${p.muertes ?? '—'} / ${p.asistencias ?? '—'}</b><small>${[p.adr !== undefined ? `${numero(p.adr, 1)} ADR` : '', p.hs !== undefined ? `${numero(p.hs)} % HS` : ''].filter(Boolean).join(' · ')}</small></span>`;
}
function fila(p, d) {
  const como = resultadoDe(p);
  const sala = p.sala ? `<a class="va-hi-sala" href="https://www.faceit.com/es/cs2/room/${esc(p.sala)}" target="_blank" rel="noopener noreferrer" aria-label="Ver la partida en FACEIT">${icono('fuera')}</a>` : '';
  return `<li data-resultado="${como}" style="--escena:url('${escena(p.mapa)}')">
    <p><b>${RESULTADOS[como]}</b><span>${MODOS[modoDe(p)] ?? 'VANTS'}</span><span>${esc(nombreMapa(p.mapa))}</span><time datetime="${esc(p.fecha)}">${icono('reloj')}${cuando(p.fecha)}</time>${sala}</p>
    <div><span class="va-hi-lado va-hi-suyo">${cara(d.jugador.foto, d.jugador.nick)}${nivel(d.faceit?.nivel)}<b>${esc(d.jugador.nick)}</b></span>
      <span class="va-hi-marcador">${p.propias === undefined ? '—' : `<b>${p.propias}</b><i>:</i><b>${p.rivales}</b>`}</span>${derecha(p)}</div></li>`;
}

function filtros(d, estado) {
  const elegir = (clave, nombre, opciones) => `<label><span>${nombre}</span><select data-elegir="${clave}"><option value="">Todos</option>${opciones.map(([v, t]) => `<option value="${esc(v)}"${estado[clave] === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const modos = [...new Set(d.partidas.map(modoDe))].map((m) => [m, MODOS[m] ?? 'VANTS']);
  const mapas = [...new Set(d.partidas.map((p) => p.mapa).filter(Boolean))].map((m) => [m, nombreMapa(m)]).sort((a, b) => a[1].localeCompare(b[1]));
  return `<div class="va-hi-filtros">${elegir('modo', 'Modo', modos)}${elegir('como', 'Resultado', [['gana', 'Victorias'], ['pierde', 'Derrotas'], ['empata', 'Empates']])}${elegir('mapa', 'Mapa', mapas)}</div>`;
}
function paginas(actual, total) {
  if (total < 2) return '';
  const cerca = [...new Set([1, actual - 1, actual, actual + 1, total])].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const botones = cerca.flatMap((n, i) => [
    ...(i && n - cerca[i - 1] > 1 ? ['<span>…</span>'] : []),
    poner('pagina', n, n, `aria-label="Página ${n}"${n === actual ? ' aria-current="page"' : ''}`),
  ]);
  return `<nav class="va-hi-paginas" aria-label="Páginas del historial">${botones.join('')}</nav>`;
}

export function historial(d, { propia = false, estado = {} } = {}) {
  if (!d) return bloque('historial', cabeza('historia', 'Historial', 'Cargando las partidas…') + hueco(91).repeat(6), 'va-fi-historial');
  if (!d.partidas.length) {
    return `<div>${vacio('historia', 'Sin partidas', propia ? 'Aquí saldrán las que juegues en el buscador de VANTS y en FACEIT.' : 'Aún no hay partidas suyas en VANTS ni en FACEIT.')}</div>`;
  }
  const elegidas = d.partidas.filter((p) => (!estado.modo || modoDe(p) === estado.modo) && (!estado.como || resultadoDe(p) === estado.como) && (!estado.mapa || p.mapa === estado.mapa));
  const total = Math.ceil(elegidas.length / POR_PAGINA);
  const pagina = Math.min(Math.max(1, Number(estado.pagina) || 1), Math.max(1, total));
  const cuantas = elegidas.length === d.partidas.length ? (d.totalPartidas ?? d.partidas.length) : elegidas.length;
  const abiertos = estado.filtros === 'si';
  return bloque('historial', `${cabeza('historia', 'Historial', plural(cuantas, 'partida', 'partidas') + (cuantas > d.partidas.length ? ` · se ven las últimas ${numero(d.partidas.length)}` : ''),
      `<button type="button" class="va-pf-accion" data-poner="filtros=${abiertos ? 'no' : 'si'}" aria-expanded="${abiertos}">${icono('filtros')}Filtros</button>`)}
    ${abiertos ? filtros(d, estado) : ''}
    ${elegidas.length ? `<ol class="va-hi-lista">${elegidas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA).map((p) => fila(p, d)).join('')}</ol>${paginas(pagina, total)}` : '<p class="va-pf-vacio">No hay partidas con esos filtros.</p>'}`, 'va-fi-historial');
}

export function highlights(d, { propia = false } = {}) {
  const gestionar = propia ? accion('#cs2/clips/manage', 'Gestionar') : '';
  const cabecera = cabeza('clips', 'Highlights', propia ? 'Todas tus jugadas, como las ven los demás.' : 'Todas las jugadas de este perfil.', gestionar);
  if (!d) return bloque('highlights', cabecera + `<div class="va-fi-huecos">${hueco(200).repeat(3)}</div>`);
  if (d.clips.length) return bloque('highlights', cabecera + clips(d.clips, { forma: 'ancha', jugador: d.jugador, faceit: d.faceit }));
  return bloque('highlights', cabecera + vacio('clips', 'Sin jugadas', d.sinRespuesta ? 'No se han podido leer ahora mismo. Vuelve a abrir el perfil en un momento.' : propia ? 'Pide el clip de una de tus partidas y saldrá aquí.' : 'Todavía no hay ninguna suya en VANTS.'));
}
