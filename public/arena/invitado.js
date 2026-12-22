// Vista sin sesión y pie de Arena, con la forma de la web de referencia (app.overskill.gg).
// Textos, marca y enlaces son de VANTS.
import { entrarYVolver } from './base.js';

const trazo = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;

export const STEAM_ICONO = trazo(
  'M12 2a10 10 0 1 1-9.6 12.8l5.1 2.1a3 3 0 0 0 5.9-.8l3.6-2.6a4 4 0 1 0-4-4l-2.5 3.6a3 3 0 0 0-2.2.4L3 11.4A10 10 0 0 1 12 2 M16.6 10a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 1 1 3.2 0',
);

// Al volver de Steam, /es/cs2/play abre otra vez Jugar (src/worker.js).
const conSteam = (vuelta) => '/auth/steam/start?returnTo=' + encodeURIComponent(vuelta);
export const ENTRAR_CON_STEAM = conSteam('/es/cs2/play');

// Con un enlace de invitación (#cs2/play?sala=CODIGO) se entra y se vuelve al mismo enlace, que mete en la sala.
export function jugarSinSesion(page) {
  const invitado = /^sala=[A-Za-z0-9]{6}$/.test(location.hash.split('?')[1] ?? '');
  page.innerHTML = `<section class="va-conecta" aria-labelledby="va-conecta-titulo">
  <span class="va-conecta-icono">${STEAM_ICONO}</span>
  <h1 id="va-conecta-titulo">${invitado ? 'Te han invitado a una sala' : 'Conecta Steam para jugar'}</h1>
  <p>${
    invitado
      ? 'Entra con tu cuenta de Steam y te llevamos directo a la sala de tu amigo.'
      : 'Vincula tu cuenta de Steam y entra a la cola de CS2. Rankings, torneos y highlights se pueden ver sin cuenta.'
  }</p>
  <a class="va-steam" href="${invitado ? conSteam('/' + location.hash) : ENTRAR_CON_STEAM}">${STEAM_ICONO}<span>Conecta con Steam</span></a>
  <p class="va-conecta-otros">¿Ya tienes cuenta VANTS con Google, Discord o email? <a href="${entrarYVolver()}">Entra aquí</a>.</p>
</section>`;
}

const REDES = [
  ['Discord de VANTS', 'https://discord.gg/7HdrQffZUj',
    'M8 5.5q4-1.4 8 0l1.6 2.4q2.3 4.3 1.5 9.1l-3 1.5-1.2-1.8q-2.9.8-5.8 0L7.9 18.5l-3-1.5q-.8-4.8 1.5-9.1z M9.6 12.6h.01 M14.4 12.6h.01'],
  ['VANTS en X', 'https://x.com/vantsgg', 'M4 4l16 16 M20 4 4 20'],
  ['VANTS en Instagram', 'https://www.instagram.com/vantsgames',
    'M7.5 3h9A4.5 4.5 0 0 1 21 7.5v9a4.5 4.5 0 0 1-4.5 4.5h-9A4.5 4.5 0 0 1 3 16.5v-9A4.5 4.5 0 0 1 7.5 3 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17.2 6.8h.01'],
  ['VANTS en TikTok', 'https://www.tiktok.com/@vantsgg', 'M14 3v12.5a3.5 3.5 0 1 1-3.5-3.5 M14 3q.8 4 5 4.5'],
  ['VANTS en YouTube', 'https://www.youtube.com/@vantsgg',
    'M3 8.5Q3 5.5 6 5.5h12q3 0 3 3v7q0 3-3 3H6q-3 0-3-3z M10 9.2l4.8 2.8-4.8 2.8z'],
  ['VANTS en Twitch', 'https://www.twitch.tv/vantsgg', 'M4.5 3H20v10.5L15.5 18h-4l-3 3v-3h-4z M10.5 7.5v4 M15 7.5v4'],
];

const ENLACES = [
  ['Jugar', '/es/cs2/play'],
  ['Ranking', '/es/cs2/rankings'],
  ['VANTS PC', '/descargas'],
  ['Soporte', '/#soporte'],
  ['Marcas', '/marcas'],
];

// `demo`: dentro de Arena aún hay partes con datos de ejemplo y el pie lo avisa; las páginas públicas no las tienen.
export function pie({ demo = true } = {}) {
  const f = document.createElement('footer');
  f.id = 'va-pie';
  f.className = 'va wrap';
  const redes = REDES.map(
    ([nombre, href, d]) =>
      `<a href="${href}" target="_blank" rel="noopener noreferrer" aria-label="${nombre}" title="${nombre}">${trazo(d)}</a>`,
  ).join('');
  const enlaces = ENLACES.map(([nombre, href]) => `<a href="${href}">${nombre}</a>`).join('');
  f.innerHTML = `<div class="va-pie-fila">
  <a class="va-pie-marca" href="/" aria-label="VANTS, ir al inicio"><img src="/ui/vants-emblema-v.png" alt="" width="30" height="30"><b>VANTS</b></a>
  <nav class="va-pie-redes" aria-label="Redes de VANTS">${redes}</nav>
</div>
<nav class="va-pie-enlaces" aria-label="Enlaces de VANTS">${enlaces}</nav>
<div class="va-pie-legal">
  <p>© ${new Date().getFullYear()} VANTS. Todos los derechos reservados.${demo ? ' · Vista previa: algunos datos son de ejemplo.' : ''}</p>
  <nav aria-label="Textos legales"><a href="/terminos">Términos</a><a href="/privacidad">Privacidad</a></nav>
</div>`;
  return f;
}
