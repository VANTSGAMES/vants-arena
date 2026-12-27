// Datos públicos de Jugar, compartidos entre Inicio y Ranking.
import { esc } from './base.js';

export const CLASIFICACIONES = [
  { id:'rivales', texto:'Rivales', titulo:'Rivales de la semana', dibujo:'grupo',
    detalle:'Parejas de rivales que más se han enfrentado esta semana. El marcador cuenta victorias de cada lado.' },
  { id:'rachas', texto:'Rachas', titulo:'Mejores rachas', dibujo:'medida',
    detalle:'El máximo de victorias consecutivas de cada jugador esta semana. Un empate o una derrota corta la racha.' },
  { id:'campeones', texto:'Campeones', titulo:'Campeones del día', dibujo:'corona',
    detalle:'El primer puesto de cada día cerrado en los últimos 90 días, según la hora de Venezuela.' },
  { id:'fama', texto:'Salón de la fama', titulo:'Salón de la fama', dibujo:'trofeo',
    detalle:'Quienes más veces terminaron el día en primera posición durante los últimos 90 días.' },
];

const fecha = new Intl.DateTimeFormat('es-VE', { day:'numeric', month:'short', timeZone:'America/Caracas' });
const hora = new Intl.DateTimeFormat('es-VE', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit', hourCycle:'h23', timeZone:'America/Caracas' });
const modos = { duelo:'1v1', pareja:'2v2', equipo:'5v5' };
const victorias = n => n === 1 ? '1 victoria' : `${n} victorias`;

function fila(id, j, i) {
  let lugar = i + 1, nombre = esc(j.nombre), valor;
  if (id === 'rivales') {
    nombre += ` <small>vs.</small> ${esc(j.rival)}`;
    valor = `${j.victorias}–${j.derrotas} <small>· ${j.jugadas} ${j.jugadas === 1 ? 'partida' : 'partidas'}</small>`;
  } else if (id === 'campeones') {
    lugar = fecha.format(new Date(j.fecha + 'T12:00:00Z'));
    valor = `${j.puntos} pts`;
  } else if (id === 'fama') valor = `${j.titulos} ${j.titulos === 1 ? 'título' : 'títulos'}`;
  else valor = victorias(j.racha);
  return `<li><span>${lugar}</span><b>${nombre}</b><strong>${valor}</strong></li>`;
}

export function clasificacion(id, filas) {
  return filas?.length
    ? `<ol class="va-competicion" aria-busy="false">${filas.map((j,i) => fila(id,j,i)).join('')}</ol>`
    : `<p class="va-competicion-vacia" aria-busy="false">Sin resultados todavía. ${id === 'campeones' || id === 'fama' ? 'Los campeones se publican al cerrar el día.' : 'Juega y confirma el marcador con tu rival.'}</p>`;
}

export function actividad(partidas) {
  if (!partidas?.length) return '<p class="va-competicion-vacia" aria-busy="false">No hay partidas en curso ni resultados de los últimos siete días.</p>';
  return `<ul class="va-competicion" aria-busy="false">${partidas.map(p => `<li>
    <span>${modos[p.modo]}</span><b>${esc(p.mapa)} <small>${hora.format(new Date(p.terminada ?? p.creada))}</small></b>
    ${p.estado === 'en_juego' ? '<strong class="va-en-curso">En curso</strong>' : `<strong>${p.a}–${p.b}</strong>`}
  </li>`).join('')}</ul>`;
}
