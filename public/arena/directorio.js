// El orden de la tabla pública no cambia al buscar. Los perfiles se abren por su identificador.
import { esc } from './base.js';
import { base, RANGOS } from './rangos.js';

export const normalizar = s => String(s ?? '').trim().toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '');
const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true, sensitivity: 'base' });
export function filtrarGente(gente, busca, rango, orden) {
  const q = normalizar(busca);
  return gente.filter(j => (!rango || base(j.rango) === rango) && normalizar(j.nombre).includes(q))
    .sort((a, b) => orden === 'az' ? porNombre(a, b) :
      (orden === 'asc' ? -1 : 1) * (a.pos - b.pos || RANGOS.indexOf(base(b.rango)) - RANGOS.indexOf(base(a.rango))));
}

function ficha(j) {
  const foto = j.avatar ? `<img loading="lazy" alt="" width="48" height="48" referrerpolicy="no-referrer" src="${esc(j.avatar)}">` : '';
  const icono = j.icono ? `<img class="va-dir-insignia" width="36" height="36" alt="" loading="lazy" referrerpolicy="no-referrer" src="${esc(j.icono)}">` : '';
  const contenido = `<span class="va-dir-pos">${j.pos ? '#' + esc(j.pos) : ''}</span>
    <span class="va-dir-avatar" aria-hidden="true">${esc([...j.nombre][0])}${foto}</span>
    <span class="va-dir-nick"><b>${esc(j.nombre)}</b><small>${esc(j.rango || 'Sin rango')}${j.region ? ' · ' + esc(j.region.toUpperCase()) : ''}</small></span>
    ${icono}`;
  return `<li>${j.pid ? `<a href="#u/${encodeURIComponent(j.pid)}">${contenido}<i aria-hidden="true">↗</i></a>` : `<div>${contenido}</div>`}</li>`;
}

export function directorio(caja, ciudad, gente, signal) {
  if (!gente.length) return;
  const opciones = [...RANGOS].reverse().map(r => {
    const n = gente.filter(j => base(j.rango) === r).length;
    return n ? `<option value="${r}">${r} · ${n}</option>` : '';
  }).join('');
  caja.innerHTML = `<div class="va-dir-barra">
    <div class="va-dir-vistas" role="group" aria-label="Vista de la plantilla">
      <button type="button" aria-pressed="true" data-ciudad-btn>Ciudad</button>
      <button type="button" aria-pressed="false" data-lista-btn>Lista</button>
    </div>
    <label><span class="va-rk-oculto">Buscar jugador</span><input type="search" placeholder="Buscar jugador" maxlength="60" autocomplete="off"></label>
    <label><span class="va-rk-oculto">Filtrar por rango</span><select data-rango><option value="">Rangos · todos</option>${opciones}</select></label>
    <label><span class="va-rk-oculto">Orden de jugadores</span><select data-orden><option value="desc">Mayor rango</option><option value="asc">Menor rango</option><option value="az">Nombre A–Z</option></select></label>
  </div>
  <div data-directorio hidden>
    <div class="va-dir-info"><p role="status"></p><button type="button" data-limpiar>Limpiar filtros</button></div>
    <ul class="va-dir-jugadores"></ul>
    <p class="va-dir-nota">El rango corresponde al rol de Discord. El número indica el puesto en VANTS.</p>
  </div>`;
  const busca = caja.querySelector('input');
  const rango = caja.querySelector('[data-rango]');
  const orden = caja.querySelector('[data-orden]');
  const lista = caja.querySelector('[data-directorio]');
  const ciudadBtn = caja.querySelector('[data-ciudad-btn]');
  const listaBtn = caja.querySelector('[data-lista-btn]');
  const mostrar = (verLista) => {
    ciudad.hidden = verLista;
    lista.hidden = !verLista;
    ciudadBtn.setAttribute('aria-pressed', String(!verLista));
    listaBtn.setAttribute('aria-pressed', String(verLista));
    if (!verLista) return;
    const filas = filtrarGente(gente, busca.value, rango.value, orden.value);
    lista.querySelector('[role=status]').textContent = filas.length
      ? `${filas.length} de ${gente.length} ${gente.length === 1 ? 'jugador' : 'jugadores'}`
      : 'Sin resultados. Prueba otro nombre o rango.';
    lista.querySelector('ul').innerHTML = filas.map(ficha).join('');
  };
  const limpiar = () => {
    busca.value = rango.value = '';
    orden.value = 'desc';
  };
  lista.addEventListener('error', e => { if (e.target.matches('img')) e.target.remove(); }, { capture: true, signal });
  ciudadBtn.onclick = () => { limpiar(); mostrar(false); };
  listaBtn.onclick = () => mostrar(true);
  busca.oninput = rango.onchange = orden.onchange = () => mostrar(true);
  lista.querySelector('[data-limpiar]').onclick = () => { limpiar(); mostrar(true); busca.focus(); };
}
