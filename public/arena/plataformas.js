// Dónde jugar (#plataformas) reúne los torneos de VANTS y las copas que crean los jugadores.
import { icono } from './base.js';

// [título, texto, enlace, texto del enlace]. Es un camino: el orden cuenta.
const CAMINO = [
  ['Arma tu equipo', 'Créalo en VANTS e invita con un código. Aquí tienen el chat y su página.', '#equipos', 'Ver equipos'],
  ['Entra a un torneo', 'A uno de VANTS o a uno que crees tú, de CS2 o VALORANT, y sigue el cuadro hasta la final.', '#torneos', 'Ver torneos'],
  ['Guarda la jugada', 'VANTS PC graba mientras juegas. Sacas el clip con una tecla o diciendo «saca clip».', '/descargas', 'Descargar VANTS PC'],
  ['Que se vea', 'Súbelo a Highlights y queda en tu perfil, para tu equipo y para quien te busque.', '#cs2/clips', 'Ver Highlights'],
];

const paso = ([titulo, texto, href, enlace]) => `<li><h3>${titulo}</h3><p>${texto}</p>
    <a class="va-ps-ir" href="${href}">${enlace}${icono('ir')}</a></li>`;

export function plataformas(page) {
  page.innerHTML = `<div class="va-ps">
    <section class="va-portadilla"><div class="va-ancho"><h1 data-titulo="Dónde jugar">Juega torneos en VANTS</h1>
        <p>Entra a los que organiza VANTS o crea el tuyo, de CS2 o VALORANT.</p>
        <div class="va-ps-botones"><a class="va-btn va-accent" href="#torneos">Ver torneos</a><a class="va-btn va-hueco" href="#torneos?crear">Crear un torneo</a></div></div></section>
    <div class="va-ancho">
      <section class="va-ps-lados"><h2>Dos formas de jugar en VANTS</h2><div>
        <article><h3>Torneos por equipos</h3>
          <p>Reúne a tu equipo, elige un torneo de CS2 o VALORANT y sigue el cuadro hasta la final.</p>
          <footer><a class="va-btn va-accent" href="#torneos">Ver torneos</a></footer>
        </article>
        <article><h3>Tu propia copa 1v1</h3>
          <p>Invita a tus rivales y juega por eliminación directa. Con PRO puedes reunir hasta 32 jugadores.</p>
          <footer><a class="va-btn va-accent" href="#torneos?crear">Crear un torneo</a></footer>
        </article>
      </div><p>Gana créditos por jugar, ganar y llegar a la final.</p></section>
      <section class="va-ps-camino"><h2>Del torneo a tu perfil</h2><ol>${CAMINO.map(paso).join('')}</ol></section>
      <section class="va-ps-cierre"><div><h2>¿Quieres patrocinar un torneo?</h2><p>Cuéntanos cómo te gustaría apoyar a los equipos de VANTS.</p></div>
        <a class="va-btn va-accent" href="/marcas#contacto">Escribir a VANTS</a></section>
    </div></div>`;
}
