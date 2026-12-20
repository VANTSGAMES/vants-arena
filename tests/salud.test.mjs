import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';

test('API de salud de arena', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());

  await t.test('salud responde 200 con los 9 servicios ok y conteos 2 cuentas', async () => {
    const r = await fetch(e.url + '/api/arena/salud');
    assert.equal(r.status, 200);
    const d = await r.json();
    assert.equal(d.ok, true);
    assert.equal(Object.keys(d.servicios).length, 9);
    for (const [nombre, s] of Object.entries(d.servicios)) assert.equal(s.ok, true, nombre);
    assert.equal(d.db.cuentas, 2);
    assert.equal(d.db.perfiles, 3);
    assert.equal(d.db.vinculos, 3);
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });

  await t.test('stats devuelve base vantsgg-data-v1', async () => {
    const d = await (await fetch(e.url + '/api/arena/stats')).json();
    assert.equal(d.ok, true);
    assert.equal(d.base, 'vantsgg-data-v1');
  });

  await t.test('/api/arena/sesion ya no existe', async () => {
    const r = await fetch(e.url + '/api/arena/sesion');
    assert.equal(r.status, 404);
  });
});
