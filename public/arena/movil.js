// Accesos al circuito en móvil.
// Sustituyen a los de la demo compilada, que llevaban a una tienda y a unos paneles con cifras de ejemplo.
import { cerrar, dialogo, icono } from './base.js';
import { ENTRAR_CON_STEAM, STEAM_ICONO } from './invitado.js';

const BARRA = [
  ['inicio', 'Inicio', 'casa'],
  ['torneos', 'Torneos', 'trofeo'],
  ['cs2/clips', 'Highlights', 'clips'],
  ['ranking', 'Ranking', 'datos'],
];
const EXPLORAR = [
  ['cs2/play', 'Jugar', 'diana'],
  ['equipos', 'Equipos', 'escudo'],
  ['recompensas', 'Recompensas', 'regalo'],
  ['novedades', 'Novedades', 'noticias'],
  ['planes', 'Planes', 'medalla'],
  ['connect', 'Connect', 'mundo'],
  ['/descargas', 'VANTS PC', 'bajar'],
];
const enlaces = (lista) => lista.map(([ruta, nombre, icon]) => `<a href="${ruta.startsWith('/') ? ruta : '#' + ruta}">${icono(icon)}<span>${nombre}</span></a>`).join('');

function abrirMenu(conSesion) {
  if (document.querySelector('dialog[open]')) return;
  const d = dialogo('va-menu', 'Menú');
  d.innerHTML = `<div class="va-me-cabeza"><h2>Menú</h2>${cerrar}</div>
    ${conSesion ? '' : `<a class="va-me-entrar" href="${ENTRAR_CON_STEAM}">${STEAM_ICONO}Continuar con Steam</a>`}
    <button type="button" class="va-me-buscar" data-buscar>${icono('buscar')}Buscar…</button>
    <h3>Explorar</h3>
    <nav class="va-me-explorar" aria-label="Explorar">${enlaces(EXPLORAR)}</nav>
    <h3>Ayuda</h3>
    <a class="va-me-fila" href="#guia">${icono('mapa')}<span><b>Guía</b><small>Qué puedes hacer y cómo empezar</small></span>${icono('ir')}</a>
    <a class="va-me-fila" href="#soporte">${icono('ayuda')}<span><b>Soporte</b><small>Escribe al equipo de VANTS</small></span>${icono('ir')}</a>`;
  d.showModal();
}

// Devuelve la función que marca la sección abierta.
export function barraMovil(usuario) {
  const barra = document.createElement('nav');
  barra.id = 'va-barra';
  barra.className = 'va';
  barra.setAttribute('aria-label', 'Secciones');
  barra.innerHTML = `${enlaces(BARRA)}<button type="button" aria-haspopup="dialog">${icono('menu')}<span>Menú</span></button>`;
  barra.querySelector('button').onclick = () => abrirMenu(usuario.conSesion);
  document.body.append(barra);
  // La billetera de la barra lateral es de la demo: lleva a tus créditos, que son los de verdad.
  document.addEventListener('click', (e) => {
    if (!e.target.closest?.('#root button.purse')) return;
    e.preventDefault();
    e.stopPropagation();
    location.hash = '#perfil?movimientos';
  }, true);
  return (ruta) => {
    for (const a of barra.querySelectorAll('a')) {
      if (a.hash === '#' + (ruta || 'inicio')) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
  };
}
