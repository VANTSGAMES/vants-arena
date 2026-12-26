// Los dibujos de los logros, hechos para VANTS, y la insignia que los enmarca: un escudo acabado en V, con el color de su
// rareza y una marca por cada nivel conseguido. Son trazos en una cuadrícula de 24 × 24.
import { candado, sello } from './medallas.js';
import { esc } from './base.js';

const o = (x, y, r) => `M${x + r} ${y}a${r} ${r} 0 1 1 ${-2 * r} 0 ${r} ${r} 0 1 1 ${2 * r} 0`;

export const DIBUJOS = {
  // Lo general
  bandera: 'M5 21V4h13l-3 4 3 4H5',
  pista: 'M8 3 4 21 M16 3l4 18 M12 4v3 M12 10.5v3 M12 17v3',
  avance: 'M4 6l7 6-7 6z M13 6l7 6-7 6z',
  rayo: 'M13 2 5 13.5h6L10 22l9-12h-6.5z',
  diana: o(12, 12, 9) + o(12, 12, 5) + o(12, 12, 1),
  mira: o(12, 12, 7) + 'M12 2v6 M12 16v6 M2 12h6 M16 12h6',
  mapa: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z M9 4v14 M15 6v14',
  billete: 'M2 7h20v10H2z M5.5 12h.01 M18.5 12h.01' + o(12, 12, 3),
  escalera: 'M3 20h5v-5h5v-5h5V5h3',
  espejo: 'M12 3v18 M9 7 3 17h6z M15 7l6 10h-6z',
  mundo: o(12, 12, 9) + 'M3 12h18 M12 3c5 5 5 13 0 18 M12 3c-5 5-5 13 0 18',
  copa: 'M7 4h10v6a5 5 0 0 1-10 0z M7 6H3c0 4 1.5 6 4.5 6 M17 6h4c0 4-1.5 6-4.5 6 M12 15v4 M8 20h8',
  calendario: 'M4 5h16v15H4z M4 10h16 M8 3v4 M16 3v4 M8 14.5h.01 M12 14.5h.01 M16 14.5h.01',
  dos: o(8.5, 8.5, 3.5) + o(17, 9.5, 2.5) + 'M2 20c0-4 3-6 6.5-6s6.5 2 6.5 6 M17 14.5c3 0 5 2 5 5.5',
  carnet: 'M3 5h18v14H3z M5.5 16c.5-2 1.800-3 3.5-3s3 1 3.5 3 M15 10h3.5 M15 14h3.5' + o(9, 9.800, 2),
  claqueta: 'M3 10h18v10H3z M3 10l-.8-3.700L19.800 3l.8 3.600z M8 5.200l2.200 3.5 M13 4.300l2.200 3.5',
  escudo: 'M12 3l8 3v6c0 5-3.5 8-8 9.5C7.5 20 4 17 4 12V6z M8.5 12l2.5 2.5 4.5-4.5',
  estanteria: 'M4 3v18 M20 3v18 M4 11h16 M4 20h16 M8 11V6h3v5 M14 11l1-5 2.5.5-1 4.5 M8 20v-4h8v4',
  arena: 'M6 3h12 M6 21h12 M7 3c0 5 5 6 5 9s-5 4-5 9 M17 3c0 5-5 6-5 9s5 4 5 9 M9.5 18h5',
  nivel: 'M4 20v-5 M9.300 20v-8 M14.600 20V8.5 M20 20V4',
  charla: 'M4 5h16v11h-8l-5 4v-4H4z M8.5 10.5h.01 M12 10.5h.01 M15.5 10.5h.01',
  moneda: o(12, 12, 9) + 'M8.5 8.5 12 16l3.5-7.5',
  laurel: 'M8 21c-4-2-6-6-5-13 M16 21c4-2 6-6 5-13 M3.200 11c2 0 3 1 3 3 M4.5 16c2-.5 3.5.5 4 2.5 M20.800 11c-2 0-3 1-3 3 M19.5 16c-2-.5-3.5.5-4 2.5 M12 6l1.200 2.5 2.800.4-2 2 .5 2.800L12 12.400l-2.5 1.300.5-2.800-2-2 2.800-.4z',
  estrella: 'M12 3l2.700 5.800 6.300.8-4.600 4.400 1.200 6.200-5.600-3-5.600 3 1.200-6.200L3 9.600l6.300-.8z',
  medalla: 'M8 3l4 7 4-7 M12 13v4' + o(12, 15, 5),
  corona: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z',
  podio: 'M9 8h6v12H9z M3 13h6v7H3z M15 15h6v5h-6z M12 3v2.5',
  lista: 'M9 6h11 M9 12h11 M9 18h11 M3.5 6l1 1 2-2 M3.5 12l1 1 2-2 M3.5 18l1 1 2-2',
  libro: 'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2z M12 6v14',
  brillo: 'M6 4h12l4 6-10 11L2 10z M2 10h20 M9 10l3 11 3-11 M6 4l3 6 3-6 3 6 3-6',
  interrogante: 'M8 9a4 4 0 1 1 6 3.5c-1.5 1-2 1.700-2 3.5 M12 20h.01',

  // Partidas y jugadas
  tres: 'M12 3l3.5 6h-7z M6 13l3.5 6h-7z M18 13l3.5 6h-7z',
  cero: 'M17 12c0 5-2 8-5 8s-5-3-5-8 2-8 5-8 5 3 5 8 M8.5 17.5l7-11',
  reloj: o(12, 12, 9) + 'M12 7v5.5l3.5 2',
  cronometro: o(12, 14, 8) + 'M12 14l3-4 M10 2h4 M12 2v4 M18.5 6.5 20 5',
  tijera: o(6.5, 7, 2.5) + o(6.5, 17, 2.5) + 'M8.600 8.5 20 17 M8.600 15.5 20 7',
  casa: 'M3 11l9-7 9 7 M5.5 9.5V20h13V9.5 M10 20v-6h4v6',
  vuelta: 'M20 19V9a5 5 0 0 0-10 0v8 M6 13l4 4 4-4',
  pluma: 'M20 4C11 4 6 9 6 17 M20 4c0 8-4 12-11 12 M4 20l9-9.5 M8 12h5',
  muro: 'M3 5h18v14H3z M3 9.700h18 M3 14.300h18 M9 5v4.700 M16 5v4.700 M7 9.700v4.600 M13 9.700v4.600 M10 14.300V19 M17 14.300V19',
  rodillo: o(6.5, 15.5, 4.5) + o(18.5, 17.5, 2.5) + 'M6.5 11V7h7v8H16 M13.5 10H19v5',
  casco: 'M4 14a8 8 0 0 1 16 0v3h-7v-3H4v3h9 M13 14h7',
  manos: 'M2 10l5-3 5 3 5-3 5 3 M2 10v5l4 1 5 4.5h2L20 15l2-5 M12 10l-3.5 3.5a1.5 1.5 0 0 0 2.200 2.200L13 13.5l4 4',
  puerta: 'M6 21V4l9-1.5V21.5z M15 5h3v16 M3 21h18 M12 12h.01',
  llama: 'M12 3c1 4 6 5.5 6 11a6 6 0 0 1-12 0c0-3 1.5-4 2.5-6 .5 1.5 1 2.5 2 3C11 8.5 10.5 6 12 3z M12 20c-1.700 0-2.800-1.200-2.800-2.800s1.300-2.200 2.800-4.200c1.5 2 2.800 2.600 2.800 4.200S13.700 20 12 20',
  martillo: 'M13 3l8 8-3 3-8-8z M13 9 3 19l2 2 10-10',
  bisturi: 'M3 21l7-7 M10 14l8-10c2 4 1 8-3 10l-2.5 2.5z',
  cuchillo: 'M3 21l6-6 M7 13l4 4 M9 15 19 3c1.5 4 0 9-8 14',
  sol: o(12, 12, 4) + 'M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2',
  granada: o(12, 15, 6) + 'M10 9V5h4v4 M14 6h3l2 4 M6.5 13h11 M12 9v12',
  pared: 'M10 9.5V3h4v6.5 M14 14.5V21h-4v-6.5 M2 12h18 M16.5 8.5 20 12l-3.5 3.5',
  alas: 'M12 14C10 9 7 7 2 6c0 4 1 6 4 7-1 .5-2 .5-3 .5 1 3 4 4 9 3 M12 14c2-5 5-7 10-8 0 4-1 6-4 7 1 .5 2 .5 3 .5-1 3-4 4-9 3 M12 13v7',
  nube: 'M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z',
  ojo: 'M3 12c3-5 6-7 9-7s6 2 9 7c-3 5-6 7-9 7s-6-2-9-7z M4 20 20 4',
  ojoabierto: 'M3 12c3-5 6-7 9-7s6 2 9 7c-3 5-6 7-9 7s-6-2-9-7z' + o(12, 12, 3),
  sinmira: o(12, 12, 7) + 'M12 5v14 M5 12h14 M4 4l16 16',
  saltomira: o(12, 9, 6) + 'M12 3v12 M6 9h12 M6 21l6-4 6 4',
  dosbala: o(7, 12, 3) + o(16, 12, 3) + 'M1 12h22',
  corazon: 'M12 20C5 15 3 12 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 12 19 15 12 20z M6 12h3l1.5-2.5 2 5L14 12h4',
  montana: 'M2 19 9 6l4 7 2-3 7 9z M7 10l2 1.5 1.700-1.300',
  punto: 'M4 8V4h4 M16 4h4v4 M20 16v4h-4 M8 20H4v-4' + o(12, 12, 2),
  antifaz: 'M2 9c3-1.5 6-1 10 1 4-2 7-2.5 10-1 0 5-2 8-5 8-2.5 0-3.5-2-5-2s-2.5 2-5 2c-3 0-5-3-5-8z M6 12c1.200-1 2.5-1 4 .5 M18 12c-1.200-1-2.5-1-4 .5',
  flechas: 'M4 8h13 M13 4l4 4-4 4 M20 16H7 M11 12l-4 4 4 4',
  bomba: 'M5 8h14v11H5z M8 8V5h8v3 M8 12h5v4H8z M16 12h.01 M16 15.5h.01',
  alicates: 'M8 3c-1 4 1 7 4 9 3-2 5-5 4-9 M12 12l-5 9 M12 12l5 9 M10.5 5v3 M13.5 5v3',
  caras: 'M2 12h7 M6 8.5 9.5 12 6 15.5 M22 12h-7 M18 8.5 14.5 12l3.5 3.5 M12 5v14',
  regla: 'M2 9h20v7H2z M6 9v3 M10 9v4 M14 9v3 M18 9v4',
  candado: 'M5 11h14v9H5z M8 11V8a4 4 0 0 1 8 0v3 M12 14.5v2',
  barrera: 'M3 8h18v5H3z M6 13v7 M18 13v7 M8 8l-3 5 M13.5 8l-3 5 M19 8l-3 5',

  // Puntería y armas
  copo: 'M12 2v20 M3.300 7l17.400 10 M20.700 7 3.300 17 M9.5 4 12 6.5 14.5 4 M9.5 20l2.5-2.5 2.5 2.5',
  mas: o(12, 12, 9) + 'M12 8v8 M8 12h8',
  onda: 'M2 12h4l2.5-7 4 14 3-9 1.5 2H22',
  barras: 'M3 20h18 M5 20v-5h3v5 M10.5 20V9.5h3V20 M16 20V4h3v16',
  bala: 'M4 9h9c4 0 6 1.5 8 3-2 1.5-4 3-8 3H4z M8 9v6',
  altura: o(12, 7, 3) + 'M2 7h4 M18 7h4 M6 21c0-5 2-8 6-8s6 3 6 8',
  puntos: [[12, 20], [12, 16], [11, 12], [8, 9], [11, 6], [15, 5], [18, 8]].map(([x, y]) => o(x, y, 1)).join(''),
  porcentaje: 'M19 5 5 19' + o(7, 7, 2.5) + o(17, 17, 2.5),
  toque: o(8, 12, 5) + 'M22 12H9 M12.5 8.5 9 12l3.5 3.5',
  cadena: 'M10 14a4 4 0 0 1 0-5.700l3-3a4 4 0 0 1 5.700 5.700L17 12.700 M14 10a4 4 0 0 1 0 5.700l-3 3a4 4 0 0 1-5.700-5.700L7 11.300',
  fusil: 'M1.5 10H6l1.5-2H15l1 1.5h6.5 M1.5 10v4.5l5-2H15l1-3 M10 12.5c0 2.5.8 4.5 2.200 6.5l2.300-1c-1.200-2-1.700-3.5-1.700-5.5 M8 12.5l-1.200 4h2 M20 9.5v-2',
  carabina: 'M1.5 9.5H7V7.5h7v2h8.5 M1.5 9.5v5H4l2.5-3H16v-2 M8.5 11.5l-1.200 5h2.200l1.200-5 M12.5 11.5v5h2.300v-5 M9 7.5V6h4v1.5 M20 9.5v-2',
  francotirador: 'M1 13.5h4l3-2h15 M5 13.5l-2.5 4H6l2-3h5l1-3 M8 8.5h7.5 M9.5 8.5v3 M14 8.5v3 M19 11.5l-1 5 M20 11.5l1 5',
  pistola: 'M3 7h18v4H11l-1 2.5H8.5L7 19H3.5L5 11H3z M13 11c0 2-.8 2.5-2.800 2.5',
  deagle: 'M2 6h20v5.5H11.5l-1 2.5H9l-1.5 6H3L4.700 11.5H2z M14 11.5c0 2-1 2.5-3.300 2.5 M15 6v3 M18.5 6v3 M2 9h20',
  subfusil: 'M4 7.5h12v4H4z M16 9.5h6 M6.5 11.5l-1 5H8l1-5 M11 11.5V20h2.5v-8.5 M4 7.5 1.5 13',
  cargador: 'M7 3h9v13l-3 5H7z M7 7h9 M7 11h9 M7 15h9',
  caja: 'M3 8l9-4 9 4v9l-9 4-9-4z M3 8l9 4 9-4 M12 12v9',

  // Los mapas
  globo: 'M12 21c-4-5-6-8-6-11a6 6 0 0 1 12 0c0 3-2 6-6 11z' + o(12, 10, 2),
  mirage: 'M4 21V11q0-7 8-8 8 1 8 8v10z M9 21v-6a3 3 0 0 1 6 0v6',
  inferno: 'M8 21V9l4-6 4 6v12 M4 21h16 M10.5 13v-2a1.5 1.5 0 0 1 3 0v2z M8 16.5h8',
  nuke: 'M7 3c1 6-1 11-3 18h16c-2-7-4-12-3-18z M7.300 8h9.400 M6 14h12',
  ancient: 'M2 20h20 M4 20v-4h3v-4h3V8h4v4h3v4h3v4 M11 8V5h2v3',
  anubis: 'M12 11c-3-1-4-3-4-5a4 4 0 0 1 8 0c0 2-1 4-4 5z M12 11v11 M6 14h12',
  dust2: 'M2 20c4-6 8-6 11-2 3-4 6-3 9 0 M2 20h20' + o(15.5, 8, 3.5),
  train: 'M6 4h12v12H6z M6 10h12 M12 4v6 M9 16l-3 5 M15 16l3 5 M9 13h.01 M15 13h.01',
  overpass: 'M2 9h20 M2 13h20 M5 20c0-4 3-7 7-7s7 3 7 7 M3 13v7h2 M21 13v7h-2',
  vertigo: 'M6 21V7h7v14 M13 11h5v10 M3 21h18 M9 11h1 M9 14.5h1 M9 18h1 M9.5 7V2.5H20 M18 2.5V6',
  cache: 'M2 9l10-5 10 5v11H2z M7 20v-8h10v8 M7 16h10',
  cobblestone: 'M4 21V6h3v3h3V6h4v3h3V6h3v15z M10 21v-5a2 2 0 0 1 4 0v5',

  // Ascenso, rivales y torneos
  ola: 'M2 18c3 0 3-2 5-2s2 2 5 2 3-2 5-2 2 2 5 2 M3 12c2-7 9-9 15-6-4 0-5.5 3-3.5 6',
  cohete: 'M12 2c4 3 5 7 4 13H8C7 9 8 5 12 2z M8 11l-3 4v4l3-2 M16 11l3 4v4l-3-2 M10 18.5v2.5 M14 18.5v2.5' + o(12, 9, 1.5),
  rebote: 'M3 6l6 11 4-7 3 4 5-9 M17 5h4v4',
  espadas: 'M4 4l12 12 M20 4 8 16 M5 14l5 5 M19 14l-5 5 M4 20l2.5-2.5 M20 20l-2.5-2.5',
  balanza: 'M12 4v16 M7 20h10 M5 7h14 M5 7l-3 7h6z M19 7l-3 7h6z',
  pez: 'M3 12c3-5 10-6 14 0-4 6-11 5-14 0z M17 12l4-4v8z M7.5 11h.01',
  servidor: 'M4 4h16v7H4z M4 13h16v7H4z M8 7.5h.01 M8 16.5h.01 M12 7.5h5 M12 16.5h5',
  pasaporte: 'M5 3h14v18H5z M9 17.5h6 M8.5 10h7' + o(12, 10, 3.5),
  maleta: 'M4 8h16v12H4z M9 8V4h6v4 M8 8v12 M16 8v12',
  inscripcion: 'M6 5h12v16H6z M9 3h6v4H9z M9 14l2 2 4-4',
  llave: 'M3 5h6v14H3 M9 12h6 M15 8v8h6 M15 8h6',
  final: 'M5 21V3 M5 4h14v9H5 M5 8.5h14 M9.700 4v9 M14.300 4v9',
  estadio: 'M2 9c0-2.5 4.5-4 10-4s10 1.5 10 4-4.5 4-10 4S2 11.5 2 9z M2 9v7c0 2.5 4.5 4 10 4s10-1.5 10-4V9 M8 13v6.5 M16 13v6.5',
  explosion: 'M12 2l2 5 5-2-2 5 5 2-5 2 2 5-5-2-2 5-2-5-5 2 2-5-5-2 5-2-2-5 5 2z',

  // Constancia, comunidad y perfil
  semanas: 'M4 5h16v15H4z M4 10h16 M8 3v4 M16 3v4 M8 15l2.5 2.5 5.5-5',
  tarta: 'M4 12h16v8H4z M4 16c2 1.5 4 1.5 5.300 0 1.300 1.5 4 1.5 5.400 0 1.300 1.5 3.300 1.5 5.300 0 M8 12V8.5 M12 12V8.5 M16 12V8.5 M8 5.5V5 M12 5.5V5 M16 5.5V5',
  hoja: 'M5 19C5 9 10 4 20 4c0 10-5 15-15 15z M3.5 20.5 14 10',
  cinco: o(12, 7, 2.5) + o(5.5, 9, 2) + o(18.5, 9, 2) + 'M7.5 18c0-4 2-6 4.5-6s4.5 2 4.5 6z M2 17c0-3 1.5-4.5 3.5-4.5 M22 17c0-3-1.5-4.5-3.5-4.5',
  llavero: o(8, 8, 4.5) + 'M11.200 11.200 20 20 M16.5 16.5 19 14',
  sobre: 'M3 6h18v13H3z M3 7l9 7 9-7',
  repetir: 'M5 10V7h13 M15 4l3 3-3 3 M19 14v3H6 M9 14l-3 3 3 3',
  regalo: 'M4 11h16v9H4z M3 7h18v4H3z M12 7v13 M12 7C9 7 7 6 7.5 4S11 3.5 12 7c1-3.5 4-5 4.5-3S15 7 12 7',
  micro: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5.5 11a6.5 6.5 0 0 0 13 0 M12 17.5V21 M9 21h6',
  pulgar: 'M3 11h4v9H3z M7 11l4-8c2 0 2.5 1.5 2 3.5L12.5 9H19c1.5 0 2 1 1.800 2.200l-1.300 7c-.2 1.200-1 1.800-2 1.800H7',
  arroba: o(12, 12, 3.5) + 'M15.5 8.5v5c0 3 5 2.5 5-1.5a8.5 8.5 0 1 0-4 7.200',
  enchufe: 'M9 3v5 M15 3v5 M6 8h12v3a6 6 0 0 1-12 0z M12 17v4',
  emitir: o(12, 12, 2) + 'M8 16a6 6 0 0 1 0-8 M16 8a6 6 0 0 1 0 8 M5 19a10 10 0 0 1 0-14 M19 5a10 10 0 0 1 0 14',
  pantalla: 'M3 5h18v12H3z M10 8.5v5l4.5-2.5z M8 21h8 M12 17v4',
  imagen: 'M3 5h18v14H3z M3 16l5-5 4 4 3-3 6 6' + o(15.5, 9, 1.5),
  comillas: 'M4 13c0-4 1.5-6 5-7 M4 13h5v5H4z M13 13c0-4 1.5-6 5-7 M13 13h5v5h-5z',
  camara: 'M3 7h4l2-3h6l2 3h4v12H3z' + o(12, 13, 3.5),
  firma: 'M4 20h16 M6 16l1-4 9-9 3 3-9 9z',
  placa: 'M3 8h18v11H3z M10 8V4h4v4 M8.5 11.5 12 16.5l3.5-5',
  insecto: 'M8 11a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0z M12 11v9 M9.5 7.5 8 4.5 M14.5 7.5 16 4.5 M8 12H4 M16 12h4 M8 15.5 4 18 M16 15.5 20 18',
  pilar: 'M5 4h14 M6 7h12 M8 7v11 M16 7v11 M12 7v11 M6 18h12 M4 21h16',
};

// Los de los secretos: su dibujo tampoco se ve antes de tiempo, pero por sí solo no dice nada.
Object.assign(DIBUJOS, {
  luna: 'M20 14A8.5 8.5 0 1 1 10 4a7 7 0 0 0 10 10z',
  brujula: o(12, 12, 9) + 'M15.5 8.5l-2 5-5 2 2-5z',
  ancla: o(12, 5, 2) + 'M12 7v14 M5 13c0 5 3 8 7 8s7-3 7-8 M8 11h8',
  gato: 'M5 20V5l4 3.5h6L19 5v15z M9 13h.01 M15 13h.01 M10.5 16.5l1.5 1 1.5-1',
  brindis: 'M4 4l6 2-2 6c-2 1-5 0-5-2.5z M20 4l-6 2 2 6c2 1 5 0 5-2.5z M7 12l-2 8 M17 12l2 8 M3 20h4 M17 20h4 M12 2v2',
});

// El dibujo de un logro, sin marco. «txt:1v2» es un texto en lugar de un trazo.
export function dibujo(nombre) {
  if (!nombre.startsWith('txt:')) return Object.hasOwn(DIBUJOS, nombre) ? `<path d="${DIBUJOS[nombre]}"/>` : '';
  const texto = nombre.slice(4);
  return `<text x="12" y="12.5" font-size="${texto.length > 2 ? 11 : 14}">${esc(texto)}</text>`;
}
const caja = 'aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
export const icono = (nombre) => `<svg viewBox="0 0 24 24" class="va-lg-dibujo" ${caja}>${dibujo(nombre)}</svg>`;

// La insignia. `nivel`: los conseguidos de `niveles`; `clase`: cómo está (conseguido, pendiente o pronto).
export function insignia(nombre, { rareza, nivel, niveles, clase }) {
  const ancho = 9;
  const marcas = niveles > 1
    ? Array.from({ length: niveles }, (_, i) => {
        const x = 32 + (i - (niveles - 1) / 2) * ancho;
        return `<path class="va-lg-marca${i < nivel ? ' si' : ''}" d="M${x - 3} 70l3 2.600 3-2.600"/>`;
      }).join('')
    : '';
  if (clase !== 'conseguido' || !nivel) {
    return `<svg viewBox="0 0 64 76" class="va-lg-insignia ${clase} ${rareza}" aria-hidden="true">
      <path d="M4 17L18 3H60V51L46 65H4Z" fill="#141419" stroke="#37373f"/>
      <g transform="translate(18 20)" style="color:#666673">${candado.replace('<svg ', '<svg width="28" height="28" ')}</g>${marcas}</svg>`;
  }
  const temas = { bandera:'primeros', pista:'trayectoria', rayo:'jugadas', mira:'pulso', mapa:'territorio',
    billete:'economia', escalera:'ascenso', copa:'copas', calendario:'constancia', dos:'comunidad',
    carnet:'ficha', claqueta:'grabadas', escudo:'deportividad' };
  const signo = sello(temas[nombre]) || `<g class="vp-sello">${dibujo(nombre)}</g>`;
  return `<svg viewBox="0 0 64 76" class="va-lg-insignia ${clase} ${rareza}" ${caja}>
    <path d="M3 18L18 3H61V50L46 65H3Z" fill="#1a1a23" stroke="var(--tono,#ededff)" stroke-width="1.7"/>
    <path d="M6 20L20 6H58L6 46Z" fill="white" opacity=".07" stroke="none"/>
    <path d="M4 26V18L18 4H25M39 64H46L60 50V43" stroke="#ff2345" stroke-width="3"/>
    <path d="M13 57H22M53 11H50" stroke="var(--tono,#ededff)" stroke-width="2"/>
    <svg x="15" y="17" width="34" height="34" viewBox="0 0 24 24">${signo}</svg>${marcas}</svg>`;
}
