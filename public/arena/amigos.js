// Amigos y seguidos: los botones de «Seguir» y «Agregar amigo» (tarjeta de un jugador y su perfil), el panel de amigos de la
// columna de comunidad y tus contactos en Configuración. Los datos son de /api/arena/amigos.
// Cada cambio avisa con el evento «va-amigos» en document, para que lo que esté abierto se ponga al día.
import { pedirArena } from './api.js';
import { dialogoForm, entrarYVolver, esc, icono, mensajes, vacio } from './base.js';
import { menuDe } from './menu.js';

const EMBLEMA = '/ui/vants-emblema-v.png';
export const errorDeAmigos = mensajes({
  demasiadas_solicitudes: 'Tienes muchas solicitudes sin contestar. Retira alguna y vuelve a intentarlo.',
  jugador_no_existe: 'Todavía no ha entrado en la web nueva. Cuando entre, podrás hacerlo.',
  sin_solicitud: 'Esa solicitud ya no está.',
  bloqueado: 'Tienes bloqueado a este jugador. Desbloquéalo primero.',
  no_sois_amigos: 'Ya no sois amigos.',
});
const avisar = () => document.dispatchEvent(new CustomEvent('va-amigos'));
const pedir = async (accion, cuerpo) => {
  const d = await pedirArena(accion, { cuerpo });
  avisar();
  return d;
};
const ACCIONES = {
  seguir: (pid) => pedir('amigos/seguir', { pid, seguir: true }),
  dejar: (pid) => pedir('amigos/seguir', { pid, seguir: false }),
  pedir: (pid) => pedir('amigos/pedir', { pid }),
  aceptar: (pid) => pedir('amigos/aceptar', { pid }),
  quitar: (pid) => pedir('amigos/quitar', { pid }),
  desbloquear: async (pid) => {
    await pedir('chat/bloquear', { pid, bloquear: false });
    return { relacion: { amistad: null, sigue: false } };
  },
};
export const bloquear = (pid) => pedir('chat/bloquear', { pid, bloquear: true });

// ── Botones ── `relacion` es la del servidor; sin sesión es null y llevan a entrar.
const AMISTAD = { enviada: ['quitar', 'historia', 'Solicitud enviada', 'Pulsa para retirarla'], recibida: ['aceptar', 'agregar', 'Aceptar solicitud', ''] };
function botones(relacion, { volver, nick, foto }) {
  const boton = ([accion, icon, texto, pista], clase) =>
    `<button type="button" class="${clase}" data-rel="${accion}"${pista ? ` title="${pista}"` : ''}>${icono(icon)}<span>${texto}</span></button>`;
  if (!relacion) {
    return ['Seguir', 'Agregar amigo'].map((texto, i) => `<a class="${i ? 'va-rel-otro' : 'va-rel-seguir'}" href="${esc(entrarYVolver(volver))}">${icono(i ? 'agregar' : 'seguir')}<span>${texto}</span></a>`).join('');
  }
  if (relacion.bloqueado) return boton(['desbloquear', 'parar', 'Desbloquear', ''], 'va-rel-otro');
  return (
    boton(relacion.sigue ? ['dejar', 'hecho', 'Siguiendo', 'Pulsa para dejar de seguir'] : ['seguir', 'seguir', 'Seguir', ''], relacion.sigue ? 'va-rel-seguir va-rel-puesto' : 'va-rel-seguir') +
    (relacion.amistad === 'amigos'
      ? `<button type="button" class="va-rel-otro" data-canal="${esc(relacion.canal)}" data-nick="${esc(nick)}" data-foto="${esc(foto)}">${icono('chat')}<span>Mensaje</span></button>`
      : boton(AMISTAD[relacion.amistad] ?? ['pedir', 'agregar', 'Agregar amigo', ''], 'va-rel-otro'))
  );
}
// Pinta los botones en `caja` y los hace funcionar. `jugador`: { pid, nick, foto, volver (la sección a la que se vuelve al entrar) }. `alCambiar(relacion)` se llama con cada cambio; `alFallar(texto)`, si no sale.
export function ponerBotones(caja, jugador, relacion, { alCambiar, alFallar }) {
  caja.innerHTML = botones(relacion, jugador);
  caja.onclick = async (e) => {
    const b = e.target.closest('[data-rel]');
    if (!b || b.disabled) return;
    for (const x of caja.querySelectorAll('button')) x.disabled = true;
    alFallar('');
    let ahora = relacion;
    try {
      ({ relacion: ahora } = await ACCIONES[b.dataset.rel](jugador.pid));
    } catch (error) {
      alFallar(errorDeAmigos(error?.codigo));
    }
    const conFoco = caja.contains(document.activeElement) || document.activeElement === document.body;
    ponerBotones(caja, jugador, ahora, { alCambiar, alFallar });
    if (conFoco) caja.querySelector(`button:nth-of-type(${b.classList.contains('va-rel-otro') ? 'n+2' : '1'})`)?.focus();
    alCambiar?.(ahora);
  };
}

// ── Panel ──
const RELATIVO = new Intl.RelativeTimeFormat('es', { numeric: 'always' });
function entro(visto) {
  const min = Math.floor((Date.now() - Date.parse(visto ?? '')) / 60000);
  if (!Number.isFinite(min)) return 'Sin entrar todavía';
  if (min < 6) return 'Acaba de entrar';
  const [n, unidad] = min < 60 ? [min, 'minute'] : min < 2880 ? [Math.round(min / 60), 'hour'] : [Math.round(min / 1440), 'day'];
  return 'Entró ' + RELATIVO.format(-n, unidad);
}
const quien = (j, detalle = '') => {
  const foto = `<img src="${esc(j.foto || EMBLEMA)}" alt="" loading="lazy" referrerpolicy="no-referrer">`;
  const nombre = `<span><b>${esc(j.nick)}</b>${detalle ? `<small>${detalle}</small>` : ''}</span>`;
  return j.alias ? `<a class="va-am-quien" href="#u/${esc(j.alias)}" data-jugador="${j.pid}">${foto}${nombre}</a>` : `<span class="va-am-quien" data-jugador="${j.pid}">${foto}${nombre}</span>`;
};
const boton = (accion, j, icon, nombre, extra = '') => `<button type="button" data-hacer="${accion}" data-pid="${j.pid}" aria-label="${esc(nombre)}" title="${esc(nombre)}"${extra}>${icono(icon)}</button>`;
const lista = (titulo, items, fila) => (items.length ? `<h3 class="va-am-titulo">${titulo}</h3><ul class="va-am-lista">${items.map((j) => `<li data-amigo-fila>${fila(j)}</li>`).join('')}</ul>` : '');

// Tus amigos, para invitarlos a algo: a cada uno le llega `texto` por vuestra conversación. Sin amigos no se pinta nada.
export async function invitarAmigos(caja, texto) {
  let amigos;
  try {
    ({ amigos } = await pedirArena('amigos'));
  } catch {
    return;
  }
  if (!amigos.length) return;
  const invitados = new Set();
  const pintar = (aviso = '') => {
    caja.innerHTML = `${lista('Tus amigos', amigos, (j) => `${quien(j, entro(j.visto))}<button type="button" class="va-btn" data-pid="${j.pid}" aria-label="Invitar a ${esc(j.nick)}"${invitados.has(j.pid) ? ' disabled' : ''}>${invitados.has(j.pid) ? 'Invitado' : 'Invitar'}</button>`)}
      <p role="status">${aviso}</p>`;
  };
  pintar();
  caja.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-pid]');
    if (!b) return;
    b.disabled = true;
    const { pid, canal } = amigos.find((j) => j.pid === b.dataset.pid);
    try {
      await pedirArena('chat/enviar', { cuerpo: { canal, texto } });
      invitados.add(pid);
      pintar('Invitación enviada.');
    } catch (error) {
      pintar(errorDeAmigos(error?.codigo));
    }
  });
}

// `sinLeer(canal)`: cuántos mensajes hay sin leer en esa conversación. Devuelve una función que lo para.
export function panelAmigos(body, { panel, sinLeer }) {
  let d = null;
  const menu = menuDe(panel);
  function pintar(error = '') {
    const nadie = !d.amigos.length && !d.recibidas.length && !d.enviadas.length;
    body.innerHTML = `<p class="va-am-error" role="alert"${error ? '' : ' hidden'}>${esc(error)}</p>
      ${lista('Solicitudes', d.recibidas, (j) => quien(j, 'Quiere ser tu amigo') + boton('aceptar', j, 'hecho', 'Aceptar a ' + j.nick) + boton('quitar', j, 'cerrar', 'Rechazar a ' + j.nick))}
      ${lista('Amigos', d.amigos, (j) => {
        const n = sinLeer(j.canal);
        return `${quien(j, entro(j.visto))}${n ? `<em aria-label="${n} sin leer">${n > 98 ? '99+' : n}</em>` : ''}<button type="button" data-canal="${esc(j.canal)}" data-nick="${esc(j.nick)}" data-foto="${esc(j.foto)}" aria-label="Escribir a ${esc(j.nick)}" title="Escribir a ${esc(j.nick)}">${icono('chat')}</button>${boton('opciones', j, 'puntos', 'Opciones de ' + j.nick, ' aria-haspopup="menu" aria-expanded="false"')}`;
      })}
      ${nadie ? vacio('grupo', 'Aún no tienes amigos', 'Búscalos por su nombre, o pasa por encima de cualquier jugador para agregarlo.') : ''}
      ${lista('Solicitudes enviadas', d.enviadas, (j) => quien(j, 'Sin contestar') + boton('quitar', j, 'cerrar', 'Retirar la solicitud a ' + j.nick))}
      <button type="button" class="va-btn va-am-buscar" data-buscar>${icono('buscar')}Buscar jugadores</button>`;
  }
  async function cargar(error) {
    try {
      const nuevo = await pedirArena('amigos');
      if (!body.isConnected) return;
      d = nuevo;
      pintar(error);
    } catch (e) {
      if (!body.isConnected || d) return;
      body.innerHTML = vacio('alerta', 'No se pudieron cargar tus amigos', e.codigo === 'sin_sesion' ? errorDeAmigos('sin_sesion') : 'Vuelve a intentarlo en un momento.') + '<button type="button" class="va-btn va-am-buscar" data-otra-vez>Reintentar</button>';
    }
  }
  const confirmar = (titulo, texto, si, hacer) => dialogoForm({ id: 'va-am-confirmar', titulo, cuerpo: `<p>${texto}</p>`, boton: si, cancelar: 'Cancelar', peligro: true, mensaje: errorDeAmigos, hacer });
  function alPulsar(e) {
    if (e.target.closest('[data-otra-vez]')) return void cargar();
    const b = e.target.closest('[data-hacer]');
    if (!b) return void (e.target.closest('.va-ch-menu') || menu.cerrar());
    const { hacer, pid } = b.dataset;
    if (hacer !== 'opciones') {
      b.disabled = true;
      return void ACCIONES[hacer](pid).catch((error) => cargar(errorDeAmigos(error?.codigo)));
    }
    const j = d.amigos.find((x) => x.pid === pid);
    menu.abrir(b, [
      ...(j.alias ? [{ texto: 'Ver perfil', icon: 'usuario', href: '#u/' + j.alias }] : []),
      { texto: 'Quitar de amigos', icon: 'cerrar', hacer: () => confirmar('Quitar a ' + j.nick, 'Dejaréis de ser amigos y no podréis escribiros en privado.', 'Quitar', () => ACCIONES.quitar(pid)) },
      { texto: 'Bloquear', icon: 'parar', hacer: () => confirmar('Bloquear a ' + j.nick, 'Dejaréis de ser amigos y no verás sus mensajes. Puedes deshacerlo en Configuración.', 'Bloquear', () => bloquear(pid)) },
    ]);
  }
  const alCambiar = () => cargar();
  body.innerHTML = '<p class="va-ch-espera" role="status">Cargando tus amigos…</p>';
  panel.addEventListener('click', alPulsar);
  document.addEventListener('va-amigos', alCambiar);
  cargar();
  return () => {
    panel.removeEventListener('click', alPulsar);
    document.removeEventListener('va-amigos', alCambiar);
    menu.cerrar();
  };
}

// ── Configuración ──
const cuenta = (n, uno, varios) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);
export async function contactos(caja, signal) {
  caja.innerHTML = '<p class="va-ch-espera" role="status">Cargando tus contactos…</p>';
  let d;
  try {
    d = await pedirArena('amigos', { signal });
  } catch {
    if (!signal.aborted) caja.innerHTML = '<p class="va-pf-vacio" role="alert">No se pudieron cargar tus contactos. Vuelve a intentarlo en un momento.</p>';
    return;
  }
  const grupo = (titulo, items, ninguno, fila) => `<div class="va-row"><div><strong>${titulo}</strong>${items.length ? '' : `<p>${ninguno}</p>`}</div></div>${items.length ? `<ul class="va-am-lista">${items.map((j) => `<li>${fila(j)}</li>`).join('')}</ul>` : ''}`;
  const quitar = (accion, j, texto, nombre) => `<button type="button" class="va-btn" data-hacer="${accion}" data-pid="${j.pid}" aria-label="${esc(nombre)}">${texto}</button>`;
  caja.innerHTML = `<div class="va-row"><div><strong>Amigos</strong><p>${d.amigos.length ? cuenta(d.amigos.length, 'amigo', 'amigos') : 'Aún no tienes amigos'}${d.recibidas.length ? ` · ${cuenta(d.recibidas.length, 'solicitud por contestar', 'solicitudes por contestar')}` : ''}</p></div><button type="button" class="va-btn" data-social="amigos">Abrir amigos</button></div>
    ${grupo('A quién sigues', d.siguiendo, 'No sigues a nadie', (j) => quien(j) + quitar('dejar', j, 'Dejar de seguir', 'Dejar de seguir a ' + j.nick))}
    ${grupo('Jugadores bloqueados', d.bloqueados, 'No has bloqueado a nadie', (j) => quien(j) + quitar('desbloquear', j, 'Desbloquear', 'Desbloquear a ' + j.nick))}
    <p class="va-am-error" role="alert" hidden></p>`;
  caja.onclick = async (e) => {
    const b = e.target.closest('[data-hacer]');
    if (!b || b.disabled) return;
    b.disabled = true;
    try {
      await ACCIONES[b.dataset.hacer](b.dataset.pid);
      if (!signal.aborted) contactos(caja, signal);
    } catch (error) {
      b.disabled = false;
      const aviso = caja.querySelector('.va-am-error');
      aviso.textContent = errorDeAmigos(error?.codigo);
      aviso.hidden = false;
    }
  };
}
