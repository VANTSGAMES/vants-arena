// Cómo se ven y qué hacen en el navegador las páginas públicas (textos legales, VANTS PC, Riot y Marcas).
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

async function preparar(t, { movil = false } = {}) {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/ui/vants-emblema-v.png');
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  const ir = async (ruta) => {
    await page.goto(baseNavegador(e) + ruta);
    await page.locator('footer#va-pie').waitFor();
  };
  return { page, ir, errores };
}

test('tienen la cabecera y el pie de VANTS y caben en el ordenador y en el móvil', async (t) => {
  for (const movil of [false, true]) {
    const { page, ir, errores } = await preparar(t, { movil });
    for (const ruta of ['/terminos', '/privacidad', '/eula', '/descargas', '/riot', '/marcas']) {
      await ir(ruta);
      assert.ok(await page.locator('h1').isVisible(), ruta);
      const cabecera = page.locator('header');
      assert.equal(await cabecera.getByRole('link', { name: 'VANTS, ir al inicio' }).getAttribute('href'), '/');
      assert.ok(await cabecera.getByRole('link', { name: 'Abrir VANTS' }).isVisible(), ruta);
      assert.equal(await cabecera.getByRole('link', { name: 'Torneos', exact: true }).isVisible(), !movil, ruta);
      assert.ok(await page.locator('footer#va-pie').getByRole('link', { name: 'Privacidad' }).isVisible(), ruta);
      assert.equal(await page.getByText('algunos datos son de ejemplo').count(), 0, ruta);
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(ancho <= (movil ? 390 : 1440), `${ruta} mide ${ancho}`);
    }
    assert.deepEqual(errores, []);
  }
});

test('el índice de un texto legal lleva a su sección', async (t) => {
  const { page, ir } = await preparar(t);
  await ir('/terminos');
  await page.getByRole('navigation', { name: 'Índice' }).getByRole('link', { name: /Torneos, premios/i }).click();
  await page.waitForFunction(() => {
    const { top } = document.querySelector('#s4').getBoundingClientRect();
    return top >= 60 && top < 300;
  });
});

test('el pie de Arena abre estas páginas y desde ellas se vuelve a Arena', async (t) => {
  const { page, ir, errores } = await preparar(t);
  await ir('/');
  await page.locator('#va-pie').getByRole('link', { name: 'VANTS PC' }).click();
  await page.getByRole('heading', { name: 'VANTS PC', level: 1 }).waitFor();
  await page.locator('header').getByRole('link', { name: 'Torneos', exact: true }).click();
  await page.locator('#va-page[data-route="torneos"]').waitFor();
  assert.deepEqual(errores, []);
});

test('Marcas: la propuesta se envía al equipo y dice su número; si algo no vale, se dice y no se pierde', async (t) => {
  const { page, ir, errores } = await preparar(t);
  const enviadas = [];
  let respuesta = [400, { ok: false, error: 'email_invalido' }];
  await page.route('**/int/marcas', (r) => {
    enviadas.push(r.request().postDataJSON());
    return r.fulfill({ status: respuesta[0], contentType: 'application/json', body: JSON.stringify(respuesta[1]) });
  });
  await ir('/marcas');
  await page.getByRole('link', { name: 'Elegir Oro' }).click();
  const form = page.locator('form');
  assert.equal(await form.getByLabel('Nivel que te interesa').inputValue(), 'Oro');
  await form.getByRole('button', { name: 'Enviar propuesta' }).click();
  assert.equal(enviadas.length, 0, 'faltan campos: no se envía');
  await form.getByLabel('Empresa o marca').fill('Marca de prueba');
  await form.getByLabel('Tu nombre').fill('Ana');
  await form.getByLabel('Correo').fill('ana@marca.example');
  await form.getByLabel('Web (opcional)').fill('marca.example');
  await form.getByLabel('Tu propuesta').fill('Queremos patrocinar una copa de CS2 en enero.');
  await form.getByRole('button', { name: 'Enviar propuesta' }).click();
  await form.getByRole('alert').filter({ hasText: 'Ese correo no parece válido' }).waitFor();
  assert.equal(await form.getByLabel('Empresa o marca').inputValue(), 'Marca de prueba');
  respuesta = [200, { ok: true, id: 'MRC-123456' }];
  await form.getByRole('button', { name: 'Enviar propuesta' }).click();
  await page.getByRole('status').filter({ hasText: 'MRC-123456' }).waitFor();
  const { abierto, ...datos } = enviadas.at(-1);
  assert.ok(Number.isFinite(abierto), 'el servicio pide cuándo se abrió el formulario');
  assert.deepEqual(datos, { empresa: 'Marca de prueba', contacto: 'Ana', email: 'ana@marca.example', web: 'marca.example', tipo: 'Patrocinio', nivel: 'Oro',
    mensaje: 'Queremos patrocinar una copa de CS2 en enero.', sitio: '' });
  assert.deepEqual(errores, []);
});
