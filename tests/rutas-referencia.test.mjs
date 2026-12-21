// Las secciones de la web de referencia (app.overskill.gg) tienen dirección propia: /es/cs2/play,
// /es/cs2/rankings... En VANTS esas mismas direcciones abren su sección de la Arena y no pasan
// nunca a la web antigua.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';

const SECCIONES = [
  ['/es', 'inicio'],
  ['/es/cs2/play', 'cs2/play'],
  ['/es/cs2/rankings', 'ranking'],
  ['/es/cs2/tournaments', 'torneos'],
  ['/es/cs2/crews', 'equipos'],
  ['/es/cs2/clips', 'cs2/clips'],
  ['/es/raffles', 'recompensas'],
  ['/es/news', 'novedades'],
];

test('las direcciones de cada sección abren esa sección de la Arena en los dos dominios', async (t) => {
  const legado = [];
  const e = await crearEntorno({
    web: true,
    legado: { fetch: (r) => { legado.push(new URL(r.url).pathname); return new Response('antigua'); } },
  });
  t.after(() => e.dispose());
  for (const host of ['vants.cc', 'arena.vants.cc']) {
    for (const [ruta, hash] of SECCIONES) {
      for (const sufijo of ['', '/']) {
        const r = await e.mf.dispatchFetch(`https://${host}${ruta}${sufijo}`, { redirect: 'manual' });
        assert.equal(r.status, 302, host + ruta + sufijo);
        const destino = new URL(r.headers.get('location'));
        assert.equal(destino.host, host, ruta);
        assert.equal(destino.pathname, '/', ruta);
        assert.equal(destino.hash, '#' + hash, ruta);
      }
    }
  }
  assert.deepEqual(legado, []);
});

test('las direcciones de sección solo redirigen las lecturas', async (t) => {
  const e = await crearEntorno({ web: true });
  t.after(() => e.dispose());
  const r = await e.mf.dispatchFetch('https://vants.cc/es/cs2/play', { method: 'POST', redirect: 'manual' });
  assert.notEqual(r.status, 302);
});
