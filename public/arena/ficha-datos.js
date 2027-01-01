// De dónde salen los datos del perfil de un jugador. El servidor contesta al momento con lo último que supo de él (src/fichas.js)
// y dice si está al día; si no, se le pide que vuelva a preguntar a los servicios (?ahora) y se pinta otra vez.
import { pedirArena } from './api.js';

const VALE_MS = 60000; // cambiar de pestaña no vuelve a pedirlos
const guardadas = new Map();
let vuelta = 0; // lo que estaba en camino antes de olvidar ya no se guarda

export function olvidarFicha() {
  guardadas.clear();
  vuelta++;
}
const guardada = (quien) => {
  const g = guardadas.get(quien);
  return g && Date.now() < g.hasta ? g.datos : null;
};
const guardar = (quien, datos) => guardadas.set(quien, { datos, hasta: Date.now() + VALE_MS });

async function pedirPublica(quien, { ahora = false, cache } = {}) {
  const r = await fetch(`/api/arena/jugador/${encodeURIComponent(quien)}${ahora ? '?ahora' : ''}`, {
    headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(ahora ? 25000 : 15000), ...(cache && { cache }),
  });
  const d = await r.json().catch(() => null);
  if (r.ok && d?.ok) return d;
  throw Object.assign(new Error('ficha'), { codigo: d?.error || 'fallo' });
}

// La ficha que ve cualquiera. Llama a `pintar` con lo que ya se sabe y, si no está al día, otra vez con lo nuevo.
export async function seguirFicha(quien, pintar, signal) {
  // La dirección de comunidad puede pasar a apuntar a la cuenta al iniciar sesión.
  const comunidad = quien.startsWith('valorant-');
  const antes = !comunidad && guardada(quien);
  if (antes) return pintar(antes);
  const suya = vuelta;
  const d = await pedirPublica(quien);
  if (signal.aborted) return;
  if (!comunidad && d.alDia && suya === vuelta) guardar(quien, d);
  pintar(d);
  if (d.alDia) return;
  // Si ahora no contesta, se queda lo que ya se ve; al volver a abrirlo se intenta otra vez.
  const nueva = await pedirPublica(quien, { ahora: true }).catch(() => null);
  if (!nueva || signal.aborted) return;
  if (!comunidad && suya === vuelta) guardar(quien, nueva);
  pintar(nueva);
}

// La tuya. Primero lo que ven los demás en tu dirección, que sale al momento, y después la de verdad.
export async function seguirMia(alias, pintar, signal) {
  const antes = guardada(null);
  if (antes) return pintar(antes);
  const suya = vuelta;
  let lista = false;
  const mia = pedirArena('ficha', { espera: 25000 });
  mia.then(() => (lista = true), () => {});
  const publica = alias ? pedirPublica(alias, { cache: 'no-store' }).then((d) => (lista || signal.aborted || pintar(d), true), () => false) : Promise.resolve(false);
  let d;
  try {
    d = await mia;
  } catch (error) {
    if (await publica) return;
    throw error;
  }
  // Sin saber su rango no se guarda: «Reintentar» tiene que volver a preguntar.
  if (suya === vuelta && !d.rangoSinRespuesta) guardar(null, d);
  if (!signal.aborted) pintar(d);
}
