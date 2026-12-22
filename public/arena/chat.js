// La ventana del chat, junto a la columna de comunidad: el global (por idioma) y el de cada uno de tus equipos. Los datos son
// de /api/arena/chat. Los mensajes llegan en directo por la sala (WebSocket); si no se puede, se pregunta de vez en cuando.
// ventanaChat(el, u, { alCambiar }) devuelve { abrir, cerrar, alternarMini, canal, mini, canales, verCanales }.
import { pedirArena } from './api.js';
import { dialogoForm, esc, icono, mensajes as textosDe } from './base.js';
import { reducir } from './imagen.js';
import { bandera, nombrePais } from './paises.js';

const SONDEO_MS = 25000;
const LATIDO_MS = 50000;
const ESPERAS_MS = [1500, 5000, 15000, 30000, 60000];
const CANALES_MS = 120000;
const LARGO = 500;
const IMAGEN_MAX = 240_000;
const IDIOMAS = { es: '#español', en: '#english' };
const EMOJIS = '😀 😂 🤣 😅 😊 😍 😎 🤔 😏 😴 😭 😡 🤯 🥶 😱 🤡 👋 👍 👎 👏 🙌 🙏 💪 🤝 ✌️ 🫡 👀 🧠 ❤️ 💔 🔥 ✨ 💯 💥 🎯 💣 🔫 🎮 🕹️ 🏆 🥇 🥈 🥉 🚀 ⏰ 🎉 😈 💀'.split(' ');
const HORA = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });
const DIA = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const CUANDO = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const EMBLEMA = '/ui/vants-emblema-v.png';

const mensaje = textosDe({
  muy_rapido: 'Vas muy rápido. Espera unos segundos y vuelve a enviarlo.',
  mensaje_largo: `Como mucho ${LARGO} caracteres.`,
  mensaje_vacio: 'Ese mensaje está vacío.',
  canal_ajeno: 'Ya no estás en este equipo.',
  imagen_invalida: 'Esa imagen no se puede abrir. Prueba con otra en PNG, JPG o WebP.',
  imagen_grande: 'La imagen pesa demasiado, incluso reducida. Prueba con otra.',
  demasiadas_imagenes: 'Hoy ya has enviado 20 imágenes. Mañana puedes mandar más.',
  no_es_tuyo: 'Solo puedes borrar tus mensajes.',
  mensaje_no_existe: 'Ese mensaje ya no está.',
});
const errorDe = (e) =>
  e?.codigo === 'silenciado' ? `Estás silenciado en el chat global hasta el ${CUANDO.format(new Date(e.datos.hasta))}.` : mensaje(e?.codigo);

const diaDe = (fecha) => new Date(fecha).toDateString();
function nombreDia(fecha) {
  const d = new Date(fecha);
  const hoy = new Date();
  if (d.toDateString() === hoy.toDateString()) return 'Hoy';
  hoy.setDate(hoy.getDate() - 1);
  return d.toDateString() === hoy.toDateString() ? 'Ayer' : DIA.format(d);
}
const foto = (j, clase) => `<img class="${clase}" src="${esc(j.foto || EMBLEMA)}" alt="" loading="lazy" referrerpolicy="no-referrer">`;

export function ventanaChat(el, u, { alCambiar }) {
  let canal = ''; // el que está abierto
  let mini = false;
  let datos = null; // { yo, canal, bloqueados, cambio, hay_mas } del que está abierto
  let lista = new Map(); // id → mensaje
  let presentes = { total: 0, jugadores: [] };
  let nuevos = 0; // llegados con la ventana minimizada o leyendo más arriba
  let parar = null; // corta lo que tenga a medias el canal que se cierra
  let sala = null;
  let intentos = 0;
  let relojes = {};
  let canales = null;
  let canalesA = 0;
  const borradores = {};
  const $ = (s) => el.querySelector(s);
  const enElFondo = (log) => log.scrollHeight - log.scrollTop - log.clientHeight < 60;

  // ── Tus equipos y lo que tienes sin leer ──
  async function verCanales(fresco = false) {
    if (!fresco && canales && Date.now() - canalesA < CANALES_MS) return canales;
    canalesA = Date.now();
    canales = (await pedirArena('chat')).canales;
    for (const c of canales) if (c.id === canal && !mini) c.sin_leer = 0;
    alCambiar();
    return canales;
  }
  function leido() {
    if (datos?.canal.tipo !== 'equipo' || mini || document.hidden) return;
    const ultimo = [...lista.keys()].at(-1);
    const c = canales?.find((x) => x.id === canal);
    if (c?.sin_leer) {
      c.sin_leer = 0;
      alCambiar();
    }
    if (!ultimo || datos.leido === ultimo) return;
    datos.leido = ultimo;
    pedirArena('chat/leido', { cuerpo: { canal, id: ultimo } }).catch(() => {});
  }

  // ── En directo ──
  async function conectar() {
    const { signal } = parar;
    const suyo = canal;
    clearTimeout(relojes.sala);
    try {
      const { entrada } = await pedirArena('chat/entrada', { cuerpo: { canal: suyo }, signal });
      if (signal.aborted) return;
      const ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/arena/chat/ws?canal=${suyo}&entrada=${entrada}`);
      sala = ws;
      ws.onopen = () => {
        if (signal.aborted) return;
        intentos = 0;
        clearInterval(relojes.sondeo);
        relojes.latido = setInterval(() => ws.readyState === 1 && ws.send('ping'), LATIDO_MS);
        ponerseAlDia(); // lo que haya llegado mientras se conectaba
      };
      ws.onmessage = (m) => signal.aborted || m.data === 'pong' || recibir(JSON.parse(m.data));
      ws.onclose = () => {
        if (sala !== ws || signal.aborted) return;
        clearInterval(relojes.latido);
        sala = null;
        ver({ total: 0, jugadores: [] });
        reintentar();
      };
    } catch (e) {
      if (!signal.aborted && !['canal_ajeno', 'sin_sesion'].includes(e.codigo)) reintentar();
    }
  }
  // Mientras no haya sala se pregunta cada poco, con la pestaña a la vista.
  function reintentar() {
    clearInterval(relojes.sondeo);
    relojes.sondeo = setInterval(() => document.hidden || ponerseAlDia(), SONDEO_MS);
    relojes.sala = setTimeout(conectar, ESPERAS_MS[Math.min(intentos++, ESPERAS_MS.length - 1)]);
  }
  async function ponerseAlDia() {
    if (!datos) return;
    const { signal } = parar;
    try {
      const d = await pedirArena(`chat?canal=${canal}&desde=${datos.cambio}`, { signal });
      if (signal.aborted) return;
      datos.cambio = Math.max(datos.cambio, d.cambio);
      for (const m of d.mensajes) m.borrado ? quitar(m.id) : poner(m);
    } catch {}
  }
  function recibir(m) {
    if (m.tipo === 'mensaje') {
      datos.cambio = Math.max(datos.cambio, m.cambio);
      poner(m.mensaje);
    } else if (m.tipo === 'quitar') quitar(m.id);
    else if (m.tipo === 'presentes') ver(m);
  }

  // ── Mensajes ──
  const bloqueado = (pid) => datos.bloqueados.some((b) => b.pid === pid);
  const mio = (m) => m.autor.pid === datos.yo.pid;
  function htmlMensaje(m, previo) {
    const propio = mio(m);
    const dia = !previo || diaDe(previo.creado) !== diaDe(m.creado) ? `<p class="va-ch-dia"><span>${nombreDia(m.creado)}</span></p>` : '';
    const sigue = !dia && previo?.autor.pid === m.autor.pid && Date.parse(m.creado) - Date.parse(previo.creado) < 300000;
    const nombre = m.autor.alias ? `<a href="#u/${m.autor.alias}">${esc(m.autor.nick)}</a>` : `<b>${esc(m.autor.nick)}</b>`;
    return `${dia}<article class="va-ch-mensaje${propio ? ' va-ch-propio' : ''}${sigue ? ' va-ch-sigue' : ''}" data-id="${m.id}">
      ${propio ? '' : sigue ? '<i></i>' : foto(m.autor, 'va-ch-foto')}
      <div>${sigue ? '' : `<div class="va-ch-autor">${propio ? '<span class="va-rk-oculto">Tú</span>' : nombre}${m.autor.fundador ? '<span class="va-ch-vants">VANTS</span>' : ''}<time datetime="${esc(m.creado)}">${HORA.format(new Date(m.creado))}</time></div>`}
        <div class="va-ch-globo">${m.oculto ? '<small>Oculto por denuncias. Solo lo ves tú.</small>' : ''}
          ${m.imagen ? `<a href="${esc(m.imagen)}" target="_blank" rel="noopener" aria-label="Ver la imagen"><img src="${esc(m.imagen)}" alt="Imagen de ${esc(m.autor.nick)}"></a>` : ''}${m.texto ? `<p>${esc(m.texto)}</p>` : ''}</div></div>
      <button type="button" data-opciones aria-label="Opciones del mensaje" aria-haspopup="menu">${icono('puntos')}</button></article>`;
  }
  function pintar({ alFondo = false } = {}) {
    const log = $('.va-conversation');
    if (!log) return;
    const baja = alFondo || enElFondo(log);
    const antes = log.scrollHeight - log.scrollTop;
    const vistos = [...lista.values()].filter((m) => !bloqueado(m.autor.pid));
    log.innerHTML =
      (datos.hay_mas ? '<button type="button" class="va-ch-mas" data-anteriores>Ver mensajes anteriores</button>' : '') +
      (vistos.length
        ? vistos.map((m, i) => htmlMensaje(m, vistos[i - 1])).join('')
        : `<div class="va-empty"><i>${icono('chat')}</i><h3>Todavía no ha escrito nadie</h3><p>${datos.canal.tipo === 'equipo' ? 'Rompe el hielo: tu equipo lo verá aquí.' : 'Rompe el hielo: lo verá toda la comunidad.'}</p></div>`);
    log.scrollTop = baja ? log.scrollHeight : log.scrollHeight - antes;
    // Una imagen crece al cargar: si estabas abajo, sigues abajo.
    if (baja) for (const img of log.querySelectorAll('.va-ch-globo img')) img.addEventListener('load', () => (log.scrollTop = log.scrollHeight), { once: true });
  }
  const ordenar = () => (lista = new Map([...lista].sort(([a], [b]) => a - b)));
  function poner(m) {
    const nuevo = !lista.has(m.id);
    // Uno más viejo que la página que se ve no se cuela suelto arriba.
    if (nuevo && datos.hay_mas && lista.size && m.id < lista.keys().next().value) return;
    lista.set(m.id, m);
    if (nuevo) ordenar();
    const log = $('.va-conversation');
    const lejos = mini || !enElFondo(log);
    pintar({ alFondo: nuevo && mio(m) });
    if (nuevo && !mio(m) && !bloqueado(m.autor.pid) && lejos) contar(nuevos + 1);
    if (!lejos) leido();
  }
  function quitar(id) {
    if (lista.delete(id)) pintar();
  }
  function contar(n) {
    nuevos = n;
    const b = $('.va-ch-nuevos');
    if (b) {
      b.hidden = !n || mini;
      b.textContent = n === 1 ? 'Un mensaje nuevo' : `${n} mensajes nuevos`;
    }
    const chapa = $('.va-ch-chapa');
    if (chapa) {
      chapa.hidden = !n || !mini;
      chapa.textContent = n > 99 ? '99+' : n;
    }
  }
  function ver(p) {
    presentes = p;
    const caja = $('.va-ch-presentes');
    if (!caja) return;
    caja.firstElementChild.innerHTML = p.jugadores.map((j) => `<span title="${esc(j.nick)}">${foto(j, 'va-ch-foto')}</span>`).join('');
    caja.lastElementChild.textContent = p.total ? `${p.total} ${p.total === 1 ? 'jugador' : 'jugadores'}` : '';
  }

  // ── Pedir ──
  async function cargar() {
    const { signal } = parar;
    const suyo = canal;
    const log = $('.va-conversation');
    log.innerHTML = '<p class="va-ch-espera" role="status">Cargando el chat…</p>';
    try {
      const d = await pedirArena('chat?canal=' + suyo, { signal });
      if (signal.aborted) return;
      const { mensajes, ...resto } = d;
      datos = resto;
      lista = new Map(mensajes.map((m) => [m.id, m]));
      cabecera();
      pintar({ alFondo: true });
      $('.va-ch-escribir input').disabled = false;
      if (!mini && matchMedia('(min-width:1024px)').matches) $('.va-ch-escribir input').focus();
      if (d.yo.silenciado && d.canal.tipo === 'global') avisar(errorDe({ codigo: 'silenciado', datos: { hasta: d.yo.silenciado } }));
      leido();
      conectar();
    } catch (e) {
      if (signal.aborted) return;
      log.innerHTML = `<div class="va-empty"><i>${icono('alerta')}</i><h3>No se pudo abrir el chat</h3><p>${esc(e.codigo === 'canal_ajeno' ? mensaje(e.codigo) : e.codigo === 'sin_sesion' ? mensaje('sin_sesion') : 'Vuelve a intentarlo en un momento.')}</p><button type="button" class="va-btn" data-reintentar>Reintentar</button></div>`;
    }
  }
  async function anteriores() {
    const { signal } = parar;
    const primero = lista.keys().next().value;
    const boton = $('[data-anteriores]');
    if (!boton || boton.disabled) return;
    boton.disabled = true;
    try {
      const d = await pedirArena(`chat?canal=${canal}&antes=${primero}`, { signal });
      if (signal.aborted) return;
      datos.hay_mas = d.hay_mas;
      for (const m of d.mensajes) lista.set(m.id, m);
      ordenar();
      pintar();
    } catch {
      if (!signal.aborted) boton.disabled = false;
    }
  }
  function avisar(texto) {
    const p = $('.va-ch-aviso');
    if (!p) return;
    p.textContent = texto;
    p.hidden = !texto;
  }
  async function enviar(cuerpo) {
    const { signal } = parar;
    avisar('');
    const { mensaje: m, cambio } = await pedirArena('chat/enviar', { cuerpo: { canal, ...cuerpo } });
    if (signal.aborted) return;
    datos.cambio = Math.max(datos.cambio, cambio);
    poner(m);
  }
  async function enviarImagen(archivo) {
    if (datos?.canal.tipo !== 'equipo') return avisar('Las imágenes solo se pueden enviar en el chat de tu equipo.');
    const { signal } = parar;
    const mas = $('[data-mas]');
    mas.disabled = true;
    avisar('Enviando la imagen…');
    try {
      await enviar({ imagen: await reducir(archivo, 1280, IMAGEN_MAX) });
    } catch (e) {
      if (!signal.aborted) avisar(errorDe(e));
    } finally {
      if (!signal.aborted) mas.disabled = false;
    }
  }

  // ── Menús ── Uno a la vez, junto al botón que lo abre.
  function cerrarMenu() {
    const m = $('.va-ch-menu');
    if (!m) return false;
    m.remove();
    $('[aria-expanded="true"]')?.setAttribute('aria-expanded', 'false');
    return true;
  }
  function abrirMenu(boton, opciones, clase) {
    const abierto = boton.getAttribute('aria-expanded') === 'true';
    cerrarMenu();
    if (abierto) return;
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
        cerrarMenu();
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
  const confirmar = (titulo, texto, boton, hacer) =>
    dialogoForm({ id: 'va-ch-confirmar', titulo, cuerpo: `<p>${texto}</p>`, boton, cancelar: 'Cancelar', peligro: true, mensaje, hacer });
  function opcionesDe(m) {
    const { yo, canal: c } = datos;
    const global = c.tipo === 'global';
    const nick = esc(m.autor.nick);
    const moderar = (hacer, extra = {}) => pedirArena('chat/moderar', { cuerpo: { hacer, id: m.id, ...extra } });
    const probar = (promesa, bien) => promesa.then(() => avisar(bien), (e) => avisar(errorDe(e)));
    const borrar = async () => {
      await pedirArena('chat/borrar', { cuerpo: { id: m.id } });
      quitar(m.id);
    };
    return [
      m.autor.alias && { texto: 'Ver perfil', icon: 'usuario', href: '#u/' + m.autor.alias },
      m.oculto && { texto: 'Volver a mostrar', icon: 'chat', hacer: () => probar(moderar('restaurar').then(() => poner({ ...m, oculto: undefined })), 'El mensaje vuelve a verse.') },
      (mio(m) || c.capitan || (global && yo.moderador)) && { texto: 'Borrar mensaje', icon: 'cerrar', hacer: () => (mio(m) ? probar(borrar(), '') : confirmar('Borrar mensaje', `Se quitará para todos el mensaje de ${nick}.`, 'Borrar', borrar)) },
      !mio(m) && { texto: 'Denunciar', icon: 'alerta', hacer: () => confirmar('Denunciar mensaje', 'Si varios jugadores lo denuncian, se oculta hasta que lo revise el equipo de VANTS.', 'Denunciar', async () => {
        await pedirArena('chat/denunciar', { cuerpo: { id: m.id } });
        avisar('Gracias. Hemos recibido tu denuncia.');
      }) },
      !mio(m) && { texto: `Bloquear a ${nick}`, icon: 'parar', hacer: () => confirmar(`Bloquear a ${m.autor.nick}`, 'Dejarás de ver sus mensajes. Puedes deshacerlo en Configuración de mensajes.', 'Bloquear', async () => {
        datos.bloqueados = (await pedirArena('chat/bloquear', { cuerpo: { pid: m.autor.pid, bloquear: true } })).bloqueados;
        pintar();
      }) },
      ...(global && yo.moderador && !mio(m)
        ? [
            { texto: 'Silenciar 24 horas', icon: 'pausa', hacer: () => probar(moderar('silenciar', { horas: 24 }), `${m.autor.nick} no podrá escribir en el chat global durante 24 horas.`) },
            { texto: 'Silenciar para siempre', icon: 'pausa', hacer: () => confirmar(`Silenciar a ${m.autor.nick}`, 'No podrá volver a escribir en el chat global hasta que se lo permitas.', 'Silenciar', () => moderar('silenciar', { horas: 87600 })) },
            { texto: 'Quitar el silencio', icon: 'play', hacer: () => probar(moderar('dejar_hablar', { pid: m.autor.pid }), `${m.autor.nick} puede volver a escribir.`) },
          ]
        : []),
    ].filter(Boolean);
  }
  function configurar() {
    const { bloqueados } = datos;
    const d = dialogoForm({
      id: 'va-ch-config',
      titulo: 'Configuración de mensajes',
      cuerpo: `<h3>Jugadores bloqueados</h3>${bloqueados.length ? `<ul class="va-ch-bloqueados">${bloqueados.map((b) => `<li><span>${esc(b.nick)}</span><button type="button" class="va-btn" data-pid="${b.pid}">Desbloquear</button></li>`).join('')}</ul>` : '<p>No has bloqueado a nadie. Puedes hacerlo desde las opciones de un mensaje.</p>'}
        <p><a href="#configuracion/preferencias">Idioma del chat y sonidos</a></p>`,
      boton: 'Listo',
      mensaje,
      hacer: async () => {},
    });
    d.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-pid]');
      if (!b || b.disabled) return;
      b.disabled = true;
      try {
        datos.bloqueados = (await pedirArena('chat/bloquear', { cuerpo: { pid: b.dataset.pid, bloquear: false } })).bloqueados;
        b.closest('li').remove();
        pintar();
      } catch {
        b.disabled = false;
      }
    });
  }

  // ── Ventana ──
  const conocido = () => (datos?.canal.id === canal ? datos.canal : (canales?.find((c) => c.id === canal) ?? (IDIOMAS[canal] ? { id: canal, tipo: 'global' } : { id: canal, tipo: 'equipo', nombre: 'Tu equipo' })));
  function cabecera() {
    const c = conocido();
    el.setAttribute('aria-label', c.tipo === 'equipo' ? 'Chat de ' + c.nombre : 'Chat global');
    $('.va-ch-titulo').innerHTML =
      c.tipo === 'equipo'
        ? `<img src="${esc(c.logo || EMBLEMA)}" alt=""><b>${esc(c.nombre)}</b>${c.pais ? bandera(c.pais, esc(nombrePais(c.pais))) : ''}${c.tag ? `<small>${esc(c.tag)}</small>` : ''}`
        : `<i>${icono('mundo')}</i><b>Chat global</b>`;
  }
  function armar() {
    const global = !!IDIOMAS[canal];
    el.innerHTML = `<div class="va-head"><div class="va-ch-titulo"></div><span class="va-ch-chapa" hidden></span>
        <button type="button" data-menu aria-label="Opciones del chat" aria-haspopup="menu" aria-expanded="false">${icono('puntos')}</button>
        <button type="button" data-mini aria-label="Minimizar chat">${icono('plegar')}</button>
        <button type="button" data-hide aria-label="Cerrar chat">${icono('cerrar')}</button></div>
      ${global ? `<div class="va-langs">${Object.entries(IDIOMAS).map(([id, texto]) => `<button type="button" data-lang="${id}" aria-pressed="${canal === id}">${texto}</button>`).join('')}</div>` : ''}
      <div class="va-ch-presentes" role="status"><div></div><span></span></div>
      <div class="va-conversation" role="log" tabindex="0" aria-label="Mensajes"></div>
      <button type="button" class="va-ch-nuevos" hidden></button>
      <p class="va-ch-aviso" role="alert" hidden></p>
      <div class="va-emojis" hidden>${EMOJIS.map((e) => `<button type="button">${e}</button>`).join('')}</div>
      <form class="va-ch-escribir"><button type="button" data-mas aria-label="Añadir" aria-haspopup="menu" aria-expanded="false">${icono('mas')}</button>
        <input aria-label="Mensaje" maxlength="${LARGO}" autocomplete="off" enterkeyhint="send" placeholder="Escribe un mensaje" disabled>
        <button type="button" data-emojis aria-label="Abrir emojis" aria-expanded="false">${icono('emoji')}</button>
        <button type="submit" aria-label="Enviar mensaje">${icono('enviar')}</button></form>
      <input type="file" accept="image/png,image/jpeg,image/webp" hidden>`;
    cabecera();
    const input = $('.va-ch-escribir input');
    input.value = borradores[canal] ?? '';
    input.addEventListener('input', () => {
      borradores[canal] = input.value;
      avisar('');
    });
    input.addEventListener('paste', (e) => {
      const archivo = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (!archivo) return;
      e.preventDefault();
      enviarImagen(archivo);
    });
    const suyo = canal;
    $('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const texto = input.value.trim();
      if (!texto || !datos) return;
      input.value = borradores[suyo] = '';
      ponerEmojis(false);
      try {
        await enviar({ texto });
      } catch (error) {
        // No se pierde lo escrito, salvo que ya haya empezado otro.
        borradores[suyo] ||= texto;
        if (canal !== suyo) return;
        input.value ||= texto;
        avisar(errorDe(error));
      }
    });
    $('[type="file"]').addEventListener('change', (e) => {
      const [archivo] = e.target.files;
      e.target.value = '';
      if (archivo) enviarImagen(archivo);
    });
    const log = $('.va-conversation');
    log.addEventListener('scroll', () => {
      if (nuevos && enElFondo(log)) {
        contar(0);
        leido();
      }
    });
  }
  function ponerEmojis(abiertos) {
    $('.va-emojis').hidden = !abiertos;
    $('[data-emojis]').setAttribute('aria-expanded', String(abiertos));
  }

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return void cerrarMenu();
    if (b.closest('.va-ch-menu')) return;
    if (!b.matches('[aria-haspopup]')) cerrarMenu();
    if (b.matches('[data-hide]')) cerrar();
    else if (b.matches('[data-mini]')) alternarMini();
    else if (b.matches('[data-lang]')) b.dataset.lang === canal || abrir(b.dataset.lang);
    else if (b.matches('[data-reintentar]')) cargar();
    else if (b.matches('[data-anteriores]')) anteriores();
    else if (b.matches('.va-ch-nuevos')) $('.va-conversation').scrollTop = $('.va-conversation').scrollHeight;
    else if (b.matches('[data-emojis]')) ponerEmojis($('.va-emojis').hidden);
    else if (b.closest('.va-emojis')) {
      const input = $('.va-ch-escribir input');
      if (input.value.length + b.textContent.length <= LARGO) input.value += b.textContent;
      borradores[canal] = input.value;
      input.focus();
    } else if (b.matches('[data-menu]')) {
      const equipo = conocido().tipo === 'equipo';
      abrirMenu(b, [
        equipo ? { texto: 'Ir al equipo', icon: 'seguridad', href: '#equipos?mios' } : { texto: 'Ver el ranking', icon: 'datos', href: '#ranking' },
        ...(datos ? [{ texto: 'Configuración de mensajes', icon: 'ajustes', hacer: configurar }] : []),
      ], 'va-ch-menu-cabeza');
    } else if (b.matches('[data-mas]')) {
      const equipo = conocido().tipo === 'equipo';
      abrirMenu(b, [{ texto: 'Imagen', icon: 'subir', detalle: equipo ? 'O pégala con Ctrl V' : 'Solo en el chat de tu equipo', apagada: !equipo, hacer: () => $('[type="file"]').click() }], 'va-ch-menu-mas');
    } else if (b.matches('[data-opciones]')) {
      const m = lista.get(Number(b.closest('article').dataset.id));
      if (m) abrirMenu(b, opcionesDe(m), 'va-ch-menu-mensaje');
    }
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (cerrarMenu() || !$('.va-emojis')?.hidden)) {
      e.stopPropagation(); // Escape cierra primero el menú y, otra vez, el chat
      if (!$('.va-emojis').hidden) ponerEmojis(false);
      return;
    }
    const items = e.target.closest('.va-ch-menu') && [...$('.va-ch-menu').querySelectorAll('a, button:not(:disabled)')];
    if (!items || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    items[(items.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (!canal) return;
    if (!sala) ponerseAlDia();
    const log = $('.va-conversation');
    if (log && enElFondo(log)) leido();
  });

  function soltar() {
    parar?.abort();
    clearTimeout(relojes.sala);
    clearInterval(relojes.sondeo);
    clearInterval(relojes.latido);
    relojes = {};
    sala?.close();
    sala = null;
    intentos = 0;
    datos = null;
    lista = new Map();
    nuevos = 0;
  }
  function abrir(id) {
    if (id === canal) return mini ? alternarMini() : undefined;
    soltar();
    parar = new AbortController();
    canal = id;
    mini = false;
    el.hidden = false;
    el.classList.remove('va-mini');
    armar();
    cargar();
    alCambiar();
  }
  function cerrar() {
    if (!canal) return;
    soltar();
    canal = '';
    mini = false;
    el.hidden = true;
    el.replaceChildren();
    alCambiar();
  }
  function alternarMini() {
    mini = !mini;
    el.classList.toggle('va-mini', mini);
    const b = $('[data-mini]');
    b.setAttribute('aria-label', mini ? 'Abrir chat' : 'Minimizar chat');
    contar(mini ? 0 : nuevos);
    if (!mini) {
      const log = $('.va-conversation');
      log.scrollTop = log.scrollHeight;
      contar(0);
      leido();
    }
    alCambiar();
  }

  return { abrir, cerrar, alternarMini, verCanales, get canal() { return canal; }, get mini() { return mini; }, get canales() { return canales; } };
}
