// La plantilla de VALORANT (#plantilla): la ciudad con todos los jugadores (ciudad.js) y la prueba para el equipo. La prueba es una
// consulta a VANTS (/api/arena/soporte/enviar) con el puesto, el rango y cuándo se juega. Con #plantilla?prueba se abre por ahí, y
// con #plantilla?prueba&puesto=centinela llega elegido.
import { pedirArena } from './api.js';
import { entrarYVolver, esc } from './base.js';
import { DISCORD, ciudad, leerPlantilla } from './ciudad.js';
import { quieto } from './estadio.js';
import { directorio } from './directorio.js';
import { RANGOS } from './rangos.js';

const PUESTOS = [
  ['duelista', 'Duelista', 'Entra primero y abre el sitio.'],
  ['iniciador', 'Iniciador', 'Busca información y prepara la entrada.'],
  ['controlador', 'Controlador', 'Tapa la visión y parte el mapa.'],
  ['centinela', 'Centinela', 'Cierra su lado y cuida la espalda.'],
];
const ERRORES = {
  sin_sesion: 'Tu sesión ha terminado. Entra otra vez y envíala.',
  demasiadas_consultas: 'Ya has enviado varias hoy. Espera a que el equipo te responda.',
};

const puesto = ([id, nombre, texto], i, elegido) => `<label class="va-pv-puesto" style="--cara:${i}"><input type="radio" name="puesto" value="${id}"${id === elegido ? ' checked' : ''}>
    <span class="va-pv-foto"></span><span class="va-pv-dicho"><b>${nombre}</b><small>${texto}</small></span></label>`;

function datos(usuario, elegido) {
  if (!usuario.conSesion) {
    return `<div class="va-pv-datos"><p>Con tu cuenta, tu prueba llega al equipo con tu nombre y ves la respuesta en Soporte.</p>
      <a class="va-btn va-accent" data-entrar href="${esc(entrarYVolver('plantilla?prueba' + (elegido ? '&puesto=' + elegido : '')))}">Entrar y pedir la prueba</a></div>`;
  }
  return `<div class="va-pv-datos">
      <label><span>Tu rango</span><select name="rango"><option value="">Sin rango todavía</option>${RANGOS.map((r) => `<option>${r}</option>`).join('')}</select></label>
      <label><span>Cuándo puedes jugar</span><input name="horario" maxlength="120" autocomplete="off" placeholder="Lunes a jueves, desde las 8 de la noche"></label>
      <label><span>Cuéntanos de ti</span><textarea name="texto" rows="4" maxlength="700" placeholder="Tus agentes, dónde has jugado y qué buscas en un equipo."></textarea></label>
      <div class="va-pv-enviar"><button type="submit" class="va-btn va-accent">Enviar mi prueba</button><p role="status"></p></div>
    </div>`;
}

export function plantilla(page, usuario, signal) {
  const llegada = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const elegido = PUESTOS.find(([id]) => id === llegada.get('puesto'))?.[0] ?? '';
  page.innerHTML = `<section class="va-pv va-lleno" aria-label="Plantilla de VALORANT">
    <div class="va-portadilla"><div class="va-ancho"><h1>La plantilla</h1>
      <p data-cuantos>Los que juegan VALORANT con VANTS, por rango.</p>
      <div class="va-ps-botones"><button type="button" class="va-btn va-accent" data-a-prueba>Pedir una prueba</button><a class="va-btn va-hueco" href="${DISCORD}" target="_blank" rel="noopener noreferrer">Entrar en el Discord</a></div></div></div>
    <div class="va-ancho va-dir" data-filtros></div>
    <div class="va-ancho va-ci" data-ciudad><p class="va-ci-espera" role="status">Cargando la plantilla…</p></div>
    <form class="va-ancho va-pv-prueba" id="va-prueba" novalidate>
      <header class="va-in-cabeza"><div><h2 tabindex="-1">Prueba con el equipo</h2><p>Elige tu puesto y cuéntanos cuándo juegas. El equipo de VANTS te responde en Soporte.</p></div></header>
      <fieldset class="va-pv-puestos"><legend class="va-rk-oculto">Tu puesto</legend>${PUESTOS.map((p, i) => puesto(p, i, elegido)).join('')}</fieldset>
      ${datos(usuario, elegido)}
    </form>
  </section>`;
  const form = page.querySelector('#va-prueba');
  const irAPrueba = (suave) => {
    form.scrollIntoView({ block: 'start', behavior: suave && !quieto() ? 'smooth' : 'auto' });
    form.querySelector('h2').focus({ preventScroll: true });
  };
  page.querySelector('[data-a-prueba]').addEventListener('click', () => irAPrueba(true), { signal });

  const caja = page.querySelector('[data-ciudad]');
  async function cargar() {
    caja.innerHTML = '<p class="va-ci-espera" role="status">Cargando la plantilla…</p>';
    try {
      const gente = await leerPlantilla(signal);
      if (signal.aborted) return;
      const n = ciudad(caja, gente, signal);
      directorio(page.querySelector('[data-filtros]'), caja, gente, signal);
      if (llegada.has('lista')) page.querySelector('[data-lista-btn]')?.click();
      if (n > 1) page.querySelector('[data-cuantos]').textContent = `${n} jugadores de VALORANT, por rango. Cada ventana encendida es uno.`;
    } catch {
      if (signal.aborted) return;
      caja.innerHTML = '<div class="va-in-vacio" role="alert"><h3>No se pudo cargar la plantilla</h3><p>Vuelve a intentarlo en un momento.</p><button type="button" class="va-btn">Reintentar</button></div>';
      caja.querySelector('button').onclick = cargar;
    }
    if (llegada.has('prueba')) irAPrueba(false);
    llegada.delete('prueba');
  }
  cargar();

  // Sin cuenta, el puesto que se elige viaja con el acceso.
  form.addEventListener('change', (e) => {
    const entrar = form.querySelector('[data-entrar]');
    if (e.target.name === 'puesto' && entrar) entrar.href = entrarYVolver('plantilla?prueba&puesto=' + e.target.value);
  }, { signal });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = form.querySelector('[type="submit"]');
    const aviso = form.querySelector('[role="status"]');
    const d = Object.fromEntries(new FormData(form));
    const falta = (texto, campo) => {
      aviso.textContent = texto;
      campo.focus();
    };
    if (!boton || boton.getAttribute('aria-busy')) return;
    const nombre = PUESTOS.find(([id]) => id === d.puesto)?.[1];
    if (!nombre) return falta('Elige tu puesto.', form.elements.puesto[0]);
    if (d.horario.trim().length < 4) return falta('Dinos cuándo puedes jugar.', form.elements.horario);
    aviso.textContent = '';
    boton.setAttribute('aria-busy', 'true');
    boton.textContent = 'Enviando…';
    try {
      const { id } = await pedirArena('soporte/enviar', { cuerpo: {
        categoria: 'Torneos y equipos', asunto: 'Prueba de VALORANT: ' + nombre,
        mensaje: [`Puesto: ${nombre}`, `Rango: ${d.rango || 'sin rango'}`, `Horario: ${d.horario.trim()}`, d.texto.trim()].filter(Boolean).join('\n'),
      } });
      form.reset();
      aviso.innerHTML = `Prueba ${esc(id)} enviada. <a href="#soporte">Ver la respuesta en Soporte</a>`;
    } catch (error) {
      if (!signal.aborted) aviso.textContent = ERRORES[error.codigo] ?? 'No se pudo enviar. Inténtalo otra vez.';
    } finally {
      boton.removeAttribute('aria-busy');
      boton.textContent = 'Enviar mi prueba';
    }
  }, { signal });
}
