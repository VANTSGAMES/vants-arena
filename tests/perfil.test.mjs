// Tu perfil se ve dentro de Arena (#perfil), con la barra lateral y las pestañas de la cuenta:
// créditos, racha, últimos movimientos y equipos. La antigua página suelta /perfil lleva aquí.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google', picture: 'https://pic.test/111.png' };
const enlace = (p, name) => p.getByRole('link', { name, exact: true });

async function verPerfil(page) {
  await page.locator('#va-page[data-route^="perfil"] .va-pf').waitFor();
  return page.locator('#va-page');
}

test('Mi perfil dentro de Arena', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());

  await t.test('el menú de la cuenta abre el perfil y los movimientos sin salir de Arena', async () => {
    const { browser, page } = await abrir(e, '/', { cookie: e.int.crearSesion(JHOAN) });
    t.after(() => browser.close());
    const errores = [];
    page.on('pageerror', (err) => errores.push(err.message));
    const pedidas = [];
    page.on('request', (r) => pedidas.push(new URL(r.url()).pathname));

    await page.getByRole('button', { name: 'Jhoan', exact: true }).click();
    let menu = page.locator('dialog.drawer[open]');
    assert.equal(await enlace(menu, 'Perfil').getAttribute('href'), '#perfil');
    assert.equal(await menu.getByRole('link', { name: /Ver movimientos/ }).getAttribute('href'), '#perfil?movimientos');
    await enlace(menu, 'Perfil').click();
    const vista = await verPerfil(page);

    assert.equal(new URL(page.url()).pathname, '/');
    assert.equal(await page.title(), 'VANTS · Mi perfil');
    assert.equal(await vista.locator('nav [aria-current="page"]').innerText(), 'Resumen');
    assert.match(await vista.locator('.va-pf-persona').innerText(), /Cuenta VANTS[\s\S]*Jhoan/i);
    assert.equal(await vista.locator('.va-pf-persona img').getAttribute('src'), 'https://img.test/111.png');
    assert.match(await vista.locator('.va-pf-saldo').innerText(), /250[\s\S]*créditos/i);
    assert.match(await vista.locator('.va-pf-racha').innerText(), /3 días[\s\S]*racha/i);

    const movimientos = vista.locator('.va-pf-movimientos li');
    assert.equal(await movimientos.count(), 10);
    assert.match(await movimientos.first().innerText(), /bono-12[\s\S]*12 dic 2026[\s\S]*\+120/);
    const equipos = vista.locator('.va-pf-equipos li');
    assert.equal(await equipos.count(), 1);
    assert.match(await equipos.first().innerText(), /los-v[\s\S]*CS2[\s\S]*Capitán/);
    assert.equal(await enlace(vista, 'Ganar créditos').getAttribute('href'), '#recompensas');
    assert.equal(await enlace(vista, 'Ver equipos').getAttribute('href'), '#equipos');
    assert.doesNotMatch(await vista.innerText(), /logros|insignias|FEISS/i);

    // «Ver movimientos» lleva a la lista de movimientos y la deja a la vista.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('button', { name: 'Jhoan', exact: true }).click();
    menu = page.locator('dialog.drawer[open]');
    await menu.getByRole('link', { name: /Ver movimientos/ }).click();
    await page.waitForFunction(() => document.activeElement?.id === 'va-pf-movimientos');
    assert.ok(
      await page.evaluate(() => {
        const r = document.getElementById('va-pf-movimientos').getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight;
      }),
      'la lista de movimientos queda a la vista',
    );

    assert.ok(!pedidas.includes('/perfil'), 'no se va a la página suelta');
    assert.deepEqual(errores, []);
  });

  await t.test('la antigua dirección /perfil lleva al perfil de Arena', async () => {
    const { browser, page } = await abrir(e, '/perfil', { cookie: e.int.crearSesion(JHOAN) });
    t.after(() => browser.close());
    await verPerfil(page);
    const url = new URL(page.url());
    assert.equal(url.pathname + url.hash, '/#perfil');
  });

  await t.test('un jugador nuevo ve la bienvenida, sin créditos ni equipos', async () => {
    const { browser, page } = await abrir(e, '/#perfil', { cookie: e.int.crearSesion({ sub: 'vants|recien', name: 'Recién Llegado' }) });
    t.after(() => browser.close());
    const vista = await verPerfil(page);
    await vista.locator('.va-pf-persona').filter({ hasText: 'Recién Llegado' }).waitFor();
    assert.match(await vista.innerText(), /Bienvenid[\s\S]*Recién Llegado/);
    assert.doesNotMatch(await vista.locator('.va-pf-saldo').innerText(), /\d/);
    assert.equal(await vista.locator('.va-pf-movimientos li').count(), 0);
    assert.match(await vista.innerText(), /Todavía no hay movimientos/);
    assert.match(await vista.innerText(), /Aún no estás en ningún equipo/);
    assert.equal(await enlace(vista, 'Explorar equipos').getAttribute('href'), '#equipos');
  });

  await t.test('si los datos de la cuenta no llegan lo dice y se puede reintentar', async () => {
    const { browser, context, page } = await abrir(e, '/ui/vants-emblema-v.png', { cookie: e.int.crearSesion(JHOAN) });
    t.after(() => browser.close());
    await context.route('**/api/arena/yo', (r) => r.fulfill({ status: 500, body: '' }));
    await page.goto(baseNavegador(e) + '/#perfil');
    const vista = await verPerfil(page);
    await vista.getByRole('alert').waitFor();
    assert.match(await vista.getByRole('alert').innerText(), /No se pudieron cargar los datos de tu cuenta/i);
    await context.unroute('**/api/arena/yo');
    await vista.getByRole('button', { name: 'Reintentar' }).click();
    await page.locator('#va-page .va-pf-movimientos li').first().waitFor();
    assert.equal(await page.locator('#va-page .va-pf-movimientos li').count(), 10);
  });

  await t.test('sin sesión invita a entrar', async () => {
    const { browser, page } = await abrir(e, '/#perfil');
    t.after(() => browser.close());
    const vista = await verPerfil(page);
    assert.match(await vista.innerText(), /Entra para ver tu perfil/);
    assert.equal(await enlace(vista, 'Entrar').getAttribute('href'), '/entrar');
  });
});
