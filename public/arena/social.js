import { esc, icono, vacio } from './base.js';
import { filaEquipo } from './cuenta.js';

import { avisos } from './lecturas.js';

const accesos = [
  ['chats', 'Abrir mensajes', 'chat'],
  ['avisos', 'Abrir notificaciones', 'campana'],
  ['global', 'Chat global', 'mundo'],
  ['equipos', 'Mis equipos', 'seguridad'],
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
    canal = '',
    mini = false;
  const textos = { es: [], en: [], equipo: [] };
  const borradores = {};
  function marcar() {
    for (const b of rail.querySelectorAll('button')) {
      b.setAttribute(
        'aria-pressed',
        String(
          b.dataset.social === activo || (b.dataset.social === 'global' && !!canal && canal !== 'equipo'),
        ),
      );
    }
    document.body.classList.toggle('va-side', !!activo);
    document.body.classList.toggle('va-speaking', !!canal);
  }
  function cerrarPanel() {
    activo = '';
    panel.hidden = true;
    panel.replaceChildren();
    marcar();
  }
  function cerrarChat() {
    canal = '';
    mini = false;
    chat.hidden = true;
    chat.replaceChildren();
    marcar();
  }
  function abrirPanel(tipo) {
    if (movil()) cerrarChat();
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
        body.innerHTML = `<button class="va-contact" data-social="global" aria-label="Chat global"><i>${icono('mundo')}</i><span>Chat global<small>Latinoamérica · ${prefs.idioma === 'English' ? '#english' : '#español'}</small></span></button>
         <button class="va-contact" data-social="equipo"><img src="/ui/vants-emblema-v.png" alt=""><span>VANTSGG<small>${esc(textos.equipo.at(-1) || 'Aún no hay mensajes')}</small></span></button>`;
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
        body.innerHTML =
          (u.datos?.equipos || []).map(filaEquipo).join('') +
          '<a class="va-btn" href="#equipos?mios">Ver mis equipos ' +
          icono('ir') +
          '</a>';
        break;
      case 'difusion':
        body.innerHTML = `<div class="va-stream">${vacio('emitir', 'Difusión', 'Vincula tu canal de Twitch o Kick para iniciar una difusión.')}
        <a class="va-btn" href="#configuracion/conexiones?twitch">Vincular Twitch</a>
        <a class="va-btn" href="#configuracion/conexiones?kick">Vincular Kick</a></div>
        <button class="va-streams">Ver mis difusiones ${icono('ir')}</button>`;
        body.querySelector('.va-streams').onclick = () => {
          body.innerHTML =
            vacio('emitir', 'Mis difusiones', 'Aún no hay canales vinculados.') +
            '<button class="va-btn" data-social="difusion">Volver a Difusión</button>';
        };
        break;
    }
    panel.querySelector('[data-collapse]').onclick = cerrarPanel;
    marcar();
  }
  function abrirChat(tipo) {
    if (movil()) cerrarPanel();
    canal = tipo;
    const equipo = canal === 'equipo';
    chat.hidden = false;
    chat.classList.toggle('va-mini', mini);
    chat.setAttribute('aria-label', equipo ? 'VANTSGG' : 'Chat global');
    chat.innerHTML = `<div class="va-head"><div><b>${equipo ? 'VANTSGG' : 'Chat global'}</b><small>Solo tú · Prueba local</small></div>
      <button data-clear aria-label="Vaciar chat local" title="Vaciar chat local">${icono('puntos')}</button>
      <button data-mini aria-label="${mini ? 'Expandir' : 'Minimizar'} chat">${icono('bajar')}</button>
      <button data-hide aria-label="Cerrar chat">${icono('cerrar')}</button></div>
      ${
        equipo
          ? ''
          : `<div class="va-langs"><button data-lang="en" aria-pressed="${canal === 'en'}">#english</button>
      <button data-lang="es" aria-pressed="${canal === 'es'}">#español</button></div>`
      }
      <div class="va-conversation" role="log"></div>
      <div class="va-emojis" hidden>${['🔥', '🎮', '👏', '😄', '❤️', '🏆'].map((e) => `<button>${e}</button>`).join('')}</div>
      <form><button type="button" aria-label="Abrir emojis">${icono('mas')}</button>
      <input aria-label="Mensaje" maxlength="600" autocomplete="off" placeholder="Escribe un mensaje">
      <button aria-label="Enviar mensaje local">${icono('enviar')}</button></form>`;
    const log = chat.querySelector('[role=log]'),
      input = chat.querySelector('input');
    const lista = textos[canal];
    function pintar() {
      log.innerHTML = lista.length
        ? lista.map((t) => `<p><b>${esc(u.nick)}</b>${esc(t)}</p>`).join('')
        : vacio('chat', 'Aún no hay mensajes', 'Los mensajes de prueba solo se ven en esta pestaña.');
      log.scrollTop = log.scrollHeight;
    }
    input.value = borradores[canal] || '';
    input.oninput = () => (borradores[canal] = input.value);
    chat.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      if (!input.value.trim()) return;
      lista.push(input.value.trim());
      if (lista.length > 100) lista.shift();
      input.value = borradores[canal] = '';
      pintar();
      input.focus();
    };
    chat.querySelector('[data-clear]').onclick = () => {
      if (lista.length && confirm('¿Vaciar este chat local?')) {
        lista.length = 0;
        pintar();
      }
    };
    chat.querySelector('[data-hide]').onclick = cerrarChat;
    chat.querySelector('[data-mini]').onclick = () => {
      mini = !mini;
      abrirChat(canal);
    };
    const emojis = chat.querySelector('.va-emojis');
    chat.querySelector('form button').onclick = () => (emojis.hidden = !emojis.hidden);
    for (const b of emojis.children)
      b.onclick = () => {
        if (input.value.length + b.textContent.length <= 600) input.value += b.textContent;
        input.oninput();
        input.focus();
        emojis.hidden = true;
      };
    for (const b of chat.querySelectorAll('[data-lang]')) b.onclick = () => abrirChat(b.dataset.lang);
    pintar();
    marcar();
    if (!mini && !movil()) input.focus();
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('#va-social a')) cerrarPanel();
    const b = e.target.closest('[data-social]');
    if (!b) return;
    const t = b.dataset.social;
    if (t === 'global' || t === 'equipo') {
      if (canal && b.closest('#va-rail') && !mini) return cerrarChat();
      mini = false;
      abrirChat(t === 'equipo' ? t : prefs.idioma === 'English' ? 'en' : 'es');
    } else if (t === activo && b.closest('#va-rail')) cerrarPanel();
    else abrirPanel(t);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (canal) cerrarChat();
    else cerrarPanel();
  });
  window.addEventListener('hashchange', cerrarPanel);
}
