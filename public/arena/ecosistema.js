// Ecosistema (#ecosistema): lo que VANTS tiene además de la web (VANTS PC, Clipper, Difusión, Highlights y el Discord) y las cuentas
// que se conectan. Solo se cuenta lo que ya funciona: si una herramienta cambia, cambia aquí y en la Guía (guia.js).
import { entrarYVolver, icono } from './base.js';
import { campo, animar } from './cinetica.js';

const DISCORD = 'https://discord.gg/7HdrQffZUj';
const conexion = (red) => '#configuracion/conexiones?' + red;
// [red, nombre, para qué, ¿se puede ya?]
const CUENTAS = [
  ['steam', 'Steam', 'Entras en VANTS y encontramos tus clips de CS2.'],
  ['faceit', 'FACEIT', 'Tu nivel, tu ELO y tus partidas, en el ranking y en tu perfil.'],
  ['discord', 'Discord', 'Tu rango de VALORANT y los avisos de la comunidad.'],
  ['twitch', 'Twitch', 'Cuando emites, sales en la portada y en Discord.'],
  ['kick', 'Kick', 'Lo mismo, con tu canal de Kick.'],
  ['youtube', 'YouTube', 'Publica en tu canal los clips que haces con VANTS PC.'],
  ['allstar', 'Allstar', 'Tus clips de CS2, en tu perfil y en Highlights.'],
  ['epic', 'Epic Games', 'Tu Fortnite, en tu perfil.'],
  ['riot', 'Riot Games', 'Pendiente de que Riot apruebe la aplicación de VANTS.', false],
];

export function ecosistema(page, { conSesion }) {
  const conectar = conSesion ? '#configuracion/conexiones' : entrarYVolver('configuracion/conexiones');
  page.innerHTML = `<div class="va-ec">
    <section class="va-portadilla">${campo({ ancho: 1440, alto: 360, paso: 12, v: { x: 940, y: -40, alto: 440 }, apertura: [500, 1440] })}
      <div class="va-ancho"><h1>Ecosistema VANTS</h1>
        <p>La partida empieza antes de entrar al servidor y sigue después. Esto es lo que VANTS pone alrededor.</p></div></section>
    <div class="va-ancho">
      <section class="va-ec-pc">
        <div><h2>VANTS PC</h2><p>La aplicación gratuita para Windows 10 y 11. Tus torneos y tu equipo en el escritorio, y tus jugadas guardadas mientras juegas.</p>
          <div class="va-ps-botones"><a class="va-btn va-accent" href="/descargas">Descargar VANTS PC</a></div></div>
        <div class="va-ec-clipper"><h2>VANTS Clipper</h2>
          <ol><li><b>Juegas</b><span>Graba la partida en tu ordenador, no en la nube.</span></li>
            <li><b>Marcas</b><span>Con una tecla o diciendo «saca clip». En CS2 y VALORANT también guarda solas tus jugadas.</span></li>
            <li><b>Decides</b><span>El clip es tuyo: lo guardas, lo subes a VANTS o lo publicas en tu YouTube.</span></li></ol></div>
      </section>
      <div class="va-ec-tres">
        <section><h2>Difusión</h2><p>Un marcador para OBS con tu ELO, tu racha o tu torneo. Se pone al día solo mientras emites en Twitch o Kick.</p>
          ${conSesion ? '<button type="button" class="va-btn" data-social="difusion">Abrir Difusión</button>' : `<a class="va-btn" href="${entrarYVolver('ecosistema')}">Entrar para usarla</a>`}</section>
        <section><h2>Highlights</h2><p>Las jugadas de la comunidad en un solo sitio, hechas con VANTS PC o con Allstar.</p><a class="va-btn" href="#cs2/clips">Ver Highlights</a></section>
        <section><h2>Discord de VANTS</h2><p>Avisos de torneos, directos y clips, tu rango de VALORANT y el equipo de VANTS.</p><a class="va-btn" href="${DISCORD}" target="_blank" rel="noopener noreferrer">Entrar en el Discord</a></section>
      </div>
      <section class="va-ec-cuentas"><div class="va-ec-cabeza"><h2>Tus cuentas, conectadas</h2><p>Conectas las que quieras y las quitas cuando quieras. VANTS nunca te pide la contraseña de otra plataforma.</p></div>
        <ul aria-label="Cuentas que se conectan">${CUENTAS.map(([red, nombre, texto, lista = true]) => `<li data-red="${red}"${lista ? '' : ' data-pendiente'}><b>${nombre}</b><p>${texto}</p>${lista && conSesion ? `<a href="${conexion(red)}" aria-label="Conectar ${nombre}">${icono('ir')}</a>` : ''}</li>`).join('')}</ul>
        <a class="va-btn va-accent" href="${conectar}">${conSesion ? 'Ir a Conexiones' : 'Entrar y conectar'}</a></section>
      <section class="va-ps-cierre"><div><h2>Otras plataformas</h2><p>Webs independientes donde también puedes competir.</p></div><a class="va-btn" href="#plataformas">Ver plataformas</a></section>
    </div></div>`;
  animar(page.querySelector('.va-portadilla'));
}
