// Planes (#planes): qué da hoy cada plan en la web nueva y cuál tienes (/api/arena/planes). La pestaña Plan y pagos de
// Configuración usa también `cargarPlan`.
// - Solo se enseña lo que ya funciona aquí. Los créditos por plan son los de vants-integraciones (src/creditos.js) y los
//   precios, los de Stripe. Lo de la web anterior que no existe en esta (cola prioritaria, overlays…) no se promete.
// - Los clips de tus partidas (Allstar) no son gratis: van con los planes de pago. Salen como «muy pronto» hasta que se puedan pedir.
// - Comprar está cerrado hasta que el cobro active el plan en todas las cuentas. PASE S4 sí se consigue con créditos.
// La vuelta de Stripe es #planes?pago=hecho o ?pago=cancelado (src/antiguas.js).
import { pedirArena } from './api.js';
import { icono } from './base.js';

export const NOMBRE_PLAN = { gratis: 'Gratis', pase: 'PASE S4', pro: 'VANTS PRO', creator: 'VANTS CREATOR', socio: 'SOCIO VANTS' };
const RACHA = 12; // lo que suman al bono siete días seguidos
const CATALOGO = [
  { id: 'gratis', lema: 'Todo lo necesario para competir.', precio: '0 €', cada: 'para siempre', bono: 10, tope: 100,
    da: ['Jugar, torneos, ranking y equipos', 'Chat, amigos y Difusión con tu overlay'] },
  { id: 'pase', lema: 'Un solo pago para la temporada.', precio: '7,99 €', cada: 'pago único', bono: 15, tope: 250,
    da: ['Todo lo de Gratis', 'Propón torneos al equipo de VANTS', 'Distintivo PASE S4 en tu perfil'] },
  { id: 'pro', lema: 'Para competir cada semana.', precio: '4,99 €', cada: 'al mes', anual: '39,99 €', bono: 20, tope: 500, clips: true,
    da: ['Todo lo de Gratis', 'Propón torneos al equipo de VANTS', 'Distintivo PRO en tu perfil'] },
  { id: 'creator', lema: 'Para enseñar lo que juegas.', precio: '9,99 €', cada: 'al mes', anual: '79,99 €', bono: 35, tope: 1000, clips: true,
    da: ['Todo lo de Gratis', 'Propón torneos al equipo de VANTS', 'Distintivo CREATOR en tu perfil'] },
];
const PAGO = {
  hecho: 'Pago recibido. Tu plan puede tardar un par de minutos en aparecer aquí.',
  cancelado: 'No se ha cobrado nada: has salido del pago antes de terminar.',
};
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
const tarjeta = (p) => `<article class="va-pl-plan" data-id="${p.id}">
    <div class="va-pl-titulo"><h2>${NOMBRE_PLAN[p.id]}</h2></div>
    <p class="va-pl-lema">${p.lema}</p>
    <p class="va-pl-precio"><b>${p.precio}</b> <span>${p.cada}</span></p>
    <p class="va-pl-anual">${p.anual ? `o ${p.anual} al año: ahorras un 33 %` : ''}</p>
    <ul>${p.da.map((t) => ventaja(t)).join('')}
      ${ventaja(`Bono diario de ${p.bono} créditos`, `<small>Hasta ${p.bono + RACHA} si entras siete días seguidos</small>`)}
      ${ventaja(`Guarda hasta ${p.tope} créditos`)}
      ${p.clips ? ventaja('Clips de tus partidas de CS2', '<em class="va-pl-pronto">Muy pronto</em>', 'historia') : ''}</ul>
    ${p.id === 'pase' ? '<a class="va-btn va-accent" href="#recompensas?canje">Canjear con créditos</a>' : ''}
  </article>`;

export function planes(page, usuario, signal) {
  page.innerHTML = `<section class="va-pl">
    <div class="va-tn-cabeza"><span class="va-tn-insignia">${icono('medalla')}</span><div><p>VANTS Arena</p><h1>Planes</h1></div></div>
    <p class="va-pl-entrada">Competir en VANTS es gratis. Un plan te da más créditos cada día y te deja proponer tus propios torneos.</p>
    <p class="va-pl-pago" role="status"></p>
    <div class="va-pl-tuyo" data-tuyo role="status" hidden></div>
    <p class="va-pl-nota" role="note">La compra con tarjeta se abrirá muy pronto. Mientras tanto, PASE S4 se consigue con créditos.</p>
    <div class="va-pl-lista">${CATALOGO.map(tarjeta).join('')}</div>
    <p class="va-pl-pie"><b>SOCIO VANTS</b> no se compra: es por invitación, para quien construye VANTS con el equipo. ¿Dudas con un cobro? <a href="#soporte?pagos">Escribe a soporte</a>.</p>
  </section>`;
  const pago = new URLSearchParams(location.hash.split('?')[1] ?? '').get('pago');
  if (pago) {
    history.replaceState(null, '', '#planes');
    if (Object.hasOwn(PAGO, pago)) page.querySelector('.va-pl-pago').textContent = PAGO[pago];
  }
  if (usuario.conSesion) tuPlan(page, signal);
}

async function tuPlan(page, signal) {
  const tuyo = page.querySelector('[data-tuyo]');
  try {
    const plan = await cargarPlan(signal);
    if (signal.aborted) return;
    tuyo.innerHTML = `<span>Tu plan:</span> <b>${plan.nombre}</b>. <span>${plan.detalle}</span>`;
    if (plan.id === 'pro' || plan.id === 'creator' || plan.id === 'socio') page.querySelector('[data-id="pase"] a').remove();
    const suya = !plan.total && page.querySelector(`[data-id="${plan.id}"]`);
    if (suya) {
      suya.dataset.mio = '';
      suya.querySelector('.va-pl-titulo').insertAdjacentHTML('beforeend', '<span class="va-pl-marca">Tu plan</span>');
    }
  } catch {
    if (signal.aborted) return;
    tuyo.textContent = 'No se ha podido comprobar tu plan. Vuelve a abrir esta página en un momento.';
  }
  tuyo.hidden = false;
}
