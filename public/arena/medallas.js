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

// Los diecisiete grupos temáticos de Logros. Vitrina, Edición limitada y Secretos conservan sus dibujos.
const TRAZOS = new Map(Object.entries({
  primeros: 'M12 20V4M12 4L5 11M12 4L19 11M6 19H18',
  trayectoria: 'M4 18H8V14H13V10H18V5M14 5H19V10',
  rachas: 'M14 2L4 14H11L10 22L20 9H13Z',
  jugadas: 'M4 3L8 4L18 16L16 18L4 8ZM13 19L19 13M17 17L21 21M4 21L10 15M14 8L18 4L21 3L20 7L17 10M5 14L10 19',
  pulso: 'M19 12A7 7 0 1 1 5 12A7 7 0 1 1 19 12M2 12H8M16 12H22M12 2V8M12 16V22M12 12H12.1',
  arsenal: 'M3 5H21V10H14L12 14H9L8 19H4L6 10H3ZM7 8H18',
  territorio: 'M3 6L9 3L15 6L21 3V18L15 21L9 18L3 21ZM9 3V18M15 6V21',
  economia: 'M4 8L12 4L20 8L12 12ZM4 12L12 16L20 12M4 16L12 20L20 16',
  ascenso: 'M3 7L8 12L12 5L16 12L21 7L18 17H6ZM7 20H17',
  rivalidad: 'M4 12V8L8 4H16L20 8V12L17 15V19H7V15ZM8 10L10 12M16 10L14 12M12 16V19',
  fronteras: 'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M3 12H21M12 3Q4 12 12 21Q20 12 12 3Z',
  copas: 'M7 4H17V8Q17 14 12 15Q7 14 7 8ZM7 6H3Q3 12 8 12M17 6H21Q21 12 16 12M12 15V20M8 20H16',
  constancia: 'M20 13A8 8 0 1 1 4 13A8 8 0 1 1 20 13M12 13L15 9M10 2H14M18 7L20 5',
  comunidad: 'M15 8A3 3 0 1 1 9 8A3 3 0 1 1 15 8M6 19Q6 14 12 14Q18 14 18 19ZM5 7Q2 10 6 12M19 7Q22 10 18 12M3 15L2 18M21 15L22 18',
  ficha: 'M4 10L6 6L12 3L18 6L20 10V17L15 20V12L18 10L12 12L6 10L9 12V20L4 17ZM12 4V8',
  grabadas: 'M4 6H20V19H4ZM10 10V15L15 12.5ZM5 3H19M9 3L7 6M15 3L13 6',
  deportividad: 'M12 3L20 6V11Q20 17 12 21Q4 17 4 11V6ZM8 12L11 15L16 9',
}));

export function simbolo(clave) {
  const trazo = TRAZOS.get(clave);
  if (!trazo) return '';
  return `<svg class="vp-icono" viewBox="0 0 48 48" fill="none" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">
    <path class="vp-borde" d="M24 2L44 13L43 31L24 46L5 31L4 13Z" fill="#250c15" pathLength="1" stroke="currentColor" stroke-width="2"/>
    <path d="M18 37L24 41L30 37" stroke="currentColor" stroke-width="2"/>
    <g transform="translate(12 11)"><path class="vp-glifo" d="${trazo}" stroke="#fff5f6" stroke-width="2"/></g></svg>`;
}
