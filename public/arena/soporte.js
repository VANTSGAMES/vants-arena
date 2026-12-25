// Soporte (#soporte): consultas al equipo de VANTS (/api/arena/soporte), las tuyas con su estado, y ayuda rápida.
// #soporte?<tema> llega con ese tema elegido: lo usan «Disputas» y Seguridad.
import { pedirArena } from './api.js';
import { cabecera, entrarYVolver, esc, icono, mensajes } from './base.js';

const DISCORD = 'https://discord.gg/7HdrQffZUj';
const CORREO = 'soporte@vants.cc';
// `valor` es la categoría que entiende el servicio (src/soporte.js).
const TEMAS = {
  cuenta: { valor: 'Cuenta y acceso', detalle: 'Entrar, tu perfil o tus datos', icon: 'usuario' },
  conexiones: { valor: 'Cuentas vinculadas', detalle: 'Steam, FACEIT, Discord, Riot, Twitch…', icon: 'link' },
  torneos: { valor: 'Torneos y equipos', detalle: 'Inscripciones, resultados y plantillas', icon: 'grupo' },
  pagos: { valor: 'Planes y pagos', detalle: 'Cobros, créditos y devoluciones', icon: 'pagos' },
  disputa: { valor: 'Reportar jugador', detalle: 'Trampas, conducta o suplantación', icon: 'seguridad' },
  otro: { valor: 'Otro', detalle: 'Un fallo de la web, una idea…', icon: 'chat' },
};
const ESTADOS = { abierta: 'Recibida', en_revision: 'En revisión', resuelta: 'Resuelta' };
const AYUDA = [
  ['¿Qué puedo hacer en VANTS y por dónde empiezo?', '#guia'],
  ['¿Dónde conecto Steam, Discord, Allstar o YouTube?', '#configuracion/conexiones'],
  ['¿Cómo funciona la conexión con Riot?', '/riot'],
  ['¿Cómo me apunto a un torneo?', '#torneos'],
  ['¿Cómo creo un equipo o entro en uno?', '#equipos?mios'],
  ['¿Cómo se ganan y se gastan los créditos?', '#recompensas'],
  ['¿Dónde veo mis movimientos de créditos?', '#perfil?movimientos'],
  ['¿Cómo cambio mi nombre o mi foto?', '#configuracion'],
  ['¿Qué hace VANTS con mis datos?', '/privacidad'],
];
const mensaje = mensajes({
  categoria_invalida: 'Elige sobre qué es tu consulta.',
  asunto_corto: 'Escribe un asunto de 4 letras o más.',
  mensaje_corto: 'Cuéntanos un poco más: hacen falta 10 letras como mínimo.',
  demasiadas_consultas: 'Ya has enviado 5 consultas en un día, que es el máximo. Si es urgente, escríbenos en Discord.',
  // Puede haberse guardado aunque no llegara la respuesta.
  servicio_no_disponible: 'No ha llegado la respuesta. Mira si sale en «Tus consultas» antes de enviarla otra vez.',
});
const DIA = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

const consulta = (c) => `<li><details>
    <summary><span><b>${esc(c.asunto)}</b><small>${esc([c.id, c.categoria, c.creado && DIA.format(new Date(c.creado))].filter(Boolean).join(' · '))}</small></span>
      <span class="va-chip" data-estado="${c.estado}">${ESTADOS[c.estado]}</span></summary>
    <p>${esc(c.mensaje)}</p></details></li>`;

const formulario = (elegido) => `<form class="va-so-form" novalidate>
    <fieldset><legend>¿Sobre qué es?</legend><div class="va-so-temas">${Object.entries(TEMAS)
      .map(
        ([id, { valor, detalle, icon }]) => `<label><input type="radio" name="categoria" value="${valor}" ${id === elegido ? 'checked' : ''}>
        ${icono(icon)}<span><b>${valor}</b><small>${detalle}</small></span></label>`,
      )
      .join('')}</div></fieldset>
    <label class="va-jg-campo"><span>Asunto</span><input name="asunto" maxlength="120" autocomplete="off"></label>
    <label class="va-jg-campo"><span>Cuéntanos qué pasa</span>
      <textarea name="mensaje" rows="6" maxlength="1200" placeholder="Tu nombre de jugador, el torneo o la partida, y lo que ha pasado."></textarea></label>
    <p class="va-aj-aviso" role="status"></p><p class="va-aj-error" role="alert"></p>
    <div class="va-so-pie"><small data-cuenta>0 de 1200</small><button type="submit" class="va-btn va-accent">Enviar consulta</button></div>
  </form>`;

export function soporte(el, usuario, signal) {
  const llegada = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const elegido = Object.keys(TEMAS).find((t) => llegada.has(t));
  const conSesion = usuario.conSesion;
  el.innerHTML = `${cabecera('ayuda', 'Soporte')}
    <div class="va-so">
      <div>
        <h2>Enviar una consulta</h2>
        <section>${
          conSesion
            ? formulario(elegido)
            : `<div class="va-so-entrar"><p>Con tu cuenta, la consulta llega al equipo de VANTS con tu nombre y aquí ves en qué estado está.</p>
              <a class="va-btn va-accent" href="${esc(entrarYVolver('soporte' + (elegido ? '?' + elegido : '')))}">Entra para enviar tu consulta</a></div>`
        }</section>
        ${conSesion ? '<h2>Tus consultas</h2><section data-consultas aria-live="polite"><p class="va-so-nota">Cargando tus consultas…</p></section>' : ''}
      </div>
      <aside>
        <h2>Ayuda rápida</h2>
        <section data-ayuda><ul>${AYUDA.map(([texto, href]) => `<li><a href="${href}">${texto}${icono('ir')}</a></li>`).join('')}</ul></section>
        <h2>${conSesion ? 'Otras formas de contacto' : '¿No puedes entrar?'}</h2>
        <section class="va-so-contacto"><a href="${DISCORD}" target="_blank" rel="noopener noreferrer">${icono('chat')}<span><b>Discord de VANTS</b><small>La comunidad y el equipo</small></span></a>
          <div>${icono('mail')}<span><b><a href="mailto:${CORREO}">${CORREO}</a></b><small>Cuenta, pagos y privacidad</small></span></div></section>
      </aside>
    </div>`;
  if (!conSesion) return;

  const lista = el.querySelector('[data-consultas]');
  async function cargar() {
    try {
      const { consultas } = await pedirArena('soporte', { signal });
      lista.innerHTML = consultas.length
        ? `<ul>${consultas.map(consulta).join('')}</ul>`
        : '<p class="va-so-nota">Aún no has enviado ninguna consulta.</p>';
    } catch (e) {
      if (signal.aborted) return;
      lista.innerHTML = `<p class="va-so-nota">${e.codigo === 'sin_sesion' ? mensaje(e.codigo) : 'No se han podido leer tus consultas.'}</p>
        <button type="button" class="va-btn">Reintentar</button>`;
      lista.querySelector('button').onclick = cargar;
    }
  }

  const form = el.querySelector('form');
  const enviar = form.querySelector('[type="submit"]');
  const { asunto, mensaje: texto } = form.elements;
  const escribir = (clase, t) => {
    form.querySelector('.va-aj-aviso').textContent = '';
    form.querySelector('.va-aj-error').textContent = '';
    if (t) form.querySelector(clase).textContent = t;
  };
  function rechazar(codigo) {
    escribir('.va-aj-error', mensaje(codigo));
    const malo = { categoria_invalida: form.elements.categoria[0], asunto_corto: asunto, mensaje_corto: texto }[codigo];
    malo?.setAttribute('aria-invalid', 'true');
    malo?.focus();
  }
  form.addEventListener('input', (e) => {
    e.target.removeAttribute('aria-invalid');
    form.querySelector('[data-cuenta]').textContent = `${texto.value.length} de 1200`;
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (enviar.getAttribute('aria-busy')) return;
    const cuerpo = { categoria: '', ...Object.fromEntries(new FormData(form)) };
    if (!cuerpo.categoria) return rechazar('categoria_invalida');
    if (cuerpo.asunto.trim().length < 4) return rechazar('asunto_corto');
    if (cuerpo.mensaje.trim().length < 10) return rechazar('mensaje_corto');
    escribir();
    enviar.setAttribute('aria-busy', 'true');
    enviar.textContent = 'Enviando…';
    try {
      const { id } = await pedirArena('soporte/enviar', { cuerpo });
      form.reset();
      form.querySelector('[data-cuenta]').textContent = '0 de 1200';
      escribir('.va-aj-aviso', `Consulta ${id} enviada. El equipo de VANTS ya la tiene.`);
      cargar();
    } catch (error) {
      if (signal.aborted) return;
      const sinRespuesta = !error.codigo || ['fallo', 'servicio_no_disponible'].includes(error.codigo);
      rechazar(sinRespuesta ? 'servicio_no_disponible' : error.codigo);
      if (sinRespuesta) cargar();
    } finally {
      enviar.removeAttribute('aria-busy');
      enviar.textContent = 'Enviar consulta';
    }
  });
  cargar();
}
