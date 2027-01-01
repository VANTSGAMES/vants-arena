// Las cuentas de la sala 5v5 (sala.js), sin pantalla: cuánto pesa cada rango, cómo se parten los equipos y a quién le toca el mapa.

import { fuerza } from './rangos.js';

// Los que están en la rotación competitiva (vistos el 31/12/2026) y los demás del juego. Si Riot la cambia, se cambia aquí; en la
// sala también se ponen y se quitan a mano.
export const MAPAS = ['Abyss', 'Bind', 'Corrode', 'Haven', 'Lotus', 'Summit', 'Sunset'];
export const OTROS = ['Ascent', 'Breeze', 'Fracture', 'Icebox', 'Pearl', 'Split'];

const suma = (lista) => lista.reduce((n, x) => n + fuerza(x.rango), 0);

// Todas las formas de partir a los jugadores en dos, de la más pareja a la menos. El primero se queda siempre en el mismo lado:
// así no sale dos veces la misma mezcla con los equipos cambiados. `vuelta` recorre las que casi empatan con la mejor.
export function repartir(jugadores, vuelta = 0) {
  const n = jugadores.length;
  if (n < 2 || n % 2 || n > 10) return null;
  const todo = suma(jugadores);
  const mezclas = [];
  for (let m = 1; m < 1 << n; m += 2) {
    const a = jugadores.filter((_, i) => m & (1 << i));
    if (a.length === n / 2) mezclas.push({ m, a, diferencia: Math.abs(2 * suma(a) - todo) });
  }
  mezclas.sort((x, y) => x.diferencia - y.diferencia || x.m - y.m);
  const parejas = mezclas.filter((x) => x.diferencia <= mezclas[0].diferencia + todo * 0.05);
  const { m, a, diferencia } = parejas[vuelta % parejas.length];
  return { a, b: jugadores.filter((_, i) => !(m & (1 << i))), diferencia, mezclas: parejas.length };
}

// Los turnos de una serie a `formato` mapas con `cuantos` para elegir. Primero dos quitan, luego se elige y al final se quita hasta
// que queda uno. null si no hay mapas bastantes.
export function guion(formato, cuantos) {
  const quitar = cuantos - formato;
  if (quitar < 0) return null;
  const antes = formato === 1 ? quitar : Math.min(2, quitar);
  const tipos = [...Array(antes).fill('quita'), ...Array(formato - 1).fill('elige'), ...Array(quitar - antes).fill('quita')];
  return tipos.map((tipo, i) => ({ equipo: i % 2 ? 'b' : 'a', tipo }));
}

const rival = (equipo) => (equipo === 'a' ? 'b' : 'a');

// Lo jugado hasta ahora y a quién le toca. `empieza` es quien ganó la moneda. Tras elegir un mapa, el rival dice de qué lado sale.
export function dictado(formato, mapas, empieza, jugadas) {
  const turnos = guion(formato, mapas.length);
  if (!turnos) return null;
  const de = (equipo) => (empieza === 'a' ? equipo : rival(equipo));
  const juegan = [];
  const fuera = [];
  let i = 0;
  for (const { equipo, tipo } of turnos) {
    const quien = de(equipo);
    const jugada = jugadas[i];
    if (!jugada) return { turno: { equipo: quien, tipo }, juegan, fuera };
    i++;
    if (tipo === 'quita') {
      fuera.push({ mapa: jugada.mapa, equipo: quien });
      continue;
    }
    const lado = jugadas[i];
    juegan.push({ mapa: jugada.mapa, elige: quien, lado: lado ? { equipo: rival(quien), cual: lado.lado } : null });
    if (!lado) return { turno: { equipo: rival(quien), tipo: 'lado', mapa: jugada.mapa }, juegan, fuera };
    i++;
  }
  const usados = new Set([...juegan, ...fuera].map((x) => x.mapa));
  juegan.push({ mapa: mapas.find((m) => !usados.has(m)), elige: null, lado: null });
  return { turno: null, juegan, fuera };
}

export const LADOS = { ataca: 'Atacante', defiende: 'Defensor' };
// En Discord, un nombre con * o _ cambia la letra y uno con @ avisa a la gente. Aquí se quedan en texto.
const limpio = (s) => String(s).replace(/[\\*_`~|>#[\]()]/g, '\\$&').replace(/@/g, '@\u200b');

export function textoDiscord({ nombres, equipos, formato, juegan }) {
  const equipo = (lado) => [`**${limpio(nombres[lado])}**`, ...equipos[lado].map((x) => `• ${limpio(x.nombre)} · ${x.rango ?? 'Sin rango'}`)].join('\n');
  const mapas = juegan.map(({ mapa, elige, lado }, i) => {
    const detalle = [elige && `lo elige ${limpio(nombres[elige])}`, lado && `${limpio(nombres[lado.equipo])} empieza de ${LADOS[lado.cual].toLowerCase()}`];
    return `${i + 1}. **${mapa}**${detalle.some(Boolean) ? ` (${detalle.filter(Boolean).join('; ')})` : ''}`;
  });
  return [`**VANTS · VALORANT**${juegan.length ? ` · Al mejor de ${formato}` : ''}`, equipo('a'), equipo('b'), ...(mapas.length ? ['**Mapas**\n' + mapas.join('\n')] : [])].join('\n\n');
}

// Reconstruir los turnos desde las jugadas evita tener dos historiales que se contradigan al deshacer.
export function bitacora(formato, mapas, empieza, jugadas) {
  return jugadas.map((accion, i) => {
    const { turno } = dictado(formato, mapas, empieza, jugadas.slice(0, i));
    return { ...turno, ...accion };
  });
}
