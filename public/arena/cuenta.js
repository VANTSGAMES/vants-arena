import { vincular } from './vinculos.js';
import { avatar, cabecera, cerrar, dialogo, esc, fila, icono, salir, tabs, vacio } from './base.js';

import { nombreJuego } from './juegos.js';
import { listarCuenta } from './lecturas.js';
import { cargarPerfil, portada, resumen } from './perfil.js';

const ajustes = [
  ['configuracion', 'Perfil', 'usuario'],
  ['configuracion/conexiones', 'Conexiones', 'link'],
  ['configuracion/preferencias', 'Preferencias', 'ajustes'],
  ['configuracion/plan', 'Plan y pagos', 'pagos'],
  ['configuracion/seguridad', 'Seguridad', 'seguridad'],
];
const perfil = [
  ['perfil', 'Resumen', 'usuario'],
  ['perfil/analisis', 'Análisis', 'datos'],
  ['perfil/historial', 'Historial', 'historia'],
  ['cs2/clips/manage', 'Highlights', 'clips'],
  ['equipos/mios', 'Mis equipos', 'grupo'],
];
export const rutasCuenta = [...ajustes, ...perfil].map(([ruta]) => ruta);
const enlace = ([url, nombre, icon]) => `<a href="${url}">${icono(icon)}${nombre}${icono('ir')}</a>`;
const zona = (nombre, filas) => `<section><small>${nombre}</small>${filas.map(enlace).join('')}</section>`;
export function menu(u) {
  const d = dialogo('va-account', 'Mi cuenta', 'drawer');
  d.innerHTML = `<article>
    <div class="va-person">${avatar(u)}<div><b>${esc(u.nick)}</b><p>En línea</p></div>${cerrar}</div>
    <div class="va-balance"><small>Créditos VANTS</small><strong>${u.datos?.creditos?.saldo ?? '—'}</strong>
      <a href="#perfil?movimientos">Ver movimientos ${icono('ir')}</a></div>
    <section class="va-rank">
      ${enlace(['#perfil/analisis', 'Consultar rango', 'datos'])}
      ${enlace(['#configuracion/conexiones?faceit', 'Importar rango de FACEIT', 'link'])}
      <div>${icono('mail')}<span>${u.datos?.jugador?.correoVerificado ? 'Correo verificado' : 'Verificación de correo sin confirmar'}</span></div>
    </section>
    ${zona('Cuenta', [
      ['#perfil', 'Perfil', 'usuario'],
      ['#perfil/analisis', 'Análisis', 'datos'],
      ['#perfil/historial', 'Historial', 'historia'],
      ['#cs2/clips/manage', 'Highlights', 'clips'],
      ['#equipos/mios', 'Mis equipos', 'grupo'],
      ['#configuracion/plan', 'Plan', 'pagos'],
    ])}
    ${zona('Premios de prueba', [
      ['#premios', 'Mis premios', 'regalo'],
      ['#premios/codigo', 'Ingresar código', 'mas'],
    ])}
    ${zona('Ayuda', [
      ['#reportes', 'Disputas', 'seguridad'],
      ['#soporte', 'Soporte', 'ayuda'],
      ['#configuracion', 'Opciones', 'ajustes'],
    ])}
    <button class="va-exit">${icono('salir')} Cerrar sesión</button>
  </article>`;
  d.querySelector('.va-exit').onclick = salir;
  d.showModal();
}
export function leerPreferencias(id) {
  try {
    return JSON.parse(localStorage.getItem('arena:opciones:' + id)) || {};
  } catch {
    return {};
  }
}
function control(prefs, clave, nombre, detalle) {
  return fila(
    nombre,
    detalle,
    `<button role="switch" aria-label="${nombre}" data-option="${clave}" aria-checked="${!!prefs[clave]}"></button>`,
  );
}
function opciones(lista, valor) {
  return lista.map((v) => `<option ${v === valor ? 'selected' : ''}>${esc(v)}</option>`).join('');
}
const pendiente = '<span class="va-chip">Pendiente de conexión</span>';
function conexiones() {
  const grupo = (titulo, lista) =>
    `<h2>${titulo}</h2><section>${lista
      .map(([red, detalle]) =>
        fila(
          `<span class="va-service"><i class="va-${red.toLowerCase()}">${red[0]}</i><span>${red}</span></span>`,
          detalle,
          `<button class="va-btn" data-provider="${red}">Vincular</button>`,
        ),
      )
      .join('')}</section>`;
  return `<h2>Cuentas vinculadas</h2><p>Administra tus cuentas externas y canales de transmisión.</p><section data-vinculos></section>
    ${grupo('Comunidad', [
      ['Discord', 'Comunidad de VANTS'],
      ['Steam', 'Counter-Strike 2'],
      ['FACEIT', 'Rango y partidas'],
      ['Riot', 'League of Legends y VALORANT'],
    ])}
    ${grupo('Transmisión', [
      ['Twitch', 'Canal de Twitch'],
      ['Kick', 'Canal de Kick'],
    ])}
    <h2>URL de intercambio de Steam</h2><section>${fila('Intercambios', 'La recepción de objetos requiere la conexión con Steam.', pendiente)}</section>
    <h2>Amigos</h2><section>${fila('Contactos y solicitudes', 'Consulta tus conversaciones desde el panel social.', '<button class="va-btn" data-social="amigos">Abrir amigos</button>')}
    ${['Solicitudes enviadas', 'Creadores que sigues', 'Usuarios bloqueados', 'Rivales evitados'].map((x) => fila(x, 'Sin datos sincronizados')).join('')}</section>`;
}
function preferencias(prefs) {
  const sonidos = [
    'Mensaje directo',
    'Chat global',
    'Invitación de equipo',
    'Partida encontrada',
    'Inicio de torneo',
    'Check-in',
    'Resultado',
    'Nuevo seguidor',
    'Premios',
    'Solicitud de amistad',
    'Disputa',
    'Difusión',
    'Highlight listo',
  ];
  return `<h2>Preferencias</h2><section>
    ${fila('Idioma del chat', 'Canal que se abre por defecto.', `<select data-option="idioma" aria-label="Idioma del chat">${opciones(['Español', 'English'], prefs.idioma)}</select>`)}
    ${control(prefs, 'ahorro', 'Modo bajo consumo', 'Reduce transiciones y animaciones en este dispositivo.')}</section>
    <h2>Sonidos</h2><p>Prueba las alertas en este navegador. Cada evento requiere su servicio conectado.</p>
    <section>${sonidos.map((nombre, i) => control(prefs, 'sonido' + i, nombre, '')).join('')}</section>
    <h2>Notificaciones del navegador</h2><section>${control(prefs, 'checkin', 'Check-in de mis copas', 'Preferencia local. Los avisos automáticos aún no están activos.')}
    ${control(prefs, 'busqueda', 'Alguien busca partida', 'Preferencia local.')}</section>`;
}
function miPerfil(u, prefs) {
  return `<h2>Perfil</h2><section class="va-profile">
    <div class="va-person">${avatar(u)}<div><h2>${esc(u.nick)}</h2><p>${u.conSesion ? 'Cuenta VANTS' : 'Vista de invitado'}</p></div>
    <a class="va-btn" href="${u.conSesion ? '#perfil' : '/entrar'}">${u.conSesion ? 'Ver mi perfil' : 'Entrar'} ${icono('ir')}</a></div>
    ${fila('Nombre y foto', 'Se obtienen de tu perfil de jugador. La edición en línea está pendiente.')}
    ${fila('País', 'Preferencia de este dispositivo.', `<select aria-label="País" data-option="pais">${opciones(['Sin definir', 'Venezuela', 'Argentina', 'Bolivia', 'Brasil', 'Chile', 'Colombia', 'Costa Rica', 'Cuba', 'Ecuador', 'España', 'Estados Unidos', 'Guatemala', 'Honduras', 'México', 'Nicaragua', 'Panamá', 'Paraguay', 'Perú', 'Puerto Rico', 'República Dominicana', 'Uruguay', 'Otro'], prefs.pais)}</select>`)}
    ${fila('Correo y fecha de nacimiento', 'Estos datos privados no se muestran en Arena.', pendiente)}
    ${fila('Tu URL de perfil', 'La dirección pública estará disponible al habilitar perfiles públicos.')}</section>
    <h2>Perfiles externos</h2><section>${fila('Enlaces externos', 'Administra las cuentas de juego y canales de streaming.', '<a class="va-btn" href="#configuracion/conexiones">Ver conexiones</a>')}</section>
    <h2>Privacidad</h2><p>Las preferencias se guardan en este navegador. Tus vídeos locales permanecen privados.</p><section>
    ${control(prefs, 'comentarios', 'Comentarios', 'Permitir comentarios cuando se active el perfil público.')}
    ${control(prefs, 'highlights', 'Highlights', 'Permitir la selección de jugadas de tus partidas cuando esté disponible.')}
    ${fila('Overlay de stream', 'Configura tu canal de Twitch o Kick.', '<button class="va-btn" data-social="difusion">Abrir Difusión</button>')}</section>`;
}
// Fila de un equipo de la cuenta. También la usa el panel de comunidad (social.js).
export const filaEquipo = (e) =>
  fila(
    esc(e.nombre || e.slug),
    [e.tag, e.juego && nombreJuego(e.juego), e.region].filter(Boolean).map(esc).join(' · '),
    `<span class="va-chip">${e.rol === 'capitan' ? 'Capitán' : 'Jugador'}</span>`,
  );
function contenido(ruta, u, prefs) {
  const saldo = u.datos?.creditos?.saldo;
  const equipos = u.datos?.equipos;
  switch (ruta) {
    case 'configuracion':
      return miPerfil(u, prefs);
    case 'configuracion/conexiones':
      return conexiones();
    case 'configuracion/preferencias':
      return preferencias(prefs);
    case 'configuracion/plan':
      return `<h2>Plan</h2><section class="va-plan">${fila('VANTS Arena', 'Consulta las opciones de prueba. Los pagos están desactivados.', '<a class="va-btn va-accent" href="#planes">Ver planes</a>')}</section>
      <h2>Billetera</h2><section>${fila('Créditos VANTS', saldo == null ? 'Sin saldo disponible' : esc(saldo) + ' créditos', u.conSesion ? '<a class="va-btn" href="#perfil?movimientos">Ver movimientos</a>' : '<a class="va-btn" href="/entrar">Entrar</a>')}</section>
      <h2>Historial de cobros</h2><section data-list="pagos">${vacio('pagos', 'Sin cobros sincronizados', 'Los pedidos de prueba no generan cargos.')}</section>`;
    case 'configuracion/seguridad':
      return `<h2>Seguridad</h2><section>${fila('Acceso a la cuenta', 'Correo con código, Google, Discord o Steam.', '<a class="va-btn" href="/entrar">Métodos de acceso</a>')}</section>
      <h2>Sesiones</h2><section>${fila(esc(location.hostname), u.conSesion ? 'Sesión actual en este navegador' : 'Navegación como invitado', u.conSesion ? '<button class="va-btn va-exit">Cerrar sesión</button>' : '<a class="va-btn" href="/entrar">Entrar</a>')}</section>
      <h2>Privacidad y datos</h2><section>${fila('Preferencias locales', 'Puedes restablecer las opciones de este navegador sin borrar los vídeos.', '<button class="va-btn" data-reset>Restablecer</button>')}
      ${fila('Datos de tu cuenta', 'Para consultas sobre privacidad, visita el centro de ayuda.', '<a href="#soporte" class="va-btn">Soporte</a>')}</section>`;
    case 'equipos/mios':
      return `<h2>Mis equipos</h2><section>${
        equipos?.length
          ? equipos.map(filaEquipo).join('') + '<a class="va-btn va-accent" href="#equipos?mios">Gestionar mis equipos</a>'
          : equipos
            ? vacio('grupo', 'Aún no tienes equipos', 'Crea uno o entra con el código de un amigo.') + '<a class="va-btn va-accent" href="#equipos?mios">Crear o unirme a un equipo</a>'
            : vacio('grupo', 'No se pudieron cargar tus equipos', 'Vuelve a intentarlo en un momento.') + '<a class="va-btn" href="#equipos?mios">Ver mis equipos</a>'
      }</section>`;
    case 'perfil/analisis':
      return `<h2>Análisis</h2><section>${fila('Rango', 'La importación de rango requiere FACEIT y está pendiente de sincronización.', '<a class="va-btn" href="#configuracion/conexiones?faceit">Ver FACEIT</a>')}${fila('Equipos', equipos?.length?.toString() ?? 'Sin datos') + fila('Créditos', saldo?.toString() ?? 'Sin datos') + fila('Racha de créditos', u.datos?.creditos?.racha?.toString() ?? 'Sin datos')}</section>`;
    case 'perfil/historial':
      return `<h2>Historial de partidas</h2><section data-list="historial">${vacio('historia', 'Sin partidas sincronizadas', 'Cuando haya resultados disponibles aparecerán aquí.')}</section>`;
    default:
      return resumen(u);
  }
}

export function cuenta(el, ruta, u, id, prefs) {
  const config = ruta.startsWith('configuracion');
  const titulo = config ? 'Configuración' : 'Mi perfil';
  // El perfil, con sesión, abre con la portada (foto y nombre), como el perfil de la referencia.
  const conPortada = !config && u.conSesion;
  el.innerHTML =
    (conPortada ? portada(u) : cabecera(config ? 'ajustes' : 'usuario', titulo)) +
    tabs(config ? ajustes : perfil, ruta, titulo).replace('<nav', conPortada ? '<nav class="va-pf-nav"' : '<nav') +
    '<div class="va-note" role="status" hidden></div>' +
    contenido(ruta, u, prefs);
  if (u.conSesion) {
    listarCuenta(el, ruta);
    if (!config) cargarPerfil(el, ruta);
  }
  const reintentar = el.querySelector('[data-reintentar]');
  if (reintentar) reintentar.onclick = () => location.reload();
  // «Ver movimientos» (#perfil?movimientos) deja la lista de movimientos a la vista.
  const lista = location.hash.split('?')[1] === 'movimientos' && el.querySelector('#va-pf-movimientos');
  if (lista) {
    lista.scrollIntoView({ block: 'center' });
    lista.focus({ preventScroll: true });
  }
  const nota = el.querySelector('.va-note');
  function avisar(texto) {
    nota.hidden = false;
    nota.textContent = texto;
  }
  function guardar() {
    document.documentElement.classList.toggle('va-lite', !!prefs.ahorro);
    try {
      localStorage.setItem('arena:opciones:' + id, JSON.stringify(prefs));
      avisar('Preferencias guardadas en este dispositivo.');
    } catch {
      avisar('El navegador no permite guardar los cambios.');
    }
  }
  for (const c of el.querySelectorAll('[data-option]')) {
    const k = c.dataset.option;
    if (c.tagName === 'SELECT')
      c.onchange = () => {
        prefs[k] = c.value;
        guardar();
      };
    else
      c.onclick = () => {
        prefs[k] = !prefs[k];
        c.setAttribute('aria-checked', String(prefs[k]));
        guardar();
        if (k.startsWith('sonido') && prefs[k] && window.AudioContext) {
          const ac = new AudioContext(),
            tono = ac.createOscillator(),
            vol = ac.createGain();
          vol.gain.value = 0.035;
          tono.connect(vol).connect(ac.destination);
          tono.onended = () => ac.close();
          tono.start();
          tono.stop(ac.currentTime + 0.12);
        }
      };
  }
  el.querySelector('[data-reset]')?.addEventListener('click', () => {
    for (const k of Object.keys(prefs)) delete prefs[k];
    guardar();
    avisar('Preferencias restablecidas en este dispositivo.');
  });
  el.querySelector('.va-exit')?.addEventListener('click', salir);
  for (const b of el.querySelectorAll('[data-provider]')) {
    b.onclick = () => vincular(b.dataset.provider);
  }
  el.querySelector('nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
