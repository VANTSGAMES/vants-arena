// Lo que comparten las vistas del perfil de un jugador (ficha.js, ficha-analisis.js y ficha-historial.js): números y fechas,
// los mapas con su escena (dibujos propios, en public/ui/mapas), títulos y botones, y cómo se repinta solo lo que cambia.
import { esc, icono } from './base.js';
import { MAPAS } from './logros-catalogo.js';

export const MODOS = { faceit: 'FACEIT', duelo: 'Duelo', pareja: 'Pareja', equipo: 'Escuadra' };
export const modoDe = (p) => (p.origen === 'faceit' ? 'faceit' : (p.modo ?? 'duelo'));

export const numero = (n, decimales = 0) => Number(n || 0).toLocaleString('es-ES', { maximumFractionDigits: decimales, useGrouping: 'always' });
export const plural = (n, uno, varios) => `${numero(n)} ${n === 1 ? uno : varios}`;
export const porcentaje = (parte, total) => (total ? Math.round((parte / total) * 100) : 0);
export const media = (valores) => (valores.length ? valores.reduce((s, v) => s + v, 0) / valores.length : null);
export const suma = (lista, clave) => lista.reduce((s, x) => s + (x[clave] ?? 0), 0);

export const nombreMapa = (m) => MAPAS[m] ?? (m ? m.charAt(0).toUpperCase() + m.slice(1) : 'Mapa sin dato');
export const escena = (m) => `/ui/mapas/${Object.hasOwn(MAPAS, m ?? '') ? m : 'otro'}.svg`;
export const imagenMapa = (m) => `<img src="${escena(m)}" alt="" loading="lazy" decoding="async">`;

export function haceCuanto(fecha) {
  const d = new Date(fecha);
  if (isNaN(d)) return '';
  const horas = Math.round((d - Date.now()) / 3600000);
  if (horas > -1) return 'hace un momento';
  if (horas > -24) return `hace ${-horas} h`;
  const dias = Math.round(horas / 24);
  const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  if (dias > -30) return rtf.format(dias, 'day');
  return dias > -365 ? rtf.format(Math.round(dias / 30), 'month') : rtf.format(Math.round(dias / 365), 'year');
}
export const mesYAnio = (fecha, month = 'long') => {
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha + 'T12:00:00Z' : fecha);
  return isNaN(d) ? '' : d.toLocaleDateString('es-ES', { month, year: 'numeric' }).replace('.', '');
};

// Los mapas llegan separados por modo: juntos, con los que más se juegan delante.
export function mapasJuntos(mapas) {
  const juntos = new Map();
  for (const m of mapas) {
    const j = juntos.get(m.mapa) ?? { mapa: m.mapa, jugadas: 0, ganadas: 0 };
    juntos.set(m.mapa, { ...j, jugadas: j.jugadas + m.jugadas, ganadas: j.ganadas + m.ganadas });
  }
  return [...juntos.values()].sort((a, b) => b.jugadas - a.jugadas);
}

// ── Piezas ──
export const cabeza = (icon, titulo, detalle, accion = '') =>
  `<div class="va-pf-cabeza"><span class="va-pf-sim">${icono(icon)}</span><div><h2>${titulo}</h2><p>${detalle}</p></div>${accion}</div>`;
export const accion = (href, texto) => `<a class="va-pf-accion" href="${href}">${texto}${icono('ir')}</a>`;
export const bloque = (nombre, html, clase = '') => `<section class="va-pf-bloque${clase ? ' ' + clase : ''}" data-bloque="${nombre}">${html}</section>`;
export const nada = (texto, href, boton) => `<p class="va-pf-vacio">${texto}</p>${href ? `<p><a class="va-btn" href="${href}">${boton}</a></p>` : ''}`;
export const titulo = (texto, href = '', boton = 'Ver todo') => `<div class="va-fi-titulo"><h2>${texto}</h2>${href ? `<a href="${href}">${boton}${icono('ir')}</a>` : ''}</div>`;
export const nivel = (n) =>
  `<span class="va-fi-nivel" data-nivel="${n ?? ''}" role="img" aria-label="${n ? `Nivel ${n} en FACEIT` : 'Sin nivel'}"><svg viewBox="0 0 40 44" aria-hidden="true"><path pathLength="10" d="M20 2 37 12v20L20 42 3 32V12z"/><path class="va-fi-lleva" pathLength="10" stroke-dasharray="${n || 0} 10" d="M20 2 37 12v20L20 42 3 32V12z"/></svg><b>${n ?? '–'}</b></span>`;
export const cara = (foto, nick) =>
  `<span class="va-fi-cara">${foto ? `<img src="${esc(foto)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : esc(String(nick || '?').slice(0, 2).toUpperCase())}</span>`;
export const anillo = (p, texto = `${p} %`, clase = '') => `<span class="va-pf-anillo${clase ? ' ' + clase : ''}" style="--p:${Math.max(0, Math.min(100, p))}"><b>${texto}</b></span>`;
export const barra = (p, tono = '') => `<span class="va-fi-barra"${tono ? ` data-tono="${tono}"` : ''}><i style="width:${Math.max(0, Math.min(100, Math.round(p)))}%"></i></span>`;
// Un botón que cambia cómo se mira la vista: «clave=valor» se apunta en `estado` y la vista se vuelve a pintar.
export const poner = (clave, valor, texto, extra = '') => `<button type="button" data-poner="${clave}=${esc(valor)}"${extra ? ' ' + extra : ''}>${texto}</button>`;
export const verMas = (clave, texto) => `<p class="va-fi-mas">${poner(clave, 'todo', texto, 'class="va-btn"')}</p>`;

// Mientras llegan los datos: la silueta de lo que va a salir.
export const hueco = (alto) => `<span class="va-fi-hueco" style="--alto:${alto}px"></span>`;

// ── Repintar ── Cambia solo los bloques distintos, y no toca el que tiene un clip en marcha: ponerse al día no corta nada.
const pintados = new WeakMap();
const EN_MARCHA = '.va-fi-viendo, iframe';
export function pintarEn(caja, html) {
  if (pintados.get(caja) === html) return;
  const nuevo = document.createElement('template');
  nuevo.innerHTML = html;
  const nuevos = [...nuevo.content.querySelectorAll('[data-bloque]')];
  const viejos = [...caja.querySelectorAll('[data-bloque]')];
  const mismos = pintados.has(caja) && nuevos.length > 0 && nuevos.length === viejos.length && nuevos.every((n, i) => n.dataset.bloque === viejos[i].dataset.bloque);
  pintados.set(caja, html);
  const fuentes = nuevos.map((n) => n.outerHTML);
  if (mismos) viejos.forEach((v, i) => pintados.get(v) !== fuentes[i] && !v.querySelector(EN_MARCHA) && v.replaceWith(nuevos[i]));
  else caja.replaceChildren(nuevo.content);
  nuevos.forEach((n, i) => n.isConnected && pintados.set(n, fuentes[i]));
}
// Los botones de `poner`. Después de repintar, el foco vuelve al mismo botón.
export function activarEstado(caja, estado, repintar) {
  const cambiar = (clave, valor) => {
    estado[clave] = valor;
    if (clave !== 'pagina') delete estado.pagina;
    repintar();
    const suyo = caja.querySelector(`[data-poner="${clave}=${CSS.escape(valor)}"], [data-elegir="${clave}"]`) ?? caja.querySelector(`[data-poner^="${clave}="]`);
    suyo?.focus({ preventScroll: true });
    if (clave === 'pagina') caja.querySelector('[data-bloque]')?.scrollIntoView({ block: 'start' });
  };
  caja.addEventListener('click', (e) => {
    const b = e.target.closest('[data-poner]');
    if (b) cambiar(...b.dataset.poner.split('='));
  });
  caja.addEventListener('change', (e) => e.target.dataset.elegir && cambiar(e.target.dataset.elegir, e.target.value));
}
