// Insignias de VANTS. Las piezas del bisel se ensamblan por separado. El centro es siempre legible sin movimiento.
export const HITOS = [1, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90];
const acero = ['#53657a', '#becddc', '#f1faff'];
const oro = ['#9b5311', '#ffb128', '#fff2a9'];
const hielo = ['#0254bb', '#23cdff', '#acfbff'];
const rojo = ['#880019', '#ff173d', '#ffada1'];
const violeta = ['#5812ca', '#b155ff', '#f8bfff'];
const colores = [acero, acero, ['#8d3f1d', '#de7549', '#ffd0a3'], ['#047248', '#0de985', '#c6ff7c'], oro, hielo, violeta,
  ['#4700aa', '#a43dff', '#ffb7ff'], ['#1421b8', '#346dff', '#aaeaff'], ['#691377', '#e747ce', '#ffcbfb'], ['#4c1da7', '#b859ff', '#ff73ca']];
const hito = n => HITOS.findLastIndex(x => x <= n);
const familia = r => r < 3 ? 0 : r < 6 ? 1 : r < 9 ? 2 : r < 12 ? 3 : 4;
const paleta = (tipo, n) => tipo === 'nivel' ? colores[hito(n)] : [acero, oro, hielo, rojo, violeta][familia(n)];
export const luz = (tipo, n) => paleta(tipo, n)[1];

const serie = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const punto = (angulo, r) => [Math.sin(angulo) * r, -Math.cos(angulo) * r].map(x => +x.toFixed(2));
const figura = (n, r, interior = r) => 'M' + Array.from({ length: n }, (_, i) =>
  punto(i * Math.PI * 2 / n, i % 2 ? interior : r).join(' ')).join('L') + 'Z';
const estrella = (x, y, r) => `<path transform="translate(${x} ${y})" d="${figura(10, r, r * .5)}"/>`;
const faceta = (id, d, ancho = 1) => `<path d="${d}" fill="url(#${id}m)" stroke="url(#${id}b)" stroke-width="${ancho}"/>`;

function materiales(id, [sombra, color, claro]) {
  const gradiente = (clave, tonos, radial = false) => {
    const tipo = radial ? 'radialGradient' : 'linearGradient';
    return `<${tipo} id="${id}${clave}" ${radial ? 'cy=".25" r=".78"' : 'x1=".28" y1="0" x2=".72" y2="1"'}>${tonos.map((c, i) =>
      `<stop offset="${i / (tonos.length - 1)}" stop-color="${c}"/>`).join('')}</${tipo}>`;
  };
  return gradiente('m', ['#fff', claro, color, claro, sombra, color, '#fff']) +
    gradiente('b', [claro, '#fff', sombra, claro, color]) +
    gradiente('f', [sombra, '#11111d', '#060811'], true) +
    gradiente('a', ['#fff5bb', '#f89a21', '#fff694', '#ad5100', '#ffcb4a']) +
    gradiente('v', ['#ff4ccf', '#6444ff', '#49f6ff', '#e6ffff', '#ffaa33']);
}

function centro(r, id) {
  const galon = (y, abajo = false) => `<g transform="translate(0 ${y}) scale(1 ${abajo ? -1 : 1})">
    ${faceta(id, 'M-21 2L0 -10L21 2V12L0 1L-21 12Z')}<path d="M0 -10L21 2V12L0 1Z" fill="#fff" opacity=".29"/></g>`;
  const gema = `<path d="M-21 -8L-12 -18H12L21 -8L0 18Z" stroke="#a4fdff" stroke-width="2"/>
    <path d="M-21 -8H21L0 18Z" fill="#00adff"/><path d="M-11 -8H11L0 18Z" fill="#ceffff"/>
    <path d="M-11 -8L0 -18L11 -8Z" fill="white"/>`;
  const alas = `<path d="M-34 -1L-21 20L0 30L-15 16ZM34 -1L21 20L0 30L15 16Z"/>`;
  const nucleo = [
    galon(0), galon(-9) + galon(9),
    galon(-5) + '<path d="M-15 12L0 4L15 12L0 21Z"/>',
    estrella(0, -14, 11) + galon(9),
    estrella(-17, -10, 6) + estrella(0, -16, 10) + estrella(17, -10, 6) + galon(6) + galon(20),
    '<g transform="translate(0 -11) scale(.58)">' + gema + '</g>' + galon(14, true),
    alas + '<path d="M-27 -10L-16 -25H16L27 -10L16 -17H-16Z"/>' + galon(0, true),
    alas + gema + '<path d="M-29 -15L-18 -28H18L29 -15L16 -23H-16Z"/>',
    galon(0, true), galon(-9, true) + galon(9, true), galon(-16, true) + galon(0, true) + galon(16, true),
    estrella(0, -9, 14) + estrella(-19, 0, 7) + estrella(19, 0, 7) + estrella(0, 13, 8) + galon(24, true),
  ][r - 1];
  return `<g class="vp-centro" fill="url(#${id}m)" stroke="url(#${id}b)" stroke-width=".8">${nucleo}</g>`;
}

function rango(r, id) {
  const f = familia(r), corona = f === 4, alto = f >= 2;
  const hex = figura(6, 54);
  const pieza = faceta(id, 'M-23 -40L0 -53L23 -40L19 -33L0 -44L-19 -33Z') +
    '<path d="M-21 -40L0 -52L21 -40L0 -47Z" fill="white" opacity=".44"/>' +
    (alto ? `<path d="M-18 -39L0 -49L18 -39" fill="none" stroke="#0a0920" stroke-width="2"/>` : '') +
    (f >= 3 ? faceta(id, 'M-16 -47L-9 -55H9L16 -47L0 -54Z') : '');
  return `<path class="vp-pulso" d="${hex}" stroke="currentColor" stroke-width="1.4" fill="none"/>
    <path class="vp-base" d="${hex}" fill="url(#${id}f)" stroke="#100f15" stroke-width="4"/>
    <path class="vp-trazo" d="${hex}" pathLength="1" stroke="currentColor" stroke-width="2" fill="none"/>
    <path class="vp-base" d="${figura(6, 40)}" stroke="url(#${id}b)" stroke-width="1.5" fill="none"/>
    ${serie(6, i => `<g transform="rotate(${60 * i})"><g class="vp-pieza" style="--i:${i}">
      ${pieza}${(alto || i % 3 === 0) ? `<circle cy="-49" r="4.2" fill="#090913" stroke="url(#${id}b)" stroke-width="1.5"/>
      <circle cy="-49" r="1.7" fill="${corona ? '#60ffcf' : 'currentColor'}"/>` : ''}</g></g>`)}
    ${corona ? alas(id, false) : ''}${centro(r, id)}`;
}

function alas(id, arco) {
  return serie(2, i => `<g transform="scale(${i ? 1 : -1} 1)"><g class="vp-ala" fill="url(#${id}${arco ? 'v' : 'm'})" stroke="#080912">
    <path d="M32 -7L62 -28L55 -6L36 5ZM34 8L59 -3L50 12L33 17ZM31 19L51 15L40 24L26 27Z"/>
    <path d="M37 0L59 -23L54 -8Z" fill="#fff" opacity=".45"/></g></g>`);
}

function nivel(n, id) {
  const k = hito(n);
  const circulo = 'M0 -49A49 49 0 1 1 0 49A49 49 0 1 1 0 -49Z';
  const borde = ['M-48 -37H48L53 -29L5 50H-5L-53 -29Z', circulo, 'M-8 -42H8A42 42 0 0 1 8 42H-8A42 42 0 0 1 -8 -42Z',
    'M-42 -45H42V6Q42 44 0 51Q-42 44 -42 6Z', 'M-34 -45H34L45 -34V34L34 45H-34L-45 34V-34Z', figura(5, 54), figura(6, 54), figura(7, 53), figura(8, 52), circulo, circulo][k];
  const metal = k === 10 ? 'v' : 'm';
  const cifra = String(n);
  return `<g class="vp-llenado">
    <path d="${borde}" fill="url(#${id}f)" stroke="#080912" stroke-width="10"/>
    <path d="${borde}" fill="none" stroke="url(#${id}${metal})" stroke-width="7"/>
    <path d="${borde}" transform="scale(.85)" fill="none" stroke="url(#${id}b)" stroke-width="1.5"/>
    ${serie(12, i => `<path d="M0 -37V-34" stroke="currentColor" stroke-width="1" opacity=".4" transform="rotate(${i * 30}) scale(${k < 2 ? .64 : .94})"/>`)}
    ${k >= 7 ? `<path d="M-43 16L-28 37L0 46L28 37L43 16L33 42L0 55L-33 42Z" fill="url(#${id}a)" stroke="#191117"/>
      <path d="M0 43L7 50L0 58L-7 50Z" fill="url(#${id}a)"/>` : ''}
    ${k === 10 ? alas(id, true) : ''}
    </g><path class="vp-frente" d="M-41 0L-19 -2L0 0L19 -1L41 0" stroke="currentColor" fill="none" stroke-width="3"/>
    <g class="vp-cifra"><text text-anchor="middle" y="${k === 0 ? 8 : 15}" fill="white" style="font:800 44px Saira,'Saira Condensed',Impact,sans-serif"
      textLength="${Math.min(59, 22 * cifra.length)}" lengthAdjust="spacingAndGlyphs">${cifra}</text></g>`;
}

// Fragmentos reservados a la celebración grande, sin multiplicar el coste de la colección.
function particulas(tipo, n) {
  if (tipo === 'nivel') {
    return serie(16, i => `<g transform="translate(${(i * 37) % 65 - 32} ${37 - i * 5})">
      <path class="vp-esquirla" style="--i:${i}" stroke="currentColor" stroke-width="1.3" d="M0 0l1 -3"/></g>`);
  }
  const hielo = familia(n) === 2;
  return serie(12, i => `<g transform="rotate(${i * 30})"><path class="vp-esquirla" style="--i:${i % 5}"
    fill="currentColor" d="${hielo ? 'M-2 -2L2 -11L3 0Z' : 'M-1 -2L.5 -8L1 1Z'}"/></g>`);
}

export function medalla(tipo, n, zona = 'vista') {
  const id = `vp-${zona}-${tipo}-${n}`;
  const color = paleta(tipo, n);
  return `<svg viewBox="-64 -64 128 128" class="vp-medalla vp-${tipo}" aria-hidden="true" style="color:${color[1]}" stroke-linejoin="round">
    <defs>${materiales(id, color)}</defs>${tipo === 'nivel' ? nivel(n, id) : rango(n, id)}
    ${zona === 'salto' || zona === 'hero' ? particulas(tipo, n) : ''}</svg>`;
}

// Pictogramas macizos. Cada pareja contiene la silueta y un corte de color.
const SELLOS = new Map(Object.entries({
  primeros: ['M4 2H7V23H4ZM8 3Q11 1 15 3T23 3L19 8L22 13Q18 15 15 13T8 13Z','M8 3Q12 1 15 3V13Q11 11 8 13Z'],
  trayectoria: ['M7 10Q11 1 22 2Q23 13 14 17L7 10ZM13 8A2.5 2.5 0 1 0 18 8A2.5 2.5 0 1 0 13 8M6 10L1 9L6 5L11 5ZM14 18L15 23L19 18L19 13ZM6 12L12 18L9 20L4 15Z','M3 17L7 21L1 23ZM6 10L1 9L6 5L11 5Z'],
  rachas: ['M12 1Q20 5 17 13Q20 12 20 8Q26 19 14 23Q18 17 12 13Q12 17 9 18L9 22Q-2 17 6 7Q5 12 8 12Q13 7 12 1Z','M12 14Q17 20 12 23Q8 21 12 14Z'],
  jugadas: ['M10 1H22L14 10H21L4 24L9 14H2Z','M2 14L14 10H21L4 24L9 14Z'],
  pulso: ['M10.5 1H13.5V6H10.5ZM10.5 18H13.5V23H10.5ZM1 10.5H6V13.5H1ZM18 10.5H23V13.5H18ZM2 9Q3 3 9 2V5Q6 6 5 9ZM15 2Q21 3 22 9H19Q18 6 15 5ZM22 15Q21 21 15 22V19Q18 18 19 15ZM9 22Q3 21 2 15H5Q6 18 9 19Z','M12 7L17 12L12 17L7 12Z'],
  arsenal: ['M2 9L5 4L8 9V18H2ZM9 6L12 1L15 6V18H9ZM16 9L19 4L22 9V18H16Z','M2 19H8V22H2ZM9 19H15V22H9ZM16 19H22V22H16Z'],
  territorio: ['M2 7L7 5Q5 9 9 15L8 19L2 22ZM10 17L12 20L15 16V22L10 20ZM17 13L19 7L22 6V19L17 21Z','M12 1A6 6 0 0 1 18 7Q18 10 12 18Q6 10 6 7A6 6 0 0 1 12 1ZM9.7 7A2.3 2.3 0 1 0 14.3 7A2.3 2.3 0 1 0 9.7 7'],
  economia: ['M1 5H23V18H1ZM4 10V13L6 15H18L20 13V10L18 8H6ZM9 11.5A3 3 0 1 0 15 11.5A3 3 0 1 0 9 11.5','M3 19H21V21H3Z'],
  ascenso: ['M1 10L12 2L23 10V15L12 8L1 15Z','M1 17L12 10L23 17V22L12 15L1 22Z'],
  rivalidad: ['M2 8L7 2H17L22 8V15L18 17L17 21H15V18H13V22H11V18H9V21H7L6 17L2 15ZM5 9L11 12L8 14L5 13ZM19 9L13 12L16 14L19 13Z','M5 9L11 12L8 14L5 13ZM19 9L13 12L16 14L19 13Z'],
  fronteras: ['M3 12A9 9 0 0 1 20 8L4 16ZM6 19L21 11A9 9 0 0 1 6 19Z','M4 11Q-2 21 21 7L18 6L23 4Q26 9 7 18Q-5 23 4 11Z'],
  copas: ['M6 2H18V8Q18 14 14 15V18H18V21H6V18H10V15Q6 14 6 8ZM5 4H1Q1 12 7 13L6 10Q4 9 4 7H5ZM19 4H23Q23 12 17 13L18 10Q20 9 20 7H19Z','M12 4L13 7L16 7L14 9L15 12L12 10L9 12L10 9L8 7L11 7Z'],
  constancia: ['M2 5H5V7H9V5H15V7H19V5H22V22H2ZM5 10V19H19V10ZM6 2H8V6H6ZM16 2H18V6H16Z','M6 14L9 13L11 15L16 10L18 12L11 19Z'],
  comunidad: ['M8 7A4 4 0 1 0 16 7A4 4 0 1 0 8 7M5 21V18Q5 13 12 13T19 18V21Z','M7 6A3 3 0 1 0 7 10Q5 8 7 6M1 19V16Q1 13 6 13Q3 15 4 19ZM17 6A3 3 0 1 1 17 10Q19 8 17 6M23 19V16Q23 13 18 13Q21 15 20 19Z'],
  ficha: ['M1 4H23V20H1ZM5 10A2.5 2.5 0 1 0 10 10A2.5 2.5 0 1 0 5 10M3 17H12Q12 14 7.5 14T3 17ZM14 8H20V10H14ZM14 12H19V14H14Z','M14 15.5H18V17.5H14Z'],
  grabadas: ['M2 7L22 2V6L2 11ZM2 12H22V22H2ZM10 13V21L16 17Z','M5 6L9 5L7 10L3 11ZM14 4L18 3L16 8L12 9Z'],
  deportividad: ['M12 1L22 5V11Q22 17 12 23Q2 17 2 11V5ZM5 7V11Q5 16 12 19Q19 16 19 11V7L12 4Z','M6 11L9 9L11 12L16 7L18 10L11 17Z'],
}));

export const candado = `<svg class="vp-candado" viewBox="0 0 28 28" aria-hidden="true" fill="currentColor"><path fill-rule="evenodd" d="M7 12V9a7 7 0 0 1 14 0v3h2v12H5V12ZM10 12h8V9a4 4 0 0 0-8 0ZM13 19v2h2v-2a2 2 0 1 0-2 0"/></svg>`;

export function sello(clave, tinta = '#ff2447', metal = '#f8fbff') {
  const par = SELLOS.get(clave);
  if (!par) return '';
  return `<g class="vp-sello" fill-rule="evenodd" stroke="none"><path d="${par[0]}" fill="${metal}"/><path d="${par[1]}" fill="${tinta}"/></g>`;
}

export const tieneSimbolo = clave => SELLOS.has(clave);

export function simbolo(clave, zona = 'grupo') {
  if (!SELLOS.has(clave)) return '';
  const id = `vi-${zona}-${clave}`;
  const grad = (k, c) => `<linearGradient id="${id+k}" x1=".15" x2=".75" y2="1">${c.map((color,i)=>`<stop offset="${i/(c.length-1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;
  const placa = 'M8 29L30 7H92V70L69 93H8Z';
  const cara = 'M13 31L32 12H87V68L67 88H13Z';
  return `<svg class="vp-icono" viewBox="0 0 100 104" fill="none" aria-hidden="true" stroke-linejoin="round">
    <defs>${grad('a',['#e5edfc','#828596','#252434','#545462','#191924','#9d9daa'])}
      ${grad('b',['#45434c','#292932','#14141b','#08080e','#1b1a22'])}
      ${grad('c',['#f6f6fb','#ffffff','#e1e3eb','#a7afc6'])}
      ${grad('r',['#ffbac0','#ff2547','#f9002f','#8a041a','#ff2848'])}</defs>
    <g class="vp-placa">
      <path d="M10 35L32 12H94V73L70 97H10Z" fill="#030307" stroke="#030307" stroke-width="3"/>
      <path d="${placa}" fill="url(#${id}a)" stroke="#05050b" stroke-width="1.4"/>
      <path d="${cara}" fill="url(#${id}b)" stroke="#101018" stroke-width="2"/>
      <path d="M15 32L33 14H82L15 56Z" fill="#fff" opacity=".05"/>
      <path d="M11 40V30L31 10H45M89 58V69L68 90H55" stroke="url(#${id}r)" stroke-width="4"/>
      <path d="M14 39V31L32 13H45M86 58V67L66 87H55" stroke="#ff4058" opacity=".48"/>
      <path class="vp-borde" d="${placa}" pathLength="1" stroke="#fff" stroke-width="1.6" opacity="0"/>
      <path d="M20 82H40L47 76H20ZM80 18H60L53 24H80Z" fill="#ffffff" opacity=".07"/>
      <path d="M19 76H23L19 82ZM26 76H30L26 82ZM33 76H37L33 82Z" fill="#ff2442"/>
      <circle cx="80" cy="19" r="2.6" stroke="#08080e" stroke-width="1" fill="url(#${id}a)"/>
      <path d="M78 21L82 17" stroke="#050508" stroke-width="1.1"/>
    </g>
    <g transform="translate(23 23) scale(2.25)"><g class="vp-glifo">${sello(clave, 'url(#'+id+'r)', 'url(#'+id+'c)')}</g></g>
  </svg>`;
}
