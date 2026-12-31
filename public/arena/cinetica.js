// El dibujo de VANTS: un campo de líneas verticales en rojo, negro y blanco del que sale la V al cambiar el ritmo de las
// líneas. Viene de la tradición del arte cinético venezolano (la imagen aparece y vibra cuando quien mira se mueve). Todo se
// calcula aquí, con las proporciones del emblema de VANTS: no reproduce la obra de nadie.
//
// `campo()` devuelve un SVG. Cada capa se desplaza con `--fase` (de -1 a 1), que `animar()` mueve con el puntero; sin
// JavaScript, con «reducir movimiento» o con el ahorro de datos se queda quieto y se ve igual.

// Las tres piezas del emblema (public/ui/vants-emblema-v.png), en una caja de 735 × 606.
const PIEZAS = {
  izquierda: [[0, 0], [224, 0], [407, 488], [368, 606]],
  derecha: [[510, 0], [735, 0], [531, 367], [375, 367]],
  punta: [[473, 431], [510, 431], [368, 606], [396, 532]],
};
const CAJA = [735, 606];

const redondo = (n) => Math.round(n * 10) / 10;
const suave = (t) => t * t * (3 - 2 * t);

// Barras de lado a lado: `ancho(x)` dice cuánto mide la que empieza en x (de 0 a 1 del paso).
function barras(desde, hasta, alto, paso, grosor) {
  let d = '';
  for (let x = desde; x < hasta; x += paso) {
    const g = redondo(paso * grosor(x));
    if (g > 0) d += `M${redondo(x)} 0h${g}v${alto}h-${g}z`;
  }
  return d;
}

let cuantos = 0;
// `v`: dónde va la V ({ x, y, alto }). `apertura`: de qué x a qué x se abren las líneas del fondo.
export function campo({ ancho = 1200, alto = 680, paso = 14, v = { x: 470, y: 40, alto: 600 }, apertura = [0, 700], clase = '' } = {}) {
  const id = 'va-ci-' + ++cuantos;
  const escala = v.alto / CAJA[1];
  const poligono = (pieza) => `<polygon points="${PIEZAS[pieza].map(([x, y]) => redondo(v.x + x * escala) + ',' + redondo(v.y + y * escala)).join(' ')}"/>`;
  const abrir = (x) => suave(Math.min(1, Math.max(0, (x - apertura[0]) / (apertura[1] - apertura[0]))));
  const fondo = barras(-paso, ancho + paso, alto, paso, (x) => 0.04 + 0.5 * abrir(x));
  const dentro = (grosor) => barras(v.x - 2 * paso + paso / 2, v.x + CAJA[0] * escala + 2 * paso, alto, paso, () => grosor);
  return `<svg class="va-ci ${clase}" viewBox="0 0 ${ancho} ${alto}" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
    <defs><clipPath id="${id}-a">${poligono('izquierda')}</clipPath><clipPath id="${id}-b">${poligono('derecha')}${poligono('punta')}</clipPath></defs>
    <g class="va-ci-fondo"><path d="${fondo}"/></g>
    <g clip-path="url(#${id}-a)"><rect class="va-ci-hueco" width="${ancho}" height="${alto}"/><path class="va-ci-izquierda" d="${dentro(0.8)}"/></g>
    <g clip-path="url(#${id}-b)"><rect class="va-ci-hueco" width="${ancho}" height="${alto}"/><path class="va-ci-derecha" d="${dentro(0.86)}"/></g>
  </svg>`;
}

// Las capas se separan según dónde esté el puntero dentro de `caja`, y vuelven a su sitio al salir.
export function animar(caja) {
  const dibujo = caja?.querySelector('.va-ci');
  if (!dibujo || matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('va-lite')) return;
  const poner = (fase) => dibujo.style.setProperty('--fase', fase.toFixed(3));
  caja.addEventListener('pointermove', (e) => {
    const { left, width } = caja.getBoundingClientRect();
    poner(((e.clientX - left) / width) * 2 - 1);
  });
  caja.addEventListener('pointerleave', () => poner(0));
}
