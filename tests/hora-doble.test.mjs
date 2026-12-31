// La hora doble: de 18:00 a 20:00 de Venezuela, ganar suma 6 puntos en vez de 3 (src/carrera.js). La portada dice si está
// abierta y cuánto queda, y da también la hora de quien mira desde otro país.
import test from 'node:test';
import assert from 'node:assert/strict';
import { horaDoble } from '../public/arena/hora-doble.js';

const a = (iso) => Date.parse(iso);

test('antes de las 18:00 de Venezuela dice cuándo empieza; dentro, cuándo acaba; después, la del día siguiente', () => {
  assert.deepEqual(horaDoble(a('2026-12-31T15:00:00Z')), { abierta: false, cambia: a('2026-12-31T22:00:00Z') });
  assert.deepEqual(horaDoble(a('2026-12-31T22:00:00Z')), { abierta: true, cambia: a('2027-01-01T00:00:00Z') });
  assert.deepEqual(horaDoble(a('2026-12-31T23:59:59Z')), { abierta: true, cambia: a('2027-01-01T00:00:00Z') });
  assert.deepEqual(horaDoble(a('2027-01-01T00:00:00Z')), { abierta: false, cambia: a('2027-01-01T22:00:00Z') });
});
