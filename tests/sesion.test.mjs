import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const ORIGEN = '/ui/vants-emblema-v.png';
const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan', picture: 'https://pic.test/111.png' };

async function conModulo(page) {
  await page.addScriptTag({ url: '/vants-sesion.js' });
}

test('módulo de sesión del navegador', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());

  await t.test('sin cookie → restaurar() es null', async () => {
    const { browser, page } = await abrir(e, ORIGEN);
    try {
      await conModulo(page);
      assert.equal(await page.evaluate(() => window.VantsSesion.restaurar()), null);
      assert.equal(await page.evaluate(() => window.VantsSesion.token()), null);
      assert.equal(await page.evaluate(() => window.VantsSesion.motivo()), 'sin_sesion');
    } finally {
      await browser.close();
    }
  });

  await t.test('con cookie válida → devuelve user.sub y token', async () => {
    const { browser, page } = await abrir(e, ORIGEN, { cookie: e.int.crearSesion(JHOAN) });
    try {
      await conModulo(page);
      const s = await page.evaluate(() => window.VantsSesion.restaurar());
      assert.equal(s.user.sub, 'google-oauth2|111');
      assert.ok(s.token);
      assert.equal(await page.evaluate(() => window.VantsSesion.motivo()), null);
      assert.equal(await page.evaluate(() => window.VantsSesion.token()), s.token);
      // El access token no se guarda en ningún almacenamiento del navegador.
      const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
      assert.ok(!guardado.includes(s.token));
    } finally {
      await browser.close();
    }
  });

  await t.test('dos pestañas a la vez → un solo refresh y ninguna revocación', async () => {
    const antes = { refreshes: e.int.refreshes, revocaciones: e.int.revocaciones };
    const { browser, context, page } = await abrir(e, ORIGEN, { cookie: e.int.crearSesion(JHOAN) });
    try {
      const otra = await context.newPage();
      await otra.goto(baseNavegador(e) + ORIGEN);
      await conModulo(page);
      await conModulo(otra);
      const [a, b] = await Promise.all([
        page.evaluate(() => window.VantsSesion.restaurar()),
        otra.evaluate(() => window.VantsSesion.restaurar()),
      ]);
      assert.equal(e.int.refreshes - antes.refreshes, 1);
      assert.equal(e.int.revocaciones - antes.revocaciones, 0);
      assert.ok(a && a.token);
      assert.ok(b && b.token);
    } finally {
      await browser.close();
    }
  });

  await t.test('recargar la página no revoca la sesión', async () => {
    const antes = e.int.revocaciones;
    const { browser, page } = await abrir(e, ORIGEN, { cookie: e.int.crearSesion(JHOAN) });
    try {
      for (let i = 0; i < 3; i++) {
        await conModulo(page);
        assert.ok(await page.evaluate(() => window.VantsSesion.restaurar()));
        await page.reload();
      }
      assert.equal(e.int.revocaciones - antes, 0);
    } finally {
      await browser.close();
    }
  });

  await t.test('recargar a mitad de una renovación tampoco: la página nueva recibe la misma', async () => {
    const antes = e.int.revocaciones;
    const { browser, page } = await abrir(e, ORIGEN, { cookie: e.int.crearSesion(JHOAN) });
    const original = e.int.fetch;
    // El servicio ya ha gastado el pase, y la respuesta con el nuevo tarda en llegar.
    let gastado;
    const alGastarlo = new Promise((f) => (gastado = f));
    e.int.fetch = async (request) => {
      const r = await original(request);
      if (new URL(request.url).pathname === '/auth/refresh') {
        gastado();
        await new Promise((f) => setTimeout(f, 400));
      }
      return r;
    };
    try {
      await conModulo(page);
      await page.evaluate(() => void window.VantsSesion.restaurar());
      await alGastarlo;
      await page.reload(); // corta la respuesta
      await conModulo(page);
      const s = await page.evaluate(() => window.VantsSesion.restaurar());
      assert.equal(s?.user.sub, 'google-oauth2|111');
      assert.equal(e.int.revocaciones - antes, 0);
    } finally {
      e.int.fetch = original;
      await browser.close();
    }
  });

  await t.test('refresh con 500 → null sin excepción', async () => {
    const { browser, page } = await abrir(e, ORIGEN, { cookie: e.int.crearSesion(JHOAN) });
    e.int.fallarRefresh = 500;
    try {
      await conModulo(page);
      assert.equal(await page.evaluate(() => window.VantsSesion.restaurar()), null);
      assert.equal(await page.evaluate(() => window.VantsSesion.motivo()), 'error');
    } finally {
      e.int.fallarRefresh = false;
      await browser.close();
    }
  });

  await t.test('cerrar() → logout y después restaurar() es null', async () => {
    const antes = e.int.revocaciones;
    const { browser, page } = await abrir(e, ORIGEN, { cookie: e.int.crearSesion(JHOAN) });
    try {
      await conModulo(page);
      assert.ok(await page.evaluate(() => window.VantsSesion.restaurar()));
      await page.evaluate(() => window.VantsSesion.cerrar());
      assert.equal(e.int.ultimaPeticion.url.endsWith('/auth/logout'), true);
      assert.equal(await page.evaluate(() => window.VantsSesion.token()), null);
      assert.equal(await page.evaluate(() => window.VantsSesion.restaurar()), null);
      // La cookie rotada se guardó y se borró bien: nunca se reutilizó un refresh viejo.
      assert.equal(e.int.revocaciones - antes, 0);
    } finally {
      await browser.close();
    }
  });
});
