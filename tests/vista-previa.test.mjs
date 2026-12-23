// La vista previa (wrangler.preview.toml, src/vista-previa.js): la misma web en vants-arena-preview.vants.workers.dev,
// con su propia base y su propio vants-integraciones. Nada de lo que se haga allí llega a producción.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';

const PREVIA = 'https://vants-arena-preview.vants.workers.dev';
const valores = (toml, campo) => [...toml.matchAll(new RegExp(`^${campo}\\s*=\\s*"([^"]+)"`, 'gm'))].map((m) => m[1]);

test('su despliegue no comparte dominio, base ni servicios con producción', async () => {
  const [previa, produccion] = await Promise.all(['wrangler.preview.toml', 'wrangler.toml'].map((f) => readFile(f, 'utf8')));
  assert.deepEqual(valores(previa, 'name').slice(0, 1), ['vants-arena-preview']);
  assert.deepEqual(valores(previa, 'main'), ['src/vista-previa.js']);
  assert.doesNotMatch(previa, /^routes|^\[triggers\]|custom_domain/m);
  assert.deepEqual(valores(previa, 'service'), ['vants-integraciones-preview']);
  assert.deepEqual(valores(previa, 'database_name'), ['vants-preview-db']);
  assert.ok(!valores(previa, 'database_id').some((id) => valores(produccion, 'database_id').includes(id)));
  // Las mismas rutas, salas y migraciones que producción, para que lo que se vea allí sea lo que se publicará.
  for (const parte of [/^run_worker_first = .+$/m, /^compatibility_date = .+$/m]) assert.equal(previa.match(parte)[0], produccion.match(parte)[0]);
  assert.deepEqual(valores(previa, 'class_name'), valores(produccion, 'class_name'));
  assert.deepEqual(valores(previa, 'tag'), valores(produccion, 'tag'));
});

test('las rutas de la cuenta funcionan en su dirección, y en la de producción de workers.dev siguen cerradas', async (t) => {
  const ajenas = [];
  const bindings = Object.fromEntries(['VANTS_WEB', 'VANTS_FN', 'VANTS_BUS'].map((b) => [b, (r) => { ajenas.push(b + ' ' + r.url); return new Response('ok'); }]));
  const previa = await crearEntorno({ entrada: 'src/vista-previa.js', bindings });
  t.after(() => previa.dispose());
  for (const ruta of ['/api/arena/clips', '/api/arena/conexiones', '/api/arena/cuenta/clips']) {
    assert.equal((await previa.mf.dispatchFetch(PREVIA + ruta)).status, 401, ruta);
  }
  const portada = await previa.mf.dispatchFetch(PREVIA + '/');
  assert.equal(portada.status, 200);
  assert.equal(portada.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.match(await portada.text(), /arena-sesion\.js/);

  // Lo que la web nueva no tiene no pasa al Worker antiguo ni a ningún otro servicio de producción.
  for (const ruta of ['/api/tournaments', '/fn/linker/', '/clipper/v1/clips', '/no-existe']) {
    const r = await previa.mf.dispatchFetch(PREVIA + ruta);
    assert.equal(r.status, 503, ruta);
    assert.deepEqual(await r.json(), { ok: false, error: 'no_disponible_en_la_vista_previa' });
  }
  await previa.mf.dispatchFetch(PREVIA + '/api/arena/highlights');
  assert.deepEqual(ajenas, []);

  const produccion = await crearEntorno({ web: true });
  t.after(() => produccion.dispose());
  for (const ruta of ['/api/arena/clips', '/api/arena/cuenta/clips']) {
    assert.equal((await produccion.mf.dispatchFetch('https://vants-web.vants.workers.dev' + ruta)).status, 404, ruta);
    assert.equal((await produccion.mf.dispatchFetch(PREVIA + ruta)).status, 404, ruta);
  }
});
