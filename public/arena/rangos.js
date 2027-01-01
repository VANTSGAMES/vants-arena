// Los rangos de VALORANT, sin pantalla: su orden, cuánto pesan al partir equipos y la ciudad de la plantilla (ciudad.js).

export const RANGOS = ['Hierro', 'Bronce', 'Plata', 'Oro', 'Platino', 'Diamante', 'Ascendente', 'Inmortal', 'Radiante'];
// Arriba, un rango de diferencia se nota más que abajo.
const PESOS = [1, 2, 3, 4, 5.2, 6.6, 8.2, 10, 12];
const SIN_RANGO = PESOS[3];
// «Oro 2» pesa como «Oro».
export const base = (rango) => RANGOS.find((r) => String(rango ?? '').startsWith(r));
export const fuerza = (rango) => PESOS[RANGOS.indexOf(base(rango))] ?? SIN_RANGO;

export const COLUMNAS = 3;
const mcd = (a, b) => (b ? mcd(b, a % b) : a);

// Una torre por rango, más alta cuanto más alto el rango. Cada jugador es una ventana encendida, repartidas como en una ciudad de
// verdad, y siempre queda alguna a oscuras: `libre` es la que espera al siguiente.
export function torres(jugadores) {
  return RANGOS.map((rango, i) => {
    const gente = jugadores.filter((j) => base(j.rango) === rango);
    const filas = Math.max(3 + i, Math.ceil((gente.length + 1) / COLUMNAS));
    const total = filas * COLUMNAS;
    let paso = Math.round(total * 0.618);
    while (mcd(paso, total) > 1) paso++;
    const ventanas = Array(total).fill(null);
    gente.forEach((j, k) => (ventanas[(1 + k * paso) % total] = j));
    return { rango, gente, filas, ventanas, libre: (1 + gente.length * paso) % total };
  });
}
