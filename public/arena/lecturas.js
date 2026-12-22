import { esc, fila, vacio } from './base.js';

// El módulo de sesión es el único que puede renovar. No repetir una petición fallida.
// fallo (opcional): quien llama pinta su propio aviso; si no, sale el aviso general al principio de destino.
export async function consultar(destino, recurso, render, fallo) {
  if (!destino || !window.VantsSesion?.token()) return;
  try {
    const resp = await fetch('/api/arena/cuenta/' + recurso, {
      headers: { Authorization: 'Bearer ' + window.VantsSesion.token(), Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
      cache: 'no-store',
    });
    if (!resp.ok) throw new Error();
    const d = await resp.json();
    if (!d.ok || !Array.isArray(d.items)) throw new Error();
    if (destino.isConnected) render(d.items);
  } catch {
    if (!destino.isConnected) return;
    if (fallo) return fallo();
    const aviso = document.createElement('p');
    aviso.className = 'va-error';
    aviso.textContent = 'No se pudo sincronizar esta sección. Vuelve a abrirla para intentarlo de nuevo.';
    destino.prepend(aviso);
  }
}

function importe(pago) {
  if (!Number.isFinite(pago.importe_cents)) return '';
  return (
    (pago.importe_cents / 100).toLocaleString('es-VE', { minimumFractionDigits: 2 }) + ' ' + esc(pago.moneda)
  );
}

export function listarCuenta(el, ruta) {
  if (ruta === 'configuracion/conexiones') {
    const lista = el.querySelector('[data-vinculos]');
    consultar(lista, 'conexiones', (items) => {
      lista.innerHTML = items.length
        ? items
            .map((i) => fila(esc(i.platform), esc(i.handle), '<span class="va-chip">Vinculada</span>'))
            .join('')
        : fila('Aún no tienes cuentas vinculadas', 'Elige un proveedor para consultar la disponibilidad.');
      for (const b of el.querySelectorAll('[data-provider]')) {
        if (items.some((i) => String(i.platform).toLowerCase() === b.dataset.provider.toLowerCase())) {
          b.textContent = 'Vinculada';
          b.disabled = true;
        }
      }
    });
  }
  if (ruta === 'configuracion/plan') {
    const lista = el.querySelector('[data-list="pagos"]');
    consultar(lista, 'pagos', (items) => {
      lista.innerHTML = items.length
        ? items
            .map((i) =>
              fila(esc(i.concepto), [i.fecha, i.estado].filter(Boolean).map(esc).join(' · '), importe(i)),
            )
            .join('')
        : vacio('pagos', 'Sin cobros', 'No hay cobros registrados para tu cuenta.');
    });
  }
  if (ruta === 'perfil/historial') {
    const lista = el.querySelector('[data-list="historial"]');
    consultar(lista, 'historial', (items) => {
      if (items.length)
        lista.innerHTML = items
          .map((i) => fila(esc(i.game || 'Partida'), esc(i.mode), esc(i.played_at)))
          .join('');
    });
  }
}

export function avisos(el) {
  consultar(el, 'notificaciones', (items) => {
    if (items.length)
      el.innerHTML = items
        .map((i) => fila(esc(i.titulo), esc(i.cuerpo), i.leida ? '' : '<span class="va-chip">Nuevo</span>'))
        .join('');
  });
}

export function clipsRemotos(el) {
  consultar(el, 'clips', (items) => {
    if (!items.length) return;
    el.innerHTML =
      '<h2>En tu cuenta VANTS</h2><div class="va-library">' +
      items
        .map(
          (i) =>
            `<section>${i.url ? `<video preload="none" playsinline controls src="${esc(i.url)}"></video>` : ''}
        <div><small>${esc(i.juego)} · ${esc(i.origen || 'VANTS')}</small><h3>${esc(i.titulo)}</h3>
        <p>${i.url ? 'Solo lectura' : 'Reproducción externa pendiente'}</p></div></section>`,
        )
        .join('') +
      '</div>';
  });
}
