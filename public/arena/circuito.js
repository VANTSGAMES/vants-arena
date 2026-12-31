// Cabecera para todo el circuito. La identidad y los controles de sesión siguen en Arena.
import { icono } from './base.js';

const PRINCIPALES = [
  ['inicio', 'Inicio'], ['torneos', 'Torneos'], ['equipos', 'Equipos'],
  ['ranking', 'Ranking'], ['cs2/clips', 'Highlights'], ['connect', 'Connect'],
];
const OTROS = [
  ['cs2/play', 'Jugar CS2', 'diana'], ['perfil', 'Mi perfil', 'usuario'],
  ['perfil/logros', 'Logros', 'medalla'], ['recompensas', 'Recompensas', 'regalo'],
  ['novedades', 'Novedades', 'noticias'], ['planes', 'Planes', 'chispa'],
  ['guia', 'Guía', 'mapa'], ['soporte', 'Soporte', 'ayuda'],
];

export function cabeceraCircuito() {
  const barra = document.createElement('div');
  barra.id = 'va-circuito';
  barra.className = 'va';
  barra.innerHTML = `<div class="vc-interior">
    <a href="#inicio" class="vc-marca" aria-label="VANTS, ir al inicio"><img alt="" width="38" height="38" src="/ui/vants-emblema-v.png">VANTS</a>
    <nav aria-label="Circuito VANTS">${PRINCIPALES.map(([ruta, texto]) =>
      `<a href="#${ruta}">${texto}</a>`).join('')}
      <details><summary>Más ${icono('plegar')}</summary><div>
        ${OTROS.map(([ruta, texto, dibujo]) => `<a href="#${ruta}">${icono(dibujo)}${texto}</a>`).join('')}
        <a href="/descargas">${icono('descargar')}VANTS PC</a>
      </div></details>
    </nav>
    <button type="button" data-buscar aria-label="Buscar" title="Buscar · Ctrl K">${icono('buscar')}</button>
    <a class="vc-pc" href="/descargas">${icono('descargar')}VANTS PC</a>
  </div>`;
  document.body.prepend(barra);
  const mas = barra.querySelector('details');
  document.addEventListener('click', e => {
    if (mas.open && !e.target.closest('#va-circuito summary')) mas.open = false;
  });
  barra.addEventListener('focusout', e => {
    if (mas.open && e.relatedTarget && !mas.contains(e.relatedTarget)) mas.open = false;
  });
  barra.addEventListener('keydown', e => {
    if (e.key === 'Escape' && mas.open) {
      mas.open = false;
      mas.querySelector('summary').focus();
    }
  });
  return (ruta) => {
    mas.open = false;
    const seleccion = ruta.startsWith('cs2/clips/') ? 'cs2/clips' : ruta || 'inicio';
    for (const a of barra.querySelectorAll('nav a')) {
      if (a.hash === '#' + seleccion) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
  };
}
