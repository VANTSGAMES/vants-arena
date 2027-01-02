import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

// Tu botón de la cabecera (arena-sesion.js). El pase trae otro nombre: se enseña el nick de /api/arena/yo («Jhoan»).
const JHOAN = { sub: 'google-oauth2|111', name: 'Nombre Del Token', picture: 'https://pic.test/111.png' };
const perfil = (page) => page.locator('header button.profile');

test('tu sesión en la cabecera', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());

  await t.test('sin sesión: el botón dice Entrar y lleva a /entrar', async () => {
    const { browser, page } = await abrir(e, '/');
    try {
      await perfil(page).filter({ hasText: 'Entrar' }).waitFor();
      assert.equal(await page.getAttribute('button.profile', 'aria-label'), 'Entrar');
      await perfil(page).click();
      await page.waitForURL('**/entrar');
    } finally {
      await browser.close();
    }
  });

  await t.test('con sesión: el botón muestra el nick y la foto y abre tu panel', async () => {
    const { browser, page } = await abrir(e, '/', { cookie: e.int.crearSesion(JHOAN) });
    try {
      await perfil(page).filter({ hasText: 'Jhoan' }).waitFor();
      assert.equal(await page.getAttribute('button.profile', 'aria-label'), 'Jhoan');
      assert.equal(await page.getAttribute('button.profile img', 'src'), 'https://img.test/111-viva.png');
      await perfil(page).click();
      await page.locator('dialog.drawer[open]').waitFor();
      assert.equal(new URL(page.url()).pathname, '/');
    } finally {
      await browser.close();
    }
  });

  await t.test('tras cambiar de pantalla (#torneos y volver) sigue mostrando el nick', async () => {
    const { browser, page } = await abrir(e, '/', { cookie: e.int.crearSesion(JHOAN) });
    try {
      await perfil(page).filter({ hasText: 'Jhoan' }).waitFor();
      await page.evaluate(() => { location.hash = '#torneos'; });
      await page.waitForFunction(() => location.hash === '#torneos');
      await page.evaluate(() => { location.hash = '#inicio'; });
      await page.waitForTimeout(300);
      assert.match(await perfil(page).innerText(), /Jhoan/);
    } finally {
      await browser.close();
    }
  });

  await t.test('una dirección que no es de una sección lleva a Inicio, y no se ofrece ninguna tienda ni panel interno', async () => {
    const { browser, page } = await abrir(e, '/#tienda', { cookie: e.int.crearSesion(JHOAN) });
    try {
      await page.locator('#va-page[data-route="planes"]').waitFor();
      for (const ruta of ['patrocinios', 'core', 'admin', 'no-existe']) {
        await page.evaluate((h) => { location.hash = '#' + h; }, ruta);
        await page.locator('#va-page[data-route="inicio"]').waitFor();
        assert.equal(new URL(page.url()).hash, '#inicio', ruta);
        await page.evaluate(() => { location.hash = '#planes'; });
        await page.locator('#va-page[data-route="planes"]').waitFor();
      }
      // Ni se ofrecen: ni tienda, ni carrito, ni «Gestión». Tus créditos llevan a sus movimientos.
      for (const [ancho, alto] of [[1440, 900], [900, 900], [390, 844]]) {
        await page.setViewportSize({ width: ancho, height: alto });
        const nombres = await page.locator('#root > :not(main, footer), #va-barra').locator('button:visible, a:visible').evaluateAll((els) => els.map((el) => (el.getAttribute('aria-label') || el.textContent).trim()));
        assert.ok(nombres.length > 3, `${ancho}: ${nombres}`);
        assert.doesNotMatch(nombres.join(' · '), /tienda|carrito|gesti[oó]n|patrocinio|administraci/i, String(ancho));
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByRole('link', { name: '980 créditos' }).click();
      await page.locator('#va-page[data-route="perfil"]').waitFor();
      assert.equal(new URL(page.url()).hash, '#perfil?movimientos');
      assert.equal(await page.locator('dialog[open]').count(), 0);
    } finally {
      await browser.close();
    }
  });

  await t.test('si la renovación responde 500, la web funciona igual y no hay errores de los scripts de sesión', async () => {
    e.int.fallarRefresh = 500;
    const { browser, context } = await abrir(e, '/ui/vants-emblema-v.png', { cookie: e.int.crearSesion(JHOAN) });
    const page = await context.newPage();
    const errores = [];
    page.on('pageerror', (err) => errores.push('pageerror: ' + err.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && /arena-sesion\.js|vants-sesion\.js/.test(m.location().url || '')) errores.push(m.text());
    });
    try {
      await page.goto(baseNavegador(e) + '/');
      await perfil(page).filter({ hasText: 'Entrar' }).waitFor();
      await page.getByRole('navigation', { name: 'Zonas' }).getByRole('link', { name: 'Torneos', exact: true }).click();
      await page.waitForFunction(() => location.hash === '#torneos');
      assert.deepEqual(errores, []);
    } finally {
      e.int.fallarRefresh = false;
      await browser.close();
    }
  });
});
