// POST /auth/refresh con margen. Cada renovación gasta el pase de la cookie y da otro; si el navegador corta la
// respuesta (recargar o cambiar de página en ese momento), lo siguiente que manda es el pase gastado, y
// vants-integraciones lo toma por robado y cierra todas las sesiones del jugador. Con el margen recibe lo mismo.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan' };
const URL_RENOVAR = 'https://vants.cc/auth/refresh';

async function preparar(t, { espera = 0 } = {}) {
  const int = crearIntFalso();
  const original = int.fetch;
  int.fetch = async (request) => {
    const r = await original(request);
    if (espera && new URL(request.url).pathname === '/auth/refresh') await new Promise((f) => setTimeout(f, espera));
    return r;
  };
  const e = await crearEntorno({ int, web: true });
  t.after(() => e.dispose());
  async function renovar(pase, { url = URL_RENOVAR } = {}) {
    const r = await e.mf.dispatchFetch(url, { method: 'POST', headers: { origin: new URL(url).origin, ...(pase ? { cookie: 'otra=1; vants_rt=' + pase } : {}) } });
    const cookie = r.headers.getSetCookie();
    return { status: r.status, d: await r.json(), cookie, cache: r.headers.get('cache-control'), nuevo: cookie[0]?.match(/^vants_rt=([^;]*)/)?.[1] };
  }
  return { e, int, renovar };
}
// Las filas guardadas pasan a ser de hace un minuto largo.
const envejecer = (e) => e.db.prepare('UPDATE arena_renovaciones SET creada = creada - 61000').run();

test('quien repite el pase en el margen recibe la misma renovación y no se cierra ninguna sesión', async (t) => {
  const { int, renovar } = await preparar(t);
  const pase = int.crearSesion(JHOAN);
  const primera = await renovar(pase);
  assert.equal(primera.status, 200);
  assert.ok(primera.nuevo && primera.nuevo !== pase);
  const repetida = await renovar(pase);
  assert.deepEqual(repetida, primera, 'la misma respuesta, con la misma cookie');
  assert.equal(repetida.cache, 'no-store');
  assert.match(repetida.cookie[0], /HttpOnly; Secure; SameSite=Lax/);
  assert.equal(int.refreshes, 1, 'el servicio solo ha renovado una vez');
  assert.equal(int.revocaciones, 0);
  // El pase nuevo sigue su curso normal.
  const siguiente = await renovar(primera.nuevo);
  assert.equal(siguiente.status, 200);
  assert.notEqual(siguiente.nuevo, primera.nuevo);
  assert.equal(int.revocaciones, 0);
});

test('dos peticiones a la vez con el mismo pase: una renueva y la otra espera a su respuesta', async (t) => {
  const { int, renovar } = await preparar(t, { espera: 400 });
  const pase = int.crearSesion(JHOAN);
  const [a, b] = await Promise.all([renovar(pase), renovar(pase)]);
  assert.equal(a.status, 200);
  assert.deepEqual(a, b);
  assert.equal(int.refreshes, 1);
  assert.equal(int.revocaciones, 0);
});

test('pasado el margen decide el servicio: un pase gastado cierra las sesiones, como siempre', async (t) => {
  const { e, int, renovar } = await preparar(t);
  const pase = int.crearSesion(JHOAN);
  assert.equal((await renovar(pase)).status, 200);
  await envejecer(e);
  const tarde = await renovar(pase);
  assert.equal(tarde.status, 401);
  assert.equal(tarde.d.error, 'sesion_revocada');
  assert.match(tarde.cookie[0], /^vants_rt=; .*Max-Age=0/);
  assert.equal(int.revocaciones, 1);
});

test('la base de datos no guarda ningún pase, y lo guardado se borra al pasar el margen', async (t) => {
  const { e, int, renovar } = await preparar(t);
  const pase = int.crearSesion(JHOAN);
  const { d, nuevo } = await renovar(pase);
  // La respuesta se guarda después de contestar.
  let filas;
  for (let i = 0; i < 40 && !filas?.[0]?.respuesta; i++) {
    await new Promise((f) => setTimeout(f, 50));
    filas = (await e.db.prepare('SELECT * FROM arena_renovaciones').all()).results;
  }
  assert.equal(filas.length, 1);
  assert.ok(filas[0].respuesta);
  const guardado = JSON.stringify(filas);
  for (const secreto of [pase, nuevo, d.access_token, d.refresh_token, JHOAN.sub, JHOAN.name]) {
    assert.ok(!guardado.includes(secreto));
    assert.ok(!Buffer.from(filas[0].respuesta, 'base64').toString('latin1').includes(secreto));
  }
  await envejecer(e);
  await renovar(int.crearSesion(JHOAN));
  const { results } = await e.db.prepare('SELECT huella FROM arena_renovaciones').all();
  assert.equal(results.length, 1);
  assert.notEqual(results[0].huella, filas[0].huella);
});

test('lo que no renueva no se recuerda: ni un pase que no vale ni un fallo del servicio', async (t) => {
  const { int, renovar } = await preparar(t);
  for (let i = 1; i <= 2; i++) {
    const r = await renovar('pase-inventado');
    assert.equal(r.status, 401);
    assert.equal(r.d.error, 'sesion_invalida');
    assert.match(r.cookie[0], /^vants_rt=; /);
    assert.equal(int.refreshes, i, 'cada vez lo decide el servicio');
  }
  const pase = int.crearSesion(JHOAN);
  int.fallarRefresh = 500;
  assert.equal((await renovar(pase)).status, 500);
  int.fallarRefresh = false;
  assert.equal((await renovar(pase)).status, 200, 'el siguiente intento funciona');
  // Sin cookie no hay nada que recordar.
  const sin = await renovar(null);
  assert.equal(sin.status, 401);
  assert.equal(sin.d.error, 'sin_sesion');
});

test('si la base de datos falla, se renueva igual', async (t) => {
  const { e, int, renovar } = await preparar(t);
  await e.db.prepare('CREATE TABLE arena_renovaciones (otra TEXT)').run();
  const r = await renovar(int.crearSesion(JHOAN));
  assert.equal(r.status, 200);
  assert.ok(r.nuevo);
  assert.equal((await renovar(r.nuevo)).status, 200);
});

test('si no se puede leer la respuesta guardada da error, pero el pase gastado no vuelve al servicio', async (t) => {
  const { e, int, renovar } = await preparar(t);
  const pase = int.crearSesion(JHOAN);
  await renovar(pase);
  await new Promise((f) => setTimeout(f, 200));
  await e.db.prepare("UPDATE arena_renovaciones SET respuesta = 'no-se-puede-leer'").run();
  const r = await renovar(pase);
  assert.equal(r.status, 503);
  assert.deepEqual(r.cookie, [], 'la cookie se queda como está: se puede reintentar');
  assert.equal(int.refreshes, 1);
  assert.equal(int.revocaciones, 0);
});

test('da igual cuándo corte el navegador: la petición siguiente renueva sin cerrar nada', async (t) => {
  const int = crearIntFalso();
  const original = int.fetch;
  int.fetch = async (request) => {
    const r = await original(request);
    await new Promise((f) => setTimeout(f, 60));
    return r;
  };
  const e = await crearEntorno({ int });
  t.after(() => e.dispose());
  const enviar = (pase) => {
    const req = http.request(e.url + '/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + pase, 'content-length': 0 } });
    req.on('error', () => {});
    req.end();
    return req;
  };
  for (const ms of [0, 2, 5, 10, 20, 40, 80]) {
    const pase = int.crearSesion(JHOAN);
    const cortada = enviar(pase);
    await new Promise((f) => cortada.on('socket', (s) => s.once('connect', f)));
    await new Promise((f) => setTimeout(f, ms));
    cortada.destroy();
    const antes = Date.now();
    const r = await fetch(e.url + '/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + pase } });
    assert.equal(r.status, 200, `cortando a los ${ms} ms`);
    assert.ok(Date.now() - antes < 3000, 'sin esperas largas');
    await r.arrayBuffer();
  }
  assert.equal(int.revocaciones, 0);
});

test('en arena.vants.cc también, y la petición llega al servicio con su dirección y su navegador', async (t) => {
  const { int, renovar } = await preparar(t);
  const pase = int.crearSesion(JHOAN);
  const url = 'https://arena.vants.cc/auth/refresh';
  const primera = await renovar(pase, { url });
  assert.equal(int.ultimaPeticion.url, url);
  assert.equal(int.ultimaPeticion.method, 'POST');
  assert.equal(int.ultimaPeticion.headers.get('cookie'), 'otra=1; vants_rt=' + pase);
  assert.deepEqual(await renovar(pase, { url }), primera);
});
