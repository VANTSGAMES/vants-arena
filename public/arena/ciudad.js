// La plantilla de VALORANT como una ciudad de noche: una torre por rango y una ventana encendida por cada jugador (rangos.js dice
// cuál). Tocar una torre enseña quién vive ahí y el puesto que queda libre. Los datos son los del ranking de VALORANT.
import { esc } from './base.js';
import { quieto } from './estadio.js';
import { COLUMNAS, base, torres } from './rangos.js';

export const DISCORD = 'https://discord.gg/7HdrQffZUj';
const inicial = (j) => `<b aria-hidden="true">${esc([...j.nombre][0].toUpperCase())}</b>`;
const foto = (j, tam) => (j.avatar ? `<img src="${esc(j.avatar)}" alt="" width="${tam}" height="${tam}" decoding="async" referrerpolicy="no-referrer" data-letra="${esc([...j.nombre][0].toUpperCase())}">` : inicial(j));
const cuantos = (n) => (n ? `${n} ${n === 1 ? 'jugador' : 'jugadores'}` : 'puesto libre');
// El Ávila, detrás de la ciudad.
const CERRO = '<svg class="va-ci-cerro" viewBox="0 0 1200 220" preserveAspectRatio="none" aria-hidden="true"><path d="M0 220V150L90 128l70 10 96-52 74 18 88-46 62 22 92-40 84 34 70-16 102 50 92-20 84 34 96-8 102 40v66z"/></svg>';

const torre = ({ rango, gente, filas, ventanas, libre }, abierta) => `<button type="button" data-torre="${rango}" aria-pressed="${abierta}" aria-label="${rango}: ${cuantos(gente.length)}">
    <span class="va-ci-edificio" aria-hidden="true" style="--columnas:${COLUMNAS}">${ventanas.map((j, i) => (j ? `<i data-luz style="--turno:${(i * 7) % 19}">${foto(j, 40)}</i>` : i === libre ? '<i data-libre></i>' : '<i></i>')).join('')}</span>
    <span class="va-ci-rango">${rango}</span>${gente.length ? `<small>${gente.length}</small>` : ''}
  </button>`;

const vecino = (j) => {
  const dentro = `${foto(j, 56)}<span><b>${esc(j.nombre)}</b><small>${esc(j.rango)}</small></span>`;
  return `<li>${j.pid ? `<a href="#u/${esc(j.pid)}" data-jugador="${esc(j.pid)}">${dentro}</a>` : `<div>${dentro}</div>`}</li>`;
};
const panel = ({ rango, gente }) => `<h3>${rango}</h3>
  <ul>${gente.map(vecino).join('')}<li data-libre><a href="${DISCORD}" target="_blank" rel="noopener noreferrer"><span><b>Este puesto es para ti</b><small>Entra al Discord, ponte tu rango y tu ventana se enciende aquí.</small></span></a></li></ul>`;

// `jugadores`: los del ranking de VALORANT. Devuelve cuántos tienen rango.
export function ciudad(caja, jugadores, signal) {
  const todas = torres(jugadores);
  const gente = jugadores.filter((j) => base(j.rango));
  // Se abre por la torre más alta con alguien dentro.
  let abierta = (todas.findLast((t) => t.gente.length) ?? todas.at(-1)).rango;
  const de = (rango) => todas.find((t) => t.rango === rango);
  caja.innerHTML = `<div class="va-ci-cielo">${CERRO}<div class="va-ci-torres" role="group" aria-label="Rangos, de Hierro a Radiante">${todas.map((t) => torre(t, t.rango === abierta)).join('')}</div></div>
    <div class="va-ci-gente" aria-live="polite">${panel(de(abierta))}</div>`;
  const filas = caja.querySelector('.va-ci-torres');
  filas.addEventListener('click', (e) => {
    const b = e.target.closest('[data-torre]');
    if (!b || b.dataset.torre === abierta) return;
    abierta = b.dataset.torre;
    for (const x of filas.children) x.setAttribute('aria-pressed', String(x === b));
    caja.querySelector('.va-ci-gente').innerHTML = panel(de(abierta));
  }, { signal });
  // Una foto que no carga deja la inicial.
  caja.addEventListener('error', (e) => {
    if (e.target.dataset?.letra) e.target.replaceWith(Object.assign(document.createElement('b'), { textContent: e.target.dataset.letra, ariaHidden: 'true' }));
  }, { capture: true, signal });
  // La ciudad se enciende una vez, al llegar a ella.
  if (!quieto()) {
    filas.dataset.apagada = '';
    const mira = new IntersectionObserver((v) => {
      if (!v.some((x) => x.isIntersecting)) return;
      mira.disconnect();
      filas.dataset.apagada = 'no';
    }, { threshold: 0.25 });
    mira.observe(filas);
    signal.addEventListener('abort', () => mira.disconnect(), { once: true });
  }
  return gente.length;
}

export async function leerPlantilla(signal) {
  const r = await fetch('/api/arena/ranking', { headers: { Accept: 'application/json' }, signal });
  const d = r.ok ? await r.json() : null;
  if (!Array.isArray(d?.valorant?.jugadores)) throw new Error('ranking');
  return d.valorant.jugadores;
}
