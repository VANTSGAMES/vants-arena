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
