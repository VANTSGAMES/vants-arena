// La columna de comunidad (a la derecha; en el móvil, el botón de la cabecera): mensajes, avisos, equipos, amigos y Difusión,
// y la ventana del chat (chat.js), que se abre a su lado.
import { esc, icono, vacio } from './base.js';
import { ventanaChat } from './chat.js';
import { difusion } from './difusion.js';

import { avisos } from './lecturas.js';

const accesos = [
  ['chats', 'Abrir mensajes', 'chat'],
  ['avisos', 'Abrir notificaciones', 'campana'],
  ['global', 'Chat global', 'mundo'],
  ['equipos', 'Chat de equipo', 'seguridad'],
  ['amigos', 'Amigos', 'grupo'],
  ['difusion', 'Difusión', 'emitir'],
];
const nombres = {
  chats: 'Mensajes',
  amigos: 'Mensajes',
  avisos: 'Notificaciones',
  equipos: 'Equipos',
  difusion: 'Difusión',
};
const movil = () => matchMedia('(max-width:1023px)').matches;
const accion = ([tipo, nombre, icon]) =>
  `<button data-social="${tipo}" aria-label="${nombre}" title="${nombre}">${icono(icon)}</button>`;

export function comunidad(u, prefs) {
  const rail = document.createElement('aside');
  rail.className = 'va';
  rail.id = 'va-rail';
  rail.setAttribute('aria-label', 'Comunidad y controles');
  rail.innerHTML =
    accesos.map(accion).join('') +
    '<a href="#configuracion" aria-label="Opciones" title="Opciones">' +
    icono('ajustes') +
    '</a>';
  const panel = document.createElement('aside');
  panel.id = 'va-social';
  panel.className = 'va';
  panel.hidden = true;
  const chat = document.createElement('section');
  chat.id = 'va-chat';
  chat.className = 'va';
  chat.hidden = true;
  const movilBtn = document.createElement('button');
  movilBtn.id = 'va-mobile';
  movilBtn.setAttribute('aria-label', 'Abrir comunidad');
  movilBtn.dataset.social = 'chats';
  movilBtn.innerHTML = icono('chat');
  document.querySelector('header .tools')?.prepend(movilBtn);
  document.body.append(rail, panel, chat);
  let activo = '',
    parar; // para la sección que se actualiza sola (Difusión)
  const ventana = ventanaChat(chat, u, { alCambiar: marcar });
  const global = () => (prefs.idioma === 'English' ? 'en' : 'es');
  function marcar() {
    const { canal } = ventana;
    const abierto = !canal ? '' : canal.startsWith('equipo-') ? 'equipos' : 'global';
    for (const b of rail.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(b.dataset.social === activo || b.dataset.social === abierto));
    }
    // Un punto donde hay algo sin leer de tus equipos.
    const pendientes = (ventana.canales ?? []).reduce((n, c) => n + c.sin_leer, 0);
    for (const b of document.querySelectorAll('#va-rail [data-social="equipos"], #va-mobile, .va-shortcuts [data-social="equipos"]')) {
      b.toggleAttribute('data-pendiente', pendientes > 0);
    }
    document.body.classList.toggle('va-side', !!activo);
    document.body.classList.toggle('va-speaking', !!canal);
  }
  function cerrarPanel() {
    parar = parar?.();
    activo = '';
    panel.hidden = true;
    panel.replaceChildren();
    marcar();
  }
  function abrirPanel(tipo) {
    if (movil()) ventana.cerrar();
    parar = parar?.();
    activo = tipo;
    panel.hidden = false;
    panel.setAttribute('aria-label', nombres[tipo]);
    const mensajes = ['chats', 'amigos'].includes(tipo);
    panel.innerHTML = `<div class="va-head"><b>${nombres[tipo]}</b>
        <a href="#configuracion/preferencias" aria-label="Opciones de mensajes">${icono('puntos')}</a>
        <button data-collapse aria-label="Cerrar panel">${icono('ir')}</button></div>
      <div class="va-shortcuts">${accesos
        .filter((a) => a[0] !== 'global')
        .map(accion)
        .join('')}<a href="#configuracion" aria-label="Opciones">${icono('ajustes')}</a></div>
      ${
        mensajes
          ? `<div class="va-tabs"><button data-social="chats" aria-pressed="${tipo === 'chats'}">${icono('chat')}Chats</button>
      <button data-social="amigos" aria-pressed="${tipo === 'amigos'}">${icono('grupo')}Amigos</button></div>`
          : ''
      }
      <div class="va-sidebody"></div>`;
    const body = panel.querySelector('.va-sidebody');
    switch (tipo) {
      case 'chats':
        body.innerHTML = `<button class="va-contact" data-social="global" aria-label="Chat global"><i>${icono('mundo')}</i><span>Chat global<small>Toda la comunidad · ${prefs.idioma === 'English' ? '#english' : '#español'}</small></span></button><div data-equipos></div>`;
        listarEquipos(body.querySelector('[data-equipos]'));
        break;
      case 'amigos':
        body.innerHTML = vacio(
          'grupo',
          'Aún no tienes amigos',
          'Aquí encontrarás a tus contactos cuando se active la sincronización.',
        );
        break;
      case 'avisos':
        body.innerHTML = vacio('campana', 'Sin avisos nuevos', 'Las novedades de tu cuenta aparecerán aquí.');
        avisos(body);
        break;
      case 'equipos':
        body.innerHTML = `<div data-equipos></div><a class="va-btn" href="#equipos?mios">Ver mis equipos ${icono('ir')}</a>`;
        listarEquipos(body.querySelector('[data-equipos]'), true);
        break;
      case 'difusion':
        parar = difusion(body);
        break;
    }
    panel.querySelector('[data-collapse]').onclick = cerrarPanel;
    marcar();
  }
  // El chat de cada equipo, con su último mensaje y lo que tienes sin leer.
  async function listarEquipos(caja, solos = false) {
    const pintar = (canales) =>
      (caja.innerHTML = canales.length
        ? canales
            .map((c) => {
              const ultimo = c.ultimo ? `${c.ultimo.nick}: ${c.ultimo.texto || 'imagen'}` : 'Nadie ha escrito todavía';
              return `<button class="va-contact" data-canal="${esc(c.id)}"><img src="${esc(c.logo || '/ui/vants-emblema-v.png')}" alt=""><span>${esc(c.nombre)}<small>${esc(ultimo)}</small></span>${c.sin_leer ? `<em aria-label="${c.sin_leer} sin leer">${c.sin_leer > 98 ? '99+' : c.sin_leer}</em>` : ''}</button>`;
            })
            .join('')
        : solos ? vacio('grupo', 'Aún no estás en ningún equipo', 'Crea uno o entra con el código de un amigo y tendréis vuestro propio chat.') : '');
    if (ventana.canales) pintar(ventana.canales);
    try {
      const canales = await ventana.verCanales();
      if (caja.isConnected) pintar(canales);
    } catch {
      if (caja.isConnected && !ventana.canales && solos) caja.innerHTML = vacio('grupo', 'No se pudieron cargar tus equipos', 'Vuelve a intentarlo en un momento.');
    }
  }
  function abrirChat(canal) {
    if (movil()) cerrarPanel();
    ventana.abrir(canal);
  }
  // Con un solo equipo, su botón abre el chat directamente; si no, la lista.
  async function abrirEquipos(desdeColumna) {
    if (ventana.canal.startsWith('equipo-') && desdeColumna) return ventana.mini ? ventana.alternarMini() : ventana.cerrar();
    if (activo === 'equipos') return cerrarPanel();
    const canales = await ventana.verCanales().catch(() => null);
    if (canales?.length === 1) abrirChat(canales[0].id);
    else abrirPanel('equipos');
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('#va-social a')) cerrarPanel();
    const suyo = e.target.closest('#va-social [data-canal]');
    if (suyo) return abrirChat(suyo.dataset.canal);
    const b = e.target.closest('[data-social]');
    if (!b) return;
    const t = b.dataset.social;
    if (t === 'global') {
      const suyo = ventana.canal && !ventana.canal.startsWith('equipo-');
      if (suyo && b.closest('#va-rail') && !ventana.mini) return ventana.cerrar();
      abrirChat(suyo ? ventana.canal : global());
    } else if (t === 'equipos') abrirEquipos(!!b.closest('#va-rail'));
    else if (t === activo && b.closest('#va-rail')) cerrarPanel();
    else abrirPanel(t);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (ventana.canal) ventana.cerrar();
    else cerrarPanel();
  });
  window.addEventListener('hashchange', cerrarPanel);
  // Si estás en algún equipo, se mira al entrar (y al volver a la pestaña) si te han escrito.
  if (!u.conSesion || !u.datos?.equipos?.length) return;
  const mirar = () => document.hidden || ventana.verCanales().catch(() => {});
  mirar();
  document.addEventListener('visibilitychange', mirar);
}
