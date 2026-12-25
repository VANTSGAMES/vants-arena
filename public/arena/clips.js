// Tus clips (#cs2/clips/manage). Tres tipos:
// - Los que ya tienes en Allstar: salen solos, y aquí se ocultan uno a uno o todos (conectarlo: Configuración › Conexiones).
// - Los de tus partidas de CS2, que crea y guarda Allstar: se piden aquí con el enlace de descarga que da Steam
//   (/api/arena/clips, src/clips.js) y se ven solo en su reproductor. Van con los planes de pago.
// - Los que publicas desde VANTS PC (/api/arena/cuenta/clips). Desde la web no se suben vídeos.
// El editor que hubo aquí guardaba los vídeos solo en el navegador (IndexedDB «vants-arena-clips»). Quien los tenga
// los sigue viendo aquí para descargarlos o borrarlos.
import { buscarClips, conectado, plural, porQueNo, reproductorAllstar, textoConexion, textoNuevos } from './allstar.js';
import { pedirArena } from './api.js';
import { cabecera, dialogoForm, entrarYVolver, esc, icono, mensajes, tabs, vacio } from './base.js';

const ESPERA_MS = 30000; // cada cuánto se mira si ya está el clip que se está creando
const PARTIDAS = 'https://steamcommunity.com/my/gcpd/730/?tab=matchhistorypremier';
const DIA = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long' });
const mensaje = mensajes({
  fallo: 'Allstar no responde ahora mismo. No se ha gastado ninguno de tus clips: inténtalo en un momento.',
  servicio_no_disponible: 'Allstar no responde ahora mismo. No se ha gastado ninguno de tus clips: inténtalo en un momento.',
  sin_sesion: 'Tu sesión ha terminado. Vuelve a entrar para pedir el clip.',
  demo_invalida: 'Ese no es el enlace de descarga de una partida de Steam. Empieza por http://replay y acaba en .dem.bz2.',
  demo_caducada: 'Esa partida ya no está en los servidores de Valve. Prueba con una más reciente.',
  demo_rechazada: 'Allstar no ha podido leer esa partida o no te ha encontrado en ella. Prueba con otra: esta no cuenta en tu límite.',
  ya_pedida: 'Ya has pedido el clip de esa partida.',
  limite_semanal: 'Ya has pedido todos tus clips de esta semana.',
  steam_requerido: 'Vincula tu cuenta de Steam en Configuración para que Allstar encuentre tus jugadas.',
  allstar_requerido: 'Conecta Allstar en Configuración › Conexiones para poder pedir clips.',
  plan_requerido: 'Pedir clips va con los planes PRO y CREATOR.',
});

// Cada clip es de una cuenta y nunca se leen los de otra. Sin almacén no se crea: la lista sale vacía.
function clipsLocales(cuenta, borrar) {
  return new Promise((resolve, reject) => {
    const abrir = indexedDB.open('vants-arena-clips', 1);
    let falta = false;
    abrir.onupgradeneeded = () => {
      falta = true;
      abrir.transaction.abort();
    };
    abrir.onerror = (e) => {
      e.preventDefault();
      if (falta) resolve([]);
      else reject(abrir.error);
    };
    abrir.onsuccess = () => {
      const db = abrir.result;
      const tx = db.transaction('videos', borrar ? 'readwrite' : 'readonly');
      const tabla = tx.objectStore('videos');
      const op = borrar ? tabla.delete([cuenta, borrar]) : tabla.index('cuenta').getAll(cuenta);
      tx.oncomplete = () => resolve(op.result);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}

function locales(caja, cuenta, signal) {
  const urls = [];
  const limpiar = () => urls.splice(0).forEach((url) => URL.revokeObjectURL(url));
  signal.addEventListener('abort', limpiar, { once: true });
  async function pintar() {
    const lista = await clipsLocales(cuenta).catch(() => []);
    if (signal.aborted) return;
    limpiar();
    if (!lista.length) return caja.replaceChildren();
    caja.innerHTML = `<h2>Guardados en este navegador</h2>
      <p>Solo están en este dispositivo y nadie más los ve. Descárgalos si quieres conservarlos.</p>
      <div class="va-library">${lista
        .sort((a, b) => b.fecha - a.fecha)
        .map((c, i) => {
          urls.push(URL.createObjectURL(c.archivo));
          return `<section><video controls playsinline preload="metadata" src="${urls[i]}#t=${Number(c.inicio)},${Number(c.fin)}"></video>
            <div><small>${esc(c.juego)}</small><h3>${esc(c.titulo)}</h3><div class="va-actions">
            <a class="va-btn" href="${urls[i]}" download="${esc(c.archivo.name || 'clip')}">Descargar</a>
            <button type="button" class="va-btn" data-borrar="${i}">Borrar</button></div></div></section>`;
        })
        .join('')}</div>`;
    for (const b of caja.querySelectorAll('[data-borrar]')) {
      const c = lista[b.dataset.borrar];
      b.onclick = () =>
        dialogoForm({
          id: 'va-borrar-clip',
          titulo: 'Borrar clip',
          cuerpo: `<p>Se borrará «${esc(c.titulo)}» de este navegador. No se puede recuperar.</p>`,
          boton: 'Borrar',
          cancelar: 'Cancelar',
          peligro: true,
          mensaje: () => 'No se pudo borrar. Vuelve a intentarlo.',
          hacer: async () => {
            await clipsLocales(cuenta, c.id);
            await pintar();
          },
        });
    }
  }
  pintar();
}

function pedirClip(alPedirlo) {
  const d = dialogoForm({
    id: 'va-pedir-clip',
    titulo: 'Pedir clip',
    cuerpo: `<ol class="va-clips-pasos">
        <li>Abre <a href="${PARTIDAS}" target="_blank" rel="noopener noreferrer">tus partidas en Steam</a> y busca una reciente en la que jugaras.</li>
        <li>En su botón de descarga, haz clic derecho y copia la dirección del enlace.</li>
        <li>Pégala aquí.</li></ol>
      <label>Enlace de la partida<input name="demo" required maxlength="300" inputmode="url" autocomplete="off" spellcheck="false" placeholder="http://replay….valve.net/730/….dem.bz2"></label>
      <p>Allstar te busca en la partida con tu cuenta de Steam y hace el vídeo de tu mejor jugada. Lo verás aquí y también saldrá en Highlights. Las partidas de FACEIT todavía no valen.</p>`,
    boton: 'Pedir clip',
    cancelar: 'Cancelar',
    valido: ({ demo }) => demo.trim() !== '',
    mensaje,
    hacer: async ({ demo }) => {
      await pedirArena('clips/pedir', { cuerpo: { demo: demo.trim() }, espera: 40000 });
      alPedirlo();
    },
  });
  // Los enlaces de un diálogo lo cierran; este se abre aparte y hay que volver a pegar.
  d.querySelector('ol a').addEventListener('click', (e) => e.stopPropagation());
}

// Lo que puedes pedir. `c` es lo que dice /api/arena/clips, o null si no se sabe (sin sesión o con fallo).
function cupo(caja, c, alPedir) {
  const quedan = c ? c.limite - c.usados : 0;
  const sinSteam = quedan > 0 && !c.steam;
  const sinAllstar = quedan > 0 && c.conexion?.conectada === false;
  let texto = 'El vídeo de tu mejor jugada en una partida: 3 clips a la semana con PRO y 6 con CREATOR.';
  if (sinSteam) texto = 'Vincula tu cuenta de Steam para que Allstar encuentre tus jugadas.';
  else if (sinAllstar) texto = 'Conecta Allstar, que es quien hace el vídeo, y podrás pedir tus clips.';
  else if (c?.limite && quedan > 0) texto = `${quedan === 1 ? 'Te queda' : 'Te quedan'} ${plural(quedan)} esta semana.`;
  else if (c?.limite) texto = `Ya has pedido ${c.limite === 1 ? 'tu clip' : `tus ${c.limite} clips`} de esta semana.${c.vuelve ? ` Podrás pedir otro el ${DIA.format(new Date(c.vuelve))}.` : ''}`;
  caja.innerHTML = `<img src="/ui/cs2.webp" alt=""><div><strong>Clips de tus partidas de CS2</strong><p>${texto}</p></div>
    ${sinSteam ? '<a href="#configuracion/conexiones?steam" class="va-btn va-accent">Vincular Steam</a>' : sinAllstar ? '<a href="#configuracion/conexiones?allstar" class="va-btn va-accent">Conectar Allstar</a>' : quedan > 0 ? '<button type="button" class="va-btn va-accent">Pedir clip</button>' : c?.limite ? '' : '<a href="#planes" class="va-btn">Ver planes</a>'}`;
  caja.querySelector('button')?.addEventListener('click', alPedir);
}

// Tu conexión con Allstar y lo que se puede hacer con tus clips de allí. Sin saber cómo está, no sale.
function tarjetaAllstar(caja, c) {
  caja.hidden = !c;
  if (!c) return;
  const lista = conectado(c);
  const detalle = `${lista || c.estado === 'desconectado' ? '' : 'Si usas Allstar, tus jugadas de CS2 salen solas aquí, en tu perfil y en Highlights. '}${textoConexion(c)}`;
  caja.innerHTML = `<span class="va-cx-logo">${icono('clips')}</span>
    <div><strong>Tus clips de Allstar</strong><p>${detalle}</p><p class="va-aj-aviso" role="status"></p><p class="va-aj-error" role="alert"></p></div>
    <div class="va-allstar-botones">${
      lista
        ? `${c.clips ? `<button type="button" class="va-btn" data-todos>${c.visible ? 'Ocultar todos' : 'Mostrarlos'}</button>` : ''}<button type="button" class="va-btn va-accent" data-traer>Buscar clips</button>`
        : '<a class="va-btn va-accent" href="#configuracion/conexiones?allstar">Conectar Allstar</a>'
    }</div>`;
}

const deAllstar = (c, i, pie, resto = '') => `<section${c.visible === false ? ' data-oculto' : ''}>
  <div class="va-clip-video">${c.poster ? `<img src="${esc(c.poster)}" alt="" loading="lazy">` : ''}
    <button type="button" data-ver="${i}" aria-label="Ver ${esc(c.titulo)}">${icono('play')}</button></div>
  <div><small>CS2 · ${pie}</small><h3>${esc(c.titulo)}</h3>${resto}</div></section>`;
const visibilidad = (c) => [c.visible ? '' : 'Oculto: solo lo ves tú.', c.visible ? 'Ocultar' : 'Mostrar'];
function propio(c, i) {
  const [nota, boton] = visibilidad(c);
  return deAllstar(c, i, 'Allstar', `<p role="status">${nota}</p><div class="va-actions"><button type="button" class="va-btn" data-visible="${i}">${boton}</button></div>`);
}
function pedido(c, i) {
  if (c.estado === 'listo') return deAllstar(c, i, 'Creado con Allstar');
  const [titulo, detalle] = c.estado === 'fallo'
    ? ['Allstar no pudo crear este clip', 'No cuenta en tu límite: puedes pedir otro.']
    : ['Allstar está creando tu clip', 'Aparecerá aquí en cuanto esté listo. Puedes salir de esta página.'];
  return `<section class="va-clip-espera"><div><small>CS2 · Allstar</small><h3>${titulo}</h3><p>${detalle}</p></div></section>`;
}
const deCuenta = (c) => `<section>${c.url ? `<video preload="none" playsinline controls src="${esc(c.url)}"></video>` : ''}
  <div><small>${esc(c.juego)}</small><h3>${esc(c.titulo)}</h3>${c.url ? '' : '<p>Este clip no se puede ver aquí.</p>'}</div></section>`;

async function misClips(el, signal) {
  const caja = el.querySelector('.va-mis-clips');
  const tarjeta = el.querySelector('.va-games');
  const mia = el.querySelector('.va-allstar-tuyos');
  let reloj;
  let antes;
  let allstar;
  let conexion; // la última que se supo
  let cuenta;
  let clips = []; // los de Allstar, en el orden en que se pintan
  const clave = () => JSON.stringify([allstar?.clips, allstar?.propios, cuenta]);
  signal.addEventListener('abort', () => clearTimeout(reloj), { once: true });

  async function cargar() {
    clearTimeout(reloj);
    [allstar, cuenta] = await Promise.all([
      pedirArena('clips', { signal }).catch(() => null),
      pedirArena('cuenta/clips', { signal }).then((d) => d.items, () => null),
    ]);
    if (signal.aborted) return;
    if (allstar || !antes) {
      cupo(tarjeta, allstar, () => pedirClip(cargar));
      conexion = allstar?.conexion;
      tarjetaAllstar(mia, conexion);
    }
    if (allstar?.clips.some((c) => c.estado === 'creando')) reloj = setTimeout(cargar, ESPERA_MS);
    // Repintar cortaría el clip que se esté viendo: solo si algo ha cambiado.
    if (clave() === antes) return;
    antes = clave();
    const pedidos = allstar?.clips ?? [];
    clips = [...pedidos, ...(allstar?.propios ?? [])];
    const todos = [...clips.map((c, i) => (i < pedidos.length ? pedido : propio)(c, i)), ...(cuenta ?? []).map(deCuenta)];
    const aviso = allstar && cuenta ? '' : '<p class="va-error" role="alert">No se pudieron cargar tus clips. Vuelve a abrir esta sección en un momento.</p>';
    caja.innerHTML = aviso + (todos.length ? `<div class="va-library">${todos.join('')}</div>` : aviso ? '' : vacio('clips', 'Todavía no tienes clips', 'Los que tengas en Allstar, los que pidas y los que publiques desde VANTS PC saldrán aquí.'));
    caja.setAttribute('aria-busy', 'false');
  }

  async function cambiarUno(boton) {
    const c = clips[boton.dataset.visible];
    const tarjetaClip = boton.closest('section');
    const nota = tarjetaClip.querySelector('[role="status"]');
    boton.disabled = true;
    try {
      await pedirArena('clips/visible', { cuerpo: { clip: c.id, visible: !c.visible } });
      c.visible = !c.visible;
      antes = clave();
      [nota.textContent, boton.textContent] = visibilidad(c);
      tarjetaClip.toggleAttribute('data-oculto', !c.visible);
    } catch {
      nota.textContent = 'No se pudo cambiar. Vuelve a intentarlo.';
    }
    boton.disabled = false;
    boton.focus();
  }

  async function enTarjeta(boton, haciendo, hacer) {
    const decir = (clase, texto) => (mia.querySelector(clase).textContent = texto);
    decir('.va-aj-error', '');
    decir('.va-aj-aviso', haciendo);
    boton.disabled = true;
    const que = boton.hasAttribute('data-traer') ? '[data-traer]' : '[data-todos]';
    try {
      const hecho = await hacer();
      await cargar();
      if (!signal.aborted) decir('.va-aj-aviso', hecho);
    } catch (e) {
      if (signal.aborted) return;
      decir('.va-aj-aviso', '');
      decir('.va-aj-error', porQueNo(e.codigo));
    }
    boton.disabled = false;
    mia.querySelector(que)?.focus();
  }

  caja.addEventListener('click', (e) => {
    const ver = e.target.closest('[data-ver]');
    if (ver) {
      const c = clips[ver.dataset.ver];
      const marco = reproductorAllstar(c.enlace, { location: 'userProfile', titulo: c.titulo });
      if (marco) ver.parentElement.replaceChildren(marco);
    }
    const visible = e.target.closest('[data-visible]');
    if (visible) cambiarUno(visible);
  });
  mia.addEventListener('click', (e) => {
    const boton = e.target.closest('button');
    if (boton?.hasAttribute('data-traer')) enTarjeta(boton, 'Buscando tus clips…', async () => textoNuevos((await buscarClips()).nuevos));
    else if (boton) enTarjeta(boton, '', () => pedirArena('clips/visible', { cuerpo: { visible: !conexion.visible } }).then(() => ''));
  });
  await cargar();
}

export function biblioteca(el, cuenta, usuario, signal) {
  el.innerHTML =
    cabecera('clips', 'Highlights') +
    tabs(
      [
        ['cs2/clips', 'Comunidad', 'mundo'],
        ['cs2/clips/manage', 'Tus clips', 'clips'],
      ],
      'cs2/clips/manage',
      'Secciones de highlights',
    ) +
    `<section class="va-games"></section>
    <section class="va-games va-allstar-tuyos" aria-label="Tus clips de Allstar" hidden></section>
    <h2>Tus clips</h2>
    <div class="va-mis-clips" aria-busy="${usuario.conSesion}">${
      usuario.conSesion
        ? '<p role="status">Cargando tus clips…</p>'
        : vacio('clips', 'Entra para ver tus clips', 'Los clips de tu cuenta de VANTS salen aquí.') +
          `<p class="va-clips-entrar"><a class="va-btn va-accent" href="${entrarYVolver()}">Entrar</a></p>`
    }</div>
    <div class="va-locales"></div>`;
  cupo(el.querySelector('.va-games'), null);
  if (usuario.conSesion) misClips(el, signal);
  locales(el.querySelector('.va-locales'), cuenta, signal);
}
