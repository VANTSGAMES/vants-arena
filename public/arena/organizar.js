// Organizar los torneos oficiales. Solo lo ve el dueño de VANTS (`usuario.datos.organiza`; quien manda es /api/arena/organizar):
// - abrirTorneo: #torneos?organizar, el formulario con el que se abren las inscripciones, con el aviso que recibirán los jugadores.
// - panelOrganizar: la pestaña «Organizar» de la ficha (torneo.js): plazas, check-in, sorteo y resultados.
import { pedirArena } from './api.js';
import { esc, icono, mensajes } from './base.js';
import { ESTADO_EQUIPO, fichaDe, RONDAS } from './torneos-piezas.js';

const mensaje = mensajes({
  nombre_invalido: 'Escribe un nombre de 3 letras o más.',
  fecha_invalida: 'Elige un día y una hora que no hayan pasado.',
  ya_abierto: 'Ya hay un torneo abierto con ese nombre.',
  torneo_lleno: 'No quedan plazas. Quita una antes de dar otra.',
  faltan_equipos: 'Para empezar tienen que estar listos 2, 4 u 8 equipos.',
  torneo_empezado: 'El torneo ya ha empezado.',
  marcador_invalido: 'No puede haber empate. Usa números enteros de 0 a 99.',
  ronda_cerrada: 'La ronda siguiente ya se ha jugado: no se puede cambiar quién ganó.',
});

// La hora de Venezuela no cambia en todo el año: UTC−4.
const aFecha = (v) => (v ? new Date(v + ':00-04:00').toISOString() : '');
const deFecha = (iso) => new Date(Date.parse(iso) - 4 * 36e5).toISOString().slice(0, 16);

// Lo que trae puesto el formulario: la primera copa. Se cambia lo que haga falta antes de abrirla.
const COPA = {
  nombre: 'Copa VANTS de VALORANT',
  empieza: '2027-01-09T20:00',
  formato: '5v5, semifinales a un mapa y final al mejor de 3',
  descripcion: 'Cuatro equipos, una noche y un campeón. Inscribe gratis a tu equipo de cinco. El día de la copa, el check-in abre una hora antes en esta misma página.',
  reglas: `Equipos
• Cinco jugadores y, si quieres, un suplente. Nadie juega con dos equipos.
• Inscribe el capitán, con su cuenta de VANTS. Las plazas se dan por orden de inscripción.

El día de la copa
• El capitán confirma la asistencia en esta página: el check-in abre a las 7:00 p. m.
• A las 7:45 p. m., todos en el Discord de VANTS. El cuadro se sortea a las 8:00 p. m., hora de Venezuela.
• Un equipo con 15 minutos de retraso pierde el partido.

Partidos
• Semifinales a un mapa. Final al mejor de 3.
• Mapas de la rotación competitiva de ese día. Los capitanes los vetan por turnos en la Sala 5v5 de vants.cc.
• Partida personalizada en modo estándar, con modo torneo y prórroga con dos rondas de ventaja. Sin trucos activados.
• El servidor lo acuerdan los capitanes. Si no hay acuerdo, lo elige la organización.
• Cada equipo tiene 5 minutos de pausa por mapa si alguien se desconecta.
• Al terminar, el capitán que gana envía la captura del marcador por Discord.

Juego limpio
• Cada uno juega con su propia cuenta. Trampas, cuentas prestadas o insultos: el equipo queda fuera.
• Todos cumplen las condiciones de Riot Games, también la edad mínima de su país. Los menores juegan con permiso de su familia.

Premio
• Sin premio en metálico ni cuota. Créditos VANTS para la cuenta que inscribe al equipo: 5 por partido ganado, 10 al finalista y 20 al campeón.

Torneo de la comunidad hecho por VANTS. Riot Games no organiza ni patrocina este torneo.`,
};

const campo = (nombre, texto, control, ancho = '') => `<label class="va-jg-campo" ${ancho}><span>${texto}</span>${control.replace('>', ` name="${nombre}">`)}</label>`;

export function abrirTorneo(page, signal) {
  const pronto = Date.parse(aFecha(COPA.empieza)) > Date.now() ? COPA.empieza : '';
  page.innerHTML = `<section class="va-tn va-td va-or"><a class="va-td-volver" href="#torneos">${icono('volver')}Todos los torneos</a>
    <h1>Abrir un torneo de VANTS</h1>
    <div class="va-td-columnas">
      <form class="va-or-panel va-td-form" novalidate>
        ${campo('nombre', 'Nombre', `<input maxlength="60" autocomplete="off" value="${esc(COPA.nombre)}">`, 'data-ancho')}
        ${campo('juego', 'Juego', '<select><option value="valorant">VALORANT</option><option value="cs2">CS2</option></select>')}
        ${campo('plazas', 'Equipos', '<select><option value="2">2</option><option value="4" selected>4</option><option value="8">8</option></select>')}
        ${campo('empieza', 'Día y hora de Venezuela', `<input type="datetime-local" value="${pronto}">`)}
        ${campo('formato', 'Formato', `<input maxlength="80" autocomplete="off" value="${esc(COPA.formato)}">`, 'data-ancho')}
        ${campo('descripcion', 'Presentación', `<textarea rows="3" maxlength="1000">${esc(COPA.descripcion)}</textarea>`, 'data-ancho')}
        ${campo('reglas', 'Reglas', `<textarea rows="16" maxlength="4000">${esc(COPA.reglas)}</textarea>`, 'data-ancho')}
        <p class="va-td-nota" data-ancho>Si cambias el día, la hora o los equipos, cámbialos también en la presentación y en las reglas.</p>
        <p class="va-aj-error" role="alert" data-ancho></p>
        <button type="submit" class="va-btn va-accent" data-ancho>Abrir inscripciones</button>
      </form>
      <aside class="va-or-panel"><h2>Así se avisa</h2>
        <div class="va-or-aviso" data-aviso><b></b><p></p></div>
        <p class="va-td-nota">Llega a todos los jugadores en la web y al canal de anuncios de Discord, una sola vez.</p></aside>
    </div></section>`;
  const form = page.querySelector('form');
  const campos = form.elements;
  const error = form.querySelector('[role="alert"]');
  const enviar = form.querySelector('[type="submit"]');
  const aviso = () => {
    const caja = page.querySelector('[data-aviso]');
    caja.querySelector('b').textContent = 'Nuevo torneo: ' + campos.nombre.value.trim();
    caja.querySelector('p').textContent = campos.descripcion.value.trim().slice(0, 200);
  };
  aviso();
  form.addEventListener('input', aviso);
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (enviar.disabled || !window.confirm(`¿Abrir las inscripciones de «${campos.nombre.value.trim()}»? Se publica en vants.cc y se avisa a todos los jugadores y en Discord.`)) return;
    const cuerpo = Object.fromEntries(new FormData(form));
    error.textContent = '';
    enviar.disabled = true;
    try {
      const { torneo } = await pedirArena('organizar/abrir', { cuerpo: { ...cuerpo, plazas: Number(cuerpo.plazas), empieza: aFecha(cuerpo.empieza) } });
      if (!signal.aborted) location.hash = fichaDe(torneo);
    } catch (fallo) {
      error.textContent = mensaje(fallo.codigo);
      enviar.disabled = false;
    }
  };
}

const boton = (hacer, texto, clase = '') => `<button type="button" class="va-btn ${clase}" data-hacer="${hacer}">${texto}</button>`;

function filaEquipo(e) {
  const listo = e.estado === 'confirmado' && e.listo;
  return `<li data-equipo="${esc(e.id)}"><span>${esc(e.tag)}</span>
    <div><b>${esc(e.nombre)}</b><small>Capitán: ${e.pid ? `<a href="#u/${esc(e.pid)}">${esc(e.capitan ?? 'ver perfil')}</a>` : esc(e.capitan ?? 'sin dato')}</small></div>
    <span class="va-tn-chip" data-estado="${listo ? 'listo' : esc(e.estado)}">${listo ? 'Listo' : ESTADO_EQUIPO[e.estado] ?? ''}</span>
    <div class="va-or-botones">${e.estado !== 'confirmado' ? boton('confirmado', 'Dar plaza') : listo ? boton('no-listo', 'No está') : boton('listo', 'Marcar listo')}
      ${e.estado === 'rechazado' ? '' : boton('rechazado', e.estado === 'confirmado' ? 'Quitar plaza' : 'Rechazar')}</div></li>`;
}

const filaCruce = (c) => `<form class="va-or-cruce" data-ronda="${c.ronda}" data-slot="${c.slot}" ${c.ganador ? 'data-jugado' : ''} novalidate>
  <small>${RONDAS[c.ronda]}${c.ronda === 'f' ? ': mapas ganados' : ''}</small>
  ${[['a', c.a, c.puntosA], ['b', c.b, c.puntosB]].map(([lado, nombre, puntos]) => `<label ${c.ganador === lado ? 'data-gana' : ''}><span>${esc(nombre)}</span><input name="${lado}" type="number" inputmode="numeric" min="0" max="99" value="${puntos ?? ''}"></label>`).join('')}
  <div>${c.ganador ? `<p>Gana ${esc(c[c.ganador])}</p>` : ''}<button type="submit" class="va-btn ${c.ganador ? '' : 'va-accent'}">Guardar</button></div></form>`;

// `alCambiar` recibe la situación del torneo cada vez que llega o cambia, para que la ficha enseñe lo mismo.
export function panelOrganizar(caja, slug, signal, alCambiar) {
  let x = null;
  let ocupado = false;

  function pintar() {
    const confirmados = x.equipos.filter((e) => e.estado === 'confirmado');
    const listos = confirmados.filter((e) => e.listo).length;
    const puede = [2, 4, 8].includes(listos);
    caja.innerHTML = x.estado === 'upcoming'
      ? `<div class="va-td-columnas"><div class="va-or-panel"><h2>Equipos</h2>
          <p class="va-or-cifra"><b>${confirmados.length}<span>/${x.plazas ?? confirmados.length}</span></b> con plaza${listos ? `, ${listos} ${listos === 1 ? 'listo' : 'listos'}` : ''}</p>
          ${x.equipos.length ? `<ul class="va-or-equipos">${x.equipos.map(filaEquipo).join('')}</ul>` : '<p class="va-td-nota">Aquí salen los equipos en cuanto se inscriben.</p>'}</div>
        <aside><div class="va-or-panel"><h2>Empezar</h2>
            <p class="va-td-nota">Entran al cuadro los equipos listos: 2, 4 u 8. Los cruces salen al azar y la inscripción se cierra.</p>
            <button type="button" class="va-btn va-accent" data-hacer="sortear" ${puede ? '' : 'disabled'}>Sortear y empezar</button></div>
          <form class="va-or-panel va-td-form" novalidate><h2>Cambiar el día</h2>
            ${campo('empieza', 'Día y hora de Venezuela', `<input type="datetime-local" value="${x.empieza ? deFecha(x.empieza) : ''}">`)}
            <div class="va-or-botones"><button type="submit" class="va-btn">Cambiar de día</button>${boton('cancelar', 'Cancelar torneo')}</div>
            <p class="va-td-nota" role="status"></p></form></aside></div>`
      : `<div class="va-or-panel"><h2>Resultados</h2><p class="va-td-nota">Al guardar, quien gana pasa de ronda y suma sus créditos.</p>
          <div class="va-or-cruces">${x.cuadro.filter((c) => c.a && c.b).map(filaCruce).join('')}</div></div>`;
    caja.insertAdjacentHTML('beforeend', '<p class="va-aj-error" role="alert"></p>');
    for (const f of caja.querySelectorAll('.va-or-cruce')) f.onsubmit = (e) => (e.preventDefault(), resultado(f));
    const dia = caja.querySelector('form.va-td-form');
    if (dia) dia.onsubmit = (e) => (e.preventDefault(), cambiarDia(dia));
  }

  // Manda la orden y vuelve a pintar. Devuelve si ha salido bien.
  async function mandar(accion, cuerpo) {
    if (ocupado) return false;
    ocupado = true;
    caja.setAttribute('aria-busy', 'true');
    caja.querySelector('[role="alert"]').textContent = '';
    try {
      x = await pedirArena('organizar/' + accion, { cuerpo: { torneo: slug, ...cuerpo } });
      if (signal.aborted) return false;
      if (caja.isConnected) pintar();
      alCambiar(x);
      return true;
    } catch (fallo) {
      const aviso = caja.querySelector('[role="alert"]');
      if (aviso) aviso.textContent = mensaje(fallo.codigo);
      return false;
    } finally {
      ocupado = false;
      caja.removeAttribute('aria-busy');
    }
  }

  async function cambiarDia(form) {
    if (await mandar('cambiar', { empieza: aFecha(form.elements.empieza.value) })) caja.querySelector('form [role="status"]').textContent = 'Cambiado. Díselo a los capitanes: tendrán que hacer el check-in ese día.';
  }

  function resultado(form) {
    const { ronda, slot } = form.dataset;
    const puntos = (lado) => (form.elements[lado].value === '' ? null : Number(form.elements[lado].value));
    const [puntosA, puntosB] = [puntos('a'), puntos('b')];
    const c = x.cuadro.find((k) => k.ronda === ronda && k.slot === Number(slot));
    if (ronda === 'f' && puntosA !== puntosB && !window.confirm(`¿${puntosA > puntosB ? c.a : c.b} es el campeón? El torneo se cierra y se reparten los créditos.`)) return;
    mandar('resultado', { ronda, slot: Number(slot), puntosA, puntosB });
  }

  caja.addEventListener('click', (e) => {
    const b = e.target.closest('[data-hacer]');
    if (!b) return;
    const { hacer } = b.dataset;
    const equipo = b.closest('[data-equipo]')?.dataset.equipo;
    const nombre = equipo && x.equipos.find((k) => k.id === equipo).nombre;
    if (hacer === 'sortear') return window.confirm('¿Sortear los cruces y empezar? La inscripción se cierra.') && mandar('sortear', {});
    if (hacer === 'cancelar') return window.confirm('¿Cancelar el torneo? Deja de verse en la web. Avisa tú a los capitanes.') && mandar('cambiar', { cancelar: true });
    if (hacer === 'listo' || hacer === 'no-listo') return mandar('asistencia', { equipo, listo: hacer === 'listo' });
    if (hacer === 'rechazado' && !window.confirm(`¿Dejar a ${nombre} sin plaza? Se le avisa por correo.`)) return;
    return mandar('equipo', { equipo, estado: hacer });
  });

  async function cargar() {
    caja.innerHTML = '<p class="va-td-nota" role="status">Cargando…</p>';
    try {
      x = await pedirArena('organizar?torneo=' + slug, { signal });
    } catch {
      if (signal.aborted) return;
      caja.innerHTML = '<p role="alert">No se pudo cargar la organización.</p><button type="button" class="va-btn">Reintentar</button>';
      caja.querySelector('button').onclick = cargar;
      return;
    }
    if (!signal.aborted && caja.isConnected) pintar();
  }
  cargar();
}
