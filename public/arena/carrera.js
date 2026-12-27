// La carrera de la semana en Inicio: quién va delante con las partidas de Jugar y cuánto queda. Los datos vienen con el
// ranking (GET /api/arena/ranking), y los días van con la hora de Venezuela, como los cuenta el servidor.
import { esc, icono } from './base.js';

const DIA = 86400000;
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export const puntos = (n) => (n === 1 ? 'pt' : 'pts');

// Lo que falta hasta una fecha: «5 días 15 h», «3 h 20 min» o «12 min».
export function quedan(hasta) {
  const min = Math.max(1, Math.ceil((Date.parse(hasta) - Date.now()) / 60000));
  const horas = Math.floor(min / 60);
  if (horas >= 24) return `${plural(Math.floor(horas / 24), 'día', 'días')} ${horas % 24} h`;
  return horas ? `${horas} h ${min % 60} min` : `${min} min`;
}

function dias(desde) {
  const pasado = (Date.now() - Date.parse(desde)) / DIA;
  const hora = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Caracas' }).format(new Date());
  return `<ol class="va-ca-dias" aria-label="Días de la carrera">${DIAS.map((dia, i) => {
    const hoy = Math.floor(pasado) === i;
    return `<li${hoy ? ' aria-current="date"' : ''} style="--va:${Math.round(Math.min(1, Math.max(0, pasado - i)) * 100)}%">${dia}${hoy ? `<span> ${hora}</span>` : ''}</li>`;
  }).join('')}</ol>`;
}

const chapa = (creditos) => (creditos ? `<small class="va-ca-premio" title="${creditos} créditos VANTS">+${creditos}</small>` : '');

function puesto(j, pos, libre) {
  if (!j) return `<li data-puesto="${pos}" data-libre><b>${pos}</b><i class="va-ca-foto"></i><span>Libre</span>${chapa(libre)}<em>— pts</em></li>`;
  const foto = j.avatar
    ? `<img class="va-ca-foto" src="${esc(j.avatar)}" alt="" width="28" height="28" loading="lazy" referrerpolicy="no-referrer">`
    : `<i class="va-ca-foto" aria-hidden="true">${esc([...j.nombre][0].toUpperCase())}</i>`;
  const nombre = j.pid ? `<a href="#u/${j.pid}" data-jugador="${j.pid}">${esc(j.nombre)}</a>` : `<span>${esc(j.nombre)}</span>`;
  return `<li data-puesto="${pos}"><b>${pos}</b>${foto}${nombre}${chapa(j.premio)}<em><strong>${j.puntos}</strong> ${puntos(j.puntos)}</em></li>`;
}

// `premios`: lo que gana cada puesto. El de quien ya lo tiene viene con él; los demás se ven en los puestos libres.
const tabla = (id, dibujo, titulo, texto, lista, pie, premios = []) => `<section data-tabla="${id}">
    <h3>${icono(dibujo)}${titulo}</h3><p>${texto}</p>
    <ol>${[1, 2, 3].map((pos) => puesto(lista[pos - 1], pos, premios[lista.filter((j) => j.premio).length + pos - 1 - lista.length])).join('')}</ol>
    <footer>${pie}</footer>
  </section>`;
const ir = (href, texto) => `<a class="va-ca-ir" href="${href}">${texto}${icono('ir')}</a>`;

export function carrera({ desde, hasta, total, jugadores, duelos }, premios) {
  const [uno, dos, tres] = premios.creditos;
  return `<div class="va-ca" aria-busy="false">
    <div class="va-ca-cabeza">
      <small>En curso</small>
      <p class="va-ca-total">${
        total ? `<strong>${total}</strong> ${total === 1 ? 'jugador' : 'jugadores'} en carrera esta semana` : 'Nadie ha jugado todavía esta semana: la primera partida te pone en cabeza'
      }</p>
      <p class="va-ca-cierre">Cierra en <strong>${quedan(hasta)}</strong></p>
      ${dias(desde)}
    </div>
    <div class="va-ca-tablas">
      ${tabla('semana', 'datos', 'Todas las partidas', `Jugar suma 1 punto y ganar, 3. Si empiezas entre las 18:00 y las 20:00 de Venezuela, ganar suma 6. El lunes, los tres primeros con ${premios.rivales} rivales distintos ganan ${uno}, ${dos} y ${tres} créditos VANTS.`, jugadores, `<span>A igual puntos, quien más ha ganado</span>${ir('#ranking?semana', 'Ver tabla')}`, premios.creditos)}
      ${tabla('duelos', 'medalla', 'Solo duelos', 'Los mismos puntos, contando solo los 1v1.', duelos, ir('#cs2/play?modo=duelo', 'Jugar un duelo'))}
    </div>
  </div>`;
}
