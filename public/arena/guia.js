// Guía (#guia): los primeros pasos, con lo que ya tienes hecho (/api/arena/conexiones), cómo salen tus clips y todo lo que
// se puede hacer en VANTS, con su enlace. Solo cuenta lo que ya funciona: si cambia una sección, cambia aquí.
import { pedirArena } from './api.js';
import { cabecera, entrarYVolver, icono } from './base.js';

const CONEXION = (red) => '#configuracion/conexiones?' + red;
const DISCORD = 'https://discord.gg/7HdrQffZUj';
const vinculada = (red) => (d) => d.cuentas.some((c) => c.red === red && c.estado === 'vinculada');
// [clave, título, para qué, botón, enlace, ¿está hecho? (con lo que dice /api/arena/conexiones)]. Sin la última, no se comprueba.
const PASOS = [
  ['steam', 'Vincula Steam', 'Con tu Steam encontramos tus clips de CS2.', 'Vincular', CONEXION('steam'), vinculada('steam')],
  ['discord', 'Vincula Discord y entra en el servidor', 'Los clips de Allstar son para quienes están en la comunidad de VANTS.', 'Vincular', CONEXION('discord'),
    (d) => vinculada('discord')(d) && d.allstar?.estado !== 'fuera_servidor'],
  ['allstar', 'Conecta Allstar', 'Obligatorio para que tus clips de Allstar salgan en VANTS y para pedir los de tus partidas.', 'Conectar', CONEXION('allstar'), (d) => d.allstar?.conectada === true],
  ['faceit', 'Vincula FACEIT', 'Tu nivel y tus partidas de CS2 salen en tu perfil.', 'Vincular', CONEXION('faceit'), vinculada('faceit')],
  ['youtube', 'Conecta YouTube', 'Opcional: publica en tu canal los clips que haces con VANTS PC.', 'Vincular', CONEXION('youtube'), vinculada('youtube')],
  ['pc', 'Instala VANTS PC', 'Gratis, para Windows. Graba tus partidas y guarda tus mejores jugadas.', 'Descargar', '/descargas'],
];

const CLIPS = [
  {
    clave: 'pc', titulo: 'Con VANTS PC', icon: 'clips', lema: 'Los graba tu ordenador y salen con la intro y la marca de VANTS.',
    puntos: [
      'Abre VANTS PC, entra en Clips y enciende «Grabar mis partidas».',
      'Guarda una jugada con la tecla que elijas o diciendo «saca clip».',
      'En VALORANT y CS2 puede guardar solas tus jugadas: de una baja hasta el ACE, tú eliges cuáles.',
      'Al salir de la partida monta el vídeo. Si lo activas en sus ajustes, lo sube solo a la web.',
      'Exporta tu edición por 10 créditos o con PRO incluido. Sube el clip y elige si lo enseñas en tu perfil.',
      'Con YouTube conectado también publica en tu canal los clips que guardes tú. Usa créditos VANTS.',
    ],
    enlace: ['/descargas', 'Descargar VANTS PC'],
  },
  {
    clave: 'allstar', titulo: 'Con Allstar', icon: 'play', lema: 'Los crea Allstar con tus partidas de CS2, sin instalar nada de VANTS.',
    puntos: [
      'Vincula Steam y Discord, entra en el servidor y conecta Allstar. Sin conectarlo no sale ninguno.',
      'Los clips públicos que ya tengas allí salen solos en tu perfil y en Highlights.',
      'Con un plan PRO o CREATOR puedes pedir el clip de una partida tuya.',
      'Se ven en el reproductor de Allstar y no llevan nuestra intro: sus normas no dejan editarlos ni subirlos a otro sitio.',
      'En «Tus clips» ocultas los que quieras, y en Conexiones lo desconectas.',
    ],
    enlace: [CONEXION('allstar'), 'Conectar Allstar'],
  },
];

// [título, qué se hace, enlace]. Los que empiezan por «panel:» abren la columna de comunidad y piden sesión.
const FUNCIONES = [
  ['Competir', 'diana', [
    ['Jugar', 'Busca partida de CS2 en 1 contra 1, 2 contra 2 o 5 contra 5, solo o con amigos. La cola busca rivales de nivel similar. Un equipo propone el marcador y el otro lo confirma o lo impugna.', '#cs2/play'],
    ['Mi calendario', 'Abre un torneo próximo con fecha y pulsa Guardar en calendario. El archivo se guarda en tu dispositivo. No reserva una plaza.', '#torneos'],
    ['Torneos', 'Crea una copa 1v1 de CS2 o VALORANT, únete a otra o sigue torneos oficiales. Gratis incluye una copa al mes para 4 jugadores y PRO ofrece 8 de hasta 32.', '#torneos'],
    ['Equipos', 'Crea el tuyo, invita con un código o un enlace y ponle logo.', '#equipos?mios'],
    ['Ranking', 'En FACEIT y VALORANT, pasa el cursor sobre un jugador para ver su tarjeta o pulsa su fila para abrir el perfil de VANTS. En la carrera semanal, las victorias en partidas iniciadas de 18:00 a 20:00 de Venezuela suman 6 puntos en lugar de 3.', '#ranking?semana'],
    ['Perfil de VALORANT', 'Si tienes rango en el Discord de VANTS, tu ficha ya aparece en el ranking. Entra con ese Discord o vincúlalo en Conexiones si usas Steam o Google. La ficha abrirá tu perfil automáticamente.', '#ranking?valorant'],
    ['Rivales y rachas', 'Consulta tus enfrentamientos, las mejores rachas, los campeones diarios y el salón de la fama.', '#ranking?rivales'],
  ]],
  ['Tu perfil', 'usuario', [
    ['Resumen y análisis', 'Tu cuenta tiene un solo rango VANTS para todos los juegos. La primera victoria registrada desbloquea Acero I. Cada partida terminada suma un nivel. En Logros, la primera insignia de un grupo desbloquea su icono.', '#perfil'],
    ['Historial', 'Tus partidas, una a una.', '#perfil/historial'],
    ['Logros', 'Consulta tus insignias y filtra los logros por conseguir. Los que ganas no se pierden.', '#perfil/logros'],
    ['Personalizarlo', 'Cambia tu nombre, tu foto, tu portada, tu país y tus redes, o escóndelo.', '#configuracion'],
  ]],
  ['Clips y directos', 'emitir', [
    ['Highlights', 'Las jugadas de la comunidad, una por pantalla.', '#cs2/clips'],
    ['Tus clips', 'Todos los tuyos: búscalos, ocúltalos o pide el de una partida.', '#cs2/clips/manage'],
    ['Canales de directo', 'Pon tu Twitch o tu Kick: cuando emitas, sales en la portada y en Discord.', '#configuracion/conexiones'],
    ['Difusión', 'Un overlay para OBS con tu ELO, tu racha o tu torneo.', 'panel:difusion'],
  ]],
  ['Comunidad y premios', 'grupo', [
    ['VANTS Connect', 'Descubre plataformas externas. Cada sitio mantiene su propia cuenta y sus reglas. Antes de salir puedes cancelar.', '#connect'],
    ['Chat', 'Habla con todos, con tu equipo o en privado con tus amigos.', 'panel:global'],
    ['Discord', 'Avisos de torneos, directos y clips, y el equipo de VANTS.', DISCORD],
    ['Recompensas', 'Gana créditos jugando partidas confirmadas y torneos. Canjea códigos de insignias. En sorteos con tickets elige gratis un número por cuenta y consulta el ganador en Historial.', '#recompensas'],
    ['Planes', 'Qué da cada uno: Gratis, PRO y CREATOR.', '#planes'],
  ]],
];

const paso = ([clave, titulo, detalle, boton, href], i) => `<li data-paso="${clave}"><b aria-hidden="true">${i + 1}</b>
    <div><strong>${titulo}</strong><p>${detalle}</p></div>
    <a class="va-btn" href="${href}">${boton}<span class="va-rk-oculto">: ${titulo}</span></a></li>`;
const camino = ({ clave, titulo, icon, lema, puntos, enlace }) => `<section data-camino="${clave}"><h3>${icono(icon)}${titulo}</h3><p>${lema}</p>
    <ul>${puntos.map((p) => `<li>${p}</li>`).join('')}</ul><a class="va-btn" href="${enlace[0]}">${enlace[1]}</a></section>`;
function funcion([titulo, detalle, href], conSesion) {
  const dentro = `<span><b>${titulo}</b><small>${detalle}</small></span>${icono('ir')}`;
  if (href.startsWith('panel:')) {
    return conSesion ? `<li><button type="button" data-social="${href.slice(6)}">${dentro}</button></li>` : `<li><a href="${entrarYVolver('guia')}">${dentro}</a></li>`;
  }
  return `<li><a href="${href}"${href === DISCORD ? ' target="_blank" rel="noopener noreferrer"' : ''}>${dentro}</a></li>`;
}

export function guia(el, usuario, signal) {
  const { conSesion } = usuario;
  el.innerHTML = `${cabecera('mapa', 'Guía')}
    <div class="va-gu">
      <p class="va-gu-intro">Qué puedes hacer en VANTS y cómo empezar.</p>
      <h2>Primeros pasos</h2>
      <p data-progreso role="status">${conSesion ? 'Mirando qué te falta…' : 'Entra con tu cuenta y te diremos cuáles te faltan.'}</p>
      ${conSesion ? '' : `<a class="va-btn va-accent" href="${entrarYVolver('guia')}">Entrar</a>`}
      <ol class="va-gu-pasos">${PASOS.map(paso).join('')}</ol>
      <h2>Tus clips: dos caminos</h2>
      <div class="va-gu-clips">${CLIPS.map(camino).join('')}</div>
      <h2>Todo lo que puedes hacer</h2>
      <div class="va-gu-zonas">${FUNCIONES.map(([zona, icon, lista]) => `<section><h3>${icono(icon)}${zona}</h3><ul>${lista.map((f) => funcion(f, conSesion)).join('')}</ul></section>`).join('')}</div>
      <p class="va-gu-pie">¿Buscas algo concreto? Pulsa <kbd>Ctrl</kbd> <kbd>K</kbd> para buscar en toda la web, o <a href="#soporte">escribe a Soporte</a>.</p>
    </div>`;
  if (conSesion) comprobar(el, signal);
}

async function comprobar(el, signal) {
  const progreso = el.querySelector('[data-progreso]');
  const d = await pedirArena('conexiones', { signal }).catch(() => null);
  if (signal.aborted) return;
  if (!d) return (progreso.textContent = 'No se ha podido comprobar qué tienes hecho. Puedes seguir los pasos igualmente.');
  const conocidos = PASOS.filter((p) => p[5]);
  const hechos = conocidos.filter((p) => p[5](d));
  progreso.textContent = hechos.length === conocidos.length ? 'Lo tienes todo conectado.' : `Llevas ${hechos.length} de ${conocidos.length} cuentas conectadas.`;
  for (const [clave] of hechos) {
    const li = el.querySelector(`[data-paso="${clave}"]`);
    li.dataset.hecho = '';
    li.querySelector('b').innerHTML = icono('hecho');
    li.querySelector('.va-btn').outerHTML = '<span class="va-chip">Hecho</span>';
  }
  if (d.allstar?.estado === 'fuera_servidor') {
    const a = el.querySelector('[data-paso="discord"] .va-btn');
    Object.assign(a, { href: DISCORD, target: '_blank', rel: 'noopener noreferrer', textContent: 'Entrar en el servidor' });
  }
  if (d.allstar?.conectada) Object.assign(el.querySelector('[data-camino="allstar"] .va-btn'), { href: '#cs2/clips/manage', textContent: 'Ver tus clips' });
}
