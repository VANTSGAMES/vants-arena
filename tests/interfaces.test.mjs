import test from 'node:test';
import assert from 'node:assert/strict';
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
      assert.doesNotMatch(await menu.innerText(), /FEISS|logros|insignias/i);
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
      await ir('perfil/logros');
      assert.doesNotMatch(await page.locator('body').innerText(), /logros|insignias|FEISS/i);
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
    await input.fill('<img onerror=alert(1)> Hola');
    await input.press('Enter');
    await chat.getByText('<img onerror=alert(1)> Hola').waitFor();
    assert.equal(await chat.locator('img').count(), 0);
    await boton(chat, '#english').click();
    assert.doesNotMatch(await chat.innerText(), /Hola/);
    await boton(chat, '#español').click();
    assert.match(await chat.innerText(), /Hola/);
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
  await t.test('biblioteca privada, cinco juegos y recorte sin alterar el archivo', async () => {
    await ir('cs2/clips/manage');
    await boton(panel, 'Subir vídeo').click();
    const editor = page.locator('#va-editor');
    assert.equal(await editor.locator('select[name="juego"] option').count(), 5);
    const bytes = await page.evaluate(async () => {
      const lienzo = document.createElement('canvas');
      const ctx = lienzo.getContext('2d');
      const grabador = new MediaRecorder(lienzo.captureStream(15), { mimeType: 'video/webm' });
      const fin = new Promise(
        (res) =>
          (grabador.ondataavailable = async (ev) =>
            res(Array.from(new Uint8Array(await ev.data.arrayBuffer())))),
      );
      grabador.start();
      for (let i = 0; i < 16; i++) {
        ctx.fillRect(i, 0, 8, 8);
        await new Promise((res) => setTimeout(res, 75));
      }
      grabador.stop();
      return fin;
    });
    await editor
      .locator('input[type=file]')
      .setInputFiles({ name: 'jugada.webm', mimeType: 'video/webm', buffer: Buffer.from(bytes) });
    await editor.getByLabel('Título').fill('Mi jugada');
    await editor.getByLabel('Inicio (s)').fill('0.2');
    await editor.getByLabel('Fin (s)').fill('0.8');
    await boton(editor, 'Guardar clip').click();
    await panel.getByText('Mi jugada').waitFor();
    await page.reload();
    await panel.getByText('Mi jugada').waitFor();
    await boton(panel, 'Editar clip').click();
    assert.equal(await editor.getByLabel('Inicio (s)').inputValue(), '0.2');
    assert.equal(await editor.getByLabel('Fin (s)').inputValue(), '0.8');
    await boton(editor, 'Cancelar').click();
  });
  await t.test('cerrar sesión descarta datos de la cuenta y nunca expone clips al invitado', async () => {
    await page.goto(baseNavegador(e) + '/');
    await boton(page, 'Jhoan').click();
    const salir = page.waitForRequest((r) => r.url().endsWith('/auth/logout') && r.method() === 'POST');
    await boton(page.locator('dialog.drawer'), 'Cerrar sesión').click();
    await salir;
    await page.waitForURL('**/entrar');
    await ir('cs2/clips/manage');
    await panel.getByText('Mis highlights').waitFor();
    assert.doesNotMatch(await panel.innerText(), /Jhoan|Mi jugada/);
    assert.deepEqual(errores, []);
  });
});
