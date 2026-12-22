// La entrada de producción (src/vants-web.js) solo deja pasar una lista cerrada de rutas antiguas.
// Estas pruebas comprueban que esa lista cubre todo lo que se usa hoy (tests/fixtures/rutas-en-uso.json)
// en vants.cc y en arena.vants.cc, y que los logros, las insignias y lo interno siguen fuera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';

const sitio = 'https://vants.cc';
const arena = 'https://arena.vants.cc';
const { rutas } = JSON.parse(await readFile(new URL('./fixtures/rutas-en-uso.json', import.meta.url), 'utf8'));

// Destino esperado de cada servicio, como lo hacía el Worker `vants`:
//   web  → el propio `vants`, con la ruta tal cual.
//   int  → vants-integraciones sin el prefijo /int (o sin /api en /api/ai/*).
//   fn   → vants-functions con la ruta tal cual.
//   auth → vants-integraciones con la petición original (host incluido).
function destino(servicio, ruta, base) {
  if (servicio === 'web') return ['web', sitio + ruta];
  if (servicio === 'fn') return ['fn', 'https://fn.vants.cc' + ruta];
  if (servicio === 'auth') return ['int', base + ruta];
  if (ruta.startsWith('/api/ai/')) return ['int', sitio + ruta.slice(4)];
  return ['int', 'https://int.vants.cc' + ruta.slice(4)];
}

async function entorno(t) {
  const llamadas = [];
  const eco = (nombre) => (req) => {
    llamadas.push([nombre, req.url, req.method]);
    return Response.json({ ok: true }, { headers: { 'x-servicio': nombre } });
  };
  const e = await crearEntorno({ web: true, bindings: { VANTS_WEB: eco('web'), VANTS_INT: eco('int'), VANTS_FN: eco('fn') } });
  t.after(() => e.dispose());
  e.llamadas = llamadas;
  e.pedir = (ruta, opciones = {}, base = sitio) => e.mf.dispatchFetch(base + ruta, { redirect: 'manual', ...opciones });
  return e;
}

test('cada ruta antigua en uso llega una vez a su servicio, en vants.cc y en arena.vants.cc', async (t) => {
  const e = await entorno(t);
  assert.ok(rutas.length > 100);
  for (const base of [sitio, arena]) {
    for (const [method, ruta, servicio] of rutas) {
      const body = ['GET', 'HEAD'].includes(method) ? undefined : '{}';
      const r = await e.pedir(ruta, { method, body }, base);
      const etiqueta = `${method} ${base}${ruta}`;
      assert.equal(r.status, 200, etiqueta);
      assert.deepEqual(e.llamadas.splice(0), [[...destino(servicio, ruta, base), method]], etiqueta);
    }
  }
});

test('los logros, las insignias y las rutas internas no salen de vants-web', async (t) => {
  const e = await entorno(t);
  for (const base of [sitio, arena]) {
    for (const [method, ruta] of [
      ['GET', '/int/logros'], ['GET', '/int/logros/catalogo'], ['GET', '/int/logros/estado'],
      ['GET', '/int/insignias'], ['GET', '/int/insignias/mias'], ['POST', '/int/insignias/vitrina'],
      ['POST', '/int/insignias/conceder'], ['GET', '/int/quien'], ['GET', '/int/'], ['GET', '/int//yo'],
      ['GET', '/int/yo%2F..%2Fquien'], ['GET', '/api/badges'], ['GET', '/api/me/achievements'],
      ['GET', '/api/.env'], ['POST', '/api/graphql'], ['GET', '/api/link/start'], ['GET', '/api/checkout/start'],
    ]) {
      const r = await e.pedir(ruta, { method, body: method === 'POST' ? '{}' : undefined }, base);
      assert.equal(r.status, 404, `${method} ${base}${ruta}`);
    }
  }
  assert.deepEqual(e.llamadas, []);
});

test('un método que la ruta no admite recibe 405 sin llegar al servicio', async (t) => {
  const e = await entorno(t);
  for (const [method, ruta] of [['GET', '/api/torneos/gestionar'], ['DELETE', '/api/account/perfil'], ['GET', '/fn/stripe-webhook']]) {
    const r = await e.pedir(ruta, { method });
    assert.equal(r.status, 405, `${method} ${ruta}`);
    assert.ok(r.headers.get('allow'));
  }
  assert.deepEqual(e.llamadas, []);
});

test('los avisos de Allstar llegan a vants-integraciones con su cabecera y su cuerpo intactos', async (t) => {
  const recibido = [];
  const e = await crearEntorno({ web: true, bindings: { VANTS_INT: async (req) => {
    recibido.push([req.method, req.url, req.headers.get('authorization'), await req.text()]);
    return Response.json({ ok: false }, { status: 401 });
  } } });
  t.after(() => e.dispose());
  const pedir = (ruta, opciones) => e.mf.dispatchFetch(sitio + ruta, opciones);
  const body = '{"event":"clip",  "status":"Processed"}';

  const r = await pedir('/int/allstar/webhook', { method: 'POST', headers: { authorization: 'texto' }, body });
  assert.equal(r.status, 401);
  assert.deepEqual(recibido.splice(0), [['POST', 'https://int.vants.cc/allstar/webhook', 'texto', body]]);

  assert.equal((await pedir('/int/allstar/webhook')).status, 405);
  for (const ruta of ['/int/allstar', '/int/allstar/clips', '/int/allstar/webhook/otra']) {
    assert.equal((await pedir(ruta, { method: 'POST', body })).status, 404, ruta);
  }
  assert.deepEqual(recibido, []);
});

test('las páginas que Arena no tiene siguen llegando a la web anterior con su host', async (t) => {
  const e = await entorno(t);
  for (const base of [sitio, arena]) {
    for (const ruta of ['/control', '/publicar', '/ai/', '/pro/usuario', '/maps/config', '/lxic/g/collect', '/manifest.webmanifest', '/kick/']) {
      const r = await e.pedir(ruta, {}, base);
      assert.equal(r.status, 200, base + ruta);
      assert.deepEqual(e.llamadas.splice(0), [['web', base + ruta, 'GET']], base + ruta);
    }
  }
});
