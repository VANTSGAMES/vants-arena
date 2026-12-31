// Dónde jugar (#plataformas): VANTS no busca partidas (decisión del propietario, 31/12/2026). La partida se juega en Overskill, una
// plataforma independiente, y el equipo, los clips y el perfil se quedan en VANTS. La página cuenta ese camino, qué pone cada
// una y cómo podría ser la colaboración, con lo que ya hay a un lado y lo que solo es una propuesta al otro.
//
// `acuerdo: false` es que no hay ninguno: la página lo dice y no lo da por hecho. Si algún día lo hay, se cambia aquí con la
// prueba escrita delante. Solo se enlaza, con su nombre en texto y sin su logo, y nunca se manda nada de quien sale. Los datos
// de Overskill salen de su web pública y llevan la fecha en que se miraron.
import { cerrar, dialogo, esc, icono } from './base.js';

const PLATAFORMAS = {
  overskill: {
    nombre: 'Overskill',
    acuerdo: false,
    adultos: true,
    visto: '31 de diciembre de 2026',
    datos: [
      ['Juego', 'Counter-Strike 2'],
      ['Modos', '1v1, 2v2 y 5v5'],
      ['Premios', 'En USDC, los paga Overskill'],
      ['Entrada', 'Algunos torneos cobran entrada'],
      ['Edad', 'Su web es para mayores de 18 años'],
      ['Cuenta', 'La suya, con Steam'],
    ],
    salidas: {
      partida: 'https://app.overskill.gg/es/cs2/play',
      torneos: 'https://app.overskill.gg/es/cs2/tournaments',
      cuenta: 'https://app.overskill.gg/es',
    },
  },
};
const { overskill } = PLATAFORMAS;

// [título, texto, enlace, texto del enlace]. Es un camino: el orden cuenta.
const CAMINO = [
  ['Arma tu equipo', 'Créalo en VANTS e invita con un código. Aquí tienen el chat y su página.', '#equipos', 'Ver equipos'],
  ['Juega en Overskill', 'Allí buscas partida de CS2 y entras a sus torneos, con la cuenta que te haces en su web.', null, 'Ir a jugar'],
  ['Guarda la jugada', 'VANTS PC graba mientras juegas. Sacas el clip con una tecla o diciendo «saca clip».', '/descargas', 'Descargar VANTS PC'],
  ['Que se vea', 'Súbelo a Highlights y queda en tu perfil, para tu equipo y para quien te busque.', '#cs2/clips', 'Ver Highlights'],
];
const DE_VANTS = [
  ['Comunidad', 'Equipos, chat, amigos y Discord'],
  ['Copas', '1v1 de CS2 y VALORANT, creadas por jugadores'],
  ['Ranking', 'ELO de FACEIT y rango de VALORANT'],
  ['Clips', 'VANTS PC, Highlights y tu YouTube'],
  ['Directos', 'Tu canal en la portada y marcador para OBS'],
  ['De dónde', 'Hecho en Venezuela, para toda Latinoamérica'],
];
// [qué, hoy, con un acuerdo]
const COLABORAR = [
  ['Jugadores', 'Te decimos dónde jugar y tú decides si te registras.', 'Un sitio fijo en cada web para presentar a la otra.'],
  ['Torneos', 'Un enlace a los suyos.', 'Una copa conjunta: se juega allí y se cuenta aquí.'],
  ['Clips', 'Los grabas con VANTS PC y los subes a VANTS.', 'Las mejores jugadas de sus torneos, en Highlights.'],
  ['Cuentas', 'Cada una la suya, sin conexión.', 'Conectarlas con su API, solo si tú lo permites, y poder deshacerlo.'],
  ['Datos', 'No enviamos ninguno.', 'Un nombre público y tus resultados. Ni correo, ni pagos, ni mensajes.'],
];
const REGLAS = [
  ['Tus datos se quedan aquí', 'No enviamos ningún dato tuyo a Overskill: ni tu nombre, ni tu correo, ni desde qué cuenta sales.'],
  ['Registrarte es cosa tuya', 'Esa cuenta la creas tú, en su web y con sus condiciones. En VANTS no hace falta para nada.'],
  ['Cada una responde de lo suyo', 'Sus premios, pagos, sanciones y soporte son suyos. Lo que ganes allí no suma en VANTS, ni al revés.'],
];

// Un botón que sale a otra plataforma. Lo atiende `alSalir`, que avisa antes.
export const salida = (cual, texto, clase = 'va-btn') => `<button type="button" class="${clase}" data-salida="overskill:${cual}">${texto}</button>`;

// Antes de salir se dice adónde se va y qué cambia. El enlace es el de su web, sin nada añadido.
function avisar(p, url) {
  const d = dialogo('va-ps-aviso', 'Vas a salir de VANTS');
  d.innerHTML = `<article><div class="va-ps-aviso-cabeza"><h2>Vas a salir de VANTS</h2>${cerrar}</div>
    <p>Se abre la web de ${p.nombre} en otra pestaña. Es una plataforma independiente${p.acuerdo ? '' : ', sin acuerdo con VANTS'}: allí usas una cuenta aparte y valen sus condiciones.</p>
    <ul><li>VANTS no envía tus datos ni sabe si te registras.</li>
      <li>Algunos de sus torneos cobran entrada. Mira sus reglas antes de pagar.</li>
      ${p.adultos ? '<li>Su web es para mayores de 18 años.</li>' : ''}</ul>
    <div class="va-dialogo-botones"><button type="button" class="va-btn" data-close>Quedarme en VANTS</button>
      <a class="va-btn va-accent" href="${esc(url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${p.adultos ? 'Tengo 18 años o más: abrir' : 'Abrir'} ${p.nombre}</a></div></article>`;
  d.showModal();
}
export function alSalir(e) {
  const boton = e.target.closest('[data-salida]');
  if (!boton) return;
  const [id, cual] = boton.dataset.salida.split(':');
  avisar(PLATAFORMAS[id], PLATAFORMAS[id].salidas[cual]);
}

const paso = ([titulo, texto, href, enlace]) => `<li><h3>${titulo}</h3><p>${texto}</p>
    ${href ? `<a class="va-ps-ir" href="${href}">${enlace}${icono('ir')}</a>` : salida('partida', enlace + icono('fuera'), 'va-ps-ir')}</li>`;
const lado = (id, nombre, texto, datos, pie) => `<article data-lado="${id}"><h3>${nombre}</h3><p>${texto}</p>
    <dl>${datos.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl><footer>${pie}</footer></article>`;

export function plataformas(page) {
  page.innerHTML = `<div class="va-ps">
    <section class="va-portadilla"><div class="va-ancho"><h1 data-titulo="Dónde jugar">Juega en Overskill</h1>
        <p>VANTS no busca partidas. Para jugar CS2 te llevamos a Overskill; tu equipo, tus clips y tu perfil se quedan aquí.</p>
        <div class="va-ps-botones">${salida('partida', 'Buscar partida en Overskill' + icono('fuera'), 'va-btn va-accent')}${salida('torneos', 'Ver sus torneos' + icono('fuera'), 'va-btn va-hueco')}</div>
        <p class="va-ps-estado">Overskill es una plataforma independiente. ${overskill.acuerdo ? '' : 'Hoy no hay ningún acuerdo con VANTS.'}</p></div></section>
    <div class="va-ancho">
      <section class="va-ps-camino"><h2>De la partida a tu perfil</h2><ol>${CAMINO.map(paso).join('')}</ol></section>
      <section class="va-ps-lados"><h2>Qué pone cada una</h2><div>
        ${lado('vants', 'VANTS', 'La comunidad alrededor de la partida.', DE_VANTS, '<a class="va-btn" href="#ecosistema">Ver el ecosistema</a>')}
        ${lado('overskill', 'Overskill', 'La partida y sus torneos de Counter-Strike 2.', overskill.datos,
          `${salida('cuenta', 'Crear cuenta en Overskill' + icono('fuera'))}<small>Datos de su web pública, vistos el ${overskill.visto}. Pueden cambiar.</small>`)}
      </div></section>
      <section class="va-ps-colaborar"><h2>Cómo queremos colaborar</h2>
        <p>Dos comunidades que se suman, cada una con su marca, sus usuarios y sus reglas. La segunda columna es una propuesta en estudio: no está acordada.</p>
        <table><thead><tr><th scope="col"><span class="va-rk-oculto">Tema</span></th><th scope="col">Hoy</th><th scope="col">Con un acuerdo</th></tr></thead>
          <tbody>${COLABORAR.map(([que, hoy, luego]) => `<tr><th scope="row">${que}</th><td data-de="Hoy">${hoy}</td><td data-de="Con un acuerdo">${luego}</td></tr>`).join('')}</tbody></table></section>
      <section class="va-ps-bloque"><h2>Lo que pasa cuando sales</h2><ul>${REGLAS.map(([titulo, texto]) => `<li><h3>${titulo}</h3><p>${texto}</p></li>`).join('')}</ul></section>
      <section class="va-ps-cierre"><div><h2>¿Llevas una plataforma o una liga?</h2><p>Cuéntanos qué haces y vemos cómo sumar jugadores en los dos lados.</p></div>
        <a class="va-btn va-accent" href="/marcas#contacto">Escribir a VANTS</a></section>
    </div></div>`;
  page.querySelector('.va-ps').addEventListener('click', alSalir);
}
