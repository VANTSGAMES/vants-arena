// La sección Planes (#planes) y la pestaña Plan y pagos: qué da cada plan hoy en la web nueva, cuál tienes y tus compras.
// Mientras el cobro no active el plan en todas las cuentas, no se puede comprar desde aquí.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { montarPlan } from './helpers/planes-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan' };

async function preparar(t, { sesion = false, ruta = 'planes', membresia, pagos, movil = false } = {}) {
  const int = crearIntFalso();
  const estado = montarPlan(int, { ...(membresia ? { membresia } : {}), ...(pagos ? { pagos } : {}) });
  const e = await crearEntorno({ int });
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/ui/vants-emblema-v.png', { cookie: sesion ? int.crearSesion(JHOAN) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + '/#' + ruta);
  const vista = page.locator(`#va-page[data-route="${ruta.split('?')[0]}"]`);
  await vista.waitFor();
  await page.waitForFunction(() => [...document.styleSheets].some((s) => s.href?.endsWith('/arena/interfaz.css')));
  return { e, page, vista, estado, errores, plan: (nombre) => vista.locator('.va-pl-plan', { has: page.getByRole('heading', { name: nombre, exact: true }) }) };
}

test('sin sesión: los cuatro planes con su precio y solo lo que dan hoy', async (t) => {
  const { page, vista, plan, errores } = await preparar(t);
  await page.getByRole('heading', { name: 'Planes', level: 1 }).waitFor();
  assert.deepEqual(await vista.locator('.va-pl-plan h2').allTextContents(), ['Gratis', 'PASE S4', 'VANTS PRO', 'VANTS CREATOR']);
  for (const [nombre, precio, bono, tope] of [
    ['Gratis', '0 €', '10', '100'],
    ['PASE S4', '7,99 €', '15', '250'],
    ['VANTS PRO', '4,99 €', '20', '500'],
    ['VANTS CREATOR', '9,99 €', '35', '1000'],
  ]) {
    const texto = (await plan(nombre).innerText()).replace(/\s+/g, ' ');
    assert.ok(texto.includes(precio), `${nombre}: ${texto}`);
    assert.match(texto, new RegExp(`Bono diario de ${bono} créditos`), nombre);
    assert.match(texto, new RegExp(`Guarda hasta ${tope} créditos`), nombre);
  }
  assert.match(await plan('VANTS PRO').innerText(), /39,99 € al año/);
  assert.match(await plan('VANTS CREATOR').innerText(), /79,99 € al año/);
  // Proponer torneos lo da cualquier plan; el gratuito no.
  assert.match(await plan('PASE S4').innerText(), /Propón torneos/);
  assert.doesNotMatch(await plan('Gratis').innerText(), /Propón torneos/);
  // Nada de la web anterior que aquí no existe, ni de la demo.
  const todo = await vista.innerText();
  assert.doesNotMatch(todo, /cola prioritaria|sin fee|overlays|marcos|premium|plus\b|simulaci|de prueba|torneos gratis/i);
  assert.match(todo, /por invitación/i, 'el programa de socios no se vende');
  assert.deepEqual(errores, []);
});

test('los clips de tus partidas no son gratis: solo con un plan de pago, y todavía no se venden', async (t) => {
  const { vista, plan } = await preparar(t);
  for (const nombre of ['VANTS PRO', 'VANTS CREATOR']) {
    const linea = plan(nombre).locator('li', { hasText: 'Clips de tus partidas de CS2' });
    assert.match(await linea.innerText(), /muy pronto/i, nombre);
  }
  for (const nombre of ['Gratis', 'PASE S4']) assert.doesNotMatch(await plan(nombre).innerText(), /clips/i, nombre);
  assert.match(await vista.getByRole('note').innerText(), /compra .*se abrirá/i);
  assert.equal(await vista.locator('a[href*="stripe"], a[href*="membresias"]').count(), 0);
  assert.equal(await vista.getByRole('button', { name: /comprar|suscri|pagar/i }).count(), 0);
  // El pase sí se consigue hoy, con créditos.
  assert.equal(await plan('PASE S4').getByRole('link').getAttribute('href'), '#recompensas?canje');
});

test('con sesión marca tu plan y hasta cuándo', async (t) => {
  const { vista, plan } = await preparar(t, {
    sesion: true,
    membresia: { plan: 'pro', planes: ['pro'], origen: 'purchase', caduca: '2027-01-20T12:00:00.000Z', periodo: 'mo', activo: true },
  });
  await plan('VANTS PRO').getByText('Tu plan', { exact: true }).waitFor();
  assert.equal(await vista.getByText('Tu plan', { exact: true }).count(), 1);
  assert.match(await vista.locator('[data-tuyo]').innerText(), /VANTS PRO.*20 ene 2027/s);
  assert.equal(await plan('PASE S4').getByRole('link').count(), 0, 'con un plan superior no se canjea el pase');
});

test('quien dirige VANTS ya lo tiene todo, y si el plan no se puede leer se dice', async (t) => {
  await t.test('acceso total', async (t2) => {
    const { vista } = await preparar(t2, { sesion: true, membresia: { plan: 'socio', planes: ['socio'], origen: 'owner', caduca: null, activo: true, todos: true } });
    await vista.locator('[data-tuyo]').getByText('acceso total', { exact: false }).waitFor();
    assert.equal(await vista.getByText('Tu plan', { exact: true }).count(), 0);
  });
  await t.test('sin respuesta', async (t2) => {
    const { vista, estado, page } = await preparar(t2, { ruta: 'inicio', sesion: true });
    estado.caido = true;
    await page.evaluate(() => (location.hash = 'planes'));
    const aviso = page.locator('#va-page[data-route="planes"] [data-tuyo]');
    await aviso.getByText('No se ha podido comprobar tu plan').waitFor();
    assert.equal(await page.locator('.va-pl-plan').count(), 4, 'los planes se ven igual');
    assert.ok(vista);
  });
});

test('la vuelta de un pago dice qué ha pasado y no se repite al recargar', async (t) => {
  const { page, vista } = await preparar(t, { sesion: true, ruta: 'planes?pago=cancelado' });
  await vista.getByText('No se ha cobrado nada').waitFor();
  assert.equal(new URL(page.url()).hash, '#planes');
  await page.evaluate(() => (location.hash = 'inicio'));
  await page.evaluate(() => (location.hash = 'planes?pago=hecho'));
  await page.locator('#va-page[data-route="planes"]').getByText('Pago recibido').waitFor();
});

test('Plan y pagos enseña tu plan y tus compras de verdad', async (t) => {
  const { vista, page } = await preparar(t, {
    sesion: true,
    ruta: 'configuracion/plan',
    membresia: { plan: 'pase', planes: ['pase'], origen: 'creditos', caduca: '2026-12-29 12:00:00', periodo: 'one_time', activo: true },
    pagos: [{ concepto: 'plan_pro', plan: 'pro', importe_cents: 499, moneda: 'EUR', estado: 'paid', fecha: '2026-12-20T10:00:00Z' }],
  });
  await vista.getByText('PASE S4', { exact: true }).waitFor();
  assert.match(await vista.locator('[data-plan]').innerText(), /29 dic 2026/);
  await vista.getByText('4,99 €').waitFor();
  const pagos = await vista.locator('[data-list="pagos"]').innerText();
  assert.match(pagos, /VANTS PRO/);
  assert.match(pagos, /Pagado/);
  assert.doesNotMatch(await vista.innerText(), /plan_pro|paid|de prueba|desactivados/);
  assert.equal(await vista.getByRole('link', { name: 'Ver planes' }).getAttribute('href'), '#planes');
  assert.ok(page);
});

test('en el móvil cabe todo, y la barra lateral lleva a Planes sin nombres de otra web', async (t) => {
  const { page, plan } = await preparar(t, { movil: true });
  await plan('VANTS CREATOR').waitFor();
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  await page.setViewportSize({ width: 1440, height: 900 });
  assert.equal(await page.getByText('Hazte Premium').count(), 0);
});
