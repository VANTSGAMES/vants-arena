// Agenda personal sin servidor. El UID estable permite actualizar la misma cita.
import { SLUG } from './torneos-piezas.js';

const utc = fecha => fecha.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const texto = valor => String(valor).replace(/\\/g, '\\\\').replace(/[,;]/g, '\\$&').replace(/[\r\n]+/g, '\\n');

// RFC 5545 limita las líneas a 75 octetos, sin partir caracteres UTF-8.
function plegar(linea) {
  const cod = new TextEncoder();
  let ancho = 0, salida = '';
  for (const letra of linea) {
    const n = cod.encode(letra).length;
    if (ancho + n > 75) { salida += '\r\n '; ancho = 1; }
    salida += letra;
    ancho += n;
  }
  return salida;
}

export function cita(torneo, slug) {
  const inicio = new Date(torneo.empieza || '');
  if (!SLUG.test(slug) || !Number.isFinite(inicio.getTime()) || torneo.estado !== 'upcoming') return null;
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//VANTS//Circuito//ES', 'BEGIN:VEVENT',
    `UID:${slug}@vants.cc`, 'DTSTAMP:' + utc(new Date()), 'DTSTART:' + utc(inicio),
    'SUMMARY:VANTS · ' + texto(torneo.nombre), `URL:https://vants.cc/torneos/${slug}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(plegar).join('\r\n');
}

export function descargarCita(archivo, slug) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([archivo], { type: 'text/calendar;charset=utf-8' }));
  a.download = `vants-${slug}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
