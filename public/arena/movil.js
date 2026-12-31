// La barra de abajo del móvil, con Torneos en el centro, y su menú: las mismas zonas que la cabecera (cabecera.js), con todas sus páginas.
import { cerrar, dialogo, icono } from './base.js';
import { ZONAS } from './cabecera.js';
import { ENTRAR_CON_STEAM, STEAM_ICONO } from './invitado.js';

const BARRA = [
  ['inicio', 'Inicio', 'casa'],
  ['ranking', 'Ranking', 'datos'],
  ['torneos', 'Torneos', 'trofeo'],
  ['plataformas', 'Dónde jugar', 'diana'],
];
const enlaces = (lista) => lista.map(([ruta, nombre, icon]) => `<a href="#${ruta}">${icono(icon)}<span>${nombre}</span></a>`).join('');

function abrirMenu(conSesion) {
  if (document.querySelector('dialog[open]')) return;
  const d = dialogo('va-menu', 'Menú');
  d.innerHTML = `<div class="va-me-cabeza"><h2>Menú</h2>${cerrar}</div>
    ${conSesion ? '' : `<a class="va-me-entrar" href="${ENTRAR_CON_STEAM}">${STEAM_ICONO}Continuar con Steam</a>`}
    <button type="button" class="va-me-buscar" data-buscar>${icono('buscar')}Buscar…</button>
    ${ZONAS.map(([, nombre, paginas]) => `<nav class="va-me-zona" aria-label="${nombre}"><h3>${nombre}</h3>${paginas
      .filter(([, , cuenta]) => !cuenta || conSesion).map(([ruta, texto]) => `<a href="#${ruta}">${texto}</a>`).join('')}</nav>`).join('')}
    ${conSesion ? `<a class="va-me-fila" aria-label="Opciones" href="#configuracion">${icono('ajustes')}<span><b>Opciones</b><small>Perfil, conexiones y preferencias</small></span>${icono('ir')}</a>` : ''}
    <a class="va-me-fila" aria-label="Guía" href="#guia">${icono('mapa')}<span><b>Guía</b><small>Primeros pasos y herramientas</small></span>${icono('ir')}</a>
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
  return (ruta) => {
    for (const a of barra.querySelectorAll('a')) {
      if (a.hash === '#' + (ruta || 'inicio')) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
  };
}
