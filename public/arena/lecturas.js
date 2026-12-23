import { esc, fila, vacio } from './base.js';
import { NOMBRE_PLAN } from './planes.js';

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
  const cantidad = pago.importe_cents / 100;
  if (!/^[A-Z]{3}$/i.test(pago.moneda)) return cantidad.toLocaleString('es-ES', { minimumFractionDigits: 2 });
  return cantidad.toLocaleString('es-ES', { style: 'currency', currency: pago.moneda });
}
const ESTADO_PAGO = { paid: 'Pagado', pending: 'Pendiente', refunded: 'Devuelto', failed: 'No cobrado' };
// El servicio guarda la compra de un plan como plan_<id>.
const concepto = (pago) => NOMBRE_PLAN[String(pago.concepto).replace(/^plan_/, '')] ?? pago.concepto;
function fechaPago(v) {
  const ms = typeof v === 'string' ? Date.parse(/[TZ]/.test(v) ? v : v.replace(' ', 'T') + 'Z') : NaN;
  return Number.isFinite(ms) ? new Date(ms).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
}

export function listarCuenta(el, ruta) {
  if (ruta === 'configuracion/plan') {
    const lista = el.querySelector('[data-list="pagos"]');
    consultar(lista, 'pagos', (items) => {
      lista.innerHTML = items.length
        ? items
            .map((i) =>
              fila(esc(concepto(i)), [fechaPago(i.fecha), ESTADO_PAGO[i.estado] ?? i.estado].filter(Boolean).map(esc).join(' · '), importe(i)),
            )
            .join('')
        : vacio('pagos', 'Sin cobros', 'No hay cobros registrados para tu cuenta.');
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
  consultar(
    el,
    'clips',
    (items) => {
      if (!items.length) {
        el.innerHTML = vacio('clips', 'Todavía no tienes clips', 'Cuando tengas alguno en tu cuenta de VANTS lo verás aquí.');
        return;
      }
      el.innerHTML = `<div class="va-library">${items
        .map(
          (i) => `<section>${i.url ? `<video preload="none" playsinline controls src="${esc(i.url)}"></video>` : ''}
        <div><small>${esc(i.juego)}</small><h3>${esc(i.titulo)}</h3>${i.url ? '' : '<p>Este clip no se puede ver aquí.</p>'}</div></section>`,
        )
        .join('')}</div>`;
    },
    () => {
      el.innerHTML = '<p class="va-error" role="alert">No se pudieron cargar tus clips. Vuelve a abrir esta sección en un momento.</p>';
    },
  );
}
