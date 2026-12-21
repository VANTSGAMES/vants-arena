import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';
import { iniciar, contratos } from './helpers/cuenta.mjs';

test('las lecturas de cuenta validan sesión, restringen destino y seleccionan campos', async (t) => {
  const { e, cookie, llamadas } = await iniciar(t);
  const api = e.url + '/api/arena/cuenta/';
  assert.equal((await fetch(api + 'pagos')).status, 401);
  assert.equal((await fetch(api + 'pagos', { headers: { authorization: 'Bearer no-valido' } })).status, 401);
  assert.equal((await fetch(api + 'admin')).status, 404);
  assert.equal((await fetch(api + 'clips', { method: 'POST' })).status, 405);
  assert.equal(llamadas.length, 0);
  const login = await fetch(e.url + '/auth/refresh', {
    method: 'POST',
    headers: { cookie: 'vants_rt=' + cookie },
  });
  const token = (await login.json()).access_token;
  const headers = { authorization: 'Bearer ' + token, cookie: 'privada=1' };
  for (const [ruta, [url, , datos]] of Object.entries(contratos)) {
    const r = await fetch(api + ruta + '?sub=otro', { headers });
    assert.equal(r.status, 200, ruta);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const datosCliente = await r.json();
    assert.equal(datosCliente.items.length, 1);
    assert.doesNotMatch(JSON.stringify(datosCliente), /privado|interno|javascript:/);
    assert.ok(JSON.stringify(datosCliente).includes(Object.values(datos)[0]));
    assert.deepEqual(llamadas.splice(0), [{ url, auth: headers.authorization, cookie: null }]);
  }
  e.int.fallarMe = 503;
  assert.equal((await fetch(api + 'clips', { headers })).status, 503);
  assert.equal(llamadas.length, 0);
});

test('Recompensas lee con sesión los créditos y las recompensas cobradas, solo con lo que se pinta', async (t) => {
  const { e, cookie } = await iniciar(t);
  const login = await fetch(e.url + '/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + cookie } });
  const headers = { authorization: 'Bearer ' + (await login.json()).access_token };
  const leer = async (ruta) => (await (await fetch(e.url + '/api/arena/cuenta/' + ruta, { headers })).json()).items;
  assert.deepEqual(await leer('creditos'), [{ saldo: 120, tope: 250, racha: 4, bono_hoy: false, bono_base: 15 }]);
  assert.deepEqual(await leer('recompensas'), [
    { motivo: 'campeon', texto: 'Campeón de torneo', creditos: 250, creado: '2026-12-10 10:00:00' },
  ]);
});

test('las consultas privadas están desactivadas en el dominio de prueba', async (t) => {
  const { e, llamadas } = await iniciar(t);
  for (const ruta of Object.keys(contratos)) {
    const r = await e.mf.dispatchFetch('https://vants-web.vants.workers.dev/api/arena/cuenta/' + ruta);
    assert.equal(r.status, 404);
  }
  assert.equal(llamadas.length, 0);
});

test('los enlaces directos de configuración y clips abren su vista en Arena', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  for (const [ruta, hash] of [
    ['/es/settings', 'configuracion'],
    ['/es/settings/preferences', 'configuracion/preferencias'],
    ['/es/settings/connections', 'configuracion/conexiones'],
    ['/es/settings/billing', 'configuracion/plan'],
    ['/es/settings/security', 'configuracion/seguridad'],
    ['/es/cs2/clips/manage', 'cs2/clips/manage'],
  ]) {
    const r = await fetch(e.url + ruta, { redirect: 'manual' });
    assert.equal(r.status, 302, ruta);
    assert.equal(new URL(r.headers.get('location'), e.url).hash, '#' + hash);
  }
});

test('vinculación interactiva solo en el dominio final y con el destino oficial del proveedor', async () => {
  const { iniciarVinculo } = await import('../public/arena/vinculos.js');
  const enviados = [];
  const pedir = async (url, op) => {
    enviados.push([url, op.method, JSON.parse(op.body)]);
    return Response.json({ url: 'https://id.twitch.tv/oauth2/authorize?state=prueba' });
  };
  const prueba = { origen: 'https://vants-web.vants.workers.dev', token: 'sesion', pedir };
  await assert.rejects(iniciarVinculo('twitch', prueba));
  assert.equal(enviados.length, 0);
  const final = { ...prueba, origen: 'https://vants.cc' };
  const url = await iniciarVinculo('twitch', final);
  assert.equal(url, 'https://id.twitch.tv/oauth2/authorize?state=prueba');
  assert.deepEqual(enviados, [
    [
      '/fn/linker/api/link/start',
      'POST',
      { platform: 'twitch', return_to: 'https://vants.cc/es/settings/connections' },
    ],
  ]);
  await assert.rejects(iniciarVinculo('kick', final));
  await assert.rejects(
    iniciarVinculo('twitch', {
      ...final,
      pedir: async () => Response.json({ url: 'https://id.twitch.tv.ejemplo.test/oauth2/authorize' }),
    }),
  );
});
