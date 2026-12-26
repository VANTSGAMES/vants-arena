import { HITOS } from './medallas.js';

// Ilustración vectorial de VANTS. Fortnite despliega un planeador en órbita. VALORANT ensambla un prisma por cortes.
const bronce = ['#72260f','#ff8745','#ffe1ae'], plata = ['#394468','#aec9f8','#efffff'];
const oro = ['#ae4d04','#ffbd16','#fffd9a'], hielo = ['#046069','#18eacf','#c1ffff'];
const mar = ['#081983','#2b97ff','#90f7ff'], verde = ['#005345','#0aed92','#caffce'];
const rosa = ['#740024','#ff133f','#ffadc8'], violeta = ['#481497','#ae45ff','#fac0ff'];
const ceniza = ['#3c334b','#968ba3','#e7dfde'], sol = ['#a76728','#ffe18e','#fffbd9'];
const ramas = { fortnite:[bronce,plata,oro,hielo,mar,verde,rosa,violeta], valorant:[ceniza,bronce,plata,oro,hielo,violeta,verde,rosa,sol] };
const serieVX = (n, fn) => Array.from({length:n}, (_,i) => fn(i)).join('');
const kNivel = n => HITOS.findLastIndex(v => v <= n);
const paletaVX = (j,t,n) => t === 'nivel'
  ? [ceniza,plata,bronce,oro,hielo,mar,verde,violeta,rosa,sol,j === 'fortnite' ? violeta : rosa][kNivel(n)]
  : ramas[j][j === 'fortnite' && n >= 16 ? n - 11 : Math.floor((n-1)/3)];
export const luzVX = (j,t,n) => t === 'icono' ? '#ff2548' : paletaVX(j,t,n)[1];

function vidrio(id,[oscuro,medio,claro]) {
  const grad = (s,colores) => `<linearGradient id="${id+s}" x1=".22" y1="0" x2=".78" y2="1">${colores.map((c,i) =>
    `<stop offset="${i/(colores.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  return `<defs>${grad('m',['white',claro,medio,oscuro,medio,claro])}${grad('b',[medio,'white',claro,medio,oscuro])}
    ${grad('n',[oscuro,'#131223','#080817',oscuro])}${grad('p',[claro,medio,oscuro])}
    ${grad('s',['#ffa245','#fff7a1','#fff','#ffb62b','#ff6515'])}</defs>`;
}

const espejo = fn => serieVX(2,i=>`<g transform="scale(${i?-1:1} 1)">${fn(i)}</g>`);
const ala = (id,k) => espejo(i=>`<g class="vx-ala" style="--i:${i}" fill="url(#${id}m)" stroke="#090b1c" stroke-width="1.5">
  ${serieVX(k, a=>`<g transform="translate(${-a*2} ${a*11}) scale(${1-a*.06} 1)">
   <path d="M28 -7L61 -26Q57 -8 48 -5L29 4Z"/><path fill="url(#${id}b)" stroke="none" d="M36 -7L59 -24L50 -13Z"/></g>`)}
  </g>`);
function orbita(id,n,esNivel,k) {
  const f = esNivel ? k : n<=15 ? Math.floor((n-1)/3) : n-11;
  const estrellas = esNivel ? 0 : n>15 ? 3 : 1+(n-1)%3;
  const radio = 43;
  const rayo = 'M5 -27L-19 4L-3 2L-8 22L20 -11L4 -9L14 -27Z';
  const estrella = 'M0 -12L3 -4L12 -4L5 2L7 10L0 5L-7 10L-5 2L-12 -4L-3 -4Z';
  const astro = f>=7 ? 's' : 'b';
  return `${f>=2?ala(id, Math.min(3,Math.floor(f/2))):''}
    <circle class="vp-pulso" r="46" fill="none" stroke="currentColor" stroke-width="3"/>
    <g class="vp-base"><circle r="46" stroke="#0c081d" stroke-width="5" fill="url(#${id}m)"/>
     <circle r="39" fill="url(#${id}n)" stroke="#060918" stroke-width="2"/>
     <circle r="34" fill="none" stroke="currentColor" stroke-width="1" opacity=".5" stroke-dasharray="14 2 2 2"/></g>
    <g class="vx-orbita" fill="none">
      ${serieVX(4,i=>`<g transform="rotate(${90*i})"><path d="M-25 -37Q0 -54 25 -37" stroke="url(#${id}${astro})" stroke-width="4"/>
      <path d="M-22 -38Q1 -51 19 -40" stroke="#fff" stroke-width="1.2" opacity=".7"/>
      <path d="M-4 -43L0 -49L4 -43L0 -39Z" transform="rotate(45)" fill="url(#${id}b)"/></g>`)}
    </g>
    <circle r="${radio}" pathLength="1" class="vp-trazo" fill="none" stroke="#fff" stroke-width="3"/>
    ${f>=4?`<g class="vx-remate" fill="url(#${id}${astro})" stroke="#0c081d" stroke-width="1.5">
    <path d="M-21 -39L-25 -54L-10 -47L0 -60L10 -47L25 -54L21 -39Q0 -48 -21 -39Z"/>
    <path d="M-20 39L0 47L20 39L0 55Z"/></g>`:''}
    ${esNivel ? '' : `<g class="vx-vuelo"><path d="${rayo}" stroke="#090c1e" stroke-width="5" fill="url(#${id}m)"/>
     <path d="${rayo}" stroke="url(#${id}b)" stroke-width="1.3" fill="url(#${id}m)"/>
     <path d="M5 -27L-19 4L4 -9L14 -27Z" fill="white" opacity=".48"/>
     <path d="M4 -9L20 -11L-8 22Z" fill="url(#${id}p)"/></g>
     ${serieVX(estrellas,i=>`<g transform="rotate(${(i-(estrellas-1)/2)*32}) translate(0 29) scale(.64)"><path class="vx-remate" style="--i:${i}" d="${estrella}" stroke="#110c20" stroke-width="1.4" fill="url(#${id}${astro})"/></g>`)}`}`;
}

function prismaVX(id,n,esNivel,k) {
  const f = esNivel?k:Math.floor((n-1)/3);
  const puntas = esNivel ? 0 : n === 25 ? 3 : (n-1)%3+1;
  const forma = 'M0 -54L44 -10L40 12L0 53L-40 12L-44 -10Z';
  const faceta = f>=8?'s':'m';
  return `<path class="vp-pulso" fill="none" stroke="currentColor" stroke-width="2" d="${forma}"/>
    <g class="vp-base"><path d="${forma}" fill="url(#${id}n)" stroke="#07091a" stroke-width="6"/>
      <path d="${forma}" transform="scale(.83)" stroke="url(#${id}b)" stroke-width="1.2" fill="none"/></g>
    ${espejo(i=>`<g class="vx-corte" style="--i:${i}">
      <path d="M0 -55L44 -11L38 -6L0 -42Z" fill="url(#${id}m)"/>
      <path d="M0 -55L44 -11L10 -38Z" fill="#fff" opacity=".43"/>
      <path d="M44 -11L41 12L0 54L0 42L34 6L38 -6Z" fill="url(#${id}${faceta})"/>
      <path d="M41 12L0 54L11 36Z" fill="url(#${id}p)"/>
      ${f>=2?`<path d="M34 -29L56 -17L48 8L46 -10Z" fill="url(#${id}b)" stroke="#090b19"/>
        <path d="M50 -14L55 -17L48 6Z" fill="white" opacity=".7"/>`:''}
      ${f>=4?`<path d="M51 5L45 22L13 43L43 12Z" fill="url(#${id}${faceta})"/>`:''}
      ${f>=6?`<path d="M3 -56L35 -48L48 -27L27 -39L32 -29Z" fill="url(#${id}m)" stroke="#0b0b17"/>`:''}
    </g>`)}
    <path class="vp-trazo" pathLength="1" fill="none" stroke="white" stroke-width="2" d="${forma}"/>
    ${esNivel?'':`<g class="vp-centro">
      <path d="M0 -32L22 -7L0 18L-22 -7Z" fill="url(#${id}p)" stroke="url(#${id}b)" stroke-width="2"/>
      <path d="M0 -32L0 18L-10 -7Z" fill="url(#${id}b)"/>
      <path d="M0 -32L22 -7L9 -7Z" fill="#fff" opacity=".82"/>
      <path d="M0 -23L7 -7L0 8L-7 -7Z" fill="#fff"/>
      ${serieVX(puntas,i=>`<g transform="translate(${(i-(puntas-1)/2)*12} ${28-Math.abs(i-(puntas-1)/2)*9})">
      <path class="vx-remate" style="--i:${i}" d="M0 -7L5 0L0 7L-5 0Z" fill="url(#${id}${faceta})"/></g>`)}
    </g>`}`;
}

// Pictogramas propios. Cada colección tiene su silueta y su gesto.
export const motivos = {
  fortnite: [
    ['Planeador','M2 12Q12 -3 22 12L16 10L12 12L8 10Z M5 12L10 18H14L19 12M12 12V18M10 21H14'],
    ['Tormenta','M4 16C0 6 16 0 20 9S10 23 7 15S17 7 15 13L12 14'],
    ['Pico','M4 20L16 8M5 6Q14 1 20 14L15 10L11 9Z'],
    ['Cofre','M3 19H21V9Q21 5 17 5H7Q3 5 3 9ZM3 11H21M10 10H14V14H10ZM7 6V19M17 6V19'],
    ['Escudo','M4 5Q12 7 12 2Q13 6 20 5V10Q20 17 12 21Q4 17 4 10ZM12 7V17'],
    ['Rampa','M3 20H21V4ZM8 20V16M15 20V10M3 15L16 3'],
    ['Salto','M9 20Q5 15 12 10L17 5M9 4H18V13M3 16L6 13M12 17L16 13'],
    ['Suministros','M8 12Q1 1 12 2Q23 1 16 12L14 15H10ZM12 3V12M7 15H17V22H7ZM7 15L17 22'],
    ['Corona','M3 7L8 11L12 4L16 11L21 7L18 17H6ZM6 20H18'],
    ['Isla','M3 17Q11 12 21 17M2 20H22M10 15L13 7M12 7Q5 4 4 11M12 7Q16 3 20 9M12 7L9 2M12 7L16 2'],
    ['Reinicio','M5 7A9 9 0 1 1 3 14M3 3V9H9M9 14L12 10L15 14M12 10V18'],
    ['Dúo','M3 19V15L8 12L13 15V19M5 7L8 4L11 7L8 10ZM14 13L17 12L21 15V19M14 7L17 4L20 7L17 10Z'],
    ['Zona','M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M14 8L9 15L16 13Z'],
    ['Botín','M3 10L12 5L21 10V17L12 21L3 17ZM3 10L12 14L21 10M12 14V21M12 2V4M3 4L5 6M21 4L19 6'],
    ['En el aire','M2 9H15Q22 9 19 4Q17 1 14 5M4 13H18Q24 13 21 17M3 17H11Q16 17 13 21'],
    ['Fogata','M3 21L20 18M4 18L21 21M8 15Q4 11 9 7L10 10L14 2Q22 12 15 15Z'],
    ['Victoria','M12 2L15 9L22 10L16 15L18 22L12 18L6 22L8 15L2 10L9 9Z'],
  ],
  valorant: [
    ['Spike','M12 2L20 18L16 22H8L4 18ZM12 9L15 17H9Z'],
    ['Plantado','M2 8V3H7M17 3H22V8M2 16V21H7M17 21H22V16M12 6L17 16H7Z'],
    ['Desactivación','M4 4L20 20M9 12L5 19H14M11 7L12 4L20 17'],
    ['Humo','M2 17A10 10 0 0 1 22 17ZM8 13Q12 6 17 13M5 21H19'],
    ['Destello','M13 2L10 9L3 7L7 13L2 17L10 16L12 22L15 15L22 17L17 11L21 6L14 8Z'],
    ['Defensa','M3 5L12 2L21 5V14L12 22L3 14ZM6 8L12 6L18 8M12 6V17'],
    ['Ataque','M3 21L17 7M11 3H21V13M4 14V5H13M10 20H19V11'],
    ['Punto A','M3 20L10 4H14L21 20M6 14H18'],
    ['Punto B','M6 20V4H15L18 7V10L15 12L19 15V18L16 20ZM6 12H15'],
    ['Punto C','M19 8V6L16 4H8L5 7V17L8 20H16L19 17V15'],
    ['Cobertura','M4 19V5L16 2V16ZM16 7L21 6V19L9 22M8 8L12 7'],
    ['Retoma','M3 11L10 4V8H16L21 13V20L16 15H10V19Z'],
    ['Duelo','M4 3L10 10V17L4 12ZM20 3L14 10V17L20 12ZM9 21H15'],
    ['Economía','M12 3L21 8L12 13L3 8ZM3 12L12 17L21 12M3 16L12 21L21 16'],
    ['Definitiva','M12 2L19 12L12 22L5 12ZM12 7V16M2 8V16M22 8V16'],
    ['Prórroga','M3 3L10 12L3 21M21 3L14 12L21 21M9 3H15M9 21H15'],
    ['Ace','M2 7L5 17L11 21L8 10ZM22 7L19 17L13 21L16 10ZM12 2L15 6L12 14L9 6Z'],
  ],
};

export function emblema(juego,tipo,n,zona='vista') {
  const fn = juego==='fortnite';
  if (tipo === 'icono') {
    const borde = fn?'M34 4A30 30 0 1 1 33.99 4Z':'M34 2L65 33L34 66L3 33Z';
    return `<svg class="vp-medalla vp-icono vx-${juego}" viewBox="0 0 68 68" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round" fill="none">
      <path d="${borde}" fill="#2b0a17" stroke="#9b1d36" stroke-width="1.4"/>
      <path class="vp-borde" d="${borde}" pathLength="1" stroke="#ff2645" stroke-width="2.4" stroke-dasharray=".35 .15"/>
      <g transform="translate(15 15) scale(1.58)"><path class="vp-glifo" d="${motivos[juego][n-1][1]}" stroke="white" stroke-width="1.85"/></g></svg>`;
  }
  const id = `vx-${juego}-${tipo}-${zona}-${n}`;
  const color = paletaVX(juego,tipo,n);
  const nivel = tipo==='nivel';
  const forma = (fn?orbita:prismaVX)(id,n,nivel,nivel?kNivel(n):0);
  return `<svg class="vp-medalla vp-${tipo} vx-${juego}" viewBox="-64 -64 128 128" style="color:${color[1]}" aria-hidden="true" stroke-linejoin="round">
   ${vidrio(id,color)}${nivel ? `<g class="vp-llenado">${forma}</g><path class="vp-frente" d="M-34 0H34" stroke="white" stroke-width="2"/>
     <g class="vp-cifra"><text text-anchor="middle" y="12" fill="white" style="font:800 38px Saira,'Saira Condensed',Impact,sans-serif"
     textLength="${Math.min(54,20*String(n).length)}" lengthAdjust="spacingAndGlyphs">${n}</text></g>` : forma}</svg>`;
}
