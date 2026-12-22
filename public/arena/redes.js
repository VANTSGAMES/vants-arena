// Las plataformas que se vinculan a una cuenta VANTS: su nombre y su logo (public/ui/redes).
const NOMBRES = {
  steam: 'Steam',
  faceit: 'FACEIT',
  discord: 'Discord',
  epic: 'Epic Games',
  riot: 'Riot Games',
  twitch: 'Twitch',
  kick: 'Kick',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  x: 'X',
  instagram: 'Instagram',
  google: 'Google',
};
const LOGOS = {
  steam: 'steam.svg',
  faceit: 'faceit.png',
  discord: 'discord.png',
  epic: 'epic.svg',
  riot: 'riot.svg',
  twitch: 'twitch.svg',
  kick: 'kick.svg',
  tiktok: 'tiktok.svg',
  youtube: 'youtube.svg',
  x: 'x.svg',
  instagram: 'instagram.svg',
};
const clave = (red) => String(red ?? '').toLowerCase();

export const esRed = (red) => Object.hasOwn(NOMBRES, clave(red));
export const nombreRed = (red) => {
  if (esRed(red)) return NOMBRES[clave(red)];
  const texto = String(red || 'Cuenta');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};
// HTML del logo, o '' si no hay. Es decorativo: el nombre va siempre al lado o en la etiqueta.
export const logoRed = (red) => (Object.hasOwn(LOGOS, clave(red)) ? `<img src="/ui/redes/${LOGOS[clave(red)]}" alt="" width="20" height="20">` : '');
