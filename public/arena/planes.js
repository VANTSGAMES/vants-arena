// Planes (#planes): qué da hoy cada plan en la web nueva y cuál tienes (/api/arena/planes). La pestaña Plan y pagos de
// Configuración usa también `cargarPlan`.
// - Solo se enseña lo que ya funciona aquí. Los créditos por plan son los de vants-integraciones (src/creditos.js) y los
//   precios, los de Stripe. Lo de la web anterior que no existe en esta (cola prioritaria, overlays…) no se promete.
// - Gratis no se cobra ni se guarda en el servidor: es el plan de toda cuenta sin suscripción. Elegirlo solo lo marca en este navegador.
// - Los clips de tus partidas (Allstar) no son gratis: van con los planes de pago. Se piden en #cs2/clips/manage (clips.js) y el límite lo pone vants-integraciones.
// - Se compra en la página de Stripe (/api/arena/planes/comprar). Con un plan de pago activo no se ofrece otro: se cobrarían los dos.
// La vuelta de Stripe es #planes?pago=hecho o ?pago=cancelado (src/antiguas.js); #planes?gratis elige Gratis al entrar.
import { pedirArena } from './api.js';
import { entrarYVolver, icono, mensajes } from './base.js';

export const NOMBRE_PLAN = { gratis: 'Gratis', pro: 'VANTS PRO', creator: 'VANTS CREATOR', socio: 'SOCIO VANTS' };
const CATALOGO = [
  { id: 'gratis', lema: 'Todo lo necesario para competir.', precio: '0 €', cada: 'para siempre', tope: 100,
    da: ['Jugar, torneos, ranking y equipos', 'Chat, amigos y Difusión con tu overlay'] },
  { id: 'pro', lema: 'Para competir cada semana.', precio: '4,99 €', cada: 'al mes', anual: '39,99 €', compra: [['mensual', '4,99 € al mes'], ['anual', '39,99 € al año']], tope: 500, clips: 3,
    da: ['Todo lo de Gratis', 'Distintivo PRO en tu perfil'] },
  { id: 'creator', lema: 'Para enseñar lo que juegas.', precio: '9,99 €', cada: 'al mes', anual: '79,99 €', compra: [['mensual', '9,99 € al mes'], ['anual', '79,99 € al año']], tope: 1000, clips: 6,
    da: ['Todo lo de Gratis', 'Distintivo CREATOR en tu perfil'] },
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
// Si en este navegador se ha elegido Gratis (sin almacenamiento, solo dura lo que la página).
const ELEGIDO = 'va-plan-gratis';
const gratisElegido = () => { try { return localStorage.getItem(ELEGIDO) === '1'; } catch { return false; } };
const guardarGratis = () => { try { localStorage.setItem(ELEGIDO, '1'); } catch { /* sin almacenamiento */ } };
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
  if (!p.compra) {
    return `<div class="va-pl-botones">${conSesion ? '<button type="button" class="va-btn va-accent" data-gratis>Elegir Gratis</button>' : `<a class="va-btn va-accent" href="${entrarYVolver('planes?gratis')}">Elegir Gratis</a>`}</div>`;
  }
  const comprar = conSesion
    ? p.compra.map(([periodo, texto], i) => `<button type="button" class="va-btn ${i ? '' : 'va-accent'}" data-comprar="${p.id}" data-periodo="${periodo}">${texto}</button>`).join('')
    : `<a class="va-btn va-accent" href="${entrarYVolver('planes')}">Entrar para comprar</a>`;
  return `<div class="va-pl-botones">${comprar}
      <p class="va-pl-error" role="alert" hidden></p></div>`;
};
const tarjeta = (p, conSesion) => `<article class="va-pl-plan" data-id="${p.id}">
    <div class="va-pl-titulo"><h2>${NOMBRE_PLAN[p.id]}</h2></div>
    <p class="va-pl-lema">${p.lema}</p>
    <p class="va-pl-precio"><b>${p.precio}</b> <span>${p.cada}</span></p>
    <p class="va-pl-anual">${p.anual ? `o ${p.anual} al año: ahorras un 33 %` : ''}</p>
    <ul>${p.da.map((t) => ventaja(t)).join('')}
      ${ventaja(p.id === 'gratis' ? '1 torneo al mes · hasta 4 jugadores' : '8 torneos al mes · hasta 32 jugadores')}
      ${ventaja(p.id === 'gratis' ? '10 créditos por exportación en VANTS PC' : 'Edición en VANTS PC incluida')}
      ${ventaja(p.id === 'gratis' ? '3 clips destacados en tu perfil' : '8 clips destacados en tu perfil')}
      ${ventaja(`Guarda hasta ${p.tope} créditos`)}
      ${p.clips ? ventaja(`${p.clips} clips a la semana de tus partidas de CS2`, '<small>El vídeo de tu mejor jugada, creado con Allstar</small>') : ''}</ul>
    ${botones(p, conSesion)}
  </article>`;

export function planes(page, usuario, signal) {
  page.innerHTML = `<section class="va-pl">
    <div class="va-tn-cabeza"><span class="va-tn-insignia">${icono('medalla')}</span><div><p>VANTS Arena</p><h1>Planes</h1></div></div>
    <p class="va-pl-entrada">Competir en VANTS es gratis. Un plan te da más créditos cada día y clips de tus partidas de CS2.</p>
    <p class="va-pl-pago" role="status"></p>
    <div class="va-pl-tuyo" data-tuyo role="status" hidden></div>
    <p class="va-pl-nota" role="note">Pagas en la página segura de Stripe. PRO y CREATOR se renuevan solos cada mes o cada año hasta que pidas cancelar <a href="#soporte?pagos">escribiendo a soporte</a>. Gratis no se paga nunca.</p>
    <div class="va-pl-lista">${CATALOGO.map((p) => tarjeta(p, usuario.conSesion)).join('')}</div>
    <p class="va-pl-pie"><b>SOCIO VANTS</b> no se compra: es por invitación, para quien construye VANTS con el equipo. ¿Dudas con un cobro? <a href="#soporte?pagos">Escribe a soporte</a>.</p>
  </section>`;
  const llegada = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const pago = llegada.get('pago');
  if (llegada.size) {
    history.replaceState(null, '', '#planes');
    if (pago && Object.hasOwn(PAGO, pago)) page.querySelector('.va-pl-pago').textContent = PAGO[pago];
  }
  if (!usuario.conSesion) return;
  if (llegada.has('gratis')) guardarGratis();
  page.querySelector('[data-gratis]').addEventListener('click', () => {
    guardarGratis();
    marcar(page, 'gratis');
    page.querySelector('[data-id="gratis"] .va-btn').focus();
  });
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

// Marca la tarjeta de tu plan. Con Gratis elegido, su botón pasa a llevar a jugar.
function marcar(page, id) {
  page.querySelector('[data-mio] .va-pl-marca')?.remove();
  page.querySelector('[data-mio]')?.removeAttribute('data-mio');
  const suya = page.querySelector(`[data-id="${id}"]`);
  if (!suya) return;
  suya.dataset.mio = '';
  suya.querySelector('.va-pl-titulo').insertAdjacentHTML('beforeend', '<span class="va-pl-marca">Tu plan</span>');
  const elegir = suya.querySelector('[data-gratis]');
  if (elegir) elegir.outerHTML = '<a class="va-btn va-accent" href="#cs2/play">Jugar ahora</a>';
}

// Pinta tu plan y lo devuelve como texto, para saber si ha cambiado.
async function tuPlan(page, signal) {
  const tuyo = page.querySelector('[data-tuyo]');
  try {
    const plan = await cargarPlan(signal);
    if (signal.aborted) return;
    const cambiar = plan.renueva ? ' Para cambiar de plan o cancelar, <a href="#soporte?pagos">escribe a soporte</a>.' : '';
    tuyo.innerHTML = `<span>Tu plan:</span> <b>${plan.nombre}</b>. <span>${plan.detalle}${cambiar}</span>`;
    if (plan.id !== 'gratis') page.querySelectorAll('.va-pl-botones').forEach((b) => b.remove());
    if (!plan.total && (plan.id !== 'gratis' || gratisElegido())) marcar(page, plan.id);
    tuyo.hidden = false;
    return plan.id + (plan.hasta ?? '');
  } catch {
    if (signal.aborted) return;
    tuyo.textContent = 'No se ha podido comprobar tu plan. Vuelve a abrir esta página en un momento.';
  }
  tuyo.hidden = false;
}
