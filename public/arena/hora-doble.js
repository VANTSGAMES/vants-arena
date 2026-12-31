// La hora doble de VANTS: de 18:00 a 20:00 de Venezuela, una victoria suma 6 puntos en la carrera en vez de 3. La regla la
// aplica el servidor (src/carrera.js) con la hora UTC, que en Venezuela no cambia en verano: de 22 a 24.
const HORA = 3600000;
const DESDE = 22;

// ¿Está abierta, y cuándo cambia?
export function horaDoble(ahora = Date.now()) {
  const dia = Math.floor(ahora / (24 * HORA)) * 24 * HORA;
  const abre = dia + DESDE * HORA;
  return ahora < abre ? { abierta: false, cambia: abre } : { abierta: true, cambia: dia + 24 * HORA };
}

// «23:00 a 01:00», en la hora de quien mira. Vacío si es la misma que la de Venezuela.
export function enTuHora(zona) {
  const f = (h, timeZone) => new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(new Date(Math.floor(Date.now() / (24 * HORA)) * 24 * HORA + h * HORA));
  const suya = [DESDE, DESDE + 2].map((h) => f(h, zona));
  return suya[0] === f(DESDE, 'America/Caracas') ? '' : suya.join(' a ');
}
