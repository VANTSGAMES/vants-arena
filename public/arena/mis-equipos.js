// La pestaña «Mis equipos» (#equipos?mios): crear un equipo, unirse con un código y llevar el tuyo (invitar,
// código nuevo, logo, retirar jugadores, salir o disolver) sin salir de Arena.
// Datos y acciones: /api/arena/mis-equipos (src/mis-equipos.js); cada acción devuelve la lista ya actualizada.
import { pedirArena } from './api.js';
import { dialogoForm, esc, icono } from './base.js';
import { JUEGOS, nombreJuego } from './juegos.js';

const PLAZAS = 10;
const LADO_LOGO = 256;
const REGIONES = ['LATAM', 'LATAM Norte', 'LATAM Sur', 'Norteamérica', 'Europa', 'Internacional'];
const ERRORES = {
  nombre_invalido: 'El nombre tiene que tener entre 2 y 32 caracteres.',
  tag_invalido: 'La etiqueta son de 2 a 4 letras o números, sin espacios.',
  juego_invalido: 'Elige un juego de la lista.',
  ya_tienes_equipo: 'Ya estás en un equipo de ese juego. Sal de él antes de entrar en otro.',
  nombre_en_uso: 'Ya hay un equipo con ese nombre. Prueba con otro.',
  codigo_invalido: 'El código son 8 letras o números.',
  codigo_no_existe: 'Ese código no existe o el capitán lo ha cambiado. Pídele el nuevo.',
  ya_eres_miembro: 'Ya estás en ese equipo.',
  equipo_lleno: `Ese equipo ya tiene sus ${PLAZAS} jugadores.`,
  equipo_no_existe: 'Ese equipo ya no existe.',
  no_eres_miembro: 'Ya no estás en ese equipo.',
  solo_capitan: 'Solo el capitán puede hacerlo.',
  jugador_no_encontrado: 'Ese jugador ya no está en el equipo.',
  imagen_grande: 'La imagen pesa demasiado. Prueba con otra.',
  imagen_invalida: 'No se pudo leer esa imagen. Prueba con un PNG, un JPG o un WebP.',
  sin_sesion: 'Tu sesión ha caducado. Vuelve a entrar.',
};
const mensaje = (codigo) => (Object.hasOwn(ERRORES, codigo ?? '') ? ERRORES[codigo] : 'No se pudo hacer. Inténtalo de nuevo en un momento.');

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const fechaMes = (iso) => {
  const d = new Date(String(iso).replace(' ', 'T') + 'Z');
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es', { month: 'short', year: 'numeric' }).replace('.', '');
};
export const CODIGO = /^[A-Za-z0-9]{8}$/;

// Recorte cuadrado y centrado de la imagen elegida, como texto: es lo único que sale del dispositivo.
async function recortar(archivo) {
  let imagen;
  try {
    imagen = await createImageBitmap(archivo);
  } catch {
    throw Object.assign(new Error('imagen'), { codigo: 'imagen_invalida' });
  }
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = LADO_LOGO;
  const lado = Math.min(imagen.width, imagen.height);
  lienzo.getContext('2d').drawImage(imagen, (imagen.width - lado) / 2, (imagen.height - lado) / 2, lado, lado, 0, 0, LADO_LOGO, LADO_LOGO);
  imagen.close();
  const webp = lienzo.toDataURL('image/webp', 0.88);
  return webp.startsWith('data:image/webp') ? webp : lienzo.toDataURL('image/png');
}

function jugador(m) {
  const nivel = m.nivel ? `<span class="va-rk-nivel" data-nivel="${m.nivel}" title="Nivel ${m.nivel} de FACEIT"><span class="va-rk-oculto">Nivel </span>${m.nivel}</span>` : '';
  const desde = m.unido ? fechaMes(m.unido) : '';
  return `<li>
    <span class="va-me-avatar">${m.avatar ? `<img src="${esc(m.avatar)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : icono('usuario')}</span>
    <span class="va-me-quien">${nivel}<b>${esc(m.nick)}</b>${m.yo ? '<em>Tú</em>' : ''}<small>${m.rol === 'capitan' ? 'Capitán' : 'Jugador'}${desde ? ` · desde ${esc(desde)}` : ''}</small></span>
    ${m.id ? `<button type="button" class="va-me-retirar" data-accion="expulsar" data-id="${esc(m.id)}" aria-label="Retirar a ${esc(m.nick)}">${icono('cerrar')}<span>Retirar</span></button>` : ''}
  </li>`;
}

function ficha(e) {
  const meta = [e.juego ? esc(nombreJuego(e.juego)) : '', e.region ? esc(e.region) : ''].filter(Boolean).join(' · ');
  const solo = e.miembros.length === 1;
  return `<li><article class="va-me-equipo" data-slug="${esc(e.slug)}" tabindex="-1" aria-label="${esc(e.nombre)}">
    <div class="va-me-cabeza">
      <span class="va-me-logo">${e.logo ? `<img src="${esc(e.logo)}" alt="">` : `<span aria-hidden="true">${esc(e.tag || e.nombre.slice(0, 2).toUpperCase())}</span>`}</span>
      <div class="va-me-nombre"><h3><span>${esc(e.nombre)}</span>${e.tag ? ` <span class="va-eq-tag">${esc(e.tag)}</span>` : ''}</h3>${meta ? `<p class="va-eq-meta">${meta}</p>` : ''}</div>
      <span class="va-tn-chip"${e.capitan ? ' data-estado="confirmado"' : ''}>${e.capitan ? 'Capitán' : 'Jugador'}</span>
    </div>
    ${
      e.capitan
        ? `<div class="va-me-invitar">
        <div><h4>Invita a tu equipo</h4><p>Quien tenga este código entra directo. Pásalo por privado.</p></div>
        <strong class="va-me-codigo">${esc(e.codigo ?? '—')}</strong>
        <div class="va-me-botones">
          <button type="button" class="va-btn" data-copiar="codigo">Copiar código</button>
          <button type="button" class="va-btn" data-copiar="enlace">Copiar enlace</button>
          <button type="button" class="va-btn" data-accion="codigo">Cambiar código</button>
        </div>
      </div>`
        : ''
    }
    <div class="va-me-lista"><h4>Plantilla <small>${plural(e.miembros.length, 'jugador', 'jugadores')} de ${PLAZAS}</small></h4>
      <ul class="va-me-plantilla">${e.miembros.map(jugador).join('')}</ul></div>
    <p class="va-me-aviso" role="status"></p><p class="va-me-error" role="alert"></p>
    <div class="va-me-pie">
      ${
        e.capitan
          ? `<label class="va-btn va-me-archivo">Cambiar logo<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif"></label>
        ${e.logo ? '<button type="button" class="va-btn" data-accion="quitar-logo">Quitar logo</button>' : ''}`
          : ''
      }
      <button type="button" class="va-btn va-me-salir" data-accion="salir">${icono('salir')}${solo ? 'Disolver equipo' : 'Salir del equipo'}</button>
    </div>
  </article></li>`;
}

// `mostrar()` abre la pestaña «Mis equipos» (la llama después de crear o unirse desde otra parte).
export function misEquipos(usuario, signal, mostrar) {
  let equipos = null; // null: sin cargar
  let fallo = '';
  let panel = null;

  function pintar() {
    if (!panel || signal.aborted) return;
    if (fallo) {
      panel.innerHTML = `<div class="va-me-vacio" role="alert"><h2>No se pudieron cargar tus equipos</h2><p>${esc(fallo)}</p>
        <button type="button" class="va-rk-secundario" data-reintentar>Reintentar</button></div>`;
    } else if (!equipos) {
      panel.innerHTML = '<div class="va-rk-esqueleto va-me-esqueleto" aria-hidden="true"><span></span></div><p class="va-rk-oculto" role="status">Cargando tus equipos…</p>';
    } else if (!equipos.length) {
      panel.innerHTML = `<div class="va-me-vacio"><h2>Todavía no tienes equipo</h2>
        <p>Crea el tuyo e invita a tus compañeros, o entra en el de un amigo con su código.</p>
        <div class="va-me-botones"><button type="button" class="va-rk-cta" data-crear>Crear equipo</button>
          <button type="button" class="va-rk-secundario" data-unirse>Unirme con un código</button></div></div>`;
    } else {
      panel.innerHTML = `<ul class="va-me-equipos">${equipos.map(ficha).join('')}</ul>
        <p class="va-me-otro">Puedes estar en un equipo por juego. <button type="button" class="va-jg-enlace" data-unirse>Unirme con un código</button></p>`;
    }
  }

  async function cargar() {
    fallo = '';
    equipos = null;
    pintar();
    try {
      guardar((await pedirArena('mis-equipos', { signal })).equipos);
    } catch (e) {
      if (signal.aborted) return;
      fallo = e.codigo === 'sin_sesion' ? ERRORES.sin_sesion : 'Vuelve a intentarlo en un momento.';
    }
    pintar();
  }

  // El perfil y el menú leen los equipos de `usuario.datos`, que se carga una vez por visita.
  function guardar(lista) {
    equipos = lista;
    if (usuario.datos) {
      usuario.datos.equipos = lista.map(({ slug, nombre, tag, juego, region, logo, capitan, miembros }) => ({
        slug, nombre, tag, juego, region, logo, rol: capitan ? 'capitan' : 'jugador', unido: miembros.find((m) => m.yo)?.unido ?? null,
      }));
    }
  }

  const tarjeta = (slug) => [...(panel?.querySelectorAll('.va-me-equipo') ?? [])].find((t) => t.dataset.slug === slug);

  // Mensaje dentro de la ficha del equipo. Tras repintar se espera un momento para que el lector de pantalla lo lea.
  function avisar(slug, texto, error = false) {
    setTimeout(() => {
      const t = tarjeta(slug);
      if (!t) return;
      t.querySelector('.va-me-aviso').textContent = error ? '' : texto;
      t.querySelector('.va-me-error').textContent = error ? texto : '';
    }, 60);
  }

  async function hacer(accion, cuerpo) {
    const d = await pedirArena('mis-equipos/' + accion, { cuerpo });
    if (signal.aborted) return d;
    if (Array.isArray(d.equipos)) {
      guardar(d.equipos);
      pintar();
    } else await cargar(); // se hizo, pero la lista no llegó: se vuelve a pedir
    return d;
  }

  function enfocar(slug, accion) {
    const t = tarjeta(slug);
    (t?.querySelector(`[data-accion="${accion}"]`) ?? t)?.focus();
  }

  function crear() {
    const opciones = (pares, elegida) => pares.map(([v, n]) => `<option value="${esc(v)}"${v === elegida ? ' selected' : ''}>${esc(n)}</option>`).join('');
    return dialogoForm({
      id: 'va-me-crear',
      titulo: 'Crear equipo',
      cuerpo: `<p>Serás el capitán. Al crearlo te damos un código para invitar a tus compañeros.</p>
        <label class="va-jg-campo"><span>Nombre del equipo</span><input name="nombre" minlength="2" maxlength="32" autocomplete="off" required></label>
        <label class="va-jg-campo"><span>Etiqueta (2 a 4 letras o números)</span><input name="tag" minlength="2" maxlength="4" pattern="[A-Za-z0-9]{2,4}" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label>
        <label class="va-jg-campo"><span>Juego</span><select name="juego">${opciones(Object.entries(JUEGOS), 'cs2')}</select></label>
        <label class="va-jg-campo"><span>Región</span><select name="region">${opciones(REGIONES.map((r) => [r, r]), 'LATAM')}</select></label>`,
      boton: 'Crear equipo',
      mensaje,
      async hacer(campos) {
        const d = await hacer('crear', campos);
        mostrar();
        enfocar(d.slug);
        avisar(d.slug, 'Equipo creado. Pasa el código a tus compañeros para que entren.');
      },
    });
  }

  function unirse(codigo = '') {
    return dialogoForm({
      id: 'va-me-unirse',
      titulo: 'Unirme con un código',
      cuerpo: `<p>${codigo ? 'Te han invitado a un equipo de VANTS. Pulsa Unirme para entrar.' : 'Escribe el código que te ha pasado el capitán.'}</p>
        <label class="va-jg-campo"><span>Código de invitación</span><input name="codigo" value="${esc(codigo.toUpperCase())}" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label>`,
      boton: 'Unirme',
      mensaje,
      async hacer(campos) {
        const d = await hacer('unirse', campos);
        mostrar();
        enfocar(d.slug);
        avisar(d.slug, 'Ya estás en el equipo.');
      },
    });
  }

  function confirmar(slug, accion, cuerpo, { titulo, detalle, boton, escribir, hecho }) {
    dialogoForm({
      id: 'va-me-confirmar',
      titulo,
      cuerpo: `<p>${detalle}</p>${escribir ? `<label class="va-jg-campo"><span>Escribe ${esc(escribir)} para confirmar</span><input name="prueba" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label>` : ''}`,
      boton,
      cancelar: 'Cancelar',
      peligro: true,
      valido: escribir ? (campos) => campos.prueba.trim().toLowerCase() === escribir.toLowerCase() : undefined,
      mensaje,
      async hacer() {
        await hacer(accion, cuerpo);
        enfocar(slug, accion);
        if (hecho) avisar(slug, hecho);
      },
    });
  }

  function salir(e) {
    if (e.miembros.length === 1) {
      return confirmar(e.slug, 'salir', { slug: e.slug }, {
        titulo: `Disolver ${e.nombre}`,
        detalle: 'Eres el único jugador: al salir, el equipo se borra para siempre, con su logo, su código y su ficha en VANTS.',
        escribir: e.tag || e.nombre,
        boton: 'Disolver equipo',
      });
    }
    const relevo = e.capitan ? ' Eres el capitán: el puesto pasa al jugador que lleva más tiempo en el equipo.' : '';
    return confirmar(e.slug, 'salir', { slug: e.slug }, {
      titulo: `Salir de ${e.nombre}`,
      detalle: `Para volver necesitarás otra vez el código del equipo.${relevo}`,
      boton: 'Salir del equipo',
    });
  }

  async function logo(slug, cuerpo, hecho) {
    avisar(slug, '');
    try {
      await hacer('logo', { slug, ...(await cuerpo()) });
      enfocar(slug);
      avisar(slug, hecho);
    } catch (e) {
      avisar(slug, mensaje(e.codigo), true);
    }
  }

  async function copiar(e, que) {
    const valor = que === 'codigo' ? e.codigo : `${location.origin}/#equipos?codigo=${e.codigo}`;
    try {
      await navigator.clipboard.writeText(valor);
      avisar(e.slug, que === 'codigo' ? 'Código copiado.' : 'Enlace copiado.');
    } catch {
      avisar(e.slug, `Cópialo a mano: ${valor}`);
    }
  }

  function alPulsar(ev) {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-reintentar')) return cargar();
    if (b.hasAttribute('data-crear')) return crear();
    if (b.hasAttribute('data-unirse')) return unirse();
    const e = equipos?.find((x) => x.slug === b.closest('.va-me-equipo')?.dataset.slug);
    if (!e) return;
    if (b.dataset.copiar) return copiar(e, b.dataset.copiar);
    switch (b.dataset.accion) {
      case 'codigo':
        return confirmar(e.slug, 'codigo', { slug: e.slug }, {
          titulo: 'Cambiar código',
          detalle: 'El código y los enlaces que ya hayas repartido dejan de servir. Los jugadores que están en el equipo siguen dentro.',
          boton: 'Cambiar código',
          hecho: 'Código nuevo listo para compartir.',
        });
      case 'expulsar': {
        const m = e.miembros.find((x) => x.id === b.dataset.id);
        return m && confirmar(e.slug, 'expulsar', { slug: e.slug, id: m.id }, {
          titulo: `Retirar a ${m.nick}`,
          detalle: `${esc(m.nick)} sale del equipo y recibe un aviso. Si tiene el código puede volver a entrar: cámbialo si no quieres que lo haga.`,
          boton: 'Retirar',
          hecho: `${m.nick} ya no está en el equipo.`,
        });
      }
      case 'quitar-logo':
        return logo(e.slug, async () => ({ quitar: true }), 'Logo quitado.');
      case 'salir':
        return salir(e);
    }
  }

  function alElegir(ev) {
    const archivo = ev.target.matches('.va-me-archivo input') && ev.target.files[0];
    if (!archivo) return;
    const slug = ev.target.closest('.va-me-equipo').dataset.slug;
    ev.target.value = '';
    logo(slug, async () => ({ imagen: await recortar(archivo) }), 'Logo actualizado.');
  }

  return {
    crear,
    unirse,
    montar(destino) {
      panel = destino;
      panel.addEventListener('click', alPulsar);
      panel.addEventListener('change', alElegir);
      if (equipos) pintar();
      else cargar();
    },
    desmontar() {
      panel = null;
    },
  };
}
