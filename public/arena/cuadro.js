// «Arma tu torneo» (portada): eliges juego y jugadores, el cuadro se dibuja y se puede jugar de prueba. Es el mismo formato que las
// copas de la comunidad (copas.js y src/copas.js): eliminación directa 1v1, de 2 a 32, y los cruces por orden de inscripción.
// Nada de lo que se juega aquí se guarda. «Crear este torneo» abre el diálogo de siempre con lo elegido.
import { entrarYVolver } from './base.js';
import { quieto } from './estadio.js';

export const TAMANOS = [2, 4, 8, 16, 32];
const JUEGOS = [['valorant', 'VALORANT'], ['cs2', 'CS2']];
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
// De pie (móvil) y con 32, la primera ronda va en dos filas alternas: en una sola, cada casilla mide 18 px y no caben dos cifras.
export function sitio(n, r, i, dePie = false) {
  const rondas = Math.log2(n);
  if (r === rondas) return { largo: 0.5, ancho: 0.5 };
  const porLado = n / 2 ** r / 2;
  const derecha = i >= porLado;
  const filas = dePie && n === 32 ? 1 : 0;
  const fila = r ? r + filas : (i % 2) * filas;
  const largo = (fila + 0.5) / ((rondas + filas) * 2 + 1.7);
  return { largo: derecha ? 1 - largo : largo, ancho: ((i % porLado) + 0.5) / porLado };
}

/* ---- vista ---- */
// La V de la copa (masters.webp, 1980 × 792): por ella pasa el reflejo que presenta al campeón.
const COPA = `<div class="va-cu-copa"><div><img src="/ui/masters.webp" alt="" loading="lazy" decoding="async">
      <svg viewBox="0 0 1980 792" aria-hidden="true" focusable="false"><defs>
        <clipPath id="va-cu-v"><path d="M1315 162h69l62 153-12 37zM1485 162h70l-71 114h-48zM1465 296h12l-42 54 6-30z"/></clipPath>
        <linearGradient id="va-cu-luz"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      </defs><g clip-path="url(#va-cu-v)"><rect class="va-cu-brillo" x="1300" y="150" width="270" height="220" fill="#fff" opacity="0"/><rect class="va-cu-reflejo" x="1100" y="120" width="190" height="270" fill="url(#va-cu-luz)" transform="skewX(-14)"/></g></svg></div></div>`;
const opciones = (nombre, titulo, lista, elegido) => `<fieldset><legend>${titulo}</legend><div>${lista.map(([valor, texto]) =>
  `<label><input type="radio" name="${nombre}" value="${valor}"${valor === elegido ? ' checked' : ''}><span>${texto}</span></label>`).join('')}</div></fieldset>`;

export const seccionCuadro = () => `<section class="va-in-arma" data-bloque="arma" aria-labelledby="va-in-arma"><div class="va-ancho">
    <header class="va-in-cabeza"><div><h2 id="va-in-arma">Arma tu torneo</h2><p>Elige y mira cómo queda. Toca a quien gana y pasa de ronda.</p></div></header>
    <form class="va-cu-mandos">
      ${opciones('juego', 'Juego', JUEGOS, 'valorant')}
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
  let efectos = [];

  // Todo lo que se mueve pasa por aquí: se corta de golpe al corregir, repetir o salir, y con «reducir movimiento», bajo consumo o
  // ahorro de datos no empieza. El resultado ya está pintado debajo: ningún efecto lo retrasa.
  function mover(el, marcos, opciones) {
    if (!el || quieto()) return null;
    const a = el.animate(marcos, opciones);
    efectos.push(a);
    a.onfinish = () => (efectos = efectos.filter((x) => x !== a));
    return a;
  }
  function cortar() {
    for (const a of efectos) a.cancel();
    efectos = [];
    for (const p of mesa.querySelectorAll('.va-cu-pulso')) p.remove();
  }
  // El hueco [r, i] acaba de ganar: la luz roja recorre su línea, enciende la casilla siguiente y, en la final, pasa por la V de la
  // copa y descubre al campeón.
  function celebrar(r, i, ms) {
    if (quieto()) return;
    const linea = [...mesa.querySelectorAll(`[data-linea="${r}-${i}"]`)].find((l) => l.ownerSVGElement.getBoundingClientRect().width);
    if (linea) {
      const { width, height } = linea.ownerSVGElement.getBoundingClientRect();
      const puntos = [...linea.points].map((p) => [(p.x * width) / 1000, (p.y * height) / 1000]);
      const largo = Math.ceil(puntos.slice(1).reduce((t, p, k) => t + Math.hypot(p[0] - puntos[k][0], p[1] - puntos[k][1]), 0)) + 1;
      const pulso = linea.cloneNode();
      for (const x of ['data-linea', 'pathLength', 'data-gana', 'data-oro']) pulso.removeAttribute(x);
      pulso.setAttribute('class', 'va-cu-pulso');
      linea.ownerSVGElement.append(pulso);
      mover(pulso, [
        { strokeDasharray: `${largo} ${largo}`, strokeDashoffset: largo, opacity: 1, easing: 'cubic-bezier(.4,0,.2,1)' },
        { strokeDasharray: `${largo} ${largo}`, strokeDashoffset: 0, opacity: 1, offset: 0.55 },
        { strokeDasharray: `${largo} ${largo}`, strokeDashoffset: 0, opacity: 0 },
      ], { duration: ms / 0.55 }).addEventListener('finish', () => pulso.remove());
    }
    const siguiente = mesa.querySelector(`[data-hueco="${r + 1}-${i >> 1}"]`);
    if (siguiente) {
      mover(siguiente, [{ backgroundColor: '#ff4a5f', color: '#fff' }, { backgroundColor: '#e5092b', color: '#fff', offset: 0.35 }, {}], { duration: 520, delay: ms * 0.8 });
      return;
    }
    mover(mesa.querySelector('.va-cu-reflejo'), [{ transform: 'translateX(0) skewX(-14deg)' }, { transform: 'translateX(560px) skewX(-14deg)' }], { duration: 820, delay: ms, easing: 'cubic-bezier(.4,0,.4,1)' });
    mover(mesa.querySelector('.va-cu-brillo'), [{ opacity: 0 }, { opacity: 0.45, offset: 0.45 }, { opacity: 0 }], { duration: 900, delay: ms });
    mover(mesa.querySelector('.va-cu-campeon'), [{ clipPath: 'polygon(-14% 0, -14% 0, -28% 100%, -28% 100%)' }, { clipPath: 'polygon(-14% 0, 128% 0, 114% 100%, -28% 100%)' }],
      { duration: 520, delay: ms + 260, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'backwards' });
  }
  // Otro juego: una banda de luz cruza por detrás del cuadro y cambia el nombre. Las casillas no se mueven.
  function presentar(juego) {
    const cartel = mesa.querySelector('.va-cu-juego');
    cartel.textContent = JUEGOS.find(([id]) => id === juego)[1];
    mover(mesa.querySelector('.va-cu-barrido'), [{ transform: 'translateX(-60%) skewX(-14deg)', opacity: 1 }, { transform: 'translateX(360%) skewX(-14deg)', opacity: 1 }], { duration: 560, easing: 'cubic-bezier(.5,0,.3,1)' });
    mover(cartel, [{ clipPath: 'polygon(-14% 0, -14% 0, -28% 100%, -28% 100%)' }, { clipPath: 'polygon(-14% 0, 128% 0, 114% 100%, -28% 100%)' }], { duration: 320, delay: 180, fill: 'backwards' });
  }

  const fase = (r) => FASES[Math.log2(n) - 1 - r];
  function parar() {
    clearTimeout(reloj);
    reloj = 0;
    jugar.textContent = huecos.at(-1)[0] == null ? 'Jugar la prueba' : 'Jugar otra vez';
  }
  function trazar() {
    // Cada línea va de un hueco a su cruce y de ahí a la ronda siguiente. En vertical (móvil), los ejes se cambian en CSS.
    const lineas = (dePie) => huecos.slice(0, -1).flatMap((ronda, r) => ronda.map((_, i) => {
      const a = sitio(n, r, i, dePie);
      const b = sitio(n, r + 1, i >> 1, dePie);
      // Los dos del cruce doblan a la misma altura: entre la ronda siguiente y el que esté más cerca de ella.
      const medio = (sitio(n, r, i | 1, dePie).largo + b.largo) / 2;
      return { r, i, puntos: [a, { largo: medio, ancho: a.ancho }, { largo: medio, ancho: b.ancho }, b] };
    }));
    const dibujo = (clase, ejeX, ejeY) => `<svg class="${clase}" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" focusable="false">${lineas(clase === 'va-cu-alto').map(({ r, i, puntos }) =>
      `<polyline data-linea="${r}-${i}" pathLength="1" points="${puntos.map((p) => `${Math.round(p[ejeX] * 1000)},${Math.round(p[ejeY] * 1000)}`).join(' ')}"/>`).join('')}</svg>`;
    mesa.style.setProperty('--filas', n / 2);
    mesa.dataset.n = n;
    mesa.innerHTML = `${COPA}<div class="va-cu-paso"><i class="va-cu-barrido"></i></div><p class="va-cu-juego" aria-hidden="true">${JUEGOS.find(([id]) => id === form.elements.juego.value)[1]}</p>
      ${dibujo('va-cu-ancho', 'largo', 'ancho')}${dibujo('va-cu-alto', 'ancho', 'largo')}
      ${huecos.slice(0, -1).map((ronda, r) => ronda.map((_, i) => {
        const s = sitio(n, r, i);
        return `<button type="button" data-hueco="${r}-${i}" style="--l:${s.largo};--p:${sitio(n, r, i, true).largo};--a:${s.ancho};--r:${r}"></button>`;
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
    if (campeon == null) caja.querySelector('[data-anuncio]').textContent = '';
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
      pintar();
      parar();
      return anunciar();
    }
    const [r, i] = [cruce[0], cruce[1] + (Math.random() < 0.5 ? 0 : 1)];
    huecos = avanza(huecos, r, i);
    // Sin movimiento no hay nada que mirar por el camino: sale el cuadro ya jugado.
    if (quieto()) return paso();
    pintar();
    const ritmo = Math.max(70, 900 / huecos[r].length);
    celebrar(r, i, Math.min(360, Math.max(230, ritmo * 1.2)));
    reloj = setTimeout(paso, ritmo);
  }

  mesa.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const [r, i] = b.dataset.hueco.split('-').map(Number);
    const antes = huecos;
    huecos = avanza(huecos, r, i);
    cortar();
    pintar();
    parar();
    if (huecos === antes) return;
    celebrar(r, i, 360);
    anunciar();
  });
  jugar.addEventListener('click', () => {
    if (reloj) return parar();
    if (huecos.at(-1)[0] != null) huecos = nuevo(n);
    cortar();
    pintar();
    if (quieto()) return paso();
    jugar.textContent = 'Parar';
    reloj = setTimeout(paso, 250);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    caja.querySelector('[data-crear]').click();
  });
  form.addEventListener('input', (e) => {
    if (e.target.name === 'plazas') {
      n = Number(e.target.value);
      huecos = nuevo(n);
      cortar();
      trazar();
      parar();
    }
    if (e.target.name === 'juego') presentar(e.target.value);
    detalles();
  });
  signal.addEventListener('abort', () => {
    clearTimeout(reloj);
    cortar();
  });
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
