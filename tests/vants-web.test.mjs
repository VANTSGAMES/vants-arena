import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';

const sitio = 'https://vants.cc';
const arena = 'https://arena.vants.cc';
const previo = 'https://vants-web.vants.workers.dev';
const clip = 'a'.repeat(32);

test('producción despliega src/vants-web.js con la misma D1, los mismos servicios y sin almacenes antiguos', async () => {
  const toml = await readFile('wrangler.toml', 'utf8');
  assert.match(toml, /^name = "vants-web"$/m);
  assert.match(toml, /^main = "src\/vants-web\.js"$/m);
  for (const dominio of ['vants.cc', 'www.vants.cc', 'arena.vants.cc', 'fn.vants.cc']) {
    assert.ok(toml.includes(`{ pattern = "${dominio}", custom_domain = true }`), dominio);
  }
  // El Worker corre para todo menos para los archivos de la web: en el plan gratuito cada ejecución cuenta
  // para el límite diario de la cuenta y los archivos servidos sin él no.
  assert.deepEqual(JSON.parse(toml.match(/^run_worker_first = (.+)$/m)[1]), ['/*', '!/arena/*', '!/ui/*', '!/arena-sesion.js', '!/vants-sesion.js']);
  assert.match(toml, /\[observability\]\nenabled = true/);
  assert.match(toml, /\[observability\.logs\]\nenabled = true/);
  assert.match(toml, /\[observability\.traces\]\nenabled = true/);
  // Una sola base, la de Arena; ni KV ni las bases del Worker anterior (vants-db, vants-logros-db).
  assert.deepEqual([...toml.matchAll(/^database_name = "([^"]+)"/gm)].map((m) => m[1]), ['vantsgg-data-v1']);
  for (const prohibido of ['kv_namespaces', '[vars]', 'vants-logros-db', 'vants-db"']) {
    assert.ok(!toml.includes(prohibido), prohibido);
  }
  // Sin tareas programadas: la cuenta ya usa las cinco del plan gratuito y otra más hace fallar el despliegue.
  // Las difusiones las revisa un Durable Object con su alarma.
  assert.doesNotMatch(toml, /^\[triggers\]|^crons\b/m);
  assert.match(toml, /^\[\[durable_objects\.bindings\]\]\nname = "REVISOR"\nclass_name = "RevisorDifusiones"$/m);
  assert.match(toml, /^\[\[migrations\]\]\ntag = "v1"\nnew_sqlite_classes = \["RevisorDifusiones"\]$/m);
  assert.equal([...toml.matchAll(/^binding = "(\w+)"\nservice = "([^"]+)"/gm)].length, 9);
  // Un solo archivo de despliegue: el que usa Workers Builds.
  await assert.rejects(readFile('wrangler.vants-web.json', 'utf8'), { code: 'ENOENT' });
});

async function entorno(t, bindings = {}) {
  const e = await crearEntorno({ web: true, bindings });
  t.after(() => e.dispose());
  e.pedir = (ruta, opciones = {}, base = sitio) =>
    e.mf.dispatchFetch(base + ruta, { redirect: 'manual', ...opciones });
  return e;
}

test('la portada, el login con rotación y el jugador de Arena funcionan en ambos dominios', async (t) => {
  const e = await entorno(t);
  for (const base of [sitio, arena]) {
    const portada = await e.pedir('/', {}, base);
    assert.match(await portada.text(), /src="\/arena-sesion\.js"/);
    const rt = e.int.crearSesion({ sub: 'google-oauth2|111', name: 'Jhoan Google' });
    const r = await e.pedir('/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + rt } }, base);
    assert.match(r.headers.get('set-cookie'), /HttpOnly/);
    const token = (await r.json()).access_token;
    const yo = await e.pedir('/api/arena/yo', { headers: { authorization: 'Bearer ' + token } }, base);
    assert.equal((await yo.json()).jugador.nick, 'Jhoan');
    assert.equal((await e.pedir('/api/arena/yo', {}, base)).status, 401);
  }
  assert.equal((await e.pedir('/api/health')).status, 200);
});

test('los contratos de lectura usan el servicio, host, prefijo y consulta esperados', async (t) => {
  const eco = (nombre) => (req) => Response.json([nombre, req.url, req.headers.get('authorization')]);
  const e = await entorno(t, { VANTS_WEB: eco('web'), VANTS_INT: eco('int'), VANTS_FN: eco('fn') });
  for (const [ruta, servicio, destino = sitio + ruta] of [
    ['/api/tournaments?game=cs2', 'web'], ['/api/torneos/bracket', 'web'],
    ['/api/clips/featured', 'web'], ['/bot/salud', 'web'], ['/api/torneos-live/sala/smoke/estado', 'web'],
    ['/fn/linker/', 'fn', 'https://fn.vants.cc/fn/linker/'],
    ['/int/clips/mios?n=2', 'int', 'https://int.vants.cc/clips/mios?n=2'],
    ['/api/ai/estado', 'int', sitio + '/ai/estado'],
    ['/.well-known/jwks.json', 'int'], ['/.well-known/openid-configuration', 'int'],
    ['/auth/.well-known/jwks.json', 'int'],
  ]) {
    const r = await e.pedir(ruta, { headers: { authorization: 'Bearer prueba' } });
    assert.equal(r.status, 200, ruta);
    assert.deepEqual(await r.json(), [servicio, destino, 'Bearer prueba']);
  }
});

test('las escrituras llegan una vez, con el cuerpo intacto y sin seguir redirecciones', async (t) => {
  const recibidas = [];
  const recibir = async (req) => {
    recibidas.push([req.url, req.method, req.headers.get('stripe-signature'), await req.text()]);
    return new Response(null, { status: 307, headers: { location: '/otro' } });
  };
  const e = await entorno(t, { VANTS_FN: recibir, VANTS_WEB: recibir, VANTS_INT: recibir });
  const body = ' { "test": true }\n';
  for (const [ruta, destino, method] of [
    ['/fn/stripe-webhook', 'https://fn.vants.cc/fn/stripe-webhook', 'POST'],
    ['/int/clips', 'https://int.vants.cc/clips', 'POST'],
    ['/clipper/v1/clips', sitio + '/clipper/v1/clips', 'PUT'],
    ['/api/torneos/inscribir', sitio + '/api/torneos/inscribir', 'POST'],
  ]) {
    const r = await e.pedir(ruta, { method, body, headers: { 'stripe-signature': 'prueba' } });
    assert.equal(r.status, 307, ruta);
    assert.equal(r.headers.get('location'), '/otro');
    assert.deepEqual(recibidas.splice(0), [[destino, method, 'prueba', body]]);
  }
});

test('Clipper mantiene Range, HEAD y las respuestas parciales', async (t) => {
  const e = await entorno(t, { VANTS_WEB: (req) => new Response(req.method === 'HEAD' ? null : 'abc', {
    status: req.headers.get('range') === 'bytes=0-2' ? 206 : 400,
    headers: { 'content-range': 'bytes 0-2/20' },
  }) });
  for (const method of ['GET', 'HEAD']) {
    const r = await e.pedir('/clipper/v1/archivo/' + clip, { method, headers: { range: 'bytes=0-2' } });
    assert.equal(r.status, 206);
    assert.equal(r.headers.get('content-range'), 'bytes 0-2/20');
    assert.equal(await r.text(), method === 'HEAD' ? '' : 'abc');
  }
});

test('sin proxy abierto, acceso a módulos excluidos ni reenvío de métodos incorrectos', async (t) => {
  let llamadas = 0;
  const contar = () => { llamadas++; return new Response('inesperado'); };
  const e = await entorno(t, { VANTS_WEB: contar, VANTS_INT: contar, VANTS_FN: contar });
  for (const ruta of [
    '/api/me/achievements', '/api/players/1/badges', '/api/badges', '/api/admin/achievements',
    '/api/webhooks/faceit', '/int/insignias', '/int/logros', '/int/quien', '/int//admin', '/fn/privado',
    '/api/tournaments/a%2Fb', '/api/otra', '/clipper/v1/archivo/123', '/auth/playgames/otro',
  ]) {
    assert.equal((await e.pedir(ruta)).status, 404, ruta);
  }
  const r = await e.pedir('/api/clips/featured', { method: 'DELETE' });
  assert.equal(r.status, 405);
  assert.match(r.headers.get('allow'), /^GET\b/);
  assert.equal((await e.pedir('/api/tournaments', {}, 'https://vants.cc.ejemplo.test')).status, 404);
  assert.equal(llamadas, 0);
});

test('workers.dev permite validar portada y salud sin acceso al jugador ni a escrituras', async (t) => {
  const e = await entorno(t);
  assert.equal((await e.pedir('/', {}, previo)).status, 200);
  assert.equal((await e.pedir('/healthz', {}, previo)).status, 200);
  for (const [ruta, method] of [['/auth/refresh', 'POST'], ['/api/arena/yo', 'GET'],
    ['/fn/stripe-webhook', 'POST'], ['/clipper/v1/clips', 'PUT'], ['/int/yo', 'GET']]) {
    assert.equal((await e.pedir(ruta, { method }, previo)).status, 404, ruta);
  }
  assert.equal(e.int.refreshes, 0);
});

test('www redirige al host fijo con la consulta y no redirige escrituras', async (t) => {
  const www = 'https://www.vants.cc';
  const e = await entorno(t);
  const r = await e.pedir('/entrar?x=1', {}, www);
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), sitio + '/entrar?x=1');
  assert.equal((await e.pedir('/auth/refresh', { method: 'POST' }, www)).status, 405);
});

test('un fallo o una página del sitio anterior no se presenta como respuesta de API', async (t) => {
  const e = await entorno(t, { VANTS_WEB: () => new Response('<html>anterior</html>', {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  }) });
  const r = await e.pedir('/api/tournaments');
  assert.equal(r.status, 502);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.doesNotMatch(await r.text(), /anterior/);
});

test('Integraciones distingue los enlaces desactivados de la subida de un archivo', async (t) => {
  const e = await entorno(t, { VANTS_INT: async (req) => {
    if (req.url === 'https://int.vants.cc/clips') return Response.json({ error: 'enlaces_desactivados' }, { status: 410 });
    const datos = new Uint8Array(await req.arrayBuffer());
    return Response.json([req.method, req.url, ...datos], { status: 201 });
  } });
  const entrada = await e.pedir('/int/clips', { method: 'POST' });
  assert.equal(entrada.status, 410);
  const subida = await e.pedir('/int/clips/subir', { method: 'POST', body: new Uint8Array([0, 255, 17]) });
  assert.equal(subida.status, 201);
  assert.deepEqual(await subida.json(), ['POST', 'https://int.vants.cc/clips/subir', 0, 255, 17]);
});

test('el instalador de PC conserva el host y el rango solo en la ruta de distribución', async (t) => {
  const ruta = '/descargas/vants-pc/1.2.3/VANTS-Setup-1.2.3.exe';
  const llamadas = [];
  const e = await entorno(t, {
    VANTS_INT: (req) => {
      llamadas.push([req.url, req.method, req.headers.get('range')]);
      return new Response(null, { status: 206 });
    },
    // Lo demás no es el instalador: va a la web anterior, como cualquier página que Arena no tiene.
    VANTS_WEB: () => new Response('anterior', { status: 203 }),
  });
  const r = await e.pedir(ruta, { method: 'HEAD', headers: { range: 'bytes=0-10' } });
  assert.equal(r.status, 206);
  assert.equal((await e.pedir(ruta + '.html')).status, 203);
  assert.equal((await e.pedir(ruta, {}, previo)).status, 203);
  assert.equal((await e.pedir(ruta, {}, arena)).status, 203);
  assert.deepEqual(llamadas, [[sitio + ruta, 'HEAD', 'bytes=0-10']]);
});

test('si falla el servicio no se repite el cobro ni se filtran detalles del error', async () => {
  const { default: web } = await import('../src/vants-web.js');
  let intentos = 0;
  const env = { VANTS_FN: { fetch() {
    intentos++;
    throw new Error('mensaje privado');
  } } };
  const req = new Request(sitio + '/fn/stripe-checkout/api/checkout/start', { method: 'POST' });
  const r = await web.fetch(req, env);
  assert.equal(intentos, 1);
  assert.equal(r.status, 503);
  assert.deepEqual(await r.json(), { ok: false, error: 'servicio_no_disponible' });
});

test('fn.vants.cc solo recoge la vuelta de vincular una cuenta y la pasa a vants.cc', async (t) => {
  const e = await entorno(t);
  const fn = 'https://fn.vants.cc';
  const vuelta = '/fn/linker/api/link/callback';
  // FACEIT devuelve al jugador a la dirección que tiene guardada, no a la que pide el vinculador.
  const consulta = '?code=de-prueba&state=a%2Bb&iss=https%3A%2F%2Fapi.faceit.com%2Fauth';
  const r = await e.pedir(vuelta + consulta, {}, fn);
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), sitio + vuelta + consulta);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
  assert.equal((await e.pedir(vuelta, { method: 'POST' }, fn)).status, 404);
  for (const ruta of ['/', '/entrar', vuelta + '/otra', '/fn/linker/', '/fn/stripe-webhook', '/api/arena/inicio', '/healthz']) {
    assert.equal((await e.pedir(ruta, {}, fn)).status, 404, ruta);
  }
});
