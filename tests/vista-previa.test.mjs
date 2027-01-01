// La vista previa (src/vista-previa.js, wrangler.preview.toml): enseña una rama sin poder tocar producción. No tiene base de datos
// ni servicios; los datos públicos los lee de vants.cc sin sesión, y lo que lleva sesión sale con un jugador inventado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import previa from '../src/vista-previa.js';

const BASE = 'https://vants-arena-preview.vants.workers.dev';
const raiz = (ruta) => new URL('../' + ruta, import.meta.url);

function preparar(t) {
  const salidas = [];
  t.mock.method(globalThis, 'fetch', async (url, init = {}) => {
    salidas.push({ url: String(url), metodo: init.method ?? 'GET', cabeceras: Object.fromEntries(new Headers(init.headers)) });
    return Response.json({ ok: true, de: 'vants.cc' });
  });
  const env = {
    ASSETS: {
      async fetch(request) {
        const { pathname } = new URL(request.url);
        if (pathname === '/' || pathname === '/index.html') return new Response('<html><head></head><body><div id="root"><header id="va-cabecera"></header><main></main></div></body></html>', { headers: { 'content-type': 'text/html; charset=utf-8', 'content-length': '69' } });
        if (pathname === '/no-encontrada') return new Response('<h1>Esta página no existe</h1>', { headers: { 'content-type': 'text/html' } });
        return pathname === '/descargas' ? new Response('<h1>VANTS PC</h1>', { headers: { 'content-type': 'text/html' } }) : new Response('no', { status: 404 });
      },
    },
  };
  const pedir = (ruta, init) => previa.fetch(new Request(BASE + ruta, { redirect: 'manual', ...init }), env);
  return { pedir, salidas };
}

test('los datos públicos se leen de vants.cc, sin sesión ni cookies', async (t) => {
  const { pedir, salidas } = preparar(t);
  const rutas = ['inicio', 'ranking', 'torneos', 'torneos/copa-cs2', 'copas', 'equipos', 'highlights?antes=1', 'recompensas', 'novedades', 'jugador/fe1ss?ahora', 'tarjeta/fe1ss', 'buscar?q=a'];
  for (const ruta of rutas) {
    const r = await pedir('/api/arena/' + ruta, { headers: { cookie: 'vants_rt=secreto', authorization: 'Bearer secreto' } });
    assert.equal(r.status, 200, ruta);
    assert.match(r.headers.get('x-robots-tag'), /noindex/);
  }
  assert.deepEqual(salidas.map((s) => s.url), rutas.map((ruta) => 'https://vants.cc/api/arena/' + ruta));
  assert.ok(salidas.every((s) => s.metodo === 'GET' && !s.cabeceras.cookie && !s.cabeceras.authorization), JSON.stringify(salidas));
});

test('no se puede escribir, entrar ni leer una cuenta: nada de eso sale de aquí', async (t) => {
  const { pedir, salidas } = preparar(t);
  for (const metodo of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    for (const ruta of ['/api/arena/copas/crear', '/api/arena/ranking', '/api/arena/planes/comprar', '/int/clips/archivo/x', '/auth/email/start', '/']) {
      const r = await pedir(ruta, { method: metodo });
      assert.equal(r.status, 503, metodo + ' ' + ruta);
      assert.equal((await r.json()).error, 'solo_lectura');
    }
  }
  for (const ruta of ['yo', 'ficha', 'cuenta/creditos', 'chat']) assert.equal((await pedir('/api/arena/' + ruta)).status, 401, ruta);
  assert.equal((await pedir('/auth/refresh', { method: 'POST' })).status, 401);
  const steam = await pedir('/auth/steam/start?returnTo=%2F');
  assert.equal(steam.status, 200);
  assert.match(await steam.text(), /Esto es una vista previa[\s\S]*\/previa\/con-sesion/);
  assert.deepEqual(salidas, []);
});

test('un jugador inventado enseña las pantallas con sesión, y se puede quitar', async (t) => {
  const { pedir, salidas } = preparar(t);
  const entra = await pedir('/previa/con-sesion');
  assert.equal(entra.status, 302);
  assert.match(entra.headers.get('set-cookie'), /^va_previa=1; Path=\/; .*HttpOnly.*Secure/);
  const cookie = 'otra=1; va_previa=1';
  const sesion = await (await pedir('/auth/refresh', { method: 'POST', headers: { cookie } })).json();
  assert.equal(sesion.ok && sesion.user.sub, 'muestra');
  for (const ruta of ['yo', 'ficha', 'logros', 'amigos', 'chat', 'conexiones', 'ajustes', 'mis-equipos', 'planes', 'clips', 'competir', 'soporte', 'cuenta/creditos', 'cuenta/recompensas', 'cuenta/inscripciones', 'jugador/ejemplo']) {
    const r = await pedir('/api/arena/' + ruta, { headers: { cookie } });
    assert.equal(r.status, 200, ruta);
    assert.equal((await r.json()).ok, true, ruta);
  }
  assert.equal((await pedir('/api/arena/copas/crear', { method: 'POST', headers: { cookie } })).status, 503);
  assert.deepEqual(salidas, [], 'los datos de muestra no salen de ningún servicio');
  assert.match((await pedir('/previa/sin-sesion')).headers.get('set-cookie'), /^va_previa=; .*Max-Age=0/);
  assert.match((await pedir('/auth/logout', { method: 'POST', headers: { cookie } })).headers.get('set-cookie'), /^va_previa=; .*Max-Age=0/, 'salir también lo quita');
});

test('los datos de muestra no son de nadie', async () => {
  const texto = await readFile(raiz('src/muestra.json'), 'utf8');
  assert.doesNotMatch(texto, /@[\w-]+\.\w|google-oauth2|steam\||discord\||fe[1i]ss?\b|jhoan|SECRETO1|"sub": "(?!muestra")|access_token|\b\d{17,19}\b/i);
});

test('en la muestra solo falta Riot: las demás plataformas están vinculadas o se pueden vincular', async () => {
  const { cuentas, allstar } = JSON.parse(await readFile(raiz('src/muestra.json'), 'utf8')).respuestas.conexiones;
  assert.deepEqual(cuentas.filter((c) => !['vinculada', 'libre'].includes(c.estado)), [{ red: 'riot', estado: 'no_disponible' }]);
  assert.ok(cuentas.some((c) => c.estado === 'vinculada') && cuentas.some((c) => c.estado === 'libre'), 'se ven los dos casos');
  assert.ok(allstar.conectada);
});

test('la portada avisa de que es una vista previa y lo demás son los archivos de la rama', async (t) => {
  const { pedir } = preparar(t);
  const r = await pedir('/');
  const html = await r.text();
  assert.match(html, /<script src="\/arena-sesion\.js" defer><\/script>\s*<\/head>/);
  assert.match(html, /Vista previa · solo lectura[\s\S]*href="\/previa\/con-sesion"/);
  assert.match(html, /<\/header>\s*<div data-previa[^>]+>[\s\S]*<main>/, 'el aviso ocupa su lugar bajo la cabecera');
  assert.doesNotMatch(html.slice(html.indexOf('data-previa')), /position:(?:fixed|absolute)/, 'el aviso no puede seguir a la pantalla: taparía el cuadro');
  assert.equal(r.headers.get('content-length'), null);
  assert.match(await (await pedir('/', { headers: { cookie: 'va_previa=1' } })).text(), /href="\/previa\/sin-sesion"/);
  assert.match(await (await pedir('/descargas')).text(), /VANTS PC/);
  assert.equal((await pedir('/jugar')).headers.get('location'), BASE + '/#plataformas');
  assert.equal(await (await pedir('/robots.txt')).text(), 'User-agent: *\nDisallow: /\n');
  assert.equal((await pedir('/no-existe')).status, 404);
  // El vídeo y la foto de un clip público se ven en vants.cc.
  assert.equal((await pedir('/int/clips/archivo/' + 'a'.repeat(32))).headers.get('location'), 'https://vants.cc/int/clips/archivo/' + 'a'.repeat(32));
  assert.equal((await pedir('/int/creditos')).status, 404);
});

test('su configuración no comparte nada con producción', async () => {
  const toml = (await readFile(raiz('wrangler.preview.toml'), 'utf8')).replace(/#.*$/gm, '');
  assert.match(toml, /^name = "vants-arena-preview"$/m);
  assert.doesNotMatch(toml, /routes|custom_domain|crons|triggers|d1_databases|services|durable_objects|kv_namespaces|r2_buckets|queues|vars/);
});


test('el rango de ejemplo se identifica y no atribuye un puesto en la tabla pública', async (t) => {
  const { pedir } = preparar(t);
  for (const ruta of ['ficha', 'jugador/ejemplo']) {
    const { jugador } = await (await pedir('/api/arena/' + ruta, { headers: { cookie: 'va_previa=1' } })).json();
    assert.equal(jugador.valorant?.rango, 'Ascendente 2');
    assert.equal(jugador.valorant.ejemplo, true);
    assert.equal(jugador.valorant.pos, null);
  }
});

test('la página indica si se eligió visitar sin la cuenta de ejemplo, incluso con otra pestaña abierta', async (t) => {
  const { pedir } = preparar(t);
  const visitante = await (await pedir('/')).text();
  const ejemplo = await (await pedir('/', { headers: { cookie: 'va_previa=1' } })).text();
  assert.match(visitante, /<div data-previa="visita"/);
  assert.doesNotMatch(ejemplo, /<div data-previa="visita"/);
});
