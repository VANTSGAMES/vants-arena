// La web anterior instalaba en el navegador un service worker (/sw.js) que guardaba copia de sus páginas y
// las enseñaba sin conexión o con la red lenta. La web nueva pone en su sitio uno que borra esas copias y se
// da de baja, y /registerSW.js (que cargan las páginas anteriores que quedan) ya no instala ninguno.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir } from './helpers/navegador.mjs';

test('el service worker de la web anterior se retira solo y borra sus copias', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/');
  t.after(() => browser.close());
  const quedan = () => page.evaluate(async () => ({
    registros: (await navigator.serviceWorker.getRegistrations()).length,
    copias: await caches.keys(),
  }));
  await page.evaluate(async () => {
    await (await caches.open('vants-paginas')).put('/index.html', new Response('web anterior'));
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  });
  await page.waitForFunction(async () => !(await navigator.serviceWorker.getRegistrations()).length && !(await caches.keys()).length);
  assert.deepEqual(await quedan(), { registros: 0, copias: [] });

  await page.addScriptTag({ url: '/registerSW.js' });
  await page.waitForTimeout(300);
  assert.equal((await quedan()).registros, 0);
});
