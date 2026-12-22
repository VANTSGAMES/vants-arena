// Menús junto al botón que los abre, uno a la vez dentro de `el` (el chat y el panel de amigos).
import { esc, icono } from './base.js';

export function menuDe(el) {
  const abierto = () => el.querySelector(':scope > .va-ch-menu');
  function cerrar() {
    const m = abierto();
    if (!m) return false;
    m.remove();
    el.querySelector('[aria-haspopup][aria-expanded="true"]')?.setAttribute('aria-expanded', 'false');
    return true;
  }
  // `opciones`: { texto (HTML ya escapado), icon, href o hacer, detalle, apagada }.
  function abrir(boton, opciones, clase = '') {
    const suyo = boton.getAttribute('aria-expanded') === 'true';
    cerrar();
    if (suyo) return;
    boton.setAttribute('aria-expanded', 'true');
    const menu = document.createElement('div');
    menu.className = 'va-ch-menu ' + clase;
    menu.setAttribute('role', 'menu');
    menu.innerHTML = opciones
      .map(({ texto, icon, href, detalle, apagada }) =>
        href
          ? `<a role="menuitem" href="${esc(href)}">${icono(icon)}<span>${texto}</span></a>`
          : `<button type="button" role="menuitem"${apagada ? ' disabled' : ''}>${icono(icon)}<span>${texto}${detalle ? `<small>${detalle}</small>` : ''}</span></button>`)
      .join('');
    [...menu.children].forEach((item, i) =>
      item.addEventListener('click', () => {
        cerrar();
        opciones[i].hacer?.();
      }));
    el.append(menu);
    // Debajo del botón y, si no cabe, encima.
    const [caja, b] = [el.getBoundingClientRect(), boton.getBoundingClientRect()];
    const abajo = b.bottom - caja.top + 6;
    menu.style.top = Math.max(8, abajo + menu.offsetHeight > caja.height - 8 ? b.top - caja.top - menu.offsetHeight - 6 : abajo) + 'px';
    menu.style.left = Math.min(Math.max(8, b.left - caja.left), caja.width - menu.offsetWidth - 8) + 'px';
    menu.querySelector('a, button:not(:disabled)')?.focus();
  }
  el.addEventListener('keydown', (e) => {
    const items = e.target.closest('.va-ch-menu') && [...abierto().querySelectorAll('a, button:not(:disabled)')];
    if (!items || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    items[(items.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  });
  return { abrir, cerrar };
}
