// La pestaña Perfil de Configuración (#configuracion): tu nombre, tu foto y tus redes.
// Datos y acciones: /api/arena/ajustes (src/ajustes.js).
import { pedirArena } from './api.js';
import { dialogoForm, esc, fila, mensajes } from './base.js';
import { recortar } from './imagen.js';
import { nombreRed } from './redes.js';

const LADO_FOTO = 512;
const NOMBRE = /^[A-Za-z0-9_.-]{3,20}$/; // la misma regla que src/ajustes.js
const REGLA_NOMBRE = 'De 3 a 20 letras o números. También valen el punto, el guion y el guion bajo, pero no los espacios ni los acentos.';
// Redes del perfil público y su dominio, para decir qué enlace se espera.
const REDES = { twitch: 'twitch.tv', youtube: 'youtube.com', x: 'x.com', tiktok: 'tiktok.com', instagram: 'instagram.com' };
const mensaje = mensajes({
  nick_invalido: REGLA_NOMBRE,
  nick_ocupado: 'Ese nombre ya lo usa otro jugador. Prueba con otro.',
  demasiados_intentos: 'Has hecho muchos cambios seguidos. Espera un minuto y vuelve a probar.',
  falta_nombre: 'Antes cambia tu nombre de jugador: el que tienes lleva espacios o acentos, o ya lo usa otro. Después vuelve a poner la foto.',
  imagen_grande: 'La imagen pesa demasiado. Prueba con otra.',
  imagen_invalida: 'No se pudo leer esa imagen. Prueba con un PNG, un JPG o un WebP.',
});

const avisosDe = '<p class="va-aj-aviso" role="status"></p><p class="va-aj-error" role="alert"></p>';

export const filasPerfil = () =>
  `<div data-aj="nombre">${fila('Nombre de jugador', 'El que ven los demás en tu perfil, en tu equipo y en las partidas.', '<button type="button" class="va-btn" data-aj-nombre>Cambiar nombre</button>')}${avisosDe}</div>
  <div data-aj="foto">${fila(
    'Foto',
    'Se recorta en cuadrado. Vale un PNG, un JPG o un WebP.',
    `<div class="va-aj-botones"><button type="button" class="va-btn" data-aj-quitar hidden>Quitar foto</button>
      <label class="va-btn va-me-archivo">Cambiar foto<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif"></label></div>`,
  )}${avisosDe}</div>`;
export const formRedes = () => `<h2>Redes</h2><p>Se enseñan en tu perfil público de VANTS. Escribe tu usuario o pega el enlace.</p>
  <section><form class="va-aj-form" aria-label="Redes" data-aj="redes" novalidate>
    <fieldset disabled>${Object.keys(REDES)
      .map(
        (red) => `<label class="va-jg-campo"><span>${nombreRed(red)}</span>
        <input name="${red}" maxlength="120" placeholder="Tu usuario" autocomplete="off" autocapitalize="none" spellcheck="false"></label>`,
      )
      .join('')}</fieldset>
    ${avisosDe}
    <div class="va-aj-botones"><button type="submit" class="va-btn va-accent" disabled>Guardar redes</button>
      <button type="button" class="va-btn" data-aj-reintentar hidden>Reintentar</button></div>
  </form></section>`;

export function activarAjustes(el, usuario, signal) {
  const parte = (nombre) => el.querySelector(`[data-aj="${nombre}"]`);
  const form = parte('redes');
  const campos = form.querySelector('fieldset');
  const guardarRedes = form.querySelector('[type="submit"]');
  const reintentar = form.querySelector('[data-aj-reintentar]');
  const quitarFoto = el.querySelector('[data-aj-quitar]');

  function avisar(nombre, texto, error = false) {
    parte(nombre).querySelector('.va-aj-aviso').textContent = error ? '' : texto;
    parte(nombre).querySelector('.va-aj-error').textContent = error ? texto : '';
  }

  // El cambio se ve en toda la web sin recargar: en esta página, en el menú y el perfil (que leen `usuario`) y en
  // la barra lateral y la cabecera, que pinta arena-sesion.js.
  function actualizar(cambios) {
    Object.assign(usuario, cambios);
    if (usuario.datos?.jugador) Object.assign(usuario.datos.jugador, cambios);
    window.dispatchEvent(new CustomEvent('arena:jugador', { detail: cambios }));
    if (signal.aborted) return;
    const persona = el.querySelector('.va-profile .va-person');
    persona.querySelector('h2').textContent = usuario.nick;
    persona.querySelector('img').src = usuario.foto || '/ui/vants-emblema-v.png';
  }

  function pintarRedes(redes) {
    for (const red of Object.keys(REDES)) form.elements[red].value = redes[red] ?? '';
  }

  async function cargar() {
    reintentar.hidden = true;
    avisar('redes', '');
    let d = null;
    try {
      d = await pedirArena('ajustes', { signal });
    } catch {
      if (signal.aborted) return;
    }
    quitarFoto.hidden = d?.fotoPropia !== true;
    // Sin haberlas leído no se pueden guardar: se borrarían las que tenías.
    campos.disabled = guardarRedes.disabled = !d?.redes;
    if (d?.redes) return pintarRedes(d.redes);
    reintentar.hidden = false;
    avisar('redes', 'No se pudieron cargar tus redes. Vuelve a intentarlo en un momento.', true);
  }

  function cambiarNombre() {
    avisar('nombre', '');
    dialogoForm({
      id: 'va-aj-nombre',
      titulo: 'Cambiar nombre',
      cuerpo: `<label class="va-jg-campo"><span>Nombre de jugador</span>
        <input name="nombre" value="${esc(usuario.nick)}" maxlength="20" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="va-aj-regla" required></label>
        <p id="va-aj-regla">${REGLA_NOMBRE}</p>`,
      boton: 'Guardar',
      cancelar: 'Cancelar',
      valido: ({ nombre }) => NOMBRE.test(nombre.trim()) && nombre.trim() !== usuario.nick,
      mensaje,
      async hacer({ nombre }) {
        const d = await pedirArena('ajustes/nombre', { cuerpo: { nombre } });
        actualizar({ nick: d.nombre });
        if (!signal.aborted) avisar('nombre', 'Nombre cambiado.');
      },
    });
  }

  async function guardarFoto(cuerpo, hecho) {
    const botones = parte('foto').querySelectorAll('button, input');
    avisar('foto', '');
    for (const b of botones) b.disabled = true;
    try {
      const d = await pedirArena('ajustes/foto', { cuerpo: await cuerpo() });
      actualizar({ foto: d.foto });
      quitarFoto.hidden = !d.fotoPropia;
      avisar('foto', hecho);
    } catch (e) {
      avisar('foto', mensaje(e.codigo), true);
    }
    for (const b of botones) b.disabled = false;
    parte('foto').querySelector('input').focus();
  }

  el.querySelector('[data-aj-nombre]').onclick = cambiarNombre;
  quitarFoto.onclick = () => guardarFoto(async () => ({ quitar: true }), 'Foto quitada.');
  parte('foto').querySelector('input').onchange = (e) => {
    const archivo = e.target.files[0];
    e.target.value = '';
    if (archivo) guardarFoto(async () => ({ imagen: await recortar(archivo, LADO_FOTO) }), 'Foto cambiada.');
  };
  reintentar.onclick = cargar;
  form.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const redes = Object.fromEntries(new FormData(form));
    avisar('redes', '');
    campos.disabled = guardarRedes.disabled = true;
    let foco = guardarRedes;
    try {
      pintarRedes((await pedirArena('ajustes/redes', { cuerpo: { redes } })).redes);
      avisar('redes', 'Redes guardadas.');
    } catch (error) {
      const mala = error.codigo === 'red_invalida' && form.elements[error.datos?.red];
      if (mala) {
        foco = mala;
        mala.setAttribute('aria-invalid', 'true');
      }
      avisar('redes', mala ? `${nombreRed(mala.name)}: escribe tu usuario o un enlace de ${REDES[mala.name]}.` : mensaje(error.codigo), true);
    }
    campos.disabled = guardarRedes.disabled = false;
    foco.focus();
  });
  cargar();
}
