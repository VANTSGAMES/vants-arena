import { esc } from './base.js';
import { HITOS } from './medallas.js';
import { datosJuego, escalas, nombresJuego } from './escalas.js';
import { emblema, motivos, luzVX } from './insignias.js';

export function tituloVX(j, tipo, n, grupo) {
  if (tipo === 'icono') return motivos[j][n-1][0];
  if (tipo === 'nivel') return 'Nivel ' + n;
  const nombre = escalas[j][n-1];
  return grupo ? nombre.replace(/ [1-3]$/, '') : nombre;
}

export function avisoVX({juego, tipo, antes, valor, grupo, grupoAntes, modo}) {
  const nombre = tituloVX(juego,tipo,valor,grupo);
  const anterior = antes ? tituloVX(juego,tipo,antes,grupoAntes) : null;
  return {
    etiqueta: nombresJuego[juego] + (modo ? ' · ' + esc(modo) : ''),
    nombre, detalle: anterior ? anterior + ' → ' + nombre : 'Colección VANTS',
    dibujo: emblema(juego,tipo,valor,'salto'), color: luzVX(juego,tipo,valor),
  };
}

export function panelVX(j, ficha) {
  const datos = datosJuego(ficha,j);
  const fn = j === 'fortnite';
  const info = fn ? 'El rango se muestra por modalidad. El nivel del pase aparece cuando Epic lo comparte.'
    : 'El rango proviene de tu perfil. Los niveles de cuenta son ejemplos sin sincronización.';
  return `<div class="vp-panel vx-panel" data-vx="${j}">
    <strong>${nombresJuego[j]}<span>${datos.length ? 'Tu progreso' : 'Vista previa'}</span></strong>
    ${datos.length?`<div class="vx-datos">${datos.map(({tipo,modo,valor,grupo},i)=>
      `<div class="vp-dato vx-actual">${emblema(j,tipo,valor,'actual'+i)}<div><small>${esc(modo)}</small>
      <b>${tituloVX(j,tipo,valor,grupo)}</b></div></div>`).join('')}</div>`:''}
    <details><summary>Ver rangos, niveles e iconos</summary>
    <p>${info} Pulsa una pieza para reproducir su animación.</p>
    <div data-vx-lista="${j}"></div></details></div>`;
}

export function listaVX(j) {
  const grupo = (tipo, nombre, lista) => `<p>${nombre}</p><div class="vp-rejilla">${lista.map((n,i)=>{
    const titulo = tituloVX(j,tipo,n);
    return `<button type="button" class="vp-celda" data-juego="${j}" data-muestra="${tipo}" data-valor="${n}"
      aria-label="Ver animación de ${titulo}" style="--i:${i%6}">${emblema(j,tipo,n,'lista')}<span>${titulo}</span></button>`;
  }).join('')}</div>`;
  return `<div class="vp-listas">${grupo('rango','Rangos',escalas[j].map((_,i)=>i+1))}
    ${grupo('nivel',j==='fortnite'?'Niveles del pase':'Niveles de ejemplo',HITOS)}
    ${grupo('icono','Iconos',motivos[j].map((_,i)=>i+1))}</div>`;
}
