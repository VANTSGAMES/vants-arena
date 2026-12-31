// Plataformas (#plataformas): otras webs donde competir, además de VANTS. Cada una es independiente: su marca, sus cuentas, sus
// datos y sus reglas son suyos. Aquí solo se enlaza, con su nombre en texto y sin su logo, y nunca se manda nada de quien sale.
//
// `acuerdo: false` es que no hay ninguno: la página lo dice y no lo da por hecho. Si algún día lo hay, se cambia aquí con la
// prueba escrita delante. Los datos de cada una salen de su web pública y llevan la fecha en que se miraron.
import { cerrar, dialogo, esc, icono } from './base.js';
import { campo, animar } from './cinetica.js';

const PLATAFORMAS = [
  {
    id: 'overskill',
    nombre: 'Overskill',
    acuerdo: false,
    adultos: true,
    visto: '31 de diciembre de 2026',
    lema: 'Partidas, torneos y ranking de Counter-Strike 2 en su propia web.',
    datos: [
      ['Juego', 'Counter-Strike 2'],
      ['Modos', '1v1, 2v2 y 5v5'],
      ['Premios', 'En USDC, los paga Overskill'],
      ['Entrada', 'Algunos torneos cobran entrada'],
      ['Edad', 'Su web es para mayores de 18 años'],
      ['Cuenta', 'La suya, con Steam'],
    ],
    salidas: [
      ['Ver sus torneos', 'https://app.overskill.gg/es/cs2/tournaments'],
      ['Crear cuenta en Overskill', 'https://app.overskill.gg/es'],
    ],
  },
];

const REGLAS = [
  ['Tus datos se quedan aquí', 'No enviamos ningún dato tuyo a otra plataforma: ni tu nombre, ni tu correo, ni desde qué cuenta sales.'],
  ['Registrarte es cosa tuya', 'La cuenta de otra plataforma la creas tú, en su web y con sus condiciones. En VANTS no hace falta para nada.'],
  ['Cada una responde de lo suyo', 'Sus premios, pagos, sanciones y soporte son suyos. Lo que ganes allí no suma en VANTS, ni al revés.'],
];
const VINCULAR = [
  ['Con su API y su permiso', 'Solo si la otra plataforma ofrece una conexión autorizada. Nunca leyendo su web por detrás.'],
  ['Con el tuyo', 'Tú eliges si conectas tu cuenta y ves antes qué dato se lee y para qué.'],
  ['Lo mínimo', 'Un nombre público y tus resultados. Ni correo, ni pagos, ni mensajes.'],
  ['Y se deshace', 'Desconectar borra en VANTS lo que se hubiera leído.'],
];

const ficha = (p) => `<article class="va-ps-ficha" data-plataforma="${p.id}">
    <header><p class="va-ps-estado">Plataforma independiente${p.acuerdo ? '' : ' · No hay acuerdo con VANTS'}</p>
      <h2>${p.nombre}</h2><p>${p.lema}</p></header>
    <dl>${p.datos.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <footer><div class="va-ps-botones">${p.salidas.map(([texto], i) => `<button type="button" class="va-btn${i ? '' : ' va-accent'}" data-salida="${p.id}:${i}">${texto}${icono('fuera')}</button>`).join('')}</div>
      <small>Datos de su web pública, vistos el ${p.visto}. Pueden cambiar.</small></footer>
  </article>`;
const punto = ([titulo, texto]) => `<li><h3>${titulo}</h3><p>${texto}</p></li>`;

// Antes de salir se dice adónde se va y qué cambia. El enlace es el de su web, sin nada añadido.
function avisar(p, url) {
  const d = dialogo('va-ps-aviso', 'Vas a salir de VANTS');
  d.innerHTML = `<article><div class="va-ps-aviso-cabeza"><h2>Vas a salir de VANTS</h2>${cerrar}</div>
    <p>Se abre la web de ${p.nombre} en otra pestaña. Es una plataforma independiente: allí usas una cuenta aparte y valen sus condiciones.</p>
    <ul><li>VANTS no envía tus datos ni sabe si te registras.</li>
      <li>Algunos de sus torneos cobran entrada. Mira sus reglas antes de pagar.</li>
      ${p.adultos ? '<li>Su web es para mayores de 18 años.</li>' : ''}</ul>
    <div class="va-dialogo-botones"><button type="button" class="va-btn" data-close>Quedarme en VANTS</button>
      <a class="va-btn va-accent" href="${esc(url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${p.adultos ? 'Tengo 18 años o más: abrir' : 'Abrir'} ${p.nombre}</a></div></article>`;
  d.showModal();
}

export function plataformas(page) {
  page.innerHTML = `<div class="va-ps">
    <section class="va-portadilla">${campo({ ancho: 1440, alto: 360, paso: 12, v: { x: 940, y: -40, alto: 440 }, apertura: [500, 1440] })}
      <div class="va-ancho"><h1>Compite también fuera de VANTS</h1>
        <p>Otras plataformas donde puedes jugar. Son independientes: aquí las descubres y tú decides si entras.</p></div></section>
    <div class="va-ancho">
      ${PLATAFORMAS.map(ficha).join('')}
      <section class="va-ps-bloque"><h2>Lo que pasa cuando sales</h2><ul>${REGLAS.map(punto).join('')}</ul></section>
      <section class="va-ps-bloque"><h2>Conectar cuentas <span class="va-sello">En estudio</span></h2>
        <p>Hoy no se puede unir tu cuenta de VANTS con la de otra plataforma. Si llega, será así:</p>
        <ul>${VINCULAR.map(punto).join('')}</ul></section>
      <section class="va-ps-cierre"><div><h2>¿Llevas una plataforma o una liga?</h2><p>Cuéntanos qué haces y vemos cómo sumar jugadores en los dos lados.</p></div>
        <a class="va-btn va-accent" href="/marcas#contacto">Escribir a VANTS</a></section>
    </div></div>`;
  animar(page.querySelector('.va-portadilla'));
  page.querySelector('.va-ps').addEventListener('click', (e) => {
    const b = e.target.closest('[data-salida]');
    if (!b) return;
    const [id, i] = b.dataset.salida.split(':');
    const p = PLATAFORMAS.find((x) => x.id === id);
    avisar(p, p.salidas[i][1]);
  });
}
