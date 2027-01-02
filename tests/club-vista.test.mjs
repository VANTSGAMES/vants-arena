// Flujos públicos del club. Sin inscribir jugadores, guardar respuestas ni contactar con marcas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

async function visita(t, ruta) {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/#' + ruta);
  t.after(() => browser.close());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(8000);
  const errores = [];
  page.on('pageerror', err => errores.push(err.message));
  t.after(() => assert.deepEqual(errores, []));
  return { page, ir: ruta => page.goto(baseNavegador(e) + '/#' + ruta) };
}

test('portada del club, puesto elegido y consulta de la Open Cup', async t => {
  const { page, ir } = await visita(t, 'inicio');
  const hero = page.locator('#va-page .hero');
  await hero.getByRole('button', { name: 'Open Cup de CS2' }).click();
  await hero.getByRole('link', { name: 'Ver la copa' }).click();
  await page.getByRole('link', { name: 'Proponer horario' }).click();
  await page.locator('#squad').selectOption({ label: 'Cinco titulares' });
  await page.locator('#matchday').selectOption({ label: 'Sábado' });
  await page.locator('#matchtime').fill('19:00');
  assert.equal(await page.locator('#copytime').isDisabled(), true);
  await page.locator('#channel').selectOption({ label: 'Instagram' });
  assert.match(await page.locator('#answer').innerText(), /Cinco titulares · Sábado · 19:00 \(Caracas\) · Instagram/);
  assert.equal(await page.locator('#draw .match').count(), 7);
  await ir('cuadro');
  await page.locator('#cuadro').waitFor();
  assert.equal(await page.locator('#matchday').inputValue(), 'Sábado');
  assert.doesNotMatch(await page.locator('main').innerText(), /Overskill|Sala 5v5|PvP/i);
  await ir('equipo');
  await page.locator('#equipo').getByRole('button', { name: 'Centinela' }).click();
  assert.equal(await page.locator('#equipo .btn').first().getAttribute('href'), '#plantilla?prueba&puesto=centinela');
  await ir('torneos');
  await page.locator('#va-page[data-route="torneos"] a[href="#copa"]').first().waitFor();
});

test('paquetes por edición, consulta editable y formulario oficial sin envío automático', async t => {
  const { page, ir } = await visita(t, 'propuesta');
  let envios = 0;
  await page.route('**/int/marcas', r => { envios++; return r.abort(); });
  for (const [key, precio] of [['web', 'US$100'], ['copa', 'US$250'], ['campana', 'US$500']]) {
    await page.locator('[data-pkg="' + key + '"]').click();
    assert.equal(await page.locator('#amount').innerText(), precio);
    assert.ok((await page.locator('#brief').textContent()).includes(precio));
  }
  await page.locator('#destination').fill('invalida');
  assert.ok(await page.locator('#copybrief').isDisabled());
  await page.locator('#destination').fill('ejemplo.test/copa');
  const texto = await page.locator('#brief').textContent();
  await ir('consulta');
  await page.locator('#abrirMarca').click();
  await page.waitForURL('**/marcas#contacto');
  const mensaje = page.locator('textarea[name="mensaje"]');
  await page.waitForFunction(() => document.querySelector('textarea[name="mensaje"]')?.value.includes('US$500'));
  assert.equal(await mensaje.inputValue(), texto);
  assert.equal(await page.locator('[name="tipo"]').inputValue(), 'Patrocinio');
  assert.equal(envios, 0);
});
