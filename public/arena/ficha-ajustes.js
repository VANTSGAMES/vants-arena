// Tu ficha en Configuración: la dirección de tu perfil, tu frase, tu país, tu portada y si lo ve todo el mundo.
// Datos y acciones: /api/arena/ficha (src/fichas.js).
import { pedirArena } from './api.js';
import { esc, fila, mensajes } from './base.js';
import { olvidarFicha } from './ficha-datos.js';
import { recortarA } from './imagen.js';
import { nombrePais, PAISES } from './paises.js';

const FRASE_MAX = 120;
const REGLA = 'De 3 a 24 letras, números o guiones, sin espacios ni acentos.';
const PORTADAS = [['venue', 'Estadio'], ['arena', 'Rivales'], ['core', 'Núcleo'], ['masters', 'Trofeo'], ['store', 'Mascota']];
const mensaje = mensajes({
  alias_invalido: REGLA,
  alias_reservado: 'Esa dirección está reservada para VANTS. Prueba con otra.',
  alias_ocupado: 'Esa dirección ya la usa otro jugador. Prueba con otra.',
  frase_larga: `La frase admite ${FRASE_MAX} caracteres como mucho.`,
  imagen_grande: 'La imagen pesa demasiado. Prueba con otra.',
  imagen_invalida: 'No se pudo leer esa imagen. Prueba con un PNG, un JPG o un WebP.',
});
const avisos = '<p class="va-aj-aviso" role="status"></p><p class="va-aj-error" role="alert"></p>';
const enOrden = () => PAISES.map((c) => [c, nombrePais(c)]).sort((a, b) => a[1].localeCompare(b[1], 'es'));

export const formFicha = () => `<h2>Tu perfil público</h2><p>Lo que ve cualquiera que abra tu dirección, también sin cuenta.</p>
  <section><form class="va-aj-form" aria-label="Tu ficha" data-fi="ficha" novalidate>
    <fieldset disabled>
      <label class="va-jg-campo va-fi-direccion"><span>Dirección de tu perfil</span>
        <span><i aria-hidden="true">vants.cc/u/</i><input name="alias" maxlength="24" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="va-fi-regla"></span></label>
      <label class="va-jg-campo"><span>País</span><select name="pais"><option value="">El de mi FACEIT</option>${enOrden().map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join('')}</select></label>
      <label class="va-jg-campo va-fi-ancho"><span>Frase</span><input name="frase" maxlength="${FRASE_MAX}" placeholder="Una línea sobre ti" autocomplete="off"></label>
    </fieldset>
    <p id="va-fi-regla">${REGLA} Si la cambias, la de antes deja de funcionar.</p>${avisos}
    <div class="va-aj-botones"><button type="submit" class="va-btn va-accent" disabled>Guardar ficha</button>
      <a class="va-btn" data-fi-ver hidden>Ver mi perfil público</a>
      <button type="button" class="va-btn" data-fi-reintentar hidden>Reintentar</button></div>
  </form></section>
  <h2>Portada</h2><p>La imagen que va detrás de tu nombre. Queda mejor una apaisada, de 1600 × 400 o más.</p>
  <section data-fi="portada"><fieldset class="va-fi-galeria" disabled><legend class="va-rk-oculto">Portada</legend>
    ${PORTADAS.map(([id, nombre]) => `<label><input type="radio" name="portada" value="${id}"><img src="/ui/${id}.webp" alt="" loading="lazy" decoding="async"><span>${nombre}</span></label>`).join('')}
    <label class="va-fi-propia" hidden><input type="radio" name="portada" value="propia"><img alt=""><span>La tuya</span></label></fieldset>
    ${avisos}<div class="va-aj-botones"><label class="va-btn va-me-archivo">Subir una imagen<input type="file" accept="image/png,image/jpeg,image/webp,image/avif" disabled></label></div></section>
  <h2>Quién lo ve</h2><section data-fi="oculta">${fila('Ocultar mi perfil', 'Nadie más podrá abrirlo. Tu nombre sigue saliendo en tus equipos y en tus partidas.', '<button type="button" role="switch" aria-label="Ocultar mi perfil" aria-checked="false" disabled></button>')}${fila('Enseñar mis amigos', 'Salen en tu perfil, menos los que tengan el suyo oculto o no quieran salir.', '<button type="button" role="switch" aria-label="Enseñar mis amigos" aria-checked="false" disabled></button>')}${avisos}</section>`;

export function activarFicha(el, usuario, signal) {
  const parte = (nombre) => el.querySelector(`[data-fi="${nombre}"]`);
  const form = parte('ficha');
  const galeria = parte('portada').querySelector('fieldset');
  const archivo = parte('portada').querySelector('[type="file"]');
  const propia = galeria.querySelector('.va-fi-propia');
  const [oculta, amigos] = parte('oculta').querySelectorAll('[role="switch"]');
  const guardar = form.querySelector('[type="submit"]');
  const ver = form.querySelector('[data-fi-ver]');
  const reintentar = form.querySelector('[data-fi-reintentar]');
  let actual = null;

  function avisar(nombre, texto, error = false) {
    parte(nombre).querySelector('.va-aj-aviso').textContent = error ? '' : texto;
    parte(nombre).querySelector('.va-aj-error').textContent = error ? texto : '';
  }
  function bloquear(si) {
    form.querySelector('fieldset').disabled = galeria.disabled = archivo.disabled = guardar.disabled = oculta.disabled = amigos.disabled = si;
  }
  function pintar(ficha, imagen) {
    actual = ficha;
    form.elements.alias.value = ficha.alias;
    form.elements.frase.value = ficha.frase;
    form.elements.pais.value = ficha.pais ?? '';
    if (imagen?.startsWith('/api/')) propia.querySelector('img').src = imagen;
    propia.hidden = ficha.portada !== 'propia';
    galeria.querySelector(`[value="${ficha.portada ?? PORTADAS[0][0]}"]`).checked = true;
    oculta.setAttribute('aria-checked', String(ficha.oculta));
    amigos.setAttribute('aria-checked', String(ficha.amigos));
    ver.href = '#u/' + ficha.alias;
    ver.hidden = ficha.oculta;
  }
  // Una acción: bloquea, guarda, y deja al día lo que ya está pintado en el resto de la web.
  async function hacer(nombre, accion, cuerpo, hecho) {
    avisar(nombre, '');
    bloquear(true);
    let bien = false;
    try {
      const d = await pedirArena('ficha/' + accion, { cuerpo: await cuerpo() });
      olvidarFicha();
      const suya = usuario.datos?.ficha;
      if (suya) {
        const portada = d.imagen ?? (d.ficha.portada === 'propia' ? suya.portada : `/ui/${d.ficha.portada ?? PORTADAS[0][0]}.webp`);
        Object.assign(suya, { alias: d.ficha.alias, frase: d.ficha.frase, portada, ...(d.ficha.pais && { pais: d.ficha.pais }) });
      }
      if (signal.aborted) return;
      pintar(d.ficha, d.imagen);
      avisar(nombre, hecho);
      bien = true;
    } catch (e) {
      if (signal.aborted) return;
      avisar(nombre, mensaje(e.codigo), true);
    }
    bloquear(false);
    return bien;
  }

  async function cargar() {
    reintentar.hidden = true;
    avisar('ficha', '');
    try {
      const d = await pedirArena('ficha', { signal, espera: 25000 });
      pintar(d.ficha, d.jugador.portada);
      bloquear(false);
    } catch {
      if (signal.aborted) return;
      reintentar.hidden = false;
      avisar('ficha', 'No se pudo cargar tu ficha. Vuelve a intentarlo en un momento.', true);
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { alias, frase, pais } = Object.fromEntries(new FormData(form));
    // La frase solo se manda si la has tocado: la del fundador sale sola mientras no escriba otra.
    const cuerpo = { alias, pais: pais || null, ...(frase !== actual.frase && { frase }) };
    if (!(await hacer('ficha', 'guardar', async () => cuerpo, 'Ficha guardada.')) && !signal.aborted) form.elements.alias.focus();
    else guardar.focus();
  });
  galeria.addEventListener('change', async (e) => {
    const { value } = e.target;
    if (value !== 'propia' && !(await hacer('portada', 'guardar', async () => ({ portada: value }), 'Portada cambiada.')) && actual) pintar(actual);
  });
  archivo.onchange = () => {
    const imagen = archivo.files[0];
    archivo.value = '';
    if (imagen) hacer('portada', 'portada', async () => ({ imagen: await recortarA(imagen, 1600, 400) }), 'Portada cambiada.');
  };
  oculta.onclick = () => {
    const si = oculta.getAttribute('aria-checked') !== 'true';
    hacer('oculta', 'guardar', async () => ({ oculta: si }), si ? 'Tu perfil ya no lo ve nadie más.' : 'Tu perfil vuelve a ser público.');
  };
  amigos.onclick = () => {
    const si = amigos.getAttribute('aria-checked') !== 'true';
    hacer('oculta', 'guardar', async () => ({ amigos: si }), si ? 'Tus amigos salen en tu perfil.' : 'Tus amigos ya no salen en tu perfil.');
  };
  reintentar.onclick = cargar;
  cargar();
}
