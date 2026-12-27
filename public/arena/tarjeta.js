// La tarjeta de un jugador: sale al dejar el ratón sobre su nombre (cualquier elemento con data-jugador="<pid>"), con sus insignias
// y los botones para seguirle o agregarle. Los datos son de /api/arena/tarjeta/<pid>. En pantallas táctiles no hay: su nombre ya
// lleva a su perfil, que tiene los mismos botones.
import { pedirArena } from './api.js';
import { ponerBotones } from './amigos.js';
import { esc, icono } from './base.js';
import { insigniasDe } from './ficha.js';
import { bandera, nombrePais } from './paises.js';
import { logoRed, nombreRed } from './redes.js';

const ESPERA_MS = 350;
const GRACIA_MS = 220;
const VALE_MS = 60000;

export function tarjetas(u) {
  const vistas = new Map(); // pid → { d, a }
  let caja = null;
  let ancla = null;
  let reloj = 0;

  async function leer(pid) {
    const guardada = vistas.get(pid);
    if (guardada && Date.now() - guardada.a < VALE_MS) return guardada.d;
    const d = u.conSesion ? await pedirArena('tarjeta/' + pid) : await fetch('/api/arena/tarjeta/' + pid).then((r) => (r.ok ? r.json() : Promise.reject(new Error('tarjeta'))));
    if (!pid.startsWith('valorant-')) vistas.set(pid, { d, a: Date.now() });
    return d;
  }
  function cerrar() {
    clearTimeout(reloj);
    caja?.remove();
    caja = ancla = null;
  }
  function colocar() {
    const a = ancla.getBoundingClientRect();
    const [ancho, alto] = [caja.offsetWidth, caja.offsetHeight];
    const abajo = a.bottom + 8;
    caja.style.left = Math.min(Math.max(8, a.left), innerWidth - ancho - 8) + 'px';
    caja.style.top = Math.max(8, abajo + alto > innerHeight - 8 ? a.top - alto - 8 : abajo) + 'px';
  }
  async function abrir(el) {
    const pid = el.dataset.jugador;
    let d;
    try {
      d = await leer(pid);
    } catch {
      return;
    }
    if (ancla !== el || !el.isConnected) return; // ya está en otro sitio
    const { jugador: j, relacion } = d;
    const direccion = '#u/' + (j.alias ?? j.pid);
    caja?.remove();
    caja = document.createElement('div');
    caja.id = 'va-tarjeta';
    caja.className = 'va';
    caja.setAttribute('role', 'dialog');
    caja.setAttribute('aria-label', j.nick);
    const insignias = j.oculta ? '' : (j.nivel ? `<span class="va-tj-nivel" data-nivel="${j.nivel}" title="Nivel ${j.nivel} de FACEIT"><span class="va-rk-oculto">Nivel </span>${j.nivel}</span>` : '') + insigniasDe(j);
    const canal = j.creador ? `<a href="${esc(j.creador.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(nombreRed(j.creador.red) + ': ' + j.creador.usuario)}">${logoRed(j.creador.red)}</a>` : '';
    caja.innerHTML = `<img class="va-tj-foto" src="${esc(j.foto || '/ui/vants-emblema-v.png')}" alt="" referrerpolicy="no-referrer">
      <strong>${esc(j.nick)}</strong>
      ${j.pais ? `<p>${bandera(j.pais)}${esc(nombrePais(j.pais))}</p>` : ''}
      ${insignias || canal ? `<div class="va-tj-insignias">${insignias ? `<span>${insignias}</span>` : ''}${canal}</div>` : ''}
      ${j.soloDiscord ? `<p>VALORANT · ${esc(j.valorant.rango ?? 'Sin rango')}${j.valorant.region ? ' · ' + esc(j.valorant.region.toUpperCase()) : ''}</p>` : ''}
      <div class="va-tj-botones" data-relacion></div><p class="va-am-error" role="alert" hidden></p>
      ${j.oculta ? '' : `<a class="va-tj-perfil" href="${direccion}">${icono('usuario')}<span>Ver perfil</span>${icono('ir')}</a>`}`;
    document.body.append(caja);
    const error = caja.querySelector('.va-am-error');
    if (!j.soloDiscord && !relacion?.propia) {
      ponerBotones(caja.querySelector('[data-relacion]'), { pid: j.pid, nick: j.nick, foto: j.foto, volver: direccion.slice(1) }, u.conSesion ? relacion : null, {
        alCambiar: (r) => (d.relacion = r),
        alFallar: (texto) => {
          error.textContent = texto;
          error.hidden = !texto;
        },
      });
    }
    colocar();
  }

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (caja?.contains(e.target)) return clearTimeout(reloj);
    const el = e.target.closest?.('[data-jugador]');
    if (el && el === ancla) return clearTimeout(reloj);
    clearTimeout(reloj);
    if (el) {
      reloj = setTimeout(() => {
        ancla = el;
        abrir(el);
      }, caja ? 120 : ESPERA_MS);
    } else if (ancla) reloj = setTimeout(cerrar, GRACIA_MS);
  });
  // Al pulsar en cualquier otro sitio, desplazar, cambiar de sección o con Escape, se cierra.
  document.addEventListener('pointerdown', (e) => caja?.contains(e.target) || cerrar());
  document.addEventListener('scroll', (e) => caja?.contains(e.target) || cerrar(), true);
  document.addEventListener('click', (e) => e.target.closest?.('#va-tarjeta :is(a, [data-canal])') && cerrar());
  window.addEventListener('hashchange', cerrar);
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !caja) return;
    e.stopImmediatePropagation();
    cerrar();
  }, true);
  // Lo que cambie en otro sitio (el perfil, el panel) deja vieja la que esté guardada.
  document.addEventListener('va-amigos', () => vistas.clear());
}
