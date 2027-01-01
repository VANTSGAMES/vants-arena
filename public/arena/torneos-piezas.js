// Lo que comparten la lista de torneos (torneos.js) y la ficha (torneo.js).
import { esc } from './base.js';

export const trazo = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;

export const ICONOS = {
  trofeo: 'M8 4h8v5a4 4 0 0 1-8 0z M8 6H5a3 3 0 0 0 3 4 M16 6h3a3 3 0 0 1-3 4 M12 13v4 M8 21h8 M9 17h6v4H9z',
  descubrir: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M15.5 8.5l-2 5-5 2 2-5z',
  mios: 'M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2 M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  finalizados: 'M8 2h8l-2.5 6h-3z M18 15a6 6 0 1 1-12 0 6 6 0 1 1 12 0 M12 12.5v5',
  calendario: 'M4 5h16v15H4z M4 10h16 M8 3v4M16 3v4',
  aviso: 'M12 3 2 20h20z M12 10v4m0 3v.1',
};
export const ESTADO = {
  upcoming: ['Próximo', 'proximo'],
  ongoing: ['En curso', 'vivo'],
  live: ['En curso', 'vivo'],
  archive: ['Finalizado', 'fin'],
  finished: ['Finalizado', 'fin'],
};
export const INSCRIPCION = { pendiente: 'Pendiente de revisión', confirmado: 'Confirmada', rechazado: 'Rechazada' };
// Un equipo visto por quien organiza (organizar.js).
export const ESTADO_EQUIPO = { pendiente: 'Pide plaza', confirmado: 'Confirmada', rechazado: 'Rechazada' };
export const RONDAS = {
  q: 'Cuartos de final', s: 'Semifinales', f: 'Final',
  l1: 'Repechaje, ronda 1', l2: 'Repechaje, ronda 2', lf: 'Final del repechaje',
};
export const SLUG = /^[a-z0-9][a-z0-9-]{0,139}$/;
// La imagen de un torneo que no trae la suya: las de VALORANT son de VANTS, no de Riot.
export const ARTE = { cs2: '/ui/cs2.webp', valorant: '/ui/val-entrada.webp' };
// La ficha de un torneo dentro de Arena. Estas palabras son las otras páginas de la sección: #torneos?mios, etc. «proponer» ya no
// existe, pero sigue en enlaces guardados: abre la lista.
export const RESERVADAS = ['descubrir', 'mios', 'finalizados', 'proponer', 'crear', 'organizar'];
export const fichaDe = (slug) => '#torneos?' + slug;

const numero = (n) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 });
export const dinero = (valor, moneda) => (moneda === 'USD' ? '$' + numero(valor) : `${numero(valor)} ${esc(moneda)}`);

export const vacio = (titulo, texto, extra = '', rol = '', nivel = 'h2') =>
  `<div class="va-rk-vacio"${rol ? ` role="${rol}"` : ''}>
    <${nivel}>${titulo}</${nivel}>
    <p>${texto}</p>${extra}
  </div>`;
