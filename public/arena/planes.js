// Planes (#planes): qué da hoy cada plan en la web nueva y cuál tienes (/api/arena/planes). La pestaña Plan y pagos de
// Configuración usa también `cargarPlan`.
// - Solo se enseña lo que ya funciona aquí. Los créditos por plan son los de vants-integraciones (src/creditos.js) y los
//   precios, los de Stripe. Lo de la web anterior que no existe en esta (cola prioritaria, overlays…) no se promete.
// - Los clips de tus partidas (Allstar) no son gratis: van con los planes de pago. Salen como «muy pronto» hasta que se puedan pedir.
// - Se compra en la página de Stripe (/api/arena/planes/comprar). Con un plan de pago activo no se ofrece otro: se cobrarían los dos.
// La vuelta de Stripe es #planes?pago=hecho o ?pago=cancelado (src/antiguas.js).
import { pedirArena } from './api.js';
import { entrarYVolver, icono, mensajes } from './base.js';

export const NOMBRE_PLAN = { gratis: 'Gratis', pase: 'PASE S4', pro: 'VANTS PRO', creator: 'VANTS CREATOR', socio: 'SOCIO VANTS' };
const RACHA = 12; // lo que suman al bono siete días seguidos
const CATALOGO = [
  { id: 'gratis', lema: 'Todo lo necesario para competir.', precio: '0 €', cada: 'para siempre', bono: 10, tope: 100,
    da: ['Jugar, torneos, ranking y equipos', 'Chat, amigos y Difusión con tu overlay'] },
  { id: 'pase', lema: 'Un solo pago para la temporada.', precio: '7,99 €', cada: 'pago único', compra: [['', 'Comprar por 7,99 €']], bono: 15, tope: 250,
    da: ['Todo lo de Gratis', 'Propón torneos al equipo de VANTS', 'Distintivo PASE S4 en tu perfil'] },
  { id: 'pro', lema: 'Para competir cada semana.', precio: '4,99 €', cada: 'al mes', anual: '39,99 €', compra: [['mensual', '4,99 € al mes'], ['anual', '39,99 € al año']], bono: 20, tope: 500, clips: true,
    da: ['Todo lo de Gratis', 'Propón torneos al equipo de VANTS', 'Distintivo PRO en tu perfil'] },
  { id: 'creator', lema: 'Para enseñar lo que juegas.', precio: '9,99 €', cada: 'al mes', anual: '79,99 €', compra: [['mensual', '9,99 € al mes'], ['anual', '79,99 € al año']], bono: 35, tope: 1000, clips: true,
    da: ['Todo lo de Gratis', 'Propón torneos al equipo de VANTS', 'Distintivo CREATOR en tu perfil'] },
];
const PAGO = {
  hecho: 'Pago recibido. Tu plan aparecerá aquí en unos segundos. Si en unos minutos no lo ves, escribe a soporte.',
  cancelado: 'No se ha cobrado nada: has salido del pago antes de terminar.',
};
const mensaje = mensajes({
  fallo: 'No se ha podido abrir el pago. No se ha cobrado nada: inténtalo de nuevo en un momento.',
  servicio_no_disponible: 'No se ha podido abrir el pago. No se ha cobrado nada: inténtalo de nuevo en un momento.',
  ya_tienes_plan: 'Ya tienes un plan de pago activo. Para cambiarlo, escribe a soporte.',
});
const DIA = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

// Tu plan en una frase: { nombre, detalle }.
export async function cargarPlan(signal) {
  const { plan } = await pedirArena('planes', { signal });
  const fecha = plan.hasta && DIA.format(new Date(plan.hasta));
  const detalle = plan.total
    ? 'Tu cuenta dirige VANTS: tiene acceso total.'
    : plan.id === 'gratis'
      ? 'Juegas gratis, sin fecha de fin.'
      : fecha
        ? `${plan.renueva ? 'Se renueva el' : 'Hasta el'} ${fecha}.`
        : 'Sin fecha de fin.';
  return { ...plan, nombre: NOMBRE_PLAN[plan.id], detalle };
}

const ventaja = (texto, extra = '', signo = 'check') => `<li>${icono(signo)}<span>${texto}${extra}</span></li>`;
const botones = (p, conSesion) => {
  if (!p.compra) return '';
  const comprar = conSesion
    ? p.compra.map(([periodo, texto], i) => `<button type="button" class="va-btn ${i ? '' : 'va-accent'}" data-comprar="${p.id}" data-periodo="${periodo}">${texto}</button>`).join('')
    : `<a class="va-btn va-accent" href="${entrarYVolver('planes')}">Entrar para comprar</a>`;
  return `<div class="va-pl-botones">${comprar}${p.id === 'pase' ? '<a class="va-btn" href="#recompensas?canje">Canjear con créditos</a>' : ''}
      <p class="va-pl-error" role="alert" hidden></p></div>`;
};
const tarjeta = (p, conSesion) => `<article class="va-pl-plan" data-id="${p.id}">
    <div class="va-pl-titulo"><h2>${NOMBRE_PLAN[p.id]}</h2></div>
    <p class="va-pl-lema">${p.lema}</p>
    <p class="va-pl-precio"><b>${p.precio}</b> <span>${p.cada}</span></p>
    <p class="va-pl-anual">${p.anual ? `o ${p.anual} al año: ahorras un 33 %` : ''}</p>
    <ul>${p.da.map((t) => ventaja(t)).join('')}
      ${ventaja(`Bono diario de ${p.bono} créditos`, `<small>Hasta ${p.bono + RACHA} si entras siete días seguidos</small>`)}
      ${ventaja(`Guarda hasta ${p.tope} créditos`)}
      ${p.clips ? ventaja('Clips de tus partidas de CS2', '<em class="va-pl-pronto">Muy pronto</em>', 'historia') : ''}</ul>
    ${botones(p, conSesion)}
  </article>`;

export function planes(page, usuario, signal) {
  page.innerHTML = `<section class="va-pl">
    <div class="va-tn-cabeza"><span class="va-tn-insignia">${icono('medalla')}</span><div><p>VANTS Arena</p><h1>Planes</h1></div></div>
    <p class="va-pl-entrada">Competir en VANTS es gratis. Un plan te da más créditos cada día y te deja proponer tus propios torneos.</p>
    <p class="va-pl-pago" role="status"></p>
    <div class="va-pl-tuyo" data-tuyo role="status" hidden></div>
    <p class="va-pl-nota" role="note">Pagas en la página segura de Stripe. PRO y CREATOR se renuevan solos cada mes o cada año hasta que pidas cancelar <a href="#soporte?pagos">escribiendo a soporte</a>. PASE S4 dura 180 días y no se renueva.</p>
    <div class="va-pl-lista">${CATALOGO.map((p) => tarjeta(p, usuario.conSesion)).join('')}</div>
    <p class="va-pl-pie"><b>SOCIO VANTS</b> no se compra: es por invitación, para quien construye VANTS con el equipo. ¿Dudas con un cobro? <a href="#soporte?pagos">Escribe a soporte</a>.</p>
  </section>`;
  const pago = new URLSearchParams(location.hash.split('?')[1] ?? '').get('pago');
  if (pago) {
    history.replaceState(null, '', '#planes');
    if (Object.hasOwn(PAGO, pago)) page.querySelector('.va-pl-pago').textContent = PAGO[pago];
  }
  if (!usuario.conSesion) return;
  tuPlan(page, signal).then((antes) => pago === 'hecho' && esperarPlan(page, signal, antes));
  const comprables = [...page.querySelectorAll('[data-comprar]')];
  const ocupar = (si) => comprables.forEach((b) => (b.disabled = si));
  // Al volver atrás desde Stripe el navegador puede enseñar la página tal como quedó.
  addEventListener('pageshow', () => ocupar(false), { signal });
  for (const boton of comprables) boton.addEventListener('click', () => comprar(boton, ocupar, signal));
}

async function comprar(boton, ocupar, signal) {
  const aviso = boton.parentElement.querySelector('.va-pl-error');
  aviso.hidden = true;
  ocupar(true);
  try {
    const { url } = await pedirArena('planes/comprar', { cuerpo: { plan: boton.dataset.comprar, periodo: boton.dataset.periodo }, signal });
    location.assign(url);
  } catch (error) {
    if (signal.aborted) return;
    aviso.textContent = mensaje(error?.codigo ?? 'fallo');
    aviso.hidden = false;
    ocupar(false);
  }
}

// Stripe avisa a VANTS del pago unos segundos después de volver: se mira cada 3 s, medio minuto, hasta que cambie el plan.
async function esperarPlan(page, signal, antes) {
  for (let i = 0; i < 10; i++) {
    await new Promise((ok) => setTimeout(ok, 3000));
    if (signal.aborted || (await tuPlan(page, signal)) !== antes) return;
  }
}

// Pinta tu plan y lo devuelve como texto, para saber si ha cambiado.
async function tuPlan(page, signal) {
  const tuyo = page.querySelector('[data-tuyo]');
  try {
    const plan = await cargarPlan(signal);
    if (signal.aborted) return;
    const dePago = plan.id !== 'gratis' && plan.id !== 'pase';
    const cambiar = plan.renueva ? ' Para cambiar de plan o cancelar, <a href="#soporte?pagos">escribe a soporte</a>.' : '';
    tuyo.innerHTML = `<span>Tu plan:</span> <b>${plan.nombre}</b>. <span>${plan.detalle}${cambiar}</span>`;
    if (dePago) page.querySelectorAll('.va-pl-botones').forEach((b) => b.remove());
    page.querySelector('[data-mio] .va-pl-marca')?.remove();
    page.querySelector('[data-mio]')?.removeAttribute('data-mio');
    const suya = !plan.total && page.querySelector(`[data-id="${plan.id}"]`);
    if (suya) {
      suya.dataset.mio = '';
      suya.querySelector('.va-pl-titulo').insertAdjacentHTML('beforeend', '<span class="va-pl-marca">Tu plan</span>');
    }
    tuyo.hidden = false;
    return plan.id + (plan.hasta ?? '');
  } catch {
    if (signal.aborted) return;
    tuyo.textContent = 'No se ha podido comprobar tu plan. Vuelve a abrir esta página en un momento.';
  }
  tuyo.hidden = false;
}
