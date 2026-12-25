// Lo de Allstar que comparten Conexiones, Tus clips, el perfil y Highlights: cómo está tu conexión, buscar tus clips
// y el reproductor.
import { pedirArena } from './api.js';
import { mensajes } from './base.js';

// Qué falta o cómo está (`conexion` en /api/arena/clips y /api/arena/conexiones). Conectar es dar permiso a VANTS para
// buscar tus clips por tu cuenta de Steam: Allstar no tiene una página donde autorizarlo.
const ESTADOS = {
  sin_steam: 'Vincula primero tu cuenta de Steam: con ella se sabe qué clips son tuyos.',
  otra_cuenta: 'Tu Steam también está en otra cuenta de VANTS y sus clips salen en esa. Si los quieres en esta, desconéctalo y vuelve a vincularlo.',
  sin_discord: 'Vincula tu cuenta de Discord: salen los clips de quienes están en la comunidad de VANTS.',
  fuera_servidor: 'Entra en el servidor de Discord de VANTS con la cuenta que tienes vinculada.',
  desconectado: 'Conéctalo y tus clips de CS2 saldrán solos en tu perfil y en Highlights.',
  pendiente: 'Todo listo: VANTS buscará tus clips en Allstar.',
  sin_clips: 'Allstar no nos ha dado ningún clip de CS2 de tu cuenta de Steam. Comprueba que en Allstar usas esa misma cuenta.',
  error: 'Allstar no respondió la última vez. Lo volveremos a intentar.',
};
export const plural = (n) => `${n} ${n === 1 ? 'clip' : 'clips'}`;
export const conectado = (c) => ['pendiente', 'conectado', 'sin_clips', 'error'].includes(c?.estado);
export function textoConexion(c) {
  if (!c) return 'No se ha podido comprobar.';
  if (conectado(c) && !c.visible) return 'Tus clips de Allstar están ocultos: solo los ves tú.';
  return ESTADOS[c.estado] ?? `${plural(c.clips)} en VANTS: salen en tu perfil y en Highlights.`;
}

// Busca ahora en Allstar: { nuevos, conexion }.
export const buscarClips = () => pedirArena('clips/revisar', { cuerpo: {}, espera: 50000 });
export const textoNuevos = (n) => (n ? `${plural(n)} ${n === 1 ? 'nuevo' : 'nuevos'}.` : 'No hay clips nuevos.');
export const porQueNo = mensajes({
  fallo: 'Allstar no responde ahora mismo. Vuelve a intentarlo en un momento.',
  servicio_no_disponible: 'Allstar no responde ahora mismo. Vuelve a intentarlo en un momento.',
  muy_pronto: 'Acabamos de buscar. Espera un par de minutos y vuelve a intentarlo.',
  no_cumple: 'Falta algo por conectar. Recarga la página para ver qué.',
});

// Reproductor de un clip de Allstar. `clipUrl` es el que manda Allstar en sus avisos (vants-integraciones,
// src/allstar.js): se usa tal cual y solo se le añaden parámetros. Uso:
//   caja.append(reproductorAllstar(clip.clip_url, { location: 'matchHistory' }));
const LUGARES = ['homePage', 'userProfile', 'matchResults', 'matchHistory', 'watchFeed'];

// uid: SteamID64 de quien está mirando, si se sabe (llega a Allstar). location: dónde se ve, uno de LUGARES.
// Devuelve null si el enlace no es de Allstar.
export function reproductorAllstar(clipUrl, { uid, location, titulo = 'Clip de Allstar' } = {}) {
  if (!URL.canParse(clipUrl) || new URL(clipUrl).origin !== 'https://allstar.gg') return null;
  const url = new URL(clipUrl);
  if (uid) url.searchParams.append('UID', uid);
  if (LUGARES.includes(location)) url.searchParams.append('location', location);

  const marco = document.createElement('iframe');
  marco.className = 'va-allstar';
  marco.src = url.href;
  marco.title = titulo;
  marco.allow = 'clipboard-write';
  for (const a of ['allowfullscreen', 'mozallowfullscreen', 'webkitallowfullscreen']) marco.setAttribute(a, '');
  return marco;
}
