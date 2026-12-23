// Tus clips (#cs2/clips/manage): los que tienes en tu cuenta de VANTS (lecturas.js). Desde la web no se suben vídeos:
// los de Allstar se guardan en Allstar y los de VANTS PC se publican desde el programa.
// El editor que hubo aquí guardaba los vídeos solo en el navegador (IndexedDB «vants-arena-clips»). Quien los tenga
// los sigue viendo aquí para descargarlos o borrarlos.
import { cabecera, dialogoForm, entrarYVolver, esc, tabs, vacio } from './base.js';
import { clipsRemotos } from './lecturas.js';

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
    `<section class="va-games">
      <img src="/ui/cs2.webp" alt=""><div><strong>Clips de tus partidas de CS2</strong>
      <p>Muy pronto podrás pedir el clip de tu mejor jugada. No será gratis: irá con los planes PRO y CREATOR.</p></div>
      <a href="#planes" class="va-btn">Ver planes</a></section>
    <h2>Tus clips</h2>
    <div class="va-remote">${
      usuario.conSesion
        ? '<p role="status">Cargando tus clips…</p>'
        : vacio('clips', 'Entra para ver tus clips', 'Los clips de tu cuenta de VANTS salen aquí.') +
          `<p class="va-clips-entrar"><a class="va-btn va-accent" href="${entrarYVolver()}">Entrar</a></p>`
    }</div>
    <div class="va-locales"></div>`;
  clipsRemotos(el.querySelector('.va-remote'));
  locales(el.querySelector('.va-locales'), cuenta, signal);
}
