import { cabecera, cerrar, dialogo, esc, icono, tabs, vacio } from './base.js';

import { clipsRemotos } from './lecturas.js';

const juegos = ['CS2', 'League of Legends', 'VALORANT', 'Free Fire', 'Blood Strike'];
const limite = 250 * 1024 * 1024;
const opciones = juegos.map((j) => `<option>${j}</option>`).join('');
const segundos = (n) => Number(n.toFixed(3));
const duracion = (n) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;

// La referencia a la cuenta forma parte de la clave. Nunca se consulta la biblioteca completa.
function clipsLocales(cuenta, accion, valor) {
  return new Promise((resolve, reject) => {
    const abrir = indexedDB.open('vants-arena-clips', 1);
    abrir.onupgradeneeded = () => {
      const tabla = abrir.result.createObjectStore('videos', { keyPath: ['cuenta', 'id'] });
      tabla.createIndex('cuenta', 'cuenta');
    };
    abrir.onerror = () => reject(abrir.error);
    abrir.onsuccess = () => {
      const db = abrir.result;
      try {
        const tx = db.transaction('videos', accion === 'listar' ? 'readonly' : 'readwrite');
        const tabla = tx.objectStore('videos');
        let op;
        if (accion === 'listar') op = tabla.index('cuenta').getAll(cuenta);
        if (accion === 'quitar') op = tabla.delete([cuenta, valor]);
        if (accion === 'guardar') op = tabla.put({ ...valor, cuenta });
        tx.oncomplete = () => resolve(op.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

function editor(cuenta, original, actualizar, signal) {
  const d = dialogo('va-editor', original ? 'Editar clip' : 'Subir vídeo');
  d.innerHTML = `<article>
    <div class="va-head"><h2>${original ? 'Editar clip' : 'Subir vídeo'}</h2>${cerrar}</div>
    <form>
      ${
        original
          ? ''
          : `<label class="va-file">${icono('subir')} Selecciona un vídeo
      <input type="file" accept="video/mp4,video/webm,video/quicktime" required></label>`
      }
      <p>Privado en este navegador · Hasta 250 MB. El recorte conserva el original.</p>
      <video playsinline controls preload="metadata" hidden></video>
      <label>Título<input name="titulo" required maxlength="80" placeholder="Nombre de la jugada"></label>
      <div class="va-columns"><label>Juego<select name="juego">${opciones}</select></label>
      <label>Origen<select name="origen"><option>Subida manual</option><option>VANTS Clipper</option></select></label></div>
      <div class="va-columns"><label>Inicio (s)<input type="number" name="inicio" min="0" step="0.001" required></label>
      <label>Fin (s)<input type="number" name="fin" min="0.001" step="0.001" required></label></div>
      <div class="va-timeline"><i></i></div>
      <p role="status"></p>
      <div class="va-actions">
        <button type="button" class="va-btn" data-preview disabled>${icono('play')} Probar recorte</button>
        <button type="button" class="va-btn" data-close>Cancelar</button>
        <button class="va-btn va-accent" type="submit" disabled>Guardar clip</button>
      </div>
    </form></article>`;
  const form = d.querySelector('form'),
    { titulo, juego, origen, inicio, fin } = form.elements;
  const video = d.querySelector('video'),
    mensaje = d.querySelector('[role=status]');
  const guardar = d.querySelector('[type=submit]'),
    probar = d.querySelector('[data-preview]');
  let archivo,
    url,
    max = 0,
    prueba = false;
  function validar() {
    const a = inicio.valueAsNumber,
      b = fin.valueAsNumber;
    const valido = max > 0 && a >= 0 && a < b && b <= max;
    guardar.disabled = probar.disabled = !valido;
    const barra = d.querySelector('.va-timeline i');
    barra.style.left = valido ? (a / max) * 100 + '%' : '0';
    barra.style.width = valido ? ((b - a) / max) * 100 + '%' : '0';
    if (max)
      mensaje.textContent = valido
        ? `Recorte de ${segundos(b - a)} s · Original de ${max} s`
        : `Elige un inicio y un fin entre 0 y ${max} segundos.`;
    return valido;
  }
  function cargar(file) {
    archivo = file;
    max = 0;
    validar();
    if (url) URL.revokeObjectURL(url);
    video.hidden = true;
    if (!file || file.size > limite || !['video/webm', 'video/mp4', 'video/quicktime'].includes(file.type)) {
      mensaje.textContent = 'Elige un MP4, WebM o MOV de hasta 250 MB.';
      return;
    }
    mensaje.textContent = 'Leyendo vídeo…';
    video.hidden = false;
    video.onerror = () => {
      max = 0;
      validar();
      mensaje.textContent = 'No se puede reproducir este archivo. Prueba otro formato.';
    };
    const preparar = () => {
      if (max || !Number.isFinite(video.duration) || !video.duration) return;
      max = segundos(video.duration);
      inicio.max = fin.max = max;
      inicio.value = original?.inicio ?? 0;
      fin.value = original?.fin ?? max;
      video.currentTime = Number(inicio.value);
      validar();
    };
    video.ondurationchange = preparar;
    video.onloadedmetadata = () => {
      // WebM generado en el navegador puede carecer de duración hasta buscar el final.
      if (video.duration === Infinity) video.currentTime = 1e9;
      else preparar();
    };
    video.src = url = URL.createObjectURL(file);
  }
  if (original) {
    titulo.value = original.titulo;
    juego.value = original.juego;
    origen.value = original.origen;
    inicio.value = original.inicio;
    fin.value = original.fin;
    cargar(original.archivo);
  } else {
    const file = form.querySelector('input[type=file]');
    file.onchange = () => {
      const f = file.files[0];
      if (!titulo.value && f) titulo.value = f.name.replace(/\.[^.]+$/, '').slice(0, 80);
      cargar(f);
    };
  }
  inicio.oninput = fin.oninput = () => {
    prueba = false;
    video.pause();
    if (validar()) video.currentTime = Number(inicio.value);
  };
  video.ontimeupdate = () => {
    if (prueba && video.currentTime >= Number(fin.value)) {
      video.pause();
      prueba = false;
    }
  };
  probar.onclick = async () => {
    video.currentTime = Number(inicio.value);
    prueba = true;
    try {
      await video.play();
    } catch {
      mensaje.textContent = 'No se pudo iniciar la reproducción.';
    }
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!validar()) return;
    if (!titulo.value.trim()) {
      mensaje.textContent = 'Escribe un título.';
      return;
    }
    guardar.disabled = true;
    try {
      await clipsLocales(cuenta, 'guardar', {
        id: original?.id ?? crypto.randomUUID(),
        archivo,
        titulo: titulo.value.trim(),
        juego: juego.value,
        origen: origen.value,
        inicio: Number(inicio.value),
        fin: Number(fin.value),
        fecha: Date.now(),
      });
      d.close();
      actualizar();
    } catch {
      mensaje.textContent = 'No hay almacenamiento disponible. Comprueba el espacio del navegador.';
      guardar.disabled = false;
    }
  };
  signal.addEventListener('abort', () => d.close(), { once: true });
  d.onclose = () => {
    video.pause();
    video.removeAttribute('src');
    if (url) URL.revokeObjectURL(url);
  };
  d.showModal();
}

export function biblioteca(el, cuenta, signal) {
  el.innerHTML =
    cabecera('clips', 'Highlights') +
    tabs(
      [
        ['cs2/clips', 'Comunidad', 'mundo'],
        ['cs2/clips/manage', 'Gestor de highlights', 'clips'],
      ],
      'cs2/clips/manage',
      'Secciones de highlights',
    ) +
    `<section class="va-banner"><small>VANTS STUDIO</small><h2>Tu partida, tu mejor jugada</h2>
      <p>Guarda tus vídeos en este navegador y elige dónde empieza y termina cada clip.</p>
      <button class="va-btn va-accent" data-upload>${icono('subir')} Subir vídeo</button></section>
    <h2>Partidas con jugada</h2><section class="va-games">
      <img src="/ui/cs2.webp" alt=""><div><strong>Sin partidas sincronizadas</strong>
      <p>La captura de Allstar para CS2 y League of Legends está pendiente de aprobación. Puedes importar archivos de VANTS Clipper.</p></div>
      <a href="#configuracion/conexiones" class="va-btn">Conexiones</a></section>
    <div class="va-filter"><h2>Mis highlights</h2><select aria-label="Filtrar por juego"><option value="">Todos los juegos</option>${opciones}</select></div>
    <p class="va-count" role="status"></p><div class="va-library"></div><div class="va-remote"></div>`;
  const contenedor = el.querySelector('.va-library'),
    selector = el.querySelector('select');
  const estado = el.querySelector('.va-count');
  clipsRemotos(el.querySelector('.va-remote'));
  const urls = [];
  let lista = [];
  function limpiar() {
    for (const video of contenedor.querySelectorAll('video')) video.pause();
    for (const url of urls.splice(0)) URL.revokeObjectURL(url);
  }
  signal.addEventListener('abort', limpiar, { once: true });
  function pintar() {
    limpiar();
    const visibles = lista.filter((c) => !selector.value || c.juego === selector.value);
    estado.textContent = `${visibles.length} clips en este dispositivo · Privados`;
    contenedor.innerHTML =
      visibles
        .map((c, i) => {
          const url = URL.createObjectURL(c.archivo);
          urls.push(url);
          return `<section><video controls playsinline preload="metadata" src="${url}#t=${c.inicio},${c.fin}"></video>
        <div><small>${esc(c.juego)} · ${duracion(c.fin - c.inicio)}</small><h3>${esc(c.titulo)}</h3>
        <p>${esc(c.origen)} · ${new Date(c.fecha).toLocaleDateString('es-VE')}</p>
        <div class="va-actions"><button class="va-btn" data-edit="${i}">Editar clip</button>
        <button class="va-btn" data-remove="${i}">Eliminar</button></div></div></section>`;
        })
        .join('') ||
      vacio('clips', 'Aún no tienes clips aquí', 'Selecciona un vídeo de tu dispositivo para empezar.');
    contenedor.querySelectorAll('video').forEach((v, i) => {
      const c = visibles[i];
      v.onplay = () => {
        if (v.currentTime < c.inicio || v.currentTime >= c.fin - 0.01) v.currentTime = c.inicio;
      };
      v.ontimeupdate = () => {
        if (v.currentTime >= c.fin && !v.paused) v.pause();
      };
    });
    for (const b of contenedor.querySelectorAll('[data-edit]'))
      b.onclick = () => editor(cuenta, visibles[b.dataset.edit], actualizar, signal);
    for (const b of contenedor.querySelectorAll('[data-remove]'))
      b.onclick = async () => {
        const c = visibles[b.dataset.remove];
        if (!confirm('¿Eliminar «' + c.titulo + '» de este navegador?')) return;
        try {
          await clipsLocales(cuenta, 'quitar', c.id);
          actualizar();
        } catch {
          estado.textContent = 'No se pudo eliminar el archivo local.';
        }
      };
  }
  async function actualizar() {
    if (signal.aborted) return;
    try {
      lista = (await clipsLocales(cuenta, 'listar')).sort((a, b) => b.fecha - a.fecha);
      if (!signal.aborted) {
        selector.value = '';
        pintar();
      }
    } catch {
      estado.textContent = 'El almacenamiento local no está disponible.';
    }
  }
  selector.onchange = pintar;
  el.querySelector('[data-upload]').onclick = () => editor(cuenta, null, actualizar, signal);
  actualizar();
}
