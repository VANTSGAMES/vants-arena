import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';
import { montarDifusion } from './helpers/difusion-falso.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const jugador = { sub: 'google-oauth2|111', name: 'Nombre de acceso' };
const boton = (p, name) => p.getByRole('button', { name, exact: true });
const enlace = (p, name) => p.getByRole('link', { name, exact: true });

test('Cuenta, comunidad y Highlights en Chromium', async (t) => {
  const int = crearIntFalso();
  montarDifusion(int, { canales: { twitch: null, kick: null } });
  const sinClips = int.fetch;
  int.fetch = async (request) =>
    new URL(request.url).pathname === '/clips/mios' ? Response.json({ ok: true, subidos: [] }) : sinClips(request);
  const e = await crearEntorno({ int });
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/', { cookie: e.int.crearSesion(jugador) });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  const ir = async (hash) => {
    await page.goto(baseNavegador(e) + '/#' + hash);
    await page.locator('#va-page[data-route="' + hash + '"]').waitFor();
  };
  const panel = page.locator('#va-page');
  await t.test(
    'el menú conserva el nick migrado y permite llegar al perfil y los equipos reales',
    async () => {
      await boton(page, 'Jhoan').click();
      const menu = page.locator('dialog.drawer[open]');
      assert.match(await menu.innerText(), /Jhoan/i);
      assert.doesNotMatch(await menu.innerText(), /FEISS|insignias/i);
      assert.equal(await enlace(menu, 'Logros').getAttribute('href'), '#perfil/logros');
      assert.equal(await enlace(menu, 'Perfil').getAttribute('href'), '#perfil');
      await enlace(menu, 'Mis equipos').click();
      await panel.getByText('Los V', { exact: true }).waitFor();
      assert.doesNotMatch(await panel.innerText(), /OtroJugador/);
    },
  );
  await t.test(
    'las cinco secciones son navegables y las preferencias locales sobreviven a la recarga',
    async () => {
      await ir('configuracion');
      for (const nombre of ['Perfil', 'Conexiones', 'Plan y pagos', 'Seguridad', 'Preferencias']) {
        await enlace(panel, nombre).click();
        await panel.locator('nav [aria-current="page"]').filter({ hasText: nombre }).waitFor();
      }
      const ahorro = panel.getByRole('switch', { name: 'Modo bajo consumo' });
      await ahorro.click();
      await page.reload();
      await panel.locator('[role="switch"][aria-checked="true"][aria-label="Modo bajo consumo"]').waitFor();
    },
  );
  await t.test('panel derecho, chat separado por idioma, amigos, difusión y acceso móvil', async () => {
    await page.goto(baseNavegador(e) + '/');
    await boton(page, 'Abrir mensajes').click();
    const social = page.locator('#va-social');
    await boton(social, 'Amigos').click();
    await social.getByText('Aún no tienes amigos').waitFor();
    await boton(social, 'Chats').click();
    await boton(social, 'Chat global').click();
    const chat = page.locator('#va-chat');
    const input = chat.getByPlaceholder('Escribe un mensaje');
    assert.ok(
      await input.evaluate((input) => {
        const aviso = document.querySelector('#vants-aviso-sesion').getBoundingClientRect();
        const caja = input.getBoundingClientRect();
        return !aviso.height || aviso.top >= caja.bottom || aviso.bottom <= caja.top;
      }),
      'el aviso no puede cubrir el chat',
    );
    await page.keyboard.press('Escape');
    await boton(page, 'Difusión').click();
    await enlace(social, 'Vincular Twitch').click(); // sin canales, Difusión lleva a Conexiones
    await panel.getByText('Twitch', { exact: true }).first().waitFor();
    await page.setViewportSize({ width: 375, height: 750 });
    await boton(page, 'Abrir comunidad').click();
    await boton(social, 'Chat global').click();
    await input.waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1280, height: 840 });
  });
  await t.test('Tus clips: ya no se suben vídeos, y los que se guardaron en el navegador se descargan o se borran', async () => {
    await ir('cs2/clips/manage');
    await panel.getByText('Todavía no tienes clips').waitFor();
    assert.equal(await panel.getByRole('button').count(), 0);
    assert.doesNotMatch(await panel.innerText(), /subir|en este navegador/i);
    assert.deepEqual(await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name)), [], 'mirar no crea un almacén vacío');
    // Dos clips como los guardaba el editor retirado, y uno de otra cuenta del mismo navegador.
    await page.evaluate(() => new Promise((ok, mal) => {
      const abrir = indexedDB.open('vants-arena-clips', 1);
      abrir.onupgradeneeded = () => abrir.result.createObjectStore('videos', { keyPath: ['cuenta', 'id'] }).createIndex('cuenta', 'cuenta');
      abrir.onerror = mal;
      abrir.onsuccess = () => {
        const tx = abrir.result.transaction('videos', 'readwrite');
        const archivo = new File(['vídeo'], 'jugada.webm', { type: 'video/webm' });
        const comun = { archivo, juego: 'CS2', origen: 'Subida manual', inicio: 0.2, fin: 0.8, fecha: 1 };
        for (const [cuenta, id, titulo] of [['google-oauth2|111', 'a', 'Mi jugada'], ['google-oauth2|111', 'b', '<i>Otra</i>'], ['google-oauth2|999', 'c', 'Ajena']])
          tx.objectStore('videos').put({ ...comun, cuenta, id, titulo });
        tx.oncomplete = () => { abrir.result.close(); ok(); };
      };
    }));
    await page.reload();
    const locales = panel.locator('.va-locales section');
    await locales.nth(1).waitFor();
    assert.equal(await locales.count(), 2);
    assert.doesNotMatch(await panel.innerText(), /Ajena/);
    const mia = locales.filter({ hasText: 'Mi jugada' });
    const bajada = page.waitForEvent('download');
    await enlace(mia, 'Descargar').click();
    assert.equal((await bajada).suggestedFilename(), 'jugada.webm');
    await boton(locales.filter({ hasText: '<i>Otra</i>' }), 'Borrar').click();
    const d = page.getByRole('dialog', { name: 'Borrar clip' });
    await boton(d, 'Cancelar').click();
    assert.equal(await locales.count(), 2);
    await boton(locales.filter({ hasText: '<i>Otra</i>' }), 'Borrar').click();
    await boton(d, 'Borrar').click();
    await locales.nth(1).waitFor({ state: 'detached' });
    await page.reload();
    await mia.waitFor();
    assert.equal(await locales.count(), 1);
  });
  await t.test('cerrar sesión descarta datos de la cuenta y nunca expone clips al invitado', async () => {
    await page.goto(baseNavegador(e) + '/');
    await boton(page, 'Jhoan').click();
    const salir = page.waitForRequest((r) => r.url().endsWith('/auth/logout') && r.method() === 'POST');
    await boton(page.locator('dialog.drawer'), 'Cerrar sesión').click();
    await salir;
    await page.waitForURL('**/entrar');
    await ir('cs2/clips/manage');
    await panel.getByText('Entra para ver tus clips').waitFor();
    assert.doesNotMatch(await panel.innerText(), /Jhoan|Mi jugada/);
    assert.deepEqual(errores, []);
  });
});
