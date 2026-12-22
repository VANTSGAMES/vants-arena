// Los juegos de VANTS, con los mismos identificadores que vants-integraciones: nombre y arte de cada uno.
export const JUEGOS = {
  cs2: 'CS2',
  valorant: 'VALORANT',
  lol: 'League of Legends',
  fortnite: 'Fortnite',
  freefire: 'Free Fire',
  warzone: 'Warzone',
  fc27: 'EA SPORTS FC 27',
  wildrift: 'Wild Rift',
  mlbb: 'Mobile Legends',
  smash: 'Super Smash Bros.',
  clashroyale: 'Clash Royale',
};
const CON_ARTE = new Set(['cs2', 'valorant', 'lol', 'fortnite', 'freefire', 'warzone']);

export const nombreJuego = (juego) =>
  Object.hasOwn(JUEGOS, juego) ? JUEGOS[juego] : String(juego).replace(/-/g, ' ').toUpperCase();
export const arteJuego = (juego) => (CON_ARTE.has(juego) ? `/ui/${juego}.webp` : null);
