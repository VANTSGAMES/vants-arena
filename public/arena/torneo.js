// La ficha de un torneo dentro de Arena (#torneos?<slug>): datos, equipos, cuadro y partidos (/api/arena/torneos/<slug>) e
// inscripción y el check-in (/api/arena/competir). Quien organiza tiene además su pestaña (organizar.js). La abre torneos.js. Se comparte como /torneos/<slug>, que lleva aquí.
import { pedirArena } from './api.js';
import { entrarYVolver, esc, icono, mensajes } from './base.js';
import { gestos, plazaReservada } from './gestos.js';
import { DISCORD } from './ciudad.js';
import { arteJuego, nombreJuego } from './juegos.js';
import { panelOrganizar } from './organizar.js';
import { logoRed } from './redes.js';
import { ARTE, dinero, ESTADO, INSCRIPCION, ICONOS, RONDAS, trazo, vacio } from './torneos-piezas.js';

const PESTANAS = [
  ['resumen', 'Resumen'],
  ['cuadro', 'Cuadro'],
  ['partidos', 'Partidos'],
];
// Los pasos de un torneo. El check-in abre una hora antes de empezar (src/organizar.js).
const FASES = ['Inscripción', 'Check-in', 'Cuadro', 'Campeón'];
const HORA_MS = 36e5;
const checkinAbierto = (t) => t.estado === 'upcoming' && Date.parse(t.empieza) - HORA_MS <= Date.now();
const faseDe = (t) => (['archive', 'finished'].includes(t.estado) ? 3 : t.estado !== 'upcoming' ? 2 : checkinAbierto(t) ? 1 : 0);
const EN_PARTIDO = { live: 'En directo', upcoming: 'Por jugar', finished: 'Terminado' };
const CUANDO = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
const HORA = new Intl.DateTimeFormat('es-ES', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
const CORTO = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const mensaje = mensajes({
  equipo_invalido: 'Escribe el nombre del equipo: de 3 a 32 letras, sin < ni >.',
  tag_invalido: 'La etiqueta es de 2 a 4 letras o números.',
  capitan_invalido: 'Escribe el nick del capitán en el juego.',
  equipo_ya_inscrito: 'Ya hay un equipo con ese nombre en este torneo.',
  ya_inscrito: 'Ya tienes un equipo inscrito en este torneo.',
  inscripciones_cerradas: 'Las inscripciones de este torneo ya están cerradas.',
  asistencia_cerrada: 'El check-in todavía no está abierto.',
  torneo_empezado: 'El cuadro ya está sorteado.',
  sin_plaza: 'Tu equipo no tiene plaza en este torneo.',
  torneo_lleno: 'No quedan plazas en este torneo.',
  torneo_no_existe: 'Este torneo ya no está publicado.',
  torneo_en_revision: 'Este torneo todavía no está publicado.',
  cuenta_bloqueada_anticheat: 'Tu cuenta está bloqueada y no puede inscribirse. Si crees que es un error, escribe a soporte.',
  demasiados_intentos: 'Demasiados intentos seguidos. Espera un minuto y vuelve a probar.',
  servicio_no_disponible: 'No ha llegado la respuesta. Recarga la página antes de volver a enviarla: puede que ya estés inscrito.',
});

const equipoCon = ({ equipo, tag }) => esc(equipo ?? 'Tu equipo') + (tag ? ` [${esc(tag)}]` : '');

// Con un paso ya hecho, el de ahora y los que faltan.
const fases = (t) => `<ol class="va-td-fases" aria-label="Pasos del torneo">${FASES.map((nombre, i) => {
  const ahora = faseDe(t);
  return `<li ${i < ahora ? 'data-hecho' : i === ahora ? 'aria-current="step"' : ''}><b>${i + 1}</b> ${nombre}${i < ahora ? '<span class="va-rk-oculto"> (hecho)</span>' : ''}</li>`;
}).join('')}</ol>`;
function campeon({ cuadro: llaves }) {
  const final = llaves?.find((l) => l.ronda === 'f' && l.ganador);
  return final ? `<div class="va-td-campeon">${trazo(ICONOS.trofeo)}<p><small>Campeón</small><strong>${esc(final[final.ganador])}</strong></p></div>` : '';
}

// Las reglas se escriben en texto corrido: un bloque por apartado, con su título y una línea por regla que empieza con «•».
const reglas = (texto) => texto.split(/\n\s*\n/).map((bloque) => {
  const lineas = bloque.split('\n').map((l) => l.trim()).filter(Boolean);
  const puntos = lineas.filter((l) => l.startsWith('•'));
  const sueltas = lineas.filter((l) => !l.startsWith('•')).map((l) => (puntos.length ? `<h3>${esc(l)}</h3>` : `<p>${esc(l)}</p>`));
  return sueltas.join('') + (puntos.length ? `<ul>${puntos.map((l) => `<li>${esc(l.slice(1).trim())}</li>`).join('')}</ul>` : '');
}).join('');

function datos({ torneo: t, equipos }) {
  const lista = [
    ['Empieza', t.empieza ? CUANDO.format(new Date(t.empieza)) : 'Fecha por anunciar'],
    ['Premio', t.premio ? dinero(t.premio.valor, t.premio.moneda) : 'Sin premio en metálico'],
    ['Plazas', t.plazas ? `${equipos.length} de ${t.plazas}` : `${equipos.length} ${equipos.length === 1 ? 'equipo' : 'equipos'}`],
    ['Inscripción', t.cuota > 0 ? dinero(t.cuota, t.premio?.moneda ?? 'USD') : 'Gratis'],
    ['Formato', t.formato && esc(t.formato)],
    ['Región', t.region && esc(t.region)],
    ['Se juega', t.modalidad === 'lan' ? 'Presencial' : 'Online'],
  ].filter(([, v]) => v);
  return `<dl class="va-td-datos">${lista.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}

// Quien juega este torneo y emite con una difusión abierta (difusion.js).
const directos = ({ directos: lista }) =>
  lista?.length
    ? `<h2>En directo</h2><ul class="va-td-directos">${lista
        .map((c) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener">${logoRed(c.plataforma)}<span><b>${esc(c.canal)}</b><small>${esc(c.equipo ?? '')}</small></span>${c.espectadores != null ? `<small>${c.espectadores} ${c.espectadores === 1 ? 'espectador' : 'espectadores'}</small>` : ''}</a></li>`)
        .join('')}</ul>`
    : '';

function resumen(d) {
  return `<div class="va-td-columnas"><div>
      ${directos(d)}
      ${datos(d)}
      ${d.torneo.descripcion ? `<h2>Sobre el torneo</h2><p class="va-td-texto">${esc(d.torneo.descripcion)}</p>` : ''}
      <h2>Equipos confirmados</h2>
      ${d.equipos.length
        ? `<ul class="va-td-equipos">${d.equipos.map((e) => `<li>${e.tag ? `<span>${esc(e.tag)}</span>` : ''} <b>${esc(e.nombre)}</b>${e.listo ? '<em>Listo</em>' : ''}</li>`).join('')}</ul>`
        : '<p class="va-td-nota">Todavía no hay ningún equipo confirmado.</p>'}
      ${d.pendientes ? `<p class="va-td-nota">${d.pendientes === 1 ? '1 equipo espera' : d.pendientes + ' equipos esperan'} la confirmación de la organización.</p>` : ''}
      ${d.torneo.reglas ? `<h2>Reglas</h2><div class="va-td-reglas">${reglas(d.torneo.reglas)}</div>` : ''}
    </div>
    <aside><h2>Inscripción</h2><div class="va-td-caja" data-inscripcion></div></aside></div>`;
}

const lado = (nombre, puntos, gana) =>
  `<div ${gana ? 'data-gana' : ''}><span>${nombre ? esc(nombre) : 'Por decidir'}${gana ? '<span class="va-rk-oculto"> (gana)</span>' : ''}</span> <b>${puntos ?? '–'}</b></div>`;

function cuadro({ cuadro: llaves }) {
  if (!llaves) return vacio('No se pudo cargar el cuadro', 'Vuelve a intentarlo en un momento.', '<button type="button" class="va-rk-secundario" data-reintentar>Reintentar</button>', 'alert');
  if (!llaves.length) return vacio('El cuadro todavía no está hecho', 'Sale cuando se cierran las inscripciones y la organización confirma los equipos.');
  const presentes = Object.keys(RONDAS).filter((r) => llaves.some((l) => l.ronda === r));
  return `<div class="va-td-cuadro" tabindex="0" role="group" aria-label="Cuadro del torneo">${presentes
    .map(
      (r) => `<div class="va-td-ronda"><h2>${RONDAS[r]}</h2><ul>${llaves
        .filter((l) => l.ronda === r)
        .map((l) => `<li data-estado="${l.estado}">${l.estado === 'en_curso' ? '<em>En juego</em>' : ''}${lado(l.a, l.puntosA, l.ganador === 'a')}${lado(l.b, l.puntosB, l.ganador === 'b')}</li>`)
        .join('')}</ul></div>`,
    )
    .join('')}</div>`;
}

function partidos({ partidos: lista }) {
  if (!lista) return vacio('No se pudieron cargar los partidos', 'Vuelve a intentarlo en un momento.', '<button type="button" class="va-rk-secundario" data-reintentar>Reintentar</button>', 'alert');
  if (!lista.length) return vacio('Todavía no hay partidos', 'Aquí saldrán con su hora y su resultado.');
  return `<ul class="va-td-partidos">${lista
    .map(
      (p) => `<li><span class="va-tn-chip" data-estado="${p.estado === 'live' ? 'ongoing' : p.estado}">${EN_PARTIDO[p.estado] ?? ''}</span>
        <span><b>${esc(p.a)}</b> <span>${p.puntosA != null && p.puntosB != null ? `${p.puntosA} – ${p.puntosB}` : 'contra'}</span> <b>${esc(p.b)}</b></span>
        <small>${[p.empieza && CORTO.format(new Date(p.empieza)), p.mejorDe > 1 && 'Mejor de ' + p.mejorDe].filter(Boolean).join(' · ')}</small></li>`,
    )
    .join('')}</ul>`;
}

export function torneo(page, usuario, signal, slug) {
  const gesto = gestos(signal);
  let d = null;
  let competir = null; // tus inscripciones y tus equipos; null hasta que lleguen
  let actual = 'resumen';
  page.innerHTML = `<section class="va-tn va-td"><a class="va-td-volver" href="#torneos">${icono('volver')}Todos los torneos</a>
    <div data-ficha><h1 class="va-rk-oculto">Torneo</h1><div class="va-rk-esqueleto va-tn-esqueleto" aria-hidden="true"><span></span></div><p class="va-rk-oculto" role="status">Cargando el torneo…</p></div></section>`;
  const ficha = page.querySelector('[data-ficha]');
  const abierto = () => d.torneo.estado === 'upcoming';
  const lleno = () => d.torneo.plazas && d.equipos.length >= d.torneo.plazas;

  const organiza = usuario.datos?.organiza === true;
  const pestanas = organiza ? [...PESTANAS, ['organizar', 'Organizar']] : PESTANAS;

  // La portada y los pasos: cambian con el torneo sin tocar lo que se está haciendo debajo.
  function cabecera() {
    const t = d.torneo;
    const arte = t.logo || (ARTE[t.juego] ?? arteJuego(t.juego));
    const [estado, clase] = ESTADO[t.estado] ?? ['', ''];
    document.title = 'VANTS · ' + t.nombre;
    ficha.querySelector('[data-cabecera]').innerHTML = `<div class="va-td-portada">${arte ? `<img src="${esc(arte)}" alt="" decoding="async" referrerpolicy="no-referrer">` : ''}
        <div><p>${[estado && `<span class="va-tn-estado" data-estado="${clase}">${estado}</span>`, t.major && '<span class="va-tn-major">Major</span>', `<span>${esc(t.nombreJuego ?? nombreJuego(t.juego ?? 'VANTS'))}</span>`].filter(Boolean).join('')}</p>
          <h1>${esc(t.nombre)}</h1>
          <div class="va-td-botones">${abierto() ? '<button type="button" class="va-btn va-accent" data-apuntarse>Participar</button>' : ''}
            <button type="button" class="va-btn" data-compartir>${icono('link')}Compartir</button><span role="status"></span></div></div></div>
      ${fases(t)}${campeon(d)}`;
    ficha.querySelector('[data-compartir]').onclick = compartir;
    ficha.querySelector('[data-apuntarse]')?.addEventListener('click', () => {
      elegir('resumen');
      const caja = ficha.querySelector('[data-inscripcion]');
      caja.scrollIntoView({ block: 'center' });
      caja.querySelector('select, input, a, button')?.focus({ preventScroll: true });
    });
  }

  function pintar() {
    ficha.innerHTML = `<div data-cabecera></div>
      <div class="va-tn-tabs" role="tablist" aria-label="${esc(d.torneo.nombre)}">${pestanas.map(
        ([id, texto]) => `<button type="button" role="tab" id="va-td-tab-${id}" aria-controls="va-td-panel"><span>${texto}</span></button>`,
      ).join('')}</div>
      <div id="va-td-panel" class="va-td-panel" role="tabpanel"></div>`;
    cabecera();
    const botones = [...ficha.querySelectorAll('[role="tab"]')];
    botones.forEach((b, i) => {
      b.onclick = () => elegir(pestanas[i][0]);
      b.onkeydown = (e) => {
        const destino = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: pestanas.length - 1 }[e.key];
        if (destino === undefined) return;
        e.preventDefault();
        elegir(pestanas[(destino + pestanas.length) % pestanas.length][0]);
        ficha.querySelector('[aria-selected="true"]').focus();
      };
    });
    elegir(actual);
  }

  // Lo que acaba de hacer quien organiza, sin esperar a que la ficha pública (en caché un minuto) se entere.
  function alOrganizar(x) {
    if (x.estado === 'cancelled') return void (location.hash = '#torneos');
    d.torneo.estado = x.estado;
    d.torneo.empieza = x.empieza;
    d.equipos = x.equipos.filter((e) => e.estado === 'confirmado').map(({ nombre, tag, listo }) => ({ nombre, tag, listo }));
    d.pendientes = x.equipos.filter((e) => e.estado === 'pendiente').length;
    d.cuadro = x.cuadro.map((c) => ({ ...c, estado: c.ganador ? 'final' : 'pendiente' }));
    cabecera();
  }

  function elegir(id) {
    actual = id;
    for (const [otra] of pestanas) {
      const b = ficha.querySelector('#va-td-tab-' + otra);
      b.setAttribute('aria-selected', String(otra === id));
      b.tabIndex = otra === id ? 0 : -1;
    }
    const panel = ficha.querySelector('#va-td-panel');
    panel.setAttribute('aria-labelledby', 'va-td-tab-' + id);
    if (id === 'organizar') {
      const caja = document.createElement('div');
      caja.className = 'va-or';
      panel.replaceChildren(caja);
      return panelOrganizar(caja, slug, signal, alOrganizar);
    }
    panel.innerHTML = { resumen, cuadro, partidos }[id](d);
    panel.querySelector('[data-reintentar]')?.addEventListener('click', cargar);
    if (id === 'resumen') inscripcion();
  }

  async function compartir() {
    const aviso = ficha.querySelector('.va-td-botones [role="status"]');
    const enlace = location.origin + '/torneos/' + slug;
    try {
      await navigator.clipboard.writeText(enlace);
      aviso.textContent = 'Enlace copiado';
    } catch {
      aviso.textContent = enlace;
    }
  }

  function inscripcion() {
    const caja = ficha.querySelector('[data-inscripcion]');
    const aqui = (competir?.inscripciones ?? []).filter((i) => i.torneo === slug);
    const mia = aqui.find((i) => i.estado !== 'rechazado') ?? aqui[0];
    if (mia) {
      caja.innerHTML = `<p><b>${equipoCon(mia)}</b></p><p><span class="va-tn-chip" data-estado="${esc(mia.estado)}">${INSCRIPCION[mia.estado] ?? 'Enviada'}</span></p>
        <p class="va-td-nota">${mia.estado === 'pendiente' ? 'La organización confirma cada plaza. Verás aquí y en «Mis torneos» si la aceptan.' : mia.estado === 'confirmado' ? 'Tu equipo tiene plaza.' : 'La organización no ha aceptado esta inscripción.'}</p>`;
      if (mia.estado === 'confirmado' && abierto()) return asistencia(caja, mia);
      if (mia.estado !== 'rechazado' || !abierto() || lleno()) return;
      caja.insertAdjacentHTML('beforeend', '<button type="button" class="va-btn">Inscribir otro equipo</button>');
      caja.querySelector('button').onclick = () => formulario(caja);
      return;
    }
    if (!abierto()) caja.innerHTML = '<p>Las inscripciones están cerradas.</p>';
    else if (lleno()) caja.innerHTML = '<p>No quedan plazas.</p>';
    else if (!usuario.conSesion) {
      caja.innerHTML = `<p>Inscribe a tu equipo con tu cuenta de VANTS.</p><a class="va-btn va-accent" href="${esc(entrarYVolver('torneos?' + slug))}">Entra para inscribirte</a>`;
    } else if (!competir) caja.innerHTML = '<p class="va-td-nota" role="status">Cargando…</p>';
    else if (!competir.inscripciones) {
      caja.innerHTML = '<p role="alert">No se ha podido comprobar si ya estás inscrito.</p><button type="button" class="va-btn">Reintentar</button>';
      caja.querySelector('button').onclick = pedirCompetir;
    } else formulario(caja);
  }

  // El capitán dice que su equipo está y va a jugar.
  function asistencia(caja, mia) {
    const equipo = d.equipos.find((e) => e.nombre === mia.equipo);
    if (equipo?.listo) return caja.insertAdjacentHTML('beforeend', '<p class="va-td-listo">Tu equipo está listo</p><p class="va-td-nota">El cuadro sale en esta página cuando se sorteen los cruces. Nos vemos en el <a href="' + DISCORD + '" target="_blank" rel="noopener">Discord de VANTS</a>.</p>');
    if (!checkinAbierto(d.torneo)) {
      if (d.torneo.empieza) caja.insertAdjacentHTML('beforeend', `<p class="va-td-nota">El check-in abre el ${HORA.format(new Date(Date.parse(d.torneo.empieza) - HORA_MS))}, una hora antes de empezar.</p>`);
      return;
    }
    caja.insertAdjacentHTML('beforeend', '<button type="button" class="va-btn va-accent">Confirmar asistencia</button><p class="va-td-nota">Sin confirmar, tu equipo no entra en el cuadro.</p><p class="va-aj-error" role="alert"></p>');
    const boton = caja.querySelector('button');
    boton.onclick = async () => {
      boton.disabled = true;
      try {
        await pedirArena('competir/asistencia', { cuerpo: { torneo: slug } });
        if (equipo) equipo.listo = true;
        else d.equipos.push({ nombre: mia.equipo, tag: mia.tag, listo: true });
        if (!signal.aborted && actual === 'resumen') elegir('resumen');
      } catch (fallo) {
        caja.querySelector('[role="alert"]').textContent = mensaje(fallo.codigo);
        boton.disabled = false;
      }
    };
  }

  function formulario(caja) {
    const juego = nombreJuego(d.torneo.juego ?? '');
    const tuyos = (competir.equipos ?? []).filter((e) => e.juego === d.torneo.juego);
    caja.innerHTML = `<form class="va-td-form" novalidate>
      ${tuyos.length
        ? `<label class="va-jg-campo"><span>Inscribir a</span><select name="tuyo">${tuyos.map((e, i) => `<option value="${i}">${esc(e.nombre)}</option>`).join('')}<option value="">Otro equipo</option></select></label>`
        : competir.equipos ? `<p class="va-td-nota">No tienes equipo de ${esc(juego)}. Puedes escribir sus datos o <a href="#equipos?crear">Crear equipo</a>.</p>` : ''}
      <label class="va-jg-campo"><span>Nombre del equipo</span><input name="equipo" maxlength="32" autocomplete="off"></label>
      <label class="va-jg-campo"><span>Etiqueta</span><input name="tag" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="De 2 a 4 letras"></label>
      <label class="va-jg-campo"><span>Capitán</span><input name="capitan" maxlength="40" autocomplete="off" placeholder="Su nick en el juego"></label>
      <label class="va-jg-campo"><span>Región</span><input name="region" maxlength="40" autocomplete="off"></label>
      <p class="va-aj-error" role="alert"></p>
      <button type="submit" class="va-btn va-accent">Inscribir equipo</button>
      <p class="va-td-nota">La organización confirma cada plaza.</p></form>`;
    const form = caja.querySelector('form');
    const campos = form.elements;
    const error = form.querySelector('[role="alert"]');
    const enviar = form.querySelector('[type="submit"]');
    const rellenar = () => {
      const e = tuyos[campos.tuyo?.value || -1] ?? {};
      campos.equipo.value = e.nombre ?? '';
      campos.tag.value = e.tag ?? '';
      campos.capitan.value = e.capitan ?? '';
      campos.region.value = e.region ?? d.torneo.region ?? '';
    };
    rellenar();
    campos.tuyo?.addEventListener('change', rellenar);
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (enviar.disabled) return;
      const { tuyo, ...cuerpo } = Object.fromEntries(new FormData(form));
      error.textContent = '';
      enviar.disabled = true;
      try {
        const { inscripcion: hecha } = await pedirArena('competir/inscribir', { cuerpo: { torneo: slug, ...cuerpo } });
        competir.inscripciones.unshift(hecha);
        if (d.pendientes != null) d.pendientes++;
        if (signal.aborted || actual !== 'resumen') return;
        elegir('resumen');
        // El formulario ya no está: el foco pasa a la confirmación, que es lo que se lee.
        const plaza = ficha.querySelector('[data-inscripcion]');
        const nombre = plaza.querySelector('p');
        nombre.tabIndex = -1;
        nombre.focus({ preventScroll: true });
        gesto(plazaReservada(plaza, nombre.firstElementChild, plaza.querySelector('.va-tn-chip')));
      } catch (fallo) {
        const codigo = !fallo.codigo || fallo.codigo === 'fallo' ? 'servicio_no_disponible' : fallo.codigo;
        error.textContent = mensaje(codigo);
        campos[{ equipo_invalido: 'equipo', equipo_ya_inscrito: 'equipo', tag_invalido: 'tag', capitan_invalido: 'capitan' }[codigo]]?.focus();
        enviar.disabled = false;
      }
    };
  }

  async function pedirCompetir() {
    if (!usuario.conSesion) return;
    try {
      competir = await pedirArena('competir', { signal });
    } catch {
      competir = { inscripciones: null, equipos: null };
    }
    if (!signal.aborted && d && actual === 'resumen') inscripcion();
  }

  async function cargar() {
    try {
      const r = await fetch('/api/arena/torneos/' + slug, { headers: { Accept: 'application/json' }, signal });
      if (r.status === 404) {
        ficha.innerHTML = vacio('Este torneo no existe', 'Puede que se haya retirado o que el enlace esté mal.', '<a class="va-rk-secundario" href="#torneos">Ver torneos</a>', '', 'h1');
        return;
      }
      const j = await r.json();
      if (!j?.ok) throw new Error('torneo');
      d = j;
    } catch {
      if (signal.aborted) return;
      ficha.innerHTML = vacio('No se pudo cargar el torneo', 'Vuelve a intentarlo en un momento.', '<button type="button" class="va-rk-secundario" data-reintentar>Reintentar</button>', 'alert', 'h1');
      ficha.querySelector('button').onclick = () => (cargar(), pedirCompetir());
      return;
    }
    pintar();
  }
  cargar();
  pedirCompetir();
}
