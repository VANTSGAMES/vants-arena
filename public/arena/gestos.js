// Los gestos cortos de VANTS: el rango que llega, la plaza que se reserva y el turno de mapas que cambia. Quien los pide ya ha pintado el
// dato; el gesto pasa por encima y se va. Duran entre 160 y 360 ms, no se repiten y no tapan los botones. Uno nuevo corta al anterior,
// y salir de la sección los corta todos. Con «reducir movimiento», bajo consumo, ahorro de datos o la pestaña oculta no empiezan:
// queda lo pintado, que es lo mismo. Son animaciones del navegador, sin lienzo ni tarjeta gráfica.
import { quieto } from './estadio.js';

const RITMO = 'cubic-bezier(.45,.05,.4,1)';
// Descubre con la inclinación de la V, desde la izquierda o desde la derecha. El margen de arriba y abajo deja sitio a la «g» y a la tilde.
const TODO = 'polygon(-14% -14%, 130% -14%, 116% 114%, -28% 114%)';
const IZQUIERDA = 'polygon(-14% -14%, -14% -14%, -28% 114%, -28% 114%)';
const DERECHA = 'polygon(130% -14%, 130% -14%, 116% 114%, 116% 114%)';
const descubre = (desde = IZQUIERDA) => [{ clipPath: desde }, { clipPath: TODO }];

// Uno por sección. Cada paso: [elemento, fotogramas, ms, espera].
export function gestos(signal) {
  let vivos = [];
  const cortar = () => {
    for (const a of vivos) a.cancel();
    vivos = [];
  };
  signal.addEventListener('abort', cortar, { once: true });
  return (pasos) => {
    cortar();
    if (quieto() || document.hidden || signal.aborted) return;
    vivos = pasos().filter(([el]) => el).map(([el, marcos, duration, delay = 0]) => {
      const a = el.animate(marcos, { duration, delay, easing: RITMO, fill: 'backwards' });
      if (el.matches('.va-luz')) a.finished.then(() => el.remove(), () => el.remove());
      return a;
    });
  };
}

// Una capa de paso dentro de la caja: se quita sola al acabar o al cortarla.
function capa(caja, clase) {
  const el = Object.assign(document.createElement('i'), { className: 'va-luz ' + clase, ariaHidden: 'true' });
  caja.append(el);
  return el;
}
// Una luz de estadio que cruza la caja una vez.
const luz = (caja, ms) => [capa(caja, ''), [{ transform: 'translateX(-110%) skewX(-14deg)' }, { transform: 'translateX(420%) skewX(-14deg)' }], ms];

// Tu rango: el emblema se dibuja como un neón, la luz cruza y el nombre se descubre.
export const rangoRecibido = (caja) => () => {
  const trazo = caja.querySelector('svg path');
  const largo = Math.ceil(trazo.getTotalLength());
  return [
    [trazo, [
      { strokeDasharray: `${largo} ${largo}`, strokeDashoffset: largo, stroke: '#fff' },
      { strokeDasharray: `${largo} ${largo}`, strokeDashoffset: 0, stroke: '#fff', offset: 0.75 },
      { strokeDasharray: `${largo} ${largo}`, strokeDashoffset: 0 },
    ], 360],
    [caja.querySelector('strong'), descubre(), 280, 80],
    luz(caja.firstElementChild, 360),
  ];
};

// Tu plaza: la luz cruza la ficha, el nombre se descubre y tu estado (o tu nick en la lista) llega en rojo.
export const plazaReservada = (caja, nombre, estado) => () => [
  [nombre, descubre(), 260],
  [estado, [{ backgroundColor: '#e5092b', color: '#fff' }, { backgroundColor: '#e5092b', color: '#fff', offset: 0.55 }, {}], 360],
  luz(caja, 340),
];

// El turno: el nombre de quien juega se descubre desde su lado. El mapa tocado llega tapado con el color de quien lo tocó, y el color se retira
// hacia el lado contrario: debajo ya está el resultado, que se lee entero en cuanto asoma.
export const turnoNuevo = (caja, mapa, quien) => () => {
  const turno = caja.querySelector('.va-sl-turno b');
  const carta = mapa && caja.querySelector(`[data-mapa="${CSS.escape(mapa)}"]`);
  return [
    [turno, descubre(turno.dataset.lado === 'b' ? DERECHA : IZQUIERDA), 260, carta ? 100 : 0],
    carta ? [capa(carta, 'va-luz-' + quien), [{ clipPath: TODO }, { clipPath: quien === 'a' ? DERECHA : IZQUIERDA }], 340] : [],
  ];
};
