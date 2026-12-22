// Soporte dentro de Arena (#soporte): consultas al equipo de VANTS, las tuyas con su estado, y ayuda rápida.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { montarSoporte } from './helpers/soporte-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan' };

async function preparar(t, { sesion = true, ruta = '/#soporte', movil = false, inicial } = {}) {
  const int = crearIntFalso();
  const estado = montarSoporte(int, inicial);
  const e = await crearEntorno({ int });
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/ui/vants-emblema-v.png', { cookie: sesion ? int.crearSesion(JHOAN) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + ruta);
  const vista = page.locator('#va-page[data-route="soporte"]');
  await vista.getByRole('heading', { name: 'Soporte', level: 1 }).waitFor();
  await page.waitForFunction(() => [...document.styleSheets].some((s) => s.href?.endsWith('/arena/interfaz.css')));
  return { e, page, vista, estado, errores };
}

test('enviar una consulta: llega al equipo, da su número y sale en la lista', async (t) => {
  const { page, vista, estado, errores } = await preparar(t);
  await vista.getByText('Aún no has enviado ninguna consulta').waitFor();
  const enviar = vista.getByRole('button', { name: 'Enviar consulta' });
  await vista.getByRole('radio', { name: /Torneos y equipos/ }).check();
  await vista.getByRole('textbox', { name: 'Asunto' }).fill('No sale mi equipo');
  await vista.getByRole('textbox', { name: 'Cuéntanos qué pasa' }).fill('Me apunté ayer y <b>no</b> aparece en la lista.');
  await enviar.click();
  await vista.getByRole('status').filter({ hasText: 'Consulta VNT-100001 enviada' }).waitFor();
  assert.deepEqual(estado.enviadas, [{ categoria: 'Torneos y equipos', asunto: 'No sale mi equipo', mensaje: 'Me apunté ayer y <b>no</b> aparece en la lista.' }]);
  const mia = vista.locator('[data-consultas] li');
  await mia.waitFor();
  assert.match(await mia.innerText(), /No sale mi equipo[\s\S]*VNT-100001[\s\S]*Recibida|Recibida[\s\S]*No sale mi equipo[\s\S]*VNT-100001/);
  await mia.getByText('No sale mi equipo').click();
  assert.match(await mia.innerText(), /<b>no<\/b> aparece/, 'el texto se enseña tal cual, sin interpretarlo');
  assert.equal(await vista.getByRole('textbox', { name: 'Asunto' }).inputValue(), '', 'el formulario queda listo para otra');
  assert.equal(await page.locator('#va-page, #va-pie').locator('a[href$="/soporte"]').count(), 0, 'nada lleva a la web anterior');
  assert.deepEqual(errores, []);
});

test('lo que falta se dice en su campo, y si falla el envío no se pierde lo escrito', async (t) => {
  const { vista, estado } = await preparar(t);
  const asunto = vista.getByRole('textbox', { name: 'Asunto' });
  const mensaje = vista.getByRole('textbox', { name: 'Cuéntanos qué pasa' });
  const enviar = vista.getByRole('button', { name: 'Enviar consulta' });
  await enviar.click();
  await vista.getByRole('alert').filter({ hasText: 'Elige sobre qué es tu consulta' }).waitFor();
  await vista.getByRole('radio', { name: /Planes y pagos/ }).check();
  await enviar.click();
  await vista.getByRole('alert').filter({ hasText: 'Escribe un asunto' }).waitFor();
  assert.equal(await asunto.evaluate((c) => c === document.activeElement), true);
  await asunto.fill('Cobro doble');
  await mensaje.fill('corto');
  await enviar.click();
  await vista.getByRole('alert').filter({ hasText: 'Cuéntanos un poco más' }).waitFor();
  assert.deepEqual(estado.enviadas, []);

  await mensaje.fill('Me han cobrado dos veces el mismo mes.');
  estado.rechazo = ['demasiadas_consultas', 429];
  await enviar.click();
  await vista.getByRole('alert').filter({ hasText: /5 consultas en un día[\s\S]*Discord/ }).waitFor();
  assert.equal(await mensaje.inputValue(), 'Me han cobrado dos veces el mismo mes.');
});

test('si se pierde la respuesta, la lista dice si la consulta llegó', async (t) => {
  const { page, vista, estado } = await preparar(t);
  await page.route('**/api/arena/soporte/enviar', async (r) => {
    await r.fetch();
    await r.abort();
  });
  await vista.getByRole('radio', { name: /Otro/ }).check();
  await vista.getByRole('textbox', { name: 'Asunto' }).fill('Una idea');
  await vista.getByRole('textbox', { name: 'Cuéntanos qué pasa' }).fill('Un modo nuevo de tres contra tres.');
  await vista.getByRole('button', { name: 'Enviar consulta' }).click();
  await vista.getByRole('alert').filter({ hasText: /Mira si sale en «Tus consultas»/ }).waitFor();
  await vista.locator('[data-consultas] li').getByText('Una idea').waitFor();
  assert.equal(estado.enviadas.length, 1);
});

test('tus consultas salen con su estado; si no se pueden leer se dice y se reintenta', async (t) => {
  const consulta = (n, estado) => ({ id: 'VNT-20000' + n, categoria: 'Otro', asunto: 'Consulta ' + n, mensaje: 'Texto de la consulta.', estado, creado: '2026-12-20T10:00:00Z' });
  const { vista, estado } = await preparar(t, { inicial: { caido: true, consultas: [consulta(1, 'en_revision'), consulta(2, 'resuelta')] } });
  await vista.getByText('No se han podido leer tus consultas').waitFor();
  estado.caido = false;
  await vista.getByRole('button', { name: 'Reintentar' }).click();
  await vista.locator('[data-consultas] li').nth(1).waitFor();
  assert.deepEqual(await vista.locator('[data-consultas] .va-chip').allInnerTexts(), ['En revisión', 'Resuelta']);
});

test('sin sesión: entrar y volver, o escribir por correo o Discord si no se puede entrar', async (t) => {
  const { vista, errores } = await preparar(t, { sesion: false });
  assert.equal(await vista.getByRole('link', { name: 'Entra para enviar tu consulta' }).getAttribute('href'), '/entrar?volver=%2F%23soporte');
  assert.equal(await vista.locator('form').count(), 0);
  assert.equal(await vista.getByRole('link', { name: 'soporte@vants.cc' }).getAttribute('href'), 'mailto:soporte@vants.cc');
  assert.equal(await vista.getByRole('link', { name: 'Discord de VANTS' }).getAttribute('href'), 'https://discord.gg/7HdrQffZUj');
  // La ayuda rápida lleva a secciones de la web nueva.
  const hrefs = await vista.locator('[data-ayuda] a').evaluateAll((l) => l.map((a) => a.getAttribute('href')));
  assert.ok(hrefs.length >= 6);
  for (const h of hrefs) assert.match(h, /^(#[a-z]|\/(riot|privacidad)$)/, h);
  assert.deepEqual(errores, []);
});

test('se llega con el tema elegido: disputas desde el menú y tus datos desde Seguridad', async (t) => {
  const { e, page, vista } = await preparar(t, { ruta: '/#reportes' });
  const elegida = () => vista.locator('input[name="categoria"]:checked').inputValue();
  await vista.locator('input[name="categoria"]:checked').waitFor({ state: 'attached' });
  assert.equal(await elegida(), 'Reportar jugador');
  await page.locator('button.profile, button.feiss').first().click();
  const menu = page.locator('#va-account');
  assert.equal(await menu.getByRole('link', { name: 'Disputas' }).getAttribute('href'), '#soporte?disputa');
  assert.equal(await menu.getByRole('link', { name: 'Soporte' }).getAttribute('href'), '#soporte');
  await page.keyboard.press('Escape');
  await page.goto(baseNavegador(e) + '/#configuracion/seguridad');
  await page.locator('#va-page').getByRole('link', { name: 'Soporte' }).click();
  await vista.locator('input[name="categoria"]:checked').waitFor({ state: 'attached' });
  assert.equal(await elegida(), 'Cuenta y acceso');
});

test('en el móvil todo cabe a lo ancho', async (t) => {
  const { page, vista } = await preparar(t, { movil: true });
  await vista.getByRole('button', { name: 'Enviar consulta' }).waitFor();
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  for (const c of await vista.locator('input[type="text"], input[name="asunto"], textarea, button').all()) {
    const caja = await c.boundingBox();
    if (caja) assert.ok(caja.x >= 0 && caja.x + caja.width <= 390, JSON.stringify(caja));
  }
});
