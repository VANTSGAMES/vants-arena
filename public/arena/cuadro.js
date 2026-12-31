// «Arma tu torneo» (portada): eliges juego y jugadores, el cuadro se dibuja y se puede jugar de prueba. Es el mismo formato que las
// copas de la comunidad (copas.js y src/copas.js): eliminación directa 1v1, de 2 a 32, y los cruces por orden de inscripción.
// Nada de lo que se juega aquí se guarda. «Crear este torneo» abre el diálogo de siempre con lo elegido.
import { entrarYVolver } from './base.js';
import { quieto } from './estadio.js';

export const TAMANOS = [2, 4, 8, 16, 32];
const JUEGOS = [['cs2', 'CS2'], ['valorant', 'VALORANT']];
const FASES = ['Final', 'Semifinal', 'Cuartos', 'Octavos', 'Primera ronda'];

/* ---- el cuadro: huecos[ronda][puesto] = número de jugador o null; la última ronda es el campeón ---- */
export function nuevo(n) {
  const rondas = Math.log2(n);
  return Array.from({ length: rondas + 1 }, (_, r) => Array.from({ length: n / 2 ** r }, (_, i) => (r ? null : i)));
}
// Quien está en ese hueco gana su cruce y pasa. Si el cruce ya tenía otro ganador, se borra lo que ese ganó después.
export function avanza(huecos, r, i) {
  const quien = huecos[r]?.[i];
  if (quien == null || r === huecos.length - 1 || huecos[r][i ^ 1] == null) return huecos;
  const copia = huecos.map((ronda) => [...ronda]);
  const antes = copia[r + 1][i >> 1];
  if (antes === quien) return huecos;
  for (let s = r + 1, j = i >> 1; s < copia.length && (s === r + 1 || (antes != null && copia[s][j] === antes)); s++, j >>= 1) copia[s][j] = null;
  copia[r + 1][i >> 1] = quien;
  return copia;
}
// El primer cruce por jugar, ronda a ronda: el puesto de su primer jugador.
export function siguiente(huecos) {
  for (let r = 0; r < huecos.length - 1; r++) {
    for (let i = 0; i < huecos[r].length; i += 2) if (huecos[r + 1][i >> 1] == null) return [r, i];
  }
  return null;
}
// Dónde va cada hueco, de 0 a 1: la mitad del cuadro avanza desde un lado, la otra desde el otro, y se juntan en el centro.
export function sitio(n, r, i) {
  const rondas = Math.log2(n);
  if (r === rondas) return { largo: 0.5, ancho: 0.5 };
  const porLado = n / 2 ** r / 2;
  const derecha = i >= porLado;
  const largo = (r + 0.5) / (rondas * 2 + 1.7);
  return { largo: derecha ? 1 - largo : largo, ancho: ((i % porLado) + 0.5) / porLado };
}

/* ---- vista ---- */
const opciones = (nombre, titulo, lista, elegido) => `<fieldset><legend>${titulo}</legend><div>${lista.map(([valor, texto]) =>
  `<label><input type="radio" name="${nombre}" value="${valor}"${valor === elegido ? ' checked' : ''}><span>${texto}</span></label>`).join('')}</div></fieldset>`;

export const seccionCuadro = () => `<section class="va-in-arma" data-bloque="arma" aria-labelledby="va-in-arma"><div class="va-ancho">
    <header class="va-in-cabeza"><div><h2 id="va-in-arma">Arma tu torneo</h2><p>Elige y mira cómo queda. Toca a quien gana y pasa de ronda.</p></div></header>
    <form class="va-cu-mandos">
      ${opciones('juego', 'Juego', JUEGOS, 'cs2')}
      ${opciones('plazas', 'Jugadores', TAMANOS.map((n) => [n, n]), 16)}
      <label class="va-cu-nombre"><span>Nombre</span><input name="nombre" maxlength="60" placeholder="Copa del viernes" autocomplete="off"></label>
      <div class="va-cu-botones"><button type="button" class="va-btn va-hueco" data-jugar>Jugar la prueba</button><a class="va-btn va-accent" data-crear>Crear este torneo</a></div>
    </form>
    <div class="va-cu-mesa"></div>
    <p class="va-cu-pie"><span data-resumen></span><span data-plan></span></p>
    <p class="va-rk-oculto" role="status" data-anuncio></p>
  </div></section>`;

export function montarCuadro(page, usuario, signal) {
  const caja = page.querySelector('[data-bloque="arma"]');
  const form = caja.querySelector('form');
  const mesa = caja.querySelector('.va-cu-mesa');
  const jugar = caja.querySelector('[data-jugar]');
  const nombres = (k) => (k === 0 ? (usuario.conSesion ? usuario.nick : 'Tú') : `Jugador ${k + 1}`);
  let n = 16;
  let huecos = nuevo(n);
  let reloj = 0;

  const fase = (r) => FASES[Math.log2(n) - 1 - r];
  function parar() {
    clearTimeout(reloj);
    reloj = 0;
    jugar.textContent = huecos.at(-1)[0] == null ? 'Jugar la prueba' : 'Jugar otra vez';
  }
  function trazar() {
    // Cada línea va de un hueco a su cruce y de ahí a la ronda siguiente. En vertical (móvil), los ejes se cambian en CSS.
    const lineas = huecos.slice(0, -1).flatMap((ronda, r) => ronda.map((_, i) => {
      const a = sitio(n, r, i);
      const b = sitio(n, r + 1, i >> 1);
      const medio = (a.largo + b.largo) / 2;
      return { r, i, puntos: [a, { largo: medio, ancho: a.ancho }, { largo: medio, ancho: b.ancho }, b] };
    }));
    const dibujo = (clase, ejeX, ejeY) => `<svg class="${clase}" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" focusable="false">${lineas.map(({ r, i, puntos }) =>
      `<polyline data-linea="${r}-${i}" pathLength="1" points="${puntos.map((p) => `${Math.round(p[ejeX] * 1000)},${Math.round(p[ejeY] * 1000)}`).join(' ')}"/>`).join('')}</svg>`;
    mesa.style.setProperty('--filas', n / 2);
    mesa.dataset.n = n;
    mesa.innerHTML = `<img src="/ui/masters.webp" alt="" loading="lazy" decoding="async">
      ${dibujo('va-cu-ancho', 'largo', 'ancho')}${dibujo('va-cu-alto', 'ancho', 'largo')}
      ${huecos.slice(0, -1).map((ronda, r) => ronda.map((_, i) => {
        const s = sitio(n, r, i);
        return `<button type="button" data-hueco="${r}-${i}" style="--l:${s.largo};--a:${s.ancho};--r:${r}"></button>`;
      }).join('')).join('')}
      <strong class="va-cu-campeon"><small>Campeón</small><span></span></strong>`;
    pintar();
  }
  function pintar() {
    const campeon = huecos.at(-1)[0];
    for (const b of mesa.querySelectorAll('button')) {
      const [r, i] = b.dataset.hueco.split('-').map(Number);
      const quien = huecos[r][i];
      const paso = huecos[r + 1][i >> 1];
      b.textContent = quien == null ? '' : nombres(quien);
      b.dataset.corto = quien == null ? '' : quien + 1;
      b.toggleAttribute('data-tu', quien === 0);
      b.toggleAttribute('data-gana', quien != null && paso === quien);
      b.toggleAttribute('data-oro', campeon != null && quien === campeon);
      b.toggleAttribute('data-fuera', quien != null && paso != null && paso !== quien);
      b.disabled = quien == null || huecos[r][i ^ 1] == null;
      b.setAttribute('aria-label', quien == null ? `${fase(r)}: por decidir` : `${fase(r)}: gana ${nombres(quien)}`);
      for (const l of mesa.querySelectorAll(`[data-linea="${r}-${i}"]`)) {
        l.toggleAttribute('data-gana', quien != null && paso === quien);
        l.toggleAttribute('data-oro', campeon != null && quien === campeon);
      }
    }
    mesa.toggleAttribute('data-campeon', campeon != null);
    mesa.querySelector('.va-cu-campeon span').textContent = campeon == null ? '' : nombres(campeon);
  }
  function anunciar() {
    const campeon = huecos.at(-1)[0];
    if (campeon != null) caja.querySelector('[data-anuncio]').textContent = `Campeón de la prueba: ${nombres(campeon)}`;
  }
  function detalles() {
    const { juego, plazas, nombre } = Object.fromEntries(new FormData(form));
    // Entrar solo devuelve a direcciones sin caracteres especiales (entrar.html): sin sesión, el nombre se escribe luego.
    const ruta = 'torneos?crear&' + new URLSearchParams({ juego, plazas, ...(usuario.conSesion && nombre.trim() ? { nombre: nombre.trim() } : {}) });
    caja.querySelector('[data-crear]').setAttribute('href', usuario.conSesion ? '#' + ruta : entrarYVolver(ruta));
    const rondas = Math.log2(n);
    caja.querySelector('[data-resumen]').textContent = `${n} jugadores, ${rondas} ${rondas === 1 ? 'ronda' : 'rondas'} y ${n - 1} ${n === 2 ? 'partida' : 'partidas'}.`;
    caja.querySelector('[data-plan]').innerHTML = n > 4 ? 'Más de 4 jugadores, con <a href="#planes">PRO</a>.' : 'Gratis: un torneo al mes.';
  }
  function paso() {
    const cruce = siguiente(huecos);
    if (!cruce || signal.aborted) {
      parar();
      return anunciar();
    }
    huecos = avanza(huecos, cruce[0], cruce[1] + (Math.random() < 0.5 ? 0 : 1));
    pintar();
    reloj = setTimeout(paso, quieto() ? 0 : Math.max(70, 900 / huecos[cruce[0]].length));
  }

  mesa.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    huecos = avanza(huecos, ...b.dataset.hueco.split('-').map(Number));
    pintar();
    parar();
    anunciar();
  });
  jugar.addEventListener('click', () => {
    if (reloj) return parar();
    if (huecos.at(-1)[0] != null) huecos = nuevo(n);
    pintar();
    jugar.textContent = 'Parar';
    reloj = setTimeout(paso, quieto() ? 0 : 250);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    caja.querySelector('[data-crear]').click();
  });
  form.addEventListener('input', (e) => {
    if (e.target.name === 'plazas') {
      n = Number(e.target.value);
      huecos = nuevo(n);
      trazar();
      parar();
    }
    detalles();
  });
  signal.addEventListener('abort', () => clearTimeout(reloj));
  trazar();
  detalles();
  // El cuadro se dibuja la primera vez que se ve.
  const ojo = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    mesa.dataset.visto = '';
    ojo.disconnect();
  }, { threshold: 0.2 });
  ojo.observe(mesa);
}
