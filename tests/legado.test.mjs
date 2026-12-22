import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';
import { reenviarLegado } from '../src/legado.js';

// Doble del Worker `vants` antiguo: anota lo que le llega y contesta algo reconocible.
function crearLegadoFalso() {
  const vistas = [];
  async function fetch(request) {
    const url = new URL(request.url);
    const cuerpo = ['GET', 'HEAD'].includes(request.method) ? '' : await request.text();
    vistas.push({
      metodo: request.method,
      host: url.host,
      ruta: url.pathname + url.search,
      cuerpo,
      cabeceras: Object.fromEntries(request.headers),
    });
    if (url.pathname === '/redirige') {
      return new Response(null, { status: 301, headers: { location: 'https://vants.cc/otra' } });
    }
    return new Response(`legado ${request.method} ${url.pathname}`, {
      status: 200,
      headers: { 'content-type': 'text/html', 'x-legado': '1', 'set-cookie': 'leg=1; Path=/; HttpOnly' },
    });
  }
  return { fetch, vistas };
}

test('lo que la web nueva no atiende pasa al Worker vants antiguo', async (t) => {
  const legado = crearLegadoFalso();
  const e = await crearEntorno({ legado });
  t.after(() => e.dispose());
  t.beforeEach(() => { legado.vistas.length = 0; });

  await t.test('GET de una ruta desconocida: respuesta, cabeceras y cookies intactas', async () => {
    const r = await fetch(e.url + '/pagina-antigua?x=1');
    assert.equal(r.status, 200);
    assert.equal(await r.text(), 'legado GET /pagina-antigua');
    assert.equal(r.headers.get('x-legado'), '1');
    assert.match(r.headers.get('set-cookie'), /leg=1/);
    assert.equal(legado.vistas.length, 1);
    assert.equal(legado.vistas[0].ruta, '/pagina-antigua?x=1');
  });

  await t.test('POST pasa con su método, cuerpo y cabeceras (webhooks, pagos)', async () => {
    const r = await fetch(e.url + '/fn/stripe-webhook?a=b', {
      method: 'POST',
      body: '{"id":"evt_1"}',
      headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=abc' },
    });
    assert.equal(r.status, 200);
    const v = legado.vistas[0];
    assert.equal(v.metodo, 'POST');
    assert.equal(v.ruta, '/fn/stripe-webhook?a=b');
    assert.equal(v.cuerpo, '{"id":"evt_1"}');
    assert.equal(v.cabeceras['stripe-signature'], 't=1,v1=abc');
  });

  await t.test('una redirección del antiguo llega tal cual, sin seguirla', async () => {
    const r = await fetch(e.url + '/redirige', { redirect: 'manual' });
    assert.equal(r.status, 301);
    assert.equal(r.headers.get('location'), 'https://vants.cc/otra');
  });

  await t.test('HEAD de una ruta desconocida también pasa', async () => {
    const r = await fetch(e.url + '/pagina-antigua', { method: 'HEAD' });
    assert.equal(r.status, 200);
    assert.equal(legado.vistas[0].metodo, 'HEAD');
  });

  await t.test('subrutas que la web nueva no tiene, como /control/salas, pasan', async () => {
    const r = await fetch(e.url + '/control/salas');
    assert.equal(await r.text(), 'legado GET /control/salas');
  });

  await t.test('las páginas, archivos y API de la web nueva no pasan al antiguo', async () => {
    const portada = await (await fetch(e.url + '/')).text();
    assert.match(portada, /arena-sesion\.js/);
    const perfil = await fetch(e.url + '/perfil', { redirect: 'manual' });
    assert.equal(perfil.status, 302, 'el perfil se ve dentro de Arena');
    assert.equal(perfil.headers.get('location'), '/#perfil');
    for (const ruta of ['/entrar', '/arena-sesion.js', '/vants-sesion.js', '/api/arena/stats', '/api/arena/no-existe']) {
      await (await fetch(e.url + ruta)).arrayBuffer();
    }
    await (await fetch(e.url + '/auth/me')).arrayBuffer();
    assert.deepEqual(legado.vistas, []);
  });

  await t.test('los archivos de la web nueva se sirven sin pasar por el Worker, y si no existen no hay nada', async () => {
    for (const [ruta, tipo] of [['/arena/base.js', /javascript/], ['/arena/interfaz.css', /css/], ['/ui/core.webp', /webp/], ['/arena-sesion.js', /javascript/]]) {
      const r = await fetch(e.url + ruta);
      assert.equal(r.status, 200, ruta);
      assert.match(r.headers.get('content-type'), tipo, ruta);
      await r.arrayBuffer();
    }
    for (const ruta of ['/arena/no-existe.js', '/ui/no-existe.png']) {
      const r = await fetch(e.url + ruta);
      assert.equal(r.status, 404, ruta);
      await r.arrayBuffer();
    }
    assert.deepEqual(legado.vistas, []);
  });

  await t.test('www.vants.cc redirige con 301 a vants.cc conservando ruta y consulta', async () => {
    for (const ruta of ['/', '/pagina-antigua?x=1', '/entrar']) {
      const r = await e.mf.dispatchFetch('https://www.vants.cc' + ruta, { redirect: 'manual' });
      assert.equal(r.status, 301, ruta);
      assert.equal(r.headers.get('location'), 'https://vants.cc' + ruta);
      await r.arrayBuffer();
    }
    assert.deepEqual(legado.vistas, []);
  });

  await t.test('vants.cc y arena.vants.cc llegan al antiguo con su propio host', async () => {
    for (const host of ['vants.cc', 'arena.vants.cc']) {
      await (await e.mf.dispatchFetch(`https://${host}/pagina-antigua`)).arrayBuffer();
    }
    assert.deepEqual(legado.vistas.map((v) => v.host), ['vants.cc', 'arena.vants.cc']);
  });

  await t.test('cualquier otro host (workers.dev, bindings) llega al antiguo como vants.cc', async () => {
    await (await e.mf.dispatchFetch('https://vants-web.vants.workers.dev/pagina-antigua?x=1')).arrayBuffer();
    await (await fetch(e.url + '/pagina-antigua')).arrayBuffer();
    assert.deepEqual(legado.vistas.map((v) => v.host + v.ruta), ['vants.cc/pagina-antigua?x=1', 'vants.cc/pagina-antigua']);
  });
});

test('si el Worker antiguo falla, 502 con un error claro', async () => {
  const env = { VANTS_WEB: { fetch: async () => { throw new Error('caído'); } } };
  const r = await reenviarLegado(new Request('https://vants.cc/pagina-antigua'), env);
  assert.equal(r.status, 502);
  assert.deepEqual(await r.json(), { ok: false, error: 'legado_no_disponible' });
});

test('wrangler.toml: Worker vants-web y el Worker atiende todas las rutas menos los archivos', async () => {
  const toml = await readFile(new URL('../wrangler.toml', import.meta.url), 'utf8');
  assert.match(toml, /^name = "vants-web"$/m);
  const rutas = JSON.parse(toml.match(/^run_worker_first = (.+)$/m)[1]);
  assert.equal(rutas[0], '/*');
  // Solo archivos con nombre propio de la web nueva: ninguna dirección que se abra en el navegador.
  assert.ok(rutas.slice(1).every((r) => /^!\/(?:(?:arena|ui)\/\*|[a-z-]+\.js)$/.test(r)), rutas.join(' '));
  assert.match(toml, /binding = "VANTS_WEB"\nservice = "vants"/);
});

test('wrangler.toml: vants.cc, www.vants.cc y arena.vants.cc son dominios de vants-web', async () => {
  const toml = await readFile(new URL('../wrangler.toml', import.meta.url), 'utf8');
  for (const dominio of ['vants.cc', 'www.vants.cc', 'arena.vants.cc']) {
    assert.match(toml, new RegExp(`\\{ pattern = "${dominio.replace(/\./g, '\\.')}", custom_domain = true \\}`));
  }
  // Los subdominios de otros Workers no se tocan.
  for (const ajeno of ['ai.vants.cc', 'gateway.vants.cc', 'track.vants.cc']) assert.doesNotMatch(toml, new RegExp(ajeno));
});

test('el inventario de llamadas al anterior solo registra grupo, método y estado', async t => {
  const registros = [];
  t.mock.method(console, 'info', (dato) => registros.push(dato));
  t.mock.method(console, 'error', (...args) => registros.push(args));
  const casos = [
    ['/fn/linker/api/link/start', 'vinculos', 200],
    ['/fn/stripe-webhook', 'pagos', 400],
    ['/int/descargas', 'descargas', 200],
    ['/int/clips/archivo/privado', 'clips', 206],
    ['/api/privado', 'api', 404],
    ['/fn/mm/historial', 'partidas', 200],
    ['/perfil/privado', 'otros', 502],
  ];
  for (const [ruta, grupo, estado] of casos) {
    const env = { VANTS_WEB: { fetch: async () => {
      if (estado === 502) throw new Error('detalle-privado');
      return new globalThis.Response('cuerpo-privado', { status: estado });
    } } };
    const r = await reenviarLegado(new Request('https://vants.cc' + ruta + '?token=privado', {
      headers: {cookie: 'privada', authorization: 'Bearer privado'},
    }), env);
    assert.equal(r.status, estado);
    assert.deepEqual(registros.shift(), { evento: 'arena_legado', grupo, metodo: 'GET', estado });
    assert.equal(registros.length, 0);
  }
});
