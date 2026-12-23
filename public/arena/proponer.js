// Proponer un torneo (#torneos?proponer): el equipo de VANTS lo revisa y lo publica. Hace falta un plan activo; lo dice
// /api/arena/competir. La abre torneos.js.
import { pedirArena } from './api.js';
import { entrarYVolver, esc, icono, mensajes } from './base.js';
import { JUEGOS } from './juegos.js';
import { ICONOS, trazo } from './torneos-piezas.js';

const opciones = (lista, elegida) => lista.map(([v, t]) => `<option value="${v}" ${v === elegida ? 'selected' : ''}>${t}</option>`).join('');
const FORMATOS = ['Eliminación simple', 'Doble eliminación', 'Todos contra todos', 'Liga'].map((f) => [f, f]);
const REGIONES = [['LATAM', 'Latinoamérica'], ['NA', 'Norteamérica'], ['EU', 'Europa'], ['Global', 'Global']];
const PLAZAS = [4, 8, 16, 32, 64].map((n) => [n, n + ' equipos']);
const mensaje = mensajes({
  nombre_invalido: 'Ponle nombre al torneo: 3 letras como mínimo.',
  fecha_invalida: 'Elige una fecha que no haya pasado.',
  sin_plan: 'Tu plan ya no está activo. Hace falta uno para proponer un torneo.',
  demasiadas_consultas: 'Ya has enviado 5 mensajes al equipo en un día, que es el máximo. Vuelve a intentarlo mañana.',
  servicio_no_disponible: 'No ha llegado la respuesta. Mira en «Mis torneos» y en Soporte si ha entrado antes de enviarla otra vez.',
});

export function proponer(page, usuario, signal) {
  page.innerHTML = `<section class="va-tn va-td"><a class="va-td-volver" href="#torneos">${icono('volver')}Todos los torneos</a>
    <div class="va-tn-cabeza"><span class="va-tn-insignia">${trazo(ICONOS.trofeo)}</span><div><p>Creadores y comunidades</p><h1>Propón un torneo</h1></div></div>
    <p class="va-td-entrada">Elige el juego, el formato y la fecha. El equipo de VANTS lo revisa y, si encaja, lo publica con su cuadro y sus inscripciones.</p>
    <div class="va-td-caja va-td-propuesta" data-propuesta><p class="va-td-nota" role="status">Cargando…</p></div></section>`;
  const caja = page.querySelector('[data-propuesta]');

  function sinPlan() {
    caja.innerHTML = `<h2>Para proponer un torneo hace falta un plan</h2>
      <p>Vale cualquier plan de VANTS, también PASE S4, que se consigue con créditos.</p>
      <a class="va-btn va-accent" href="#recompensas?canje">Canjear PASE S4 con créditos</a>
      <a class="va-btn" href="#planes">Ver planes</a>`;
  }

  function hecho(nombre, { via, id }) {
    caja.innerHTML = `<p role="status" tabindex="-1">${via === 'soporte'
        ? `El equipo de VANTS ya tiene tu propuesta de «${esc(nombre)}», con el número ${esc(id)}.`
        : `«${esc(nombre)}» está en revisión. Te avisaremos cuando se decida.`}</p>
      <a class="va-btn va-accent" href="${via === 'soporte' ? '#soporte' : '#torneos?mios'}">${via === 'soporte' ? 'Ver tus consultas' : 'Ver mis torneos'}</a>`;
    caja.querySelector('p').focus();
  }

  function formulario() {
    const ahora = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    caja.innerHTML = `<form class="va-td-form" data-dos novalidate>
      <label class="va-jg-campo" data-ancho><span>Nombre del torneo</span><input name="nombre" maxlength="80" autocomplete="off"></label>
      <label class="va-jg-campo"><span>Juego</span><select name="juego">${opciones(Object.entries(JUEGOS), 'cs2')}</select></label>
      <label class="va-jg-campo"><span>Formato</span><select name="formato">${opciones(FORMATOS)}</select></label>
      <label class="va-jg-campo"><span>Región</span><select name="region">${opciones(REGIONES)}</select></label>
      <label class="va-jg-campo"><span>Equipos</span><select name="plazas">${opciones(PLAZAS, 8)}</select></label>
      <label class="va-jg-campo"><span>Empieza (en tu hora)</span><input name="inicio" type="datetime-local" min="${ahora}"></label>
      <label class="va-jg-campo"><span>Premio (opcional)</span><input name="premio" maxlength="60" autocomplete="off" placeholder="100 USD, una skin…"></label>
      <label class="va-jg-campo" data-ancho><span>Reglas (opcional)</span><textarea name="reglas" rows="5" maxlength="2000" placeholder="Mapas, horarios, suplentes, conducta…"></textarea></label>
      <p class="va-aj-error" role="alert" data-ancho></p>
      <div data-ancho><button type="submit" class="va-btn va-accent">Enviar propuesta</button></div></form>`;
    const form = caja.querySelector('form');
    const enviar = form.querySelector('[type="submit"]');
    const error = form.querySelector('[role="alert"]');
    const rechazar = (codigo) => {
      error.textContent = mensaje(codigo);
      form.elements[{ nombre_invalido: 'nombre', fecha_invalida: 'inicio' }[codigo]]?.focus();
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (enviar.disabled) return;
      const c = Object.fromEntries(new FormData(form));
      const inicio = new Date(c.inicio);
      error.textContent = '';
      if (c.nombre.trim().length < 3) return rechazar('nombre_invalido');
      if (!(inicio > Date.now())) return rechazar('fecha_invalida');
      enviar.disabled = true;
      enviar.textContent = 'Enviando…';
      try {
        const r = await pedirArena('competir/proponer', { cuerpo: { ...c, plazas: Number(c.plazas), inicio: inicio.toISOString() } });
        if (!signal.aborted) hecho(c.nombre.trim(), r);
      } catch (fallo) {
        rechazar(!fallo.codigo || fallo.codigo === 'fallo' ? 'servicio_no_disponible' : fallo.codigo);
        enviar.disabled = false;
        enviar.textContent = 'Enviar propuesta';
      }
    };
  }

  if (!usuario.conSesion) {
    caja.innerHTML = `<p>Con tu cuenta te avisamos cuando se decida y ves tu propuesta en «Mis torneos».</p>
      <a class="va-btn va-accent" href="${esc(entrarYVolver('torneos?proponer'))}">Entra para proponer un torneo</a>`;
    return;
  }
  // Si no se sabe si hay plan, se enseña el formulario: lo comprueba el servicio al enviarlo.
  pedirArena('competir', { signal }).then(
    (d) => !signal.aborted && (d.plan === false ? sinPlan() : formulario()),
    () => !signal.aborted && formulario(),
  );
}
