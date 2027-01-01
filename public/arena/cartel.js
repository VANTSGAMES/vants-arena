// El cartel de una partida de la sala 5v5: una imagen de 1080 × 1350 hecha en el navegador. Solo lleva nombres, rangos y mapas: las
// fotos de los jugadores son de otros servidores y no dejan guardarse dentro de una imagen.
import { LADOS } from './sala-logica.js';

const ANCHO = 1080;
const ALTO = 1350;
const cargar = (src) => new Promise((si) => {
  const i = new Image();
  i.onload = () => si(i);
  i.onerror = () => si(null);
  i.src = src;
});
let piezas;

// Letra de la casa, encogida hasta que cabe.
function escribir(c, texto, x, y, { alto, ancho = Infinity, grosor = 820, estrecho = 74, color = '#fff', alinear = 'left' }) {
  c.textAlign = alinear;
  c.fillStyle = color;
  let a = alto;
  do {
    c.font = `${grosor} ${a}px Archivo, Arial, sans-serif`;
    if ('fontStretch' in c) c.fontStretch = estrecho < 80 ? 'condensed' : 'normal';
    a -= 2;
  } while (c.measureText(texto).width > ancho && a > 14);
  c.fillText(texto, x, y);
}

export async function cartel({ nombres, equipos, formato, juegan }) {
  piezas ||= Promise.all([cargar('/ui/val-sala.webp'), cargar('/ui/vants-emblema-v.png'), document.fonts.load('820 40px Archivo'), document.fonts.load('600 40px Archivo')]);
  const [fondo, emblema] = await piezas;
  const lienzo = Object.assign(document.createElement('canvas'), { width: ANCHO, height: ALTO });
  const c = lienzo.getContext('2d');
  c.fillStyle = '#000';
  c.fillRect(0, 0, ANCHO, ALTO);
  if (fondo) {
    // Llena el ancho y se corta por abajo, donde empiezan los equipos.
    const escala = Math.max(ANCHO / fondo.width, 480 / fondo.height);
    c.drawImage(fondo, (ANCHO - fondo.width * escala) / 2, (480 - fondo.height * escala) / 2, fondo.width * escala, fondo.height * escala);
  }
  const velo = c.createLinearGradient(0, 0, 0, 640);
  velo.addColorStop(0, '#0009');
  velo.addColorStop(0.5, '#0005');
  velo.addColorStop(1, '#000');
  c.fillStyle = velo;
  c.fillRect(0, 0, ANCHO, 640);

  if (emblema) c.drawImage(emblema, 64, 60, 76, 76);
  escribir(c, 'VANTS', 156, 116, { alto: 58, estrecho: 100, grosor: 850 });
  escribir(c, juegan.length ? `VALORANT, ${formato === 1 ? 'un mapa' : 'al mejor de ' + formato}` : 'VALORANT', ANCHO - 64, 114, { alto: 34, estrecho: 100, grosor: 600, alinear: 'right' });

  // Los dos lados, partidos por la inclinación de la V.
  const arriba = 330;
  const filas = Math.max(equipos.a.length, equipos.b.length);
  const cabeza = 128;
  const fila = Math.min(92, 470 / filas);
  const abajo = arriba + cabeza + fila * filas + 26;
  const corte = 34;
  for (const lado of ['a', 'b']) {
    const izq = lado === 'a';
    c.beginPath();
    if (izq) [[0, arriba], [ANCHO / 2 + corte - 6, arriba], [ANCHO / 2 - corte - 6, abajo], [0, abajo]].forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
    else [[ANCHO / 2 + corte + 6, arriba], [ANCHO, arriba], [ANCHO, abajo], [ANCHO / 2 - corte + 6, abajo]].forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
    c.closePath();
    c.fillStyle = izq ? '#fff' : '#e5092b';
    c.fill();
    const x = izq ? 64 : ANCHO - 64;
    const alinear = izq ? 'left' : 'right';
    const color = izq ? '#000' : '#fff';
    escribir(c, nombres[lado], x, arriba + 96, { alto: 92, ancho: 400, color, alinear });
    equipos[lado].forEach((j, i) => {
      const y = arriba + cabeza + fila * i + fila * 0.5;
      escribir(c, j.nombre, x, y, { alto: Math.min(40, fila * 0.46), ancho: 380, estrecho: 100, grosor: 750, color, alinear });
      escribir(c, j.rango ?? 'Sin rango', x, y + fila * 0.32, { alto: Math.min(24, fila * 0.28), ancho: 380, estrecho: 100, grosor: 500, color: izq ? '#444' : '#ffd5da', alinear });
    });
  }

  let y = abajo + 84;
  if (juegan.length) {
    const hueco = Math.min(116, (ALTO - 110 - y) / juegan.length);
    juegan.forEach(({ mapa, elige, lado }, i) => {
      escribir(c, String(i + 1), 64, y, { alto: 58, color: '#ff4a5f' });
      escribir(c, mapa, 122, y, { alto: 66, ancho: 420 });
      const nota = [elige && `Lo eligió ${nombres[elige]}`, lado && `${nombres[lado.equipo]}, ${LADOS[lado.cual].toLowerCase()}`].filter(Boolean).join('. ') || (juegan.length > 1 ? 'El que quedaba' : '');
      escribir(c, nota, ANCHO - 64, y - 6, { alto: 26, ancho: 460, estrecho: 100, grosor: 500, color: '#c6cad2', alinear: 'right' });
      y += hueco;
    });
  } else {
    escribir(c, 'Mapa por decidir', 64, y, { alto: 66 });
  }
  escribir(c, 'vants.cc', 64, ALTO - 48, { alto: 30, estrecho: 100, grosor: 700 });
  escribir(c, 'Partida personalizada. Sin relación con Riot Games.', ANCHO - 64, ALTO - 48, { alto: 22, estrecho: 100, grosor: 450, color: '#a3a5ab', alinear: 'right' });
  return lienzo;
}
