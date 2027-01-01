import test from 'node:test';
import assert from 'node:assert/strict';
import { nuevo, avanza, siguiente, conAsistencia } from '../public/arena/cuadro.js';
import { bitacora, dictado, MAPAS } from '../public/arena/sala-logica.js';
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

test('el historial del veto sigue cada turno, lado, corrección y último mapa en Bo1, Bo3 y Bo5', () => {
  for (const formato of [1, 3, 5]) {
    const jugadas = [];
    for (let i = 0; i < 16; i++) {
      const { turno } = dictado(formato, MAPAS, 'b', jugadas);
      if (!turno) break;
      jugadas.push(turno.tipo === 'lado' ? { lado: 'ataca' } : { mapa: MAPAS.find(m => !jugadas.some(j => j.mapa === m)) });
      const pasos = bitacora(formato, MAPAS, 'b', jugadas);
      assert.equal(pasos.at(-1).equipo, turno.equipo);
      assert.equal(pasos.at(-1).tipo, turno.tipo);
      assert.equal(pasos.at(-1).mapa, turno.mapa ?? jugadas.at(-1).mapa);
    }
    assert.equal(jugadas.length, MAPAS.length + formato - 2);
    jugadas.pop();
    assert.equal(bitacora(formato, MAPAS, 'b', jugadas).length, jugadas.length);
  }
});
