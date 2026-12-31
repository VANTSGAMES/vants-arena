// Solo las plantillas internas generan HTML. Escapar siempre datos de jugadores y textos libres.
export function esc(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c],
  );
}

const trazos = {
  usuario: 'M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2 M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  casa: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  noticias: 'M7 4h14v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9h4z M7 4v14a2 2 0 0 1-2 2 M11 8h6v4h-6z M11 16h6',
  grupo:
    'M2 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 3 0 6m1 4q4 0 4 6',
  chat: 'M3 5q0-2 2-2h14q2 0 2 2v11q0 2-2 2H8l-5 4Z',
  mundo: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  ajustes: 'M3 6h3m4 0h11M3 12h11m4 0h3M3 18h3m4 0h11 M6 4h4v4H6zM14 10h4v4h-4zM6 16h4v4H6z',
  seguridad: 'M12 2 3.5 5v6c0 5 3 9 8.5 11 5.5-2 8.5-6 8.5-11V5z M8 12l3 3 5-6',
  pagos: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2 M2 9h20M6 15h4',
  link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 1 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 1 0 7 7l2-2',
  clips: 'M3 7l17-5 1 4L4 11Zm1 4h17v10H4zM8 6l3 3m3-5 3 3',
  subir: 'M12 17V3m-6 6 6-6 6 6M3 15v6h18v-6',
  emitir:
    'M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10 M4 4a11 11 0 0 0 0 16M20 4a11 11 0 0 1 0 16',
  parar: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9h6v6H9z',
  volver: 'M20 12H4m6-6-6 6 6 6',
  ir: 'M4 12h16m-6-6 6 6-6 6',
  punta: 'm9 5 7 7-7 7',
  cerrar: 'M6 6l12 12M6 18 18 6',
  salir: 'M10 3H3v18h7M9 12h12m-5-5 5 5-5 5',
  historia: 'M3 10a9 9 0 1 1 1 7M2 4v6h6M12 7v5l3 2',
  datos: 'M3 3v18h18M8 16v-4m5 4V5m5 11V9',
  regalo: 'M4 11v10h16V11M2 7h20v4H2zM12 7v14M12 7C1 7 6-5 12 7c11 0 6-12 0 0',
  mail: 'M2 5h20v14H2z M2 6l10 7L22 6',
  mas: 'M12 4v16M4 12h16',
  campana: 'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zm6 3q2 3 4 0',
  enviar: 'M3 3l18 9-18 9 3-9zm3 9h15',
  bajar: 'M5 9l7 7 7-7',
  descargar: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  puntos: 'M12 4v1m0 6v1m0 6v1',
  plegar: 'M6 9l6 6 6-6',
  emoji: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M8 14q4 4 8 0M9 9v.1M15 9v.1',
  ayuda: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1',
  play: 'M6 3v18l15-9z',
  chispa: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z M19 15l.7 1.8L21.5 17.5l-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7Z',
  pausa: 'M8 4v16M16 4v16',
  alerta: 'M12 3 2 20h20z M12 10v4m0 3v.1',
  compartir: 'M21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M9 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M21 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M8.6 10.5l6.8-4M8.6 13.5l6.8 4',
  buscar: 'M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M21 21l-4.3-4.3',
  seguir: 'M3 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 3 1 M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M18 12v6m-3-3h6',
  agregar: 'M3 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2 M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M19 7v6m-3-3h6',
  hecho: 'M4 12.5l5 5L20 6.5',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  rejilla: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  filtros: 'M4 7h8m6 0h2M4 17h2m6 0h8 M18 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M12 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  fuera: 'M7 17 17 7M9 7h8v8',
  reloj: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
  trofeo: 'M7 4h10v5a5 5 0 0 1-10 0z M7 6H4q0 5 4 5M17 6h3q0 5-4 5 M12 14v5m-4 1h8',
  corona: 'M3 8l4 4 5-7 5 7 4-4-2 11H5z',
  espadas: 'M4 4l11 11M20 4 9 15 M13 17l4-4M11 17l-4-4 M16 16l4 4M8 16l-4 4',
  ciento: 'M19 5 5 19 M10 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M19 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  sube: 'M3 17l6-6 4 4 8-8 M15 7h6v6',
  baja: 'M3 7l6 6 4-4 8 8 M15 17h6v-6',
  fuego: 'M12 3q1 4 4 7t1 8a5.5 5.5 0 0 1-10 0q-1.5-4 2-7 .5 2 2 3 1.5-4 1-11',
  diana: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 2v5M12 17v5M2 12h5M17 12h5',
  mapa: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15M15 6v15',
  calendario: 'M4 5h16v16H4z M4 10h16M8 3v4M16 3v4',
  escudo: 'M12 2 3.5 5v6c0 5 3 9 8.5 11 5.5-2 8.5-6 8.5-11V5z',
  medalla: 'M17 9a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M8.5 13 7 21l5-2.5 5 2.5-1.5-8',
};
export function icono(nombre) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${trazos[nombre]}"/></svg>`;
}
export function tabs(rutas, actual, titulo) {
  return `<nav aria-label="${titulo}">${rutas
    .map(
      ([ruta, texto, icon]) =>
        `<a href="#${ruta}" ${actual === ruta ? 'aria-current="page"' : ''}>${icono(icon)}${texto}</a>`,
    )
    .join('')}</nav>`;
}
export const vacio = (icon, titulo, detalle) =>
  `<div class="va-empty"><i>${icono(icon)}</i><h3>${titulo}</h3><p>${detalle}</p></div>`;
export const fila = (nombre, detalle = '', accion = '') =>
  `<div class="va-row"><div><strong>${nombre}</strong>${detalle ? `<p>${detalle}</p>` : ''}</div>${accion}</div>`;
export const avatar = (usuario) =>
  `<span class="va-avatar"><img alt="" src="${esc(usuario.foto || '/ui/vants-emblema-v.png')}"></span>`;
export const cabecera = (icon, titulo) =>
  `<div class="va-title"><i>${icono(icon)}</i><h1>${titulo}</h1></div>`;
export function dialogo(id, titulo, clase = '') {
  const d = document.createElement('dialog');
  d.id = id;
  d.className = 'va ' + clase;
  d.setAttribute('aria-label', titulo);
  // Al cambiar de sección (el botón de atrás), el diálogo se cierra con ella.
  const alIrse = () => d.close();
  window.addEventListener('hashchange', alIrse);
  d.addEventListener(
    'close',
    () => {
      window.removeEventListener('hashchange', alIrse);
      d.remove();
    },
    { once: true },
  );
  d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-close],a')) d.close();
  });
  document.body.append(d);
  return d;
}
export const cerrar = `<button type="button" data-close aria-label="Cerrar">${icono('cerrar')}</button>`;
// Diálogo con un formulario. `hacer(campos)` hace el trabajo: si lanza un error se enseña mensaje(error.codigo) y el
// diálogo sigue abierto; si no, se cierra. Con `valido(campos)`, el botón solo se activa cuando devuelve true.
// `titulo` y los botones son texto; `cuerpo` es HTML ya escapado.
export function dialogoForm({ id, titulo, cuerpo, boton, cancelar = '', peligro = false, valido, mensaje, hacer }) {
  const d = dialogo(id, titulo, 'va-jg-dialogo');
  d.innerHTML = `<form class="va-jg-form">
    <div class="va-jg-dialogo-cabeza"><h2>${esc(titulo)}</h2>${cerrar}</div>
    ${cuerpo}
    <p class="va-jg-error" role="alert" hidden></p>
    <div class="va-dialogo-botones">${cancelar ? `<button type="button" class="va-btn" data-close>${esc(cancelar)}</button>` : ''}
      <button type="submit" class="va-btn ${peligro ? 'va-peligro' : 'va-accent'}">${esc(boton)}</button></div>
  </form>`;
  const form = d.querySelector('form');
  const enviar = form.querySelector('[type="submit"]');
  const aviso = form.querySelector('.va-jg-error');
  const campos = () => Object.fromEntries(new FormData(form));
  if (valido) {
    enviar.disabled = !valido(campos());
    form.addEventListener('input', () => (enviar.disabled = !valido(campos())));
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (enviar.disabled) return;
    enviar.disabled = true;
    aviso.hidden = true;
    try {
      await hacer(campos());
      d.close();
    } catch (error) {
      aviso.textContent = mensaje(error?.codigo);
      aviso.hidden = false;
      enviar.disabled = false;
    }
  });
  d.showModal();
  form.querySelector('input, select, textarea')?.focus();
  return d;
}
// Mensajes de error de una vista: { codigo: texto } → función que da el texto de un código, o uno general.
export const mensajes = (textos) => {
  const todos = { sin_sesion: 'Tu sesión ha caducado. Vuelve a entrar.', ...textos };
  return (codigo) => (Object.hasOwn(todos, codigo ?? '') ? todos[codigo] : 'No se pudo hacer. Inténtalo de nuevo en un momento.');
};
// Página de entrada que, al terminar, vuelve a esta sección de Arena (/entrar solo acepta secciones).
export const entrarYVolver = (seccion = location.hash.slice(1)) => '/entrar?volver=' + encodeURIComponent('/#' + seccion);
export async function salir() {
  if (document.body.hasAttribute('data-va-logout')) return;
  document.body.setAttribute('data-va-logout', '');
  await window.VantsSesion.cerrar();
  location.replace('/entrar');
}
