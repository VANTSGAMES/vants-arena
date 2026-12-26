import { medalla, HITOS, luz, candado } from './medallas.js';

// Progresión única de la cuenta VANTS. No otorga créditos ni altera el ranking de FACEIT.
export const RANGOS = [
  ['Acero I', 1], ['Acero II', 2], ['Oro I', 3], ['Oro II', 6], ['Oro III', 10],
  ['Prisma I', 15], ['Prisma II', 21], ['Prisma III', 28], ['Carmesí I', 36],
  ['Carmesí II', 45], ['Carmesí III', 55], ['Cénit', 66],
];

const entero = n => Number.isSafeInteger(n) && n >= 0;
export function avance(datos) {
  const { jugadas, ganadas } = datos ?? {};
  if (!entero(jugadas) || !entero(ganadas) || ganadas > jugadas) return null;
  return { rango: RANGOS.filter(([, meta]) => ganadas >= meta).length, nivel: jugadas };
}

export function subidas(antes, ahora) {
  if (!antes || !ahora) return [];
  return ['rango', 'nivel'].filter(tipo => ahora[tipo] > antes[tipo])
    .map(tipo => ({ tipo, antes: antes[tipo], valor: ahora[tipo] }));
}

export const nombre = (tipo, n) => tipo === 'rango' ? RANGOS[n - 1][0] : `Nivel ${n}`;
export const cuenta = n => `${n} ${n === 1 ? 'victoria' : 'victorias'}`;
function muestra(tipo, n, actual, i) {
  if (n > (actual ?? 0)) {
    const objetivo = tipo === 'nivel' ? n + (n === 1 ? ' partida' : ' partidas') : cuenta(RANGOS[n - 1][1]);
    return `<span class="vp-cerrada" aria-label="Bloqueado · ${objetivo}">${candado}<span>${objetivo}</span></span>`;
  }
  const titulo = nombre(tipo, n);
  const ayuda = tipo === 'nivel' ? titulo : `${titulo} · ${cuenta(RANGOS[n - 1][1])}`;
  return `<button type="button" class="vp-celda" data-muestra="${tipo}" data-valor="${n}" style="--i:${i}"
    aria-label="Ver animación de ${ayuda}" title="${ayuda}" ${actual === n ? 'aria-current="true"' : ''}>
    ${medalla(tipo, n, 'lista')}<span>${tipo === 'nivel' ? n : titulo}</span></button>`;
}

export function coleccion({ rango, nivel }) {
  return `<div class="vp-listas"><p>Rangos <small>Por victorias</small></p>
    <div class="vp-rejilla">${RANGOS.map((_, i) => muestra('rango', i + 1, rango, i)).join('')}</div>
    <p>Niveles <small>Por partidas terminadas</small></p>
    <div class="vp-rejilla">${HITOS.map((n, i) => muestra('nivel', n, HITOS.findLast(h => h <= nivel), i)).join('')}</div></div>`;
}

export function panel(datos) {
  const a = avance(datos);
  if (!a) return '';
  const { rango, nivel } = a;
  const meta = RANGOS[rango]?.[1];
  const falta = meta - datos.ganadas;
  const victoria = meta ? `${falta === 1 ? 'Falta' : 'Faltan'} ${cuenta(falta)}` : 'Rango máximo';
  const inicio = RANGOS[rango - 1]?.[1] ?? 0;
  const porcentaje = meta ? Math.round(100 * (datos.ganadas - inicio) / (meta - inicio)) : 100;
  const jugadas = `${datos.jugadas} ${datos.jugadas === 1 ? 'partida terminada' : 'partidas terminadas'}`;
  const pieza = (tipo, valor, texto) => `<div class="vp-dato">
    ${valor ? medalla(tipo, valor, 'actual') : candado}<div><b>${valor ? nombre(tipo, valor) : tipo === 'rango' ? 'Sin rango' : 'Sin nivel'}</b><small>${texto}</small></div></div>`;
  return `<div class="vp-panel">
    <strong>Rango VANTS <span>Todos los juegos</span></strong>
    <div class="vp-par">${pieza('rango', rango, victoria)}${pieza('nivel', nivel, jugadas)}</div>
    <div class="vp-meta"><span>${cuenta(datos.ganadas)} en total</span><span>${meta ? 'Próxima meta · ' + meta : 'Cénit'}</span></div>
    <div class="vp-barra" aria-hidden="true"><i style="width:${porcentaje}%"></i></div>
    <details><summary>Ver rangos y niveles</summary>
      <p>Las victorias registradas en VANTS se acumulan entre juegos. Cada partida terminada suma un nivel. Los rangos externos no cambian. Pulsa una insignia desbloqueada para repetir la animación.</p>
      <div data-vp-lista data-rango="${rango}" data-nivel="${nivel}"></div>
    </details></div>`;
}

// Guarda únicamente máximos por identificador público. Una respuesta atrasada no vuelve a armar la celebración.
const memoria = new Map();
function anterior(clave) {
  let guardado;
  try { guardado = JSON.parse(localStorage.getItem(clave)); } catch { /* El navegador puede impedirlo. */ }
  return [guardado, memoria.get(clave)].filter(a => entero(a?.rango) && a.rango <= RANGOS.length && entero(a.nivel))
    .reduce((m, a) => m ? mayores(m, a) : a, null);
}
const mayores = (a, b) => ({ rango: Math.max(a.rango, b.rango), nivel: Math.max(a.nivel, b.nivel) });

export function registrar(ficha, partida) {
  const pid = ficha?.jugador?.pid;
  const datos = ficha?.progresoVants;
  const a = avance(datos);
  if (!a || !pid || !ficha.ficha) return; // solo la ficha privada del jugador, nunca la de otro perfil
  const clave = 'vants:progreso:2:' + pid;
  let antes = anterior(clave);
  // Primera partida observada de principio a fin, incluso si aún no se visitó el perfil.
  if (!antes && partida?.estado === 'terminada' && partida.resultado && [1, 2].includes(partida.tuEquipo)) {
    const { a, b } = partida.resultado;
    const gano = partida.tuEquipo === 1 ? a > b : b > a;
    antes = avance({ jugadas: datos.jugadas - 1, ganadas: datos.ganadas - Number(gano) });
  }
  const nuevo = antes ? mayores(antes, a) : a;
  memoria.set(clave, nuevo);
  try { localStorage.setItem(clave, JSON.stringify(nuevo)); } catch { /* Sigue funcionando en la pestaña. */ }
  mostrar(subidas(antes, a));
}

// No quita el foco, ni bloquea el regreso a la sala. Las dos subidas se muestran en orden.
const pendientes = [];
let aviso, temporizador;
function cerrar() {
  clearTimeout(temporizador);
  aviso?.remove();
  aviso = null;
  document.removeEventListener('keydown', escapar);
}
function escapar(e) {
  if (e.key === 'Escape') siguiente();
}
function siguiente() {
  cerrar();
  const evento = pendientes.shift();
  if (!evento) return;
  const { tipo, antes, valor } = evento;
  const real = antes !== undefined && !evento.simulacion;
  const titulo = evento.titulo ?? (antes !== undefined ? (antes ? `¡Subiste de ${tipo}!` : tipo === 'rango' ? '¡Primer rango!' : '¡Primer nivel!') : 'Desbloqueado');
  const detalle = evento.detalle ?? (antes ? `${nombre(tipo, antes)} → ${nombre(tipo, valor)}`
    : tipo === 'rango' ? cuenta(RANGOS[valor - 1][1]) : valor === 1 ? 'Primera partida' : `${valor} partidas`);
  aviso = document.createElement('aside');
  aviso.className = 'vp-aviso';
  aviso.dataset.tipo = tipo;
  aviso.dataset.muestra = real ? 'no' : 'si';
  aviso.style.setProperty('--luz', evento.dibujo ? '#ff2447' : luz(tipo, valor));
  aviso.innerHTML = `<div class="vp-escena">${evento.dibujo ?? medalla(tipo, valor, 'salto')}
    ${Array.from({ length: 16 }, (_, i) => `<i style="--g:${i * 22.5}deg;--r:${52 + (i % 4) * 10}px"></i>`).join('')}</div>
    <div class="vp-mensaje" role="status"><small>VANTS · ${evento.simulacion ? 'Simulación' : 'Cuenta'}</small>
      <strong></strong><b></b><span></span></div>
    <button type="button" aria-label="${pendientes.length ? 'Siguiente ascenso' : 'Cerrar aviso'}">${pendientes.length ? '›' : '×'}</button>`;
  aviso.querySelector('strong').textContent = titulo;
  aviso.querySelector('b').textContent = evento.nombre ?? nombre(tipo, valor);
  aviso.querySelector('span').textContent = detalle;
  aviso.querySelector('button').onclick = siguiente;
  document.body.append(aviso);
  document.addEventListener('keydown', escapar);
  temporizador = setTimeout(siguiente, 3850);
}

// El simulador no llama a registrar ni interrumpe desbloqueos de la cuenta.
export function salirDePrueba() {
  if (aviso?.dataset.muestra !== 'si') return;
  pendientes.length = 0;
  cerrar();
}

export function mostrar(eventos) {
  if (!eventos.length) return;
  // Una muestra del catálogo se puede cambiar sin esperar. Nunca sustituye un ascenso real.
  salirDePrueba();
  if (aviso && (eventos[0].antes === undefined || eventos[0].simulacion)) return;
  pendientes.push(...eventos);
  if (!aviso) siguiente();
}

export function activarProgreso() {
  document.addEventListener('toggle', e => {
    if (!e.target.matches?.('.vp-panel details[open]')) return;
    const caja = e.target.querySelector('[data-vp-lista]');
    if (caja && !caja.childElementCount) caja.innerHTML = coleccion({ rango: Number(caja.dataset.rango), nivel: Number(caja.dataset.nivel) });
  }, true);
  document.addEventListener('click', e => {
    const boton = e.target.closest('.vp-celda');
    if (boton) mostrar([{ tipo: boton.dataset.muestra, valor: Number(boton.dataset.valor) }]);
    const icono = e.target.closest('.vp-simbolo');
    if (icono) for (const animacion of icono.getAnimations({ subtree: true })) {
      animacion.currentTime = 0;
      animacion.play();
    }
  });
}
