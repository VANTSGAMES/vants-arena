// La sección Planes (#planes) y la pestaña Plan y pagos: qué da cada plan hoy en la web nueva, cuál tienes y tus compras.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { montarCobro, montarPlan } from './helpers/planes-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan' };

async function preparar(t, { sesion = false, ruta = 'planes', membresia, pagos, movil = false } = {}) {
  const int = crearIntFalso();
  const estado = montarPlan(int, { ...(membresia ? { membresia } : {}), ...(pagos ? { pagos } : {}) });
  const e = await crearEntorno({ int, bindings: montarCobro(estado) });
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

test('sin sesión: los tres planes con su precio y solo lo que dan hoy', async (t) => {
  const { page, vista, plan, errores } = await preparar(t);
  await page.getByRole('heading', { name: 'Planes', level: 1 }).waitFor();
  assert.deepEqual(await vista.locator('.va-pl-plan h2').allTextContents(), ['Gratis', 'VANTS PRO', 'VANTS CREATOR']);
  for (const [nombre, precio, , tope] of [
    ['Gratis', '0 €', '10', '100'],
    ['VANTS PRO', '4,99 €', '20', '500'],
    ['VANTS CREATOR', '9,99 €', '35', '1000'],
  ]) {
    const texto = (await plan(nombre).innerText()).replace(/\s+/g, ' ');
    assert.ok(texto.includes(precio), `${nombre}: ${texto}`);
    assert.doesNotMatch(texto, /bono diario/i);
    assert.match(texto, nombre === 'Gratis' ? /1 torneo al mes/ : /8 torneos al mes/);
    assert.match(texto, new RegExp(`Guarda hasta ${tope} créditos`), nombre);
  }
  assert.match(await plan('VANTS PRO').innerText(), /39,99 € al año/);
  assert.match(await plan('VANTS CREATOR').innerText(), /79,99 € al año/);
  // Nada de la web anterior que aquí no existe.
  const todo = await vista.innerText();
  assert.doesNotMatch(todo, /cola prioritaria|sin fee|overlays|marcos|premium|plus\b|simulaci|de prueba|torneos gratis|prop[oó]n|\bpase\b/i);
  assert.match(todo, /por invitación/i, 'el programa de socios no se vende');
  assert.deepEqual(errores, []);
});

test('los clips de tus partidas no son gratis: solo con un plan de pago, y se dice cuántos', async (t) => {
  const { vista, plan } = await preparar(t);
  for (const [nombre, clips] of [['VANTS PRO', 3], ['VANTS CREATOR', 6]]) {
    assert.match(await plan(nombre).innerText(), new RegExp(`${clips} clips a la semana de tus partidas de CS2`), nombre);
  }
  assert.match(await plan('Gratis').innerText(), /3 clips destacados/i);
  assert.ok(vista);
});

test('antes de pagar se sabe qué se renueva y cómo se cancela; sin sesión se entra primero', async (t) => {
  const { vista, plan } = await preparar(t);
  const nota = await vista.getByRole('note').innerText();
  assert.match(nota, /se renuevan solos/i);
  assert.match(nota, /cancelar/i);
  assert.equal(await vista.getByRole('note').getByRole('link').getAttribute('href'), '#soporte?pagos');
  for (const nombre of ['VANTS PRO', 'VANTS CREATOR']) {
    const comprar = plan(nombre).getByRole('link', { name: 'Entrar para comprar' });
    assert.equal(await comprar.getAttribute('href'), '/entrar?volver=%2F%23planes', nombre);
  }
});

test('el plan Gratis se elige: queda marcado y se pasa a los torneos, sin pagar nada', async (t) => {
  await t.test('con sesión', async (t2) => {
    const { page, plan, estado, errores } = await preparar(t2, { sesion: true });
    await page.locator('[data-tuyo]').getByText('Gratis', { exact: true }).waitFor();
    assert.equal(await plan('Gratis').getByText('Tu plan', { exact: true }).count(), 0, 'todavía no lo ha elegido');
    await plan('Gratis').getByRole('button', { name: 'Elegir Gratis' }).click();
    await plan('Gratis').getByText('Tu plan', { exact: true }).waitFor();
    const torneos = plan('Gratis').getByRole('link', { name: 'Ver torneos' });
    assert.equal(await torneos.getAttribute('href'), '#torneos');
    assert.equal(await torneos.evaluate((a) => a === document.activeElement), true, 'el foco sigue en el mismo sitio');
    assert.equal(await plan('VANTS PRO').getByRole('button').count(), 2, 'los de pago se siguen pudiendo comprar');
    await page.reload();
    await plan('Gratis').getByText('Tu plan', { exact: true }).waitFor();
    assert.deepEqual(estado.pedidos, []);
    assert.deepEqual(errores, []);
  });
  await t.test('sin sesión se entra y al volver ya está elegido', async (t2) => {
    const { plan } = await preparar(t2);
    assert.equal(await plan('Gratis').getByRole('link', { name: 'Elegir Gratis' }).getAttribute('href'), '/entrar?volver=%2F%23planes%3Fgratis');
    const { page, plan: otro } = await preparar(t2, { sesion: true, ruta: 'planes?gratis' });
    await otro('Gratis').getByText('Tu plan', { exact: true }).waitFor();
    assert.equal(new URL(page.url()).hash, '#planes');
  });
});

test('no queda nada del pase: ni los tickets y pases de ejemplo de la barra lateral ni su página', async (t) => {
  const { page, vista } = await preparar(t, { sesion: true });
  await vista.locator('[data-tuyo]').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Tickets y pases' }).count(), 0);
  await page.evaluate(() => (location.hash = 'pases'));
  await page.waitForURL((u) => u.hash === '#planes');
});

test('comprar lleva al pago de Stripe con el plan y el periodo elegidos', async (t) => {
  const { page, plan, estado } = await preparar(t, { sesion: true });
  await page.route('https://checkout.stripe.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<h1>Stripe</h1>' }));
  await page.locator('[data-tuyo]').waitFor();
  assert.deepEqual(await plan('VANTS PRO').getByRole('button').allInnerTexts(), ['4,99 € al mes', '39,99 € al año']);
  await plan('VANTS CREATOR').getByRole('button', { name: '79,99 € al año' }).click();
  await page.waitForURL('https://checkout.stripe.com/**');
  assert.deepEqual(estado.pedidos.map((p) => [p.plan, p.period]), [['creator', 'yr']]);
});

test('si el pago no se puede abrir se dice, no se cobra y se puede repetir', async (t) => {
  const { page, plan, estado, vista } = await preparar(t, { sesion: true });
  await page.locator('[data-tuyo]').waitFor();
  estado.cobroCaido = true;
  const boton = plan('VANTS PRO').getByRole('button', { name: 'al mes' });
  await boton.click();
  await vista.getByText('No se ha podido abrir el pago').waitFor();
  assert.ok(await boton.isEnabled());
  assert.equal(new URL(page.url()).hash, '#planes');
});

test('con sesión marca tu plan y hasta cuándo', async (t) => {
  const { vista, plan } = await preparar(t, {
    sesion: true,
    membresia: { plan: 'pro', planes: ['pro'], origen: 'purchase', caduca: '2027-01-20T12:00:00.000Z', periodo: 'mo', activo: true },
  });
  await plan('VANTS PRO').getByText('Tu plan', { exact: true }).waitFor();
  assert.equal(await vista.getByText('Tu plan', { exact: true }).count(), 1);
  assert.match(await vista.locator('[data-tuyo]').innerText(), /VANTS PRO.*20 ene 2027/s);
  assert.equal(await vista.locator('.va-pl-plan .va-btn').count(), 0, 'con un plan de pago no se compra otro encima ni se elige Gratis: se cancela por soporte');
  assert.match(await vista.locator('[data-tuyo]').innerText(), /cambiar de plan o cancelar/i);
});

test('quien dirige VANTS ya lo tiene todo, y si el plan no se puede leer se dice', async (t) => {
  await t.test('acceso total', async (t2) => {
    const { vista } = await preparar(t2, { sesion: true, membresia: { plan: 'socio', planes: ['socio'], origen: 'owner', caduca: null, activo: true, todos: true } });
    await vista.locator('[data-tuyo]').getByText('acceso total', { exact: false }).waitFor();
    assert.equal(await vista.getByText('Tu plan', { exact: true }).count(), 0);
    assert.equal(await vista.locator('.va-pl-plan .va-btn').count(), 0, 'no tiene nada que comprar');
  });
  await t.test('sin respuesta', async (t2) => {
    const { vista, estado, page } = await preparar(t2, { ruta: 'inicio', sesion: true });
    estado.caido = true;
    await page.evaluate(() => (location.hash = 'planes'));
    const aviso = page.locator('#va-page[data-route="planes"] [data-tuyo]');
    await aviso.getByText('No se ha podido comprobar tu plan').waitFor();
    assert.equal(await page.locator('.va-pl-plan').count(), 3, 'los planes se ven igual');
    assert.ok(vista);
  });
});

test('la vuelta de un pago dice qué ha pasado y no se repite al recargar', async (t) => {
  const { page, vista, estado } = await preparar(t, { sesion: true, ruta: 'planes?pago=cancelado' });
  await vista.getByText('No se ha cobrado nada').waitFor();
  assert.equal(new URL(page.url()).hash, '#planes');
  // La segunda dirección llega con el corte entre secciones a medias: se pinta una sola vez, la última.
  await page.evaluate(async () => {
    const cambio = new Promise((r) => addEventListener('hashchange', r, { once: true }));
    location.hash = 'inicio';
    await cambio;
    location.hash = 'planes?pago=hecho';
  });
  await page.locator('#va-page[data-route="planes"]').getByText('Pago recibido').waitFor();
  // Stripe avisa a VANTS unos segundos después: el plan aparece sin recargar.
  await page.locator('[data-tuyo]').getByText('Gratis', { exact: true }).waitFor();
  estado.membresia = { plan: 'pro', planes: ['pro'], origen: 'purchase', caduca: '2027-01-20T12:00:00.000Z', periodo: 'mo', activo: true };
  await page.locator('[data-tuyo]').getByText('VANTS PRO').waitFor();
});

test('Plan y pagos enseña tu plan y tus compras de verdad', async (t) => {
  const { vista, page } = await preparar(t, {
    sesion: true,
    ruta: 'configuracion/plan',
    membresia: { plan: 'pro', planes: ['pro'], origen: 'purchase', caduca: '2026-12-29 12:00:00', periodo: 'mo', activo: true },
    pagos: [{ concepto: 'plan_pro', plan: 'pro', importe_cents: 499, moneda: 'EUR', estado: 'paid', fecha: '2026-12-20T10:00:00Z' }],
  });
  await vista.locator('[data-plan]').getByText('VANTS PRO').waitFor();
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
