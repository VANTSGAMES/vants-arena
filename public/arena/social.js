// La comunidad, en una columna a la derecha debajo de tu nombre (en el móvil, un solo botón): mensajes, avisos, equipos, amigos
// y Difusión, y la ventana del chat (chat.js), que se abre a su lado.
import { panelAmigos } from './amigos.js';
import { pedirArena } from './api.js';
import { esc, icono, vacio } from './base.js';
import { ventanaChat } from './chat.js';
import { difusion } from './difusion.js';

import { avisos } from './lecturas.js';

const accesos = [
  ['chats', 'Abrir mensajes', 'chat', 'Mensajes'],
  ['avisos', 'Abrir avisos', 'campana', 'Avisos'],
  ['global', 'Chat global', 'mundo', 'Global'],
  ['equipos', 'Chat de equipo', 'seguridad', 'Equipo'],
  ['amigos', 'Amigos', 'grupo', 'Amigos'],
  ['difusion', 'Difusión', 'emitir', 'Difusión'],
];
const nombres = {
  chats: 'Mensajes',
  amigos: 'Mensajes',
  avisos: 'Avisos',
  equipos: 'Equipos',
  difusion: 'Difusión',
};
const movil = () => matchMedia('(max-width:1023px)').matches;
const accion = ([tipo, nombre, icon, corto]) =>
  `<button data-social="${tipo}" aria-label="${nombre}" title="${nombre}">${icono(icon)}<span>${corto}</span></button>`;

export function comunidad(u, prefs) {
  const rail = document.createElement('aside');
  rail.className = 'va';
  rail.id = 'va-rail';
  rail.setAttribute('aria-label', 'Comunidad');
  rail.innerHTML =
    accesos.map(accion).join('') +
    '<a href="#configuracion" aria-label="Opciones" title="Opciones">' +
    icono('ajustes') +
    '<span>Opciones</span></a>';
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
  document.querySelector('header .tools').prepend(movilBtn);
  document.querySelector('.va-cab-comunidad').append(rail);
  document.body.append(panel, chat);
  let activo = '',
    parar; // para la sección que se actualiza sola (Difusión y Amigos)
  let solicitudes = u.datos?.ficha?.solicitudes ?? 0; // de amistad, por contestar
  const ventana = ventanaChat(chat, u, { alCambiar: marcar });
  const global = () => (prefs.idioma === 'English' ? 'en' : 'es');
  function marcar() {
    const { canal } = ventana;
    const abierto = !canal ? '' : canal.startsWith('equipo-') ? 'equipos' : canal.startsWith('privado-') ? 'amigos' : 'global';
    for (const b of rail.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(b.dataset.social === activo || b.dataset.social === abierto));
    }
    // Un punto donde hay algo sin leer, o solicitudes de amistad por contestar.
    const deTipo = (tipo) => (ventana.canales ?? []).some((c) => c.tipo === tipo && c.sin_leer);
    const pendientes = { equipos: deTipo('equipo'), chats: deTipo('privado'), amigos: solicitudes > 0 };
    for (const [tipo, hay] of Object.entries(pendientes)) {
      for (const b of document.querySelectorAll(`:is(#va-rail, .va-shortcuts, .va-tabs) [data-social="${tipo}"]`)) b.toggleAttribute('data-pendiente', hay);
    }
    // En la lista abierta, fuera el número de lo que ya se ha leído.
    for (const c of ventana.canales ?? []) {
      const b = !c.sin_leer && panel.querySelector(`[data-canal="${c.id}"]`);
      if (b) (b.closest('li') ?? b).querySelector('em')?.remove();
    }
    movilBtn.toggleAttribute('data-pendiente', Object.values(pendientes).includes(true));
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
        listarCanales(body.querySelector('[data-equipos]'));
        break;
      case 'amigos':
        parar = panelAmigos(body, { panel, sinLeer: (canal) => ventana.canales?.find((c) => c.id === canal)?.sin_leer ?? 0 });
        break;
      case 'avisos':
        body.innerHTML = vacio('campana', 'Sin avisos nuevos', 'Las novedades de tu cuenta aparecerán aquí.');
        avisos(body);
        break;
      case 'equipos':
        body.innerHTML = `<div data-equipos></div><a class="va-btn" href="#equipos?mios">Ver mis equipos ${icono('ir')}</a>`;
        listarCanales(body.querySelector('[data-equipos]'), true);
        break;
      case 'difusion':
        parar = difusion(body);
        break;
    }
    panel.querySelector('[data-collapse]').onclick = cerrarPanel;
    marcar();
  }
  // El chat de cada equipo y las conversaciones con amigos, con su último mensaje y lo que tienes sin leer.
  async function listarCanales(caja, equipos = false) {
    const pintar = (todos) => {
      const canales = equipos ? todos.filter((c) => c.tipo === 'equipo') : todos;
      caja.innerHTML = canales.length
        ? canales
            .map((c) => {
              const ultimo = c.ultimo ? `${c.ultimo.nick}: ${c.ultimo.texto || 'imagen'}` : 'Nadie ha escrito todavía';
              return `<button class="va-contact" data-canal="${esc(c.id)}"><img${c.con ? ' class="va-ch-foto"' : ''} src="${esc((c.con ? c.con.foto : c.logo) || '/ui/vants-emblema-v.png')}" alt="" referrerpolicy="no-referrer"><span>${esc(c.con ? c.con.nick : c.nombre)}<small>${esc(ultimo)}</small></span>${c.sin_leer ? `<em aria-label="${c.sin_leer} sin leer">${c.sin_leer > 98 ? '99+' : c.sin_leer}</em>` : ''}</button>`;
            })
            .join('')
        : equipos ? vacio('grupo', 'Aún no estás en ningún equipo', 'Crea uno o entra con el código de un amigo y tendrán su propio chat.') : '';
    };
    if (ventana.canales) pintar(ventana.canales);
    try {
      const canales = await ventana.verCanales();
      if (caja.isConnected) pintar(canales);
    } catch {
      if (caja.isConnected && !ventana.canales && equipos) caja.innerHTML = vacio('grupo', 'No se pudieron cargar tus equipos', 'Vuelve a intentarlo en un momento.');
    }
  }
  function abrirChat(canal, con) {
    if (movil()) cerrarPanel();
    ventana.abrir(canal, con);
  }
  // Con un solo equipo, su botón abre el chat directamente; si no, la lista.
  async function abrirEquipos(desdeColumna) {
    if (ventana.canal.startsWith('equipo-') && desdeColumna) return ventana.mini ? ventana.alternarMini() : ventana.cerrar();
    if (activo === 'equipos') return cerrarPanel();
    const canales = (await ventana.verCanales().catch(() => null))?.filter((c) => c.tipo === 'equipo');
    if (canales?.length === 1) abrirChat(canales[0].id);
    else abrirPanel('equipos');
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('#va-social a')) cerrarPanel();
    const conversacion = e.target.closest('.va [data-canal]');
    if (conversacion) return abrirChat(conversacion.dataset.canal, { nick: conversacion.dataset.nick, foto: conversacion.dataset.foto });
    const b = e.target.closest('[data-social]');
    if (!b) return;
    const t = b.dataset.social;
    if (t === 'global') {
      const suyo = ['es', 'en'].includes(ventana.canal);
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
  if (!u.conSesion) return;
  marcar();
  // Al cambiar algo con un amigo, la lista de conversaciones ya no vale, y quizá queden menos solicitudes.
  document.addEventListener('va-amigos', async () => {
    ventana.verCanales(true).catch(() => {});
    if (!solicitudes) return;
    try {
      solicitudes = (await pedirArena('amigos')).recibidas.length;
      marcar();
    } catch {}
  });
  // Si tienes equipo o amigos, se mira al entrar (y al volver a la pestaña) si te han escrito.
  if (!u.datos?.equipos?.length && !u.datos?.ficha?.amigos) return;
  const mirar = () => document.hidden || ventana.verCanales().catch(() => {});
  mirar();
  document.addEventListener('visibilitychange', mirar);
}
