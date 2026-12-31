// Dónde jugar (#plataformas): primero, en los torneos de VANTS y en los que crean los jugadores. VANTS no busca partidas sueltas
// (decisión del propietario, 31/12/2026): para eso se enlaza a Overskill, una plataforma independiente. VANTS no depende de ella:
// funciona igual con acuerdo o sin él. La página cuenta las dos formas de jugar, el camino hasta tu perfil y cómo podría ser la
// colaboración, con lo que ya hay a un lado y lo que solo es una propuesta al otro.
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
  ['Entra a un torneo', 'A uno de VANTS o a uno que crees tú, de CS2 o VALORANT, y sigue el cuadro hasta la final.', '#torneos', 'Ver torneos'],
  ['Guarda la jugada', 'VANTS PC graba mientras juegas. Sacas el clip con una tecla o diciendo «saca clip».', '/descargas', 'Descargar VANTS PC'],
  ['Que se vea', 'Súbelo a Highlights y queda en tu perfil, para tu equipo y para quien te busque.', '#cs2/clips', 'Ver Highlights'],
];
const DE_VANTS = [
  ['Juegos', 'CS2 y VALORANT'],
  ['De VANTS', 'Torneos por equipos, con su cuadro'],
  ['Tuyos', 'Copas 1v1 que creas tú, de hasta 32 jugadores con PRO'],
  ['Cuadro', 'Las copas van por eliminación directa y el rival confirma'],
  ['Ganas', 'Créditos por jugar, por ganar y por llegar a la final'],
  ['Cuenta', 'La tuya de VANTS, con tu equipo y tu perfil'],
];
// [qué, hoy, con un acuerdo]
const COLABORAR = [
  ['Torneos', 'Cada una organiza los suyos. Aquí tienes un enlace a los de Overskill.', 'Además, una copa conjunta con las dos marcas.'],
  ['Jugadores', 'Tú decides si te registras también allí.', 'Un sitio fijo en cada web para presentar a la otra.'],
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
    <a class="va-ps-ir" href="${href}">${enlace}${icono('ir')}</a></li>`;
const lado = (id, nombre, texto, datos, pie) => `<article data-lado="${id}"><h3>${nombre}</h3><p>${texto}</p>
    <dl>${datos.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl><footer>${pie}</footer></article>`;

export function plataformas(page) {
  page.innerHTML = `<div class="va-ps">
    <section class="va-portadilla"><div class="va-ancho"><h1 data-titulo="Dónde jugar">Juega torneos en VANTS</h1>
        <p>Entra a los que organiza VANTS o crea el tuyo, de CS2 o VALORANT.</p>
        <div class="va-ps-botones"><a class="va-btn va-accent" href="#torneos">Ver torneos</a><a class="va-btn va-hueco" href="#torneos?crear">Crear un torneo</a></div></div></section>
    <div class="va-ancho">
      <section class="va-ps-lados"><h2>Dos formas de jugar</h2><div>
        ${lado('vants', 'VANTS', 'Torneos de la casa y los que creas tú.', DE_VANTS, '<a class="va-btn va-accent" href="#torneos">Ver torneos</a>')}
        ${lado('overskill', 'Overskill', `VANTS no busca partidas sueltas; aquí puedes jugar una de CS2. Es una plataforma independiente${overskill.acuerdo ? '' : ' y hoy no hay ningún acuerdo con VANTS'}.`, overskill.datos,
          `${salida('partida', 'Buscar partida en Overskill' + icono('fuera'))}${salida('torneos', 'Ver sus torneos' + icono('fuera'), 'va-ps-ir')}${salida('cuenta', 'Crear cuenta en Overskill' + icono('fuera'), 'va-ps-ir')}<small>Datos de su web pública, vistos el ${overskill.visto}. Pueden cambiar.</small>`)}
      </div></section>
      <section class="va-ps-camino"><h2>Del torneo a tu perfil</h2><ol>${CAMINO.map(paso).join('')}</ol></section>
      <section class="va-ps-colaborar"><h2>Cómo queremos colaborar</h2>
        <p>VANTS funciona igual con acuerdo o sin él. Si lo hay, son dos comunidades que se suman, cada una con su marca, sus usuarios y sus reglas. La segunda columna es una propuesta en estudio: no está acordada.</p>
        <table><thead><tr><th scope="col"><span class="va-rk-oculto">Tema</span></th><th scope="col">Hoy</th><th scope="col">Con un acuerdo</th></tr></thead>
          <tbody>${COLABORAR.map(([que, hoy, luego]) => `<tr><th scope="row">${que}</th><td data-de="Hoy">${hoy}</td><td data-de="Con un acuerdo">${luego}</td></tr>`).join('')}</tbody></table></section>
      <section class="va-ps-bloque"><h2>Lo que pasa cuando sales</h2><ul>${REGLAS.map(([titulo, texto]) => `<li><h3>${titulo}</h3><p>${texto}</p></li>`).join('')}</ul></section>
      <section class="va-ps-cierre"><div><h2>¿Llevas una plataforma o una liga?</h2><p>Cuéntanos qué haces y vemos cómo sumar jugadores en los dos lados.</p></div>
        <a class="va-btn va-accent" href="/marcas#contacto">Escribir a VANTS</a></section>
    </div></div>`;
  page.querySelector('.va-ps').addEventListener('click', alSalir);
}
