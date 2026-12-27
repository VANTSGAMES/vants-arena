// El listado público solo incluye números. El número de cada cuenta se pide por separado con su sesión.
import { esc, entrarYVolver } from './base.js';
import { pedirArena } from './api.js';

export function boletoGratis(s, conSesion, mios) {
  if (!s.tickets) return '';
  const propio = mios.get(s.id);
  const ventana = `<small>Un ticket gratis por cuenta · ${s.ocupados.length} de ${s.tickets} reservados</small>`;
  let accion;
  if ('ganador' in s) {
    accion = s.ganador ? `<strong>Número ganador · ${s.ganador}</strong>` : 'Cerrado sin participantes';
    if (propio === s.ganador) accion += '<p>¡Ganaste! Contacta con Soporte para la entrega.</p><a href="#soporte">Abrir soporte</a>';
  } else if (Date.now() < Date.parse(s.empieza)) {
    accion = 'Podrás elegir tu número al abrir el sorteo.';
  } else if (Date.now() >= Date.parse(s.termina)) {
    accion = 'Cerrado. Consulta el resultado en Historial.';
  } else if (propio) accion = '';
  else if (s.ocupados.length >= s.tickets) accion = 'Todos los números están reservados.';
  else if (!conSesion) accion = `<a href="${entrarYVolver('recompensas')}">Entrar para participar</a>`;
  else {
    const numeros = Array.from({length:s.tickets}, (_,i) => i+1);
    accion = `<details><summary>Elegir número</summary>
      <p>Los números en gris ya están reservados. Una vez confirmado, no podrás cambiar el tuyo.</p>
      <div class="va-tk-rejilla">${numeros.map(n => `<button type="button" aria-label="Número ${n}" aria-pressed="false" data-numero="${n}" ${s.ocupados.includes(n) ? 'disabled' : ''}>${n}</button>`).join('')}</div>
      <button class="va-btn va-accent" disabled type="button" data-reservar>Reserva tu número</button>
      <p role="status"></p></details>`;
  }
  return `<div class="va-tk" data-sorteo="${esc(s.id)}">${ventana}
    <small>Cierre · ${esc(new Date(s.termina).toLocaleString('es-ES',{ dateStyle:'medium',timeStyle:'short' }))}</small>
    ${propio ? `<b>Tu número es el ${propio}</b>` : ''}${accion}</div>`;
}

export function activarTickets(panel, mios, signal, pintar) {
  for (const caja of panel.querySelectorAll('.va-tk details')) {
    const confirmar = caja.querySelector('[data-reservar]');
    const aviso = caja.querySelector('[role=status]');
    const id = caja.parentElement.dataset.sorteo;
    let numero, enviando = false;
    caja.addEventListener('click', async e => {
      if (enviando) return;
      const boton = e.target.closest('[data-numero]');
      if (boton && !boton.disabled) {
        caja.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
        boton.setAttribute('aria-pressed','true');
        numero = Number(boton.dataset.numero);
        confirmar.disabled = false;
        confirmar.textContent = 'Reservar el ' + numero;
        aviso.textContent = '';
      } else if (e.target === confirmar && numero) {
        enviando = confirmar.disabled = true;
        aviso.textContent = 'Reservando…';
        try {
          const r = await pedirArena('tickets/elegir', { cuerpo:{id,numero}, signal });
          if (signal.aborted) return;
          mios.set(id, r.numero);
          if (caja.isConnected) pintar(id, r.numero);
        } catch (err) {
          if (signal.aborted) return;
          if (err.codigo === 'numero_ocupado') {
            const elegido = caja.querySelector('[aria-pressed=true]');
            elegido.disabled = true;
            elegido.setAttribute('aria-pressed','false');
            numero = null;
            confirmar.textContent = 'Reserva tu número';
            aviso.textContent = 'Alguien eligió ese número. Selecciona otro.';
          } else {
            confirmar.disabled = false;
            aviso.textContent = ({
              ya_participas:'Ya tienes un ticket. Recarga para ver tu número.',
              sorteo_cerrado:'La participación está cerrada.',
              sorteo_desconocido:'Este sorteo ya no está disponible.',
            })[err.codigo] || 'No pudimos confirmar la reserva. Vuelve a intentarlo.';
          }
        } finally { enviando = false; }
      }
    });
  }
}
