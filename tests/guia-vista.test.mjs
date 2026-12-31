// La guía (#guia): los primeros pasos con lo que falta por conectar, los dos caminos para los clips y todas las funciones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearConAjustes } from './helpers/ajustes-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan' };

async function preparar(t, { sesion = JHOAN, movil = false, antes } = {}) {
  const { e, int, estado } = await crearConAjustes(t, {}, { web: false });
  antes?.(estado);
  const { page, browser } = await abrir(e, '/', { cookie: sesion ? int.crearSesion(sesion) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.locator(`html[data-va-sesion="${sesion ? 'si' : 'no'}"]`).waitFor({ state: 'attached' });
  await page.goto(baseNavegador(e) + '/#guia');
  const vista = page.locator('#va-page');
  await vista.getByRole('heading', { name: 'Guía', level: 1 }).waitFor();
  return { estado, page, vista, errores };
}
const paso = (vista, clave) => vista.locator(`[data-paso="${clave}"]`);

test('marca lo que ya tienes conectado y lleva a lo que falta', async (t) => {
  const { vista, errores } = await preparar(t, {
    antes(s) {
      s.vinculos.set(JHOAN.sub, [{ platform: 'steam', handle: 'jhoan' }, { platform: 'discord', handle: 'jhoan' }]);
      s.allstar.set(JHOAN.sub, { estado: 'desconectado', conectada: false, visible: true, clips: 0 });
      s.youtube.set(JHOAN.sub, '');
    },
  });
  await vista.getByText('Llevas 3 de 5 cuentas conectadas.').waitFor();
  for (const hecha of ['steam', 'discord', 'youtube']) assert.equal(await paso(vista, hecha).getByText('Hecho', { exact: true }).count(), 1, hecha);
  assert.equal(await paso(vista, 'allstar').getByRole('link').getAttribute('href'), '#configuracion/conexiones?allstar');
  assert.match(await paso(vista, 'allstar').innerText(), /Obligatorio/);
  assert.equal(await paso(vista, 'pc').getByRole('link').getAttribute('href'), '/descargas');
  assert.deepEqual(errores, []);
});

test('fuera del servidor de Discord lleva a entrar, y con todo hecho lo dice', async (t) => {
  const { estado, page, vista } = await preparar(t, {
    antes(s) {
      s.vinculos.set(JHOAN.sub, ['steam', 'discord', 'faceit'].map((platform) => ({ platform, handle: 'jhoan' })));
      s.allstar.set(JHOAN.sub, { estado: 'fuera_servidor', conectada: true, visible: true, clips: 0 });
      s.youtube.set(JHOAN.sub, '');
    },
  });
  assert.equal(await paso(vista, 'discord').getByRole('link', { name: 'Entrar en el servidor' }).getAttribute('href'), 'https://discord.gg/7HdrQffZUj');
  estado.allstar.set(JHOAN.sub, { estado: 'conectado', conectada: true, visible: true, clips: 2 });
  await page.reload();
  await vista.getByText('Lo tienes todo conectado.').waitFor();
  await vista.getByRole('link', { name: 'Ver tus clips' }).waitFor();
});

test('todos los enlaces abren una sección que existe', async (t) => {
  const { page, vista } = await preparar(t);
  const rutas = await vista.locator('.va-gu a[href^="#"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute('href').split('?')[0]))]);
  assert.ok(rutas.length > 10);
  for (const ruta of rutas) {
    await page.evaluate((r) => (location.hash = r), ruta);
    await page.waitForFunction((r) => document.getElementById('va-page').dataset.route === r, ruta.slice(1));
    assert.equal(new URL(page.url()).hash, ruta);
  }
  await page.evaluate(() => (location.hash = '#guia'));
  await vista.getByRole('button', { name: /Difusión/ }).click();
  await page.locator('#va-social').getByRole('heading', { name: 'Difusión' }).waitFor();
});

test('sin sesión se lee entera y ofrece entrar, y en el móvil cabe', async (t) => {
  const { estado, page, vista, errores } = await preparar(t, { sesion: null, movil: true });
  assert.equal(await vista.getByRole('link', { name: 'Entrar', exact: true }).getAttribute('href'), '/entrar?volver=%2F%23guia');
  await vista.getByRole('heading', { name: 'Todo lo que puedes hacer' }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(estado.pedidas.filter(([servicio]) => servicio !== 'web'), []);
  assert.deepEqual(errores, []);
});

test('toda página del menú está también en la Guía y en el buscador', async (t) => {
  const { page, errores } = await preparar(t);
  const { menu, guia } = await page.evaluate(async () => {
    const { ZONAS } = await import('/arena/cabecera.js');
    return {
      menu: ZONAS.flatMap(([, , paginas]) => paginas.map(([ruta]) => ruta)).filter((ruta) => ruta !== 'guia'),
      guia: [...document.querySelectorAll('#va-page a[href^="#"]')].map((a) => a.getAttribute('href').slice(1).split('?')[0]),
    };
  });
  assert.ok(!menu.includes('ecosistema') && !guia.includes('ecosistema'));
  assert.deepEqual(menu.filter((ruta) => !guia.includes(ruta)), [], 'faltan en la Guía');
  await page.keyboard.press('Control+k');
  await page.getByRole('dialog', { name: 'Buscar en VANTS' }).getByRole('combobox').fill('conexiones');
  const opcion = page.getByRole('option', { name: /^Conexiones/ });
  assert.equal(await opcion.getAttribute('href'), '#configuracion/conexiones');
  assert.deepEqual(errores, []);
});
