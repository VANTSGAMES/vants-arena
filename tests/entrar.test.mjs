import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir } from './helpers/navegador.mjs';

async function pedirCodigo(page, email) {
  await page.fill('form#email input[type="email"]', email);
  await page.click('form#email button[type="submit"]');
  await page.waitForSelector('form#codigo', { state: 'visible' });
}
async function enviarCodigo(page, codigo) {
  await page.fill('form#codigo input[name="code"]', codigo);
  await page.click('form#codigo button[type="submit"]');
}
const aviso = (page) => page.locator('[role="alert"]');

test('página /entrar', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());

  await t.test('los tres proveedores apuntan a su start con returnTo=/perfil', async () => {
    const { browser, page } = await abrir(e, '/entrar');
    try {
      for (const p of ['google', 'discord', 'steam']) {
        assert.equal(await page.getAttribute(`a[data-proveedor="${p}"]`, 'href'), `/auth/${p}/start?returnTo=%2Fperfil`);
      }
    } finally {
      await browser.close();
    }
  });

  await t.test('email con código correcto termina en el perfil de Arena', async () => {
    const { browser, context, page } = await abrir(e, '/entrar');
    try {
      await pedirCodigo(page, 'nuevo@correo.test');
      assert.equal(e.int.otp.get('nuevo@correo.test'), '123456');
      await enviarCodigo(page, '123456');
      await page.waitForURL((u) => new URL(u).pathname + new URL(u).hash === '/#perfil');
      const cookies = await context.cookies();
      assert.ok(cookies.some((c) => c.name === 'vants_rt' && c.value));
    } finally {
      await browser.close();
    }
  });

  await t.test('código erróneo muestra aviso y permite reintentar', async () => {
    const { browser, page } = await abrir(e, '/entrar');
    try {
      await pedirCodigo(page, 'reintento@correo.test');
      await enviarCodigo(page, '000000');
      await assert.doesNotReject(aviso(page).filter({ hasText: /incorrecto/i }).waitFor());
      await enviarCodigo(page, '123456');
      await page.waitForURL((u) => new URL(u).pathname + new URL(u).hash === '/#perfil');
    } finally {
      await browser.close();
    }
  });

  await t.test('tras 5 intentos fallidos muestra demasiados intentos', async () => {
    const { browser, page } = await abrir(e, '/entrar');
    try {
      await pedirCodigo(page, 'muchos@correo.test');
      for (let i = 0; i < 5; i++) {
        await enviarCodigo(page, '000000');
        await aviso(page).filter({ hasText: /incorrecto/i }).waitFor();
        await page.waitForSelector('form#codigo button[type="submit"]:not([disabled])');
      }
      await enviarCodigo(page, '000000');
      await aviso(page).filter({ hasText: /demasiados intentos/i }).waitFor();
      const texto = await aviso(page).innerText();
      assert.ok(!texto.includes('demasiados_intentos'));
    } finally {
      await browser.close();
    }
  });

  await t.test('?auth_error=discord_no_configurado muestra un aviso legible', async () => {
    const { browser, page } = await abrir(e, '/entrar?auth_error=discord_no_configurado');
    try {
      const texto = (await aviso(page).innerText()).trim();
      assert.ok(texto.length > 10);
      assert.match(texto, /Discord/);
      assert.ok(!texto.includes('discord_no_configurado'));
    } finally {
      await browser.close();
    }
  });

  await t.test('un auth_error desconocido también se muestra legible', async () => {
    const { browser, page } = await abrir(e, '/entrar?auth_error=%3Cb%3Ecosa_rara%3C%2Fb%3E');
    try {
      const texto = (await aviso(page).innerText()).trim();
      assert.ok(texto.length > 10);
      assert.ok(!texto.includes('cosa_rara'));
      assert.equal(await page.locator('[role="alert"] b').count(), 0);
    } finally {
      await browser.close();
    }
  });

  await t.test('con sesión ya iniciada lleva al perfil de Arena', async () => {
    const { browser, page } = await abrir(e, '/entrar', { cookie: e.int.crearSesion({ sub: 'google-oauth2|111', name: 'Jhoan' }) });
    try {
      await page.waitForURL((u) => new URL(u).pathname + new URL(u).hash === '/#perfil');
    } finally {
      await browser.close();
    }
  });

  await t.test('?volver= lleva a la sección de Arena desde la que se entró, con cualquier método', async () => {
    const seccion = '/#equipos?codigo=ABCD2345';
    const { browser, page } = await abrir(e, '/entrar?volver=' + encodeURIComponent(seccion));
    try {
      for (const p of ['google', 'discord', 'steam']) {
        assert.equal(await page.getAttribute(`a[data-proveedor="${p}"]`, 'href'), `/auth/${p}/start?returnTo=${encodeURIComponent(seccion)}`);
      }
      // Si el proveedor falla, vuelve a /entrar sin el destino: se conserva para el siguiente intento.
      await page.goto(e.url.replace('127.0.0.1', 'localhost') + '/entrar?auth_error=steam_cancelado');
      assert.equal(await page.getAttribute('a[data-proveedor="google"]', 'href'), `/auth/google/start?returnTo=${encodeURIComponent(seccion)}`);
      await pedirCodigo(page, 'volver@correo.test');
      await enviarCodigo(page, '123456');
      await page.waitForURL((u) => new URL(u).pathname + new URL(u).hash === seccion);
    } finally {
      await browser.close();
    }
  });

  await t.test('?volver= solo acepta secciones de Arena, nunca otra web ni otra ruta', async () => {
    const { browser, page } = await abrir(e, '/entrar');
    try {
      for (const malo of ['https://malo.test/', '//malo.test', '/\\malo.test', 'javascript:alert(1)', '/auth/logout', '/#', '/#//malo.test', '/#inicio"><b>', '/#' + 'a'.repeat(400)]) {
        await page.goto(e.url.replace('127.0.0.1', 'localhost') + '/entrar?volver=' + encodeURIComponent(malo));
        assert.equal(await page.getAttribute('a[data-proveedor="google"]', 'href'), '/auth/google/start?returnTo=%2Fperfil', malo);
      }
    } finally {
      await browser.close();
    }
  });
});
