import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir } from './helpers/navegador.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google', picture: 'https://pic.test/111.png' };

test('página /perfil', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());

  await t.test('sin sesión → /entrar', async () => {
    const { browser, page } = await abrir(e, '/perfil');
    try {
      await page.waitForURL('**/entrar');
    } finally {
      await browser.close();
    }
  });

  await t.test('jugador migrado ve nick, saldo 250, racha 3, 10 movimientos y el equipo los-v', async () => {
    const { browser, page } = await abrir(e, '/perfil', { cookie: e.int.crearSesion(JHOAN) });
    try {
      await page.locator('[data-nick]').filter({ hasText: 'Jhoan' }).waitFor();
      assert.equal((await page.textContent('[data-nick]')).trim(), 'Jhoan');
      assert.equal(await page.getAttribute('img[data-foto]', 'src'), 'https://img.test/111.png');
      assert.match(await page.textContent('[data-saldo]'), /250/);
      assert.match(await page.textContent('[data-racha]'), /3/);
      assert.equal(await page.locator('[data-movimientos] li').count(), 10);
      assert.match(await page.locator('[data-movimientos] li').first().innerText(), /bono-12/);
      assert.equal(await page.locator('[data-equipos] li').count(), 1);
      const equipo = await page.locator('[data-equipos] li').first().innerText();
      assert.match(equipo, /los-v/);
      assert.match(equipo, /CS2/i);
      assert.match(equipo, /capit/i);
    } finally {
      await browser.close();
    }
  });

  await t.test('jugador nuevo ve bienvenida y sin créditos', async () => {
    const { browser, page } = await abrir(e, '/perfil', { cookie: e.int.crearSesion({ sub: 'vants|recien', name: 'Recién Llegado' }) });
    try {
      await page.locator('[data-nick]').filter({ hasText: 'Recién Llegado' }).waitFor();
      assert.match(await page.textContent('[data-bienvenida]'), /Bienvenid/);
      assert.equal(await page.locator('[data-movimientos] li').count(), 0);
      assert.equal(await page.locator('[data-equipos] li').count(), 0);
      assert.ok(!(await page.textContent('[data-saldo]')).match(/\d/));
    } finally {
      await browser.close();
    }
  });

  await t.test('Cerrar sesión → vuelve a / y restaurar() es null', async () => {
    const { browser, page } = await abrir(e, '/perfil', { cookie: e.int.crearSesion(JHOAN) });
    try {
      await page.locator('[data-nick]').filter({ hasText: 'Jhoan' }).waitFor();
      await page.click('button[data-salir]');
      await page.waitForURL((u) => new URL(u).pathname === '/');
      await page.addScriptTag({ url: '/vants-sesion.js' });
      assert.equal(await page.evaluate(() => window.VantsSesion.restaurar()), null);
    } finally {
      await browser.close();
    }
  });

  await t.test('si /api/arena/yo responde 500 se ve un aviso, no una página rota', async () => {
    const { browser, context, page } = await abrir(e, '/ui/vants-emblema-v.png', { cookie: e.int.crearSesion(JHOAN) });
    try {
      await context.route('**/api/arena/yo', (r) => r.fulfill({ status: 500, body: '' }));
      await page.goto(page.url().replace('/ui/vants-emblema-v.png', '/perfil'));
      const aviso = page.locator('[role="alert"]');
      await aviso.filter({ hasText: /./ }).waitFor();
      assert.ok((await aviso.innerText()).trim().length > 10);
      assert.equal(await page.locator('a[href="/"]').count() > 0, true);
    } finally {
      await browser.close();
    }
  });

  await t.test('si la renovación de sesión falla (500) se ve un aviso y no se manda a /entrar', async () => {
    const { browser, page } = await abrir(e, '/ui/vants-emblema-v.png', { cookie: e.int.crearSesion(JHOAN) });
    e.int.fallarRefresh = 500;
    try {
      await page.goto(page.url().replace('/ui/vants-emblema-v.png', '/perfil'));
      const aviso = page.locator('[role="alert"]');
      await aviso.filter({ hasText: /./ }).waitFor();
      assert.ok(new URL(page.url()).pathname === '/perfil');
    } finally {
      e.int.fallarRefresh = false;
      await browser.close();
    }
  });

  await t.test('si la renovación de sesión no responde, a los 15 s se ve un aviso', async () => {
    const { browser, context, page } = await abrir(e, '/ui/vants-emblema-v.png', { cookie: e.int.crearSesion(JHOAN) });
    try {
      await context.route('**/auth/refresh', () => {}); // la petición se queda colgada: nunca se responde
      await page.clock.install();
      const pedido = page.waitForRequest('**/auth/refresh');
      await page.goto(page.url().replace('/ui/vants-emblema-v.png', '/perfil'));
      await page.clock.runFor(1000); // pasa la espera de otras pestañas
      await pedido;
      await page.clock.runFor(16000);
      const aviso = page.locator('[role="alert"]');
      await aviso.filter({ hasText: /./ }).waitFor({ timeout: 5000 });
      assert.match(await aviso.textContent(), /comprobar tu sesión/);
      assert.equal(new URL(page.url()).pathname, '/perfil');
    } finally {
      await browser.close();
    }
  });
});
