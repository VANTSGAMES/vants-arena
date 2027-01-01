import test from 'node:test';
import assert from 'node:assert/strict';
import { nuevo, avanza, siguiente, conAsistencia } from '../public/arena/cuadro.js';
import { filtrarGente, normalizar } from '../public/arena/directorio.js';

test('de dos a treinta y dos asistentes, cada pase directo es válido y solo se juegan las partidas necesarias', () => {
  for (let n = 2; n <= 32; n++) {
    let cuadro = conAsistencia(n);
    const jugados = [];
    assert.equal(cuadro[0].filter(x => x != null).length, n);
    assert.equal(new Set(cuadro[0].filter(x => x != null)).size, n);
    if (Number.isInteger(Math.log2(n))) assert.deepEqual(cuadro, nuevo(n));
    while (siguiente(cuadro)) {
      const [r, i] = siguiente(cuadro);
      assert.ok(cuadro[r][i] != null && cuadro[r][i + 1] != null);
      cuadro = avanza(cuadro, r, i + 1);
      jugados.push(r);
      assert.ok(jugados.length < n);
    }
    assert.equal(jugados.length, n - 1);
    assert.ok(cuadro.at(-1)[0] < n);
  }
  for (const n of [0, 1, 33, 2.5]) assert.throws(() => conAsistencia(n), RangeError);
});

test('la plantilla admite tildes, rangos con división y homónimos sin cambiar la tabla original', () => {
  const datos = [{ nombre: 'Ávila', rango: 'Oro 3', pos: 4 }, { nombre: 'Zafiro', rango: 'Radiante', pos: 1 }, { nombre: 'Avila', rango: 'Oro 1', pos: 6 }];
  assert.deepEqual(filtrarGente(datos, ' aviLA ', 'Oro', 'asc').map(j => j.pos), [6, 4]);
  assert.deepEqual(filtrarGente(datos, '', '', 'desc').map(j => j.pos), [1, 4, 6]);
  assert.equal(filtrarGente(datos, 'Zafiro', 'Plata', 'az').length, 0);
  assert.equal(normalizar('  Ávila  '), 'avila');
  assert.equal(datos[0].pos, 4);
});
