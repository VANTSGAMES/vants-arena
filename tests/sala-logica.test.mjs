// Las cuentas de VALORANT: la ciudad de la plantilla, los equipos parejos por rango y la elección de mapas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RANGOS, fuerza, torres } from '../public/arena/rangos.js';
import { MAPAS, dictado, guion, repartir, textoDiscord } from '../public/arena/sala-logica.js';

const j = (nombre, rango) => ({ id: nombre, nombre, rango });
const diez = ['Radiante', 'Ascendente', 'Diamante', 'Platino', 'Oro', 'Plata', 'Bronce', 'Bronce', 'Bronce', 'Bronce'].map((r, i) => j('j' + i, r));
const total = (lado) => lado.reduce((n, x) => n + fuerza(x.rango), 0);

test('cada rango pesa más que el anterior y sin rango cuenta como el del medio', () => {
  const pesos = RANGOS.map(fuerza);
  assert.deepEqual(pesos, [...pesos].sort((a, b) => a - b));
  assert.equal(new Set(pesos).size, RANGOS.length);
  assert.equal(fuerza(undefined), fuerza('Oro'));
  assert.equal(fuerza('Otro'), fuerza('Oro'));
  assert.equal(fuerza('Platino 3'), fuerza('Platino'));
});

test('los equipos salen con los mismos jugadores y con la menor diferencia posible', () => {
  const { a, b, diferencia } = repartir(diez);
  assert.deepEqual([a.length, b.length], [5, 5]);
  assert.deepEqual([...a, ...b].map((x) => x.id).sort(), diez.map((x) => x.id).sort());
  assert.ok(Math.abs(diferencia - Math.abs(total(a) - total(b))) < 1e-9);
  // A lo bruto: ninguna otra forma de partir a los diez deja menos diferencia.
  let mejor = Infinity;
  for (let m = 0; m < 1024; m++) {
    const lado = diez.filter((_, i) => m & (1 << i));
    if (lado.length === 5) mejor = Math.min(mejor, Math.abs(2 * total(lado) - total(diez)));
  }
  assert.ok(Math.abs(diferencia - mejor) < 1e-9);
});

test('«Otra mezcla» da un reparto distinto y también parejo; con pocos o impares no hay equipos', () => {
  const firma = ({ a }) => a.map((x) => x.id).sort().join();
  const [uno, dos] = [repartir(diez, 0), repartir(diez, 1)];
  assert.notEqual(firma(uno), firma(dos));
  assert.ok(dos.diferencia <= uno.diferencia + total(diez) * 0.08);
  assert.equal(repartir(diez.slice(0, 3)), null);
  assert.equal(repartir([]), null);
  assert.deepEqual([repartir(diez.slice(0, 2)).a.length, repartir(diez.slice(0, 4)).a.length], [1, 2]);
});

test('el guion de mapas: quita y elige por turnos hasta dejar los que se juegan', () => {
  const resumen = (f, n) => guion(f, n).map((p) => p.equipo + p.tipo[0]).join(' ');
  assert.equal(MAPAS.length, 7);
  assert.equal(resumen(1, 7), 'aq bq aq bq aq bq');
  assert.equal(resumen(3, 7), 'aq bq ae be aq bq');
  assert.equal(resumen(5, 7), 'aq bq ae be ae be');
  assert.equal(resumen(3, 3), 'ae be');
  assert.equal(guion(5, 3), null, 'no hay mapas para cinco');
});

test('el dictado sigue los turnos, pide el lado al rival y deja el último mapa', () => {
  const jugadas = [];
  const paso = (extra) => (jugadas.push(extra), dictado(3, MAPAS, 'b', jugadas));
  let d = dictado(3, MAPAS, 'b', jugadas);
  assert.deepEqual([d.turno.equipo, d.turno.tipo], ['b', 'quita'], 'empieza quien gana la moneda');
  paso({ mapa: MAPAS[0] });
  d = paso({ mapa: MAPAS[1] });
  assert.deepEqual([d.turno.equipo, d.turno.tipo], ['b', 'elige']);
  d = paso({ mapa: MAPAS[2] });
  assert.deepEqual([d.turno.equipo, d.turno.tipo, d.turno.mapa], ['a', 'lado', MAPAS[2]], 'el lado lo elige el rival');
  d = paso({ lado: 'ataca' });
  d = paso({ mapa: MAPAS[3] });
  d = paso({ lado: 'defiende' });
  paso({ mapa: MAPAS[4] });
  d = paso({ mapa: MAPAS[5] });
  assert.equal(d.turno, null);
  assert.deepEqual(d.juegan, [
    { mapa: MAPAS[2], elige: 'b', lado: { equipo: 'a', cual: 'ataca' } },
    { mapa: MAPAS[3], elige: 'a', lado: { equipo: 'b', cual: 'defiende' } },
    { mapa: MAPAS[6], elige: null, lado: null },
  ]);
  assert.deepEqual(d.fuera.map((x) => x.mapa), [MAPAS[0], MAPAS[1], MAPAS[4], MAPAS[5]]);
});

test('el texto para Discord lleva equipos y mapas, sin menciones que avisen a todo el servidor', () => {
  const t = textoDiscord({
    nombres: { a: 'Ávila', b: '@everyone' }, equipos: { a: [j('Ru*na', 'Oro')], b: [j('Kai', undefined)] }, formato: 1,
    juegan: [{ mapa: 'Haven', elige: null, lado: null }],
  });
  assert.match(t, /Ávila/);
  assert.match(t, /Ru\\\*na · Oro/);
  assert.match(t, /Kai · Sin rango/);
  assert.match(t, /Haven/);
  assert.doesNotMatch(t, /@everyone/);
});

test('la ciudad: una torre por rango, cada jugador en su ventana y siempre una libre', () => {
  const gente = [...Array.from({ length: 40 }, (_, i) => j('b' + i, 'Bronce')), j('r', 'Radiante'), j('o', 'Oro 2'), j('x', undefined)];
  const ciudad = torres(gente);
  assert.deepEqual(ciudad.map((t) => t.rango), RANGOS);
  for (const t of ciudad) {
    assert.equal(t.ventanas.length, t.filas * 3);
    assert.deepEqual(t.ventanas.filter(Boolean).map((x) => x.id).sort(), t.gente.map((x) => x.id).sort(), 'nadie pisa a nadie');
    assert.equal(t.ventanas[t.libre], null);
  }
  assert.deepEqual(ciudad.map((t) => t.gente.length), [0, 40, 0, 1, 0, 0, 0, 0, 1], 'sin rango no sale en ninguna torre');
  const vacia = torres([]);
  assert.ok(vacia.every((t, i) => !i || t.filas > vacia[i - 1].filas), 'más rango, más alta');
});
