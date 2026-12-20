import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';

test('reenvío de /auth/* a vants-integraciones', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());

  await t.test('reenvía conservando URL de arena, método, cookie y cuerpo', async () => {
    // dispatchFetch permite fijar el host público (arena.vants.cc) como lo vería producción.
    const r = await e.mf.dispatchFetch('https://arena.vants.cc/auth/email/start', {
      method: 'POST',
      headers: { cookie: 'x=1', 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'a@test.dev' }),
    });
    assert.equal(r.status, 200);
    await r.arrayBuffer();
    const p = e.int.ultimaPeticion;
    assert.equal(p.url, 'https://arena.vants.cc/auth/email/start');
    assert.equal(p.method, 'POST');
    assert.equal(p.headers.get('cookie'), 'x=1');
    assert.equal(await p.text(), '{"email":"a@test.dev"}');
  });

  await t.test('devuelve la respuesta tal cual, con todas las Set-Cookie', async () => {
    const r = await e.mf.dispatchFetch('https://arena.vants.cc/auth/google/start?returnTo=%2Fperfil', { redirect: 'manual' });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), 'https://accounts.google.com/o/oauth2/v2/auth?client_id=falso');
    assert.equal(r.headers.getSetCookie().length, 2);
    await r.arrayBuffer();
  });

  await t.test('/authx no se reenvía', async () => {
    e.int.ultimaPeticion = null;
    const r = await e.mf.dispatchFetch('https://arena.vants.cc/authx');
    await r.arrayBuffer();
    assert.equal(e.int.ultimaPeticion, null);
  });
});
