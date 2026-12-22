// «Mis equipos» dentro de Arena (#equipos?mios): crear un equipo, unirse con un código o un enlace y llevar el
// tuyo (invitar, código nuevo, logo, retirar jugadores, salir o disolver) sin pasar por la web anterior.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { montarEquipos } from './helpers/equipos-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const RUNA = { sub: 'google-oauth2|333', name: 'Runa' };
const KAIRO = { sub: 'vants|kairo', name: 'Kairo' };
const NIKA = { sub: 'google-oauth2|555', name: 'Nika' };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

const equipo = (cambios = {}) => ({
  slug: 'los-prueba', nombre: '<b>Los Prueba</b>', tag: 'LP', juego: 'cs2', region: 'LATAM', codigo: 'ABCD2345',
  logo_url: 'https://int.vants.cc/equipos/logo/los-prueba?v=abc1',
  miembros: [
    { sub: RUNA.sub, nick: 'Runa', rol: 'capitan', unido: '2026-11-01 10:00:00' },
    { sub: KAIRO.sub, nick: 'Kairo', rol: 'jugador', unido: '2026-11-02 10:00:00' },
  ],
  ...cambios,
});

async function preparar(t, { sesion = RUNA, ruta = '/#equipos?mios', movil = false, equipos = [equipo()], antes } = {}) {
  const int = crearIntFalso();
  const estado = montarEquipos(int, { equipos, ficha: { Kairo: { nivel: 7, elo: 1650 } } });
  antes?.(int, estado);
  const e = await crearEntorno({ int });
  t.after(() => e.dispose());
  const { page, browser, context } = await abrir(e, '/', { cookie: sesion ? int.crearSesion(sesion) : undefined });
  t.after(() => browser.close());
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseNavegador(e) });
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.locator(`html[data-va-sesion="${sesion ? 'si' : 'no'}"]`).waitFor({ state: 'attached' });
  await page.goto(baseNavegador(e) + ruta);
  const vista = page.locator('#va-page[data-route="equipos"]');
  if (ruta.startsWith('/#equipos')) await vista.waitFor();
  return { e, int, estado, page, vista, errores };
}
const boton = (p, name) => p.getByRole('button', { name, exact: true });
const texto = async (loc) => (await loc.innerText()).replace(/\s+/g, ' ').trim();
const portapapeles = (page) => page.evaluate(() => navigator.clipboard.readText());
const hecho = (estado, ruta) => estado.pedidas.filter(([m, p]) => m === 'POST' && p === ruta).map(([, , cuerpo]) => cuerpo);

test('el capitán lleva su equipo sin salir de Arena', async (t) => {
  const { e, estado, page, vista, errores } = await preparar(t);
  assert.equal(await vista.getByRole('tab', { name: 'Mis equipos' }).getAttribute('aria-selected'), 'true', '#equipos?mios abre la pestaña');
  const ficha = vista.locator('.va-me-equipo');
  await ficha.first().waitFor();
  assert.equal(await ficha.count(), 1);
  assert.match(await texto(ficha), /<b>Los Prueba<\/b> LP CS2 · LATAM Capitán/i, 'el nombre se escapa');
  assert.equal(await ficha.locator('.va-me-logo img').getAttribute('src'), '/int/equipos/logo/los-prueba?v=abc1');
  assert.equal(await vista.locator('a[href*="/mi-equipo"]').count(), 0, 'nada lleva a la web anterior');

  await t.test('invitar: copiar el código y el enlace, y cambiar el código', async () => {
    assert.equal(await ficha.locator('.va-me-codigo').innerText(), 'ABCD2345');
    await boton(ficha, 'Copiar código').click();
    await ficha.getByRole('status').filter({ hasText: 'Código copiado' }).waitFor();
    assert.equal(await portapapeles(page), 'ABCD2345');
    await boton(ficha, 'Copiar enlace').click();
    await ficha.getByRole('status').filter({ hasText: 'Enlace copiado' }).waitFor();
    assert.equal(await portapapeles(page), baseNavegador(e) + '/#equipos?codigo=ABCD2345');

    await boton(ficha, 'Cambiar código').click();
    const dialogo = page.locator('dialog[open]');
    assert.match(await texto(dialogo), /dejan de servir/i);
    await boton(dialogo, 'Cancelar').click();
    assert.equal(hecho(estado, '/equipos/codigo').length, 0, 'cancelar no cambia nada');
    await boton(ficha, 'Cambiar código').click();
    await boton(page.locator('dialog[open]'), 'Cambiar código').click();
    await ficha.locator('.va-me-codigo', { hasText: 'NUEVO001' }).waitFor();
    assert.equal(await page.locator('dialog[open]').count(), 0);
  });

  await t.test('el logo se recorta en el navegador y se puede quitar', async () => {
    const elegir = ficha.getByLabel('Cambiar logo');
    await elegir.setInputFiles({ name: 'roto.png', mimeType: 'image/png', buffer: Buffer.from('no es una imagen') });
    await ficha.getByRole('alert').filter({ hasText: 'No se pudo leer esa imagen' }).waitFor();
    assert.equal(hecho(estado, '/equipos/logo').length, 0);
    await elegir.setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
    await ficha.locator('.va-me-logo img:not([src$="v=abc1"])').waitFor();
    assert.match(hecho(estado, '/equipos/logo')[0].imagen, /^data:image\/webp;base64,/);
    await boton(ficha, 'Quitar logo').click();
    await ficha.locator('.va-me-logo img').waitFor({ state: 'detached' });
    assert.match(await texto(ficha.locator('.va-me-logo')), /LP/);
  });

  await t.test('retirar a un jugador pide confirmación', async () => {
    const plantilla = ficha.locator('.va-me-plantilla > li');
    assert.equal(await plantilla.count(), 2);
    assert.match(await texto(plantilla.nth(0)), /Runa.*Tú.*Capitán/i);
    assert.match(await texto(plantilla.nth(1)), /Nivel 7.*Kairo.*Jugador/i);
    assert.equal(await ficha.getByRole('button', { name: /^Retirar a/ }).count(), 1, 'a ti no te puedes retirar');
    await boton(ficha, 'Retirar a Kairo').click();
    const dialogo = page.locator('dialog[open]');
    assert.match(await texto(dialogo), /Kairo/);
    await boton(dialogo, 'Retirar').click();
    await plantilla.nth(1).waitFor({ state: 'detached' });
    assert.deepEqual(estado.avisos, [KAIRO.sub]);
  });

  await t.test('disolver el equipo pide escribir su etiqueta, porque lo borra', async () => {
    assert.equal(await boton(ficha, 'Salir del equipo').count(), 0, 'eres el único: salir es disolver');
    await boton(ficha, 'Disolver equipo').click();
    const dialogo = page.locator('dialog[open]');
    assert.match(await texto(dialogo), /se borra para siempre/i);
    const confirmar = boton(dialogo, 'Disolver equipo');
    assert.equal(await confirmar.isDisabled(), true);
    await dialogo.getByLabel(/Escribe LP/).fill('otra');
    assert.equal(await confirmar.isDisabled(), true);
    await dialogo.getByLabel(/Escribe LP/).fill('lp');
    await confirmar.click();
    await vista.getByText('Todavía no tienes equipo').waitFor();
    assert.deepEqual(estado.equipos, []);
    // El perfil lo sabe sin recargar la página.
    await page.evaluate(() => { location.hash = '#perfil'; });
    await page.locator('#va-page .va-pf-bloque[data-bloque="equipos"]').getByText('Aún no estás en ningún equipo').waitFor();
  });
  assert.doesNotMatch(await page.content(), /google-oauth2\||vants\|kairo/, 'nunca llega al navegador el identificador de otro jugador');
  assert.deepEqual(errores, []);
});

test('crear un equipo desde la cabecera', async (t) => {
  const { estado, page, vista, errores } = await preparar(t, { sesion: NIKA, ruta: '/#equipos' });
  await boton(vista, 'Crear equipo').first().click();
  const dialogo = page.locator('dialog[open]');
  const juegos = await dialogo.getByLabel('Juego').locator('option').allTextContents();
  assert.equal(juegos.length, 11);
  assert.equal(juegos[0], 'CS2');
  await dialogo.getByLabel('Nombre del equipo').fill('<b>los prueba</b>');
  await dialogo.getByLabel('Etiqueta').fill('nka');
  await boton(dialogo, 'Crear equipo').click();
  await dialogo.getByRole('alert').filter({ hasText: 'Ya hay un equipo con ese nombre' }).waitFor();
  await dialogo.getByLabel('Nombre del equipo').fill('Nika Squad');
  await dialogo.getByLabel('Juego').selectOption('valorant');
  await boton(dialogo, 'Crear equipo').click();
  const ficha = vista.locator('.va-me-equipo');
  await ficha.first().waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.equal(await vista.getByRole('tab', { name: 'Mis equipos' }).getAttribute('aria-selected'), 'true');
  assert.match(await texto(ficha), /Nika Squad NKA VALORANT · LATAM Capitán/i);
  assert.equal(await ficha.locator('.va-me-codigo').innerText(), 'NUEVO001');
  assert.deepEqual(hecho(estado, '/equipos').at(-1), { nombre: 'Nika Squad', tag: 'NKA', juego: 'valorant', region: 'LATAM' });
  assert.deepEqual(errores, []);
});

test('al volver atrás con un diálogo abierto, se cierra y la dirección es la de la otra sección', async (t) => {
  const { e, page } = await preparar(t, { ruta: '/#ranking' });
  // Con Arena ya en marcha: si se cambia de dirección mientras arranca, la vista se pinta dos veces.
  await page.locator('#va-page[data-route="ranking"]').waitFor();
  await page.goto(baseNavegador(e) + '/#equipos?crear');
  const d = page.getByRole('dialog', { name: 'Crear equipo' });
  await d.waitFor();
  await page.goBack();
  await d.waitFor({ state: 'detached' });
  await page.locator('#va-page[data-route="ranking"]').waitFor();
  assert.equal(new URL(page.url()).hash, '#ranking');
  // Cerrarlo e irse enseguida tampoco cambia la dirección a la que se va.
  await page.goForward();
  await d.waitFor();
  await d.evaluate((el) => {
    el.close();
    location.hash = 'torneos';
  });
  await page.locator('#va-page[data-route="torneos"]').waitFor();
  assert.equal(new URL(page.url()).hash, '#torneos');
  // Ni volver a entrar antes de que el navegador avise de que el diálogo se ha cerrado (el aviso llega un poco después).
  await page.goto(baseNavegador(e) + '/#equipos?crear');
  await d.waitFor();
  await d.evaluate((el) => new Promise((listo) => {
    el.addEventListener('close', () => setTimeout(listo));
    addEventListener('hashchange', () => history.replaceState(null, '', '#equipos?crear'), { once: true });
    history.back();
  }));
  assert.equal(new URL(page.url()).hash, '#equipos?crear');
});

test('un enlace de invitación abre el código escrito y no te mete solo', async (t) => {
  const { estado, page, vista, errores } = await preparar(t, { sesion: NIKA, ruta: '/#equipos?codigo=abcd2345' });
  const dialogo = page.locator('dialog[open]');
  await dialogo.waitFor();
  assert.equal(await dialogo.getByLabel('Código de invitación').inputValue(), 'ABCD2345');
  assert.equal(hecho(estado, '/equipos/unirse').length, 0, 'hace falta pulsar Unirme');
  await boton(dialogo, 'Unirme').click();
  const ficha = vista.locator('.va-me-equipo');
  await ficha.first().waitFor();
  await page.waitForFunction(() => location.hash === '#equipos?mios'); // al recargar no vuelve a pedir el código
  assert.match(await texto(ficha), /Jugador/i);
  assert.equal(await ficha.locator('.va-me-codigo').count(), 0, 'el código solo lo ve el capitán');
  assert.equal(await ficha.getByRole('button', { name: /^Retirar a|Cambiar código|Quitar logo/ }).count(), 0);
  await boton(ficha, 'Salir del equipo').click();
  await boton(page.locator('dialog[open]'), 'Salir del equipo').click();
  await vista.getByText('Todavía no tienes equipo').waitFor();
  assert.deepEqual(estado.equipos[0].miembros.map((m) => m.nick), ['Runa', 'Kairo']);

  await boton(vista, 'Unirme con un código').click();
  await page.locator('dialog[open]').getByLabel('Código de invitación').fill('ZZZZ9999');
  await boton(page.locator('dialog[open]'), 'Unirme').click();
  await page.locator('dialog[open]').getByRole('alert').filter({ hasText: 'Ese código no existe' }).waitFor();
  assert.deepEqual(errores, []);
});

test('sin cuenta, la invitación sobrevive al inicio de sesión', async (t) => {
  const { int, page, vista, errores } = await preparar(t, { sesion: null, ruta: '/#equipos?codigo=ABCD2345' });
  await vista.getByText('Te han invitado a un equipo').waitFor();
  const entrar = vista.getByRole('link', { name: 'Entrar para unirme' });
  assert.equal(await entrar.getAttribute('href'), '/entrar?volver=' + encodeURIComponent('/#equipos?codigo=ABCD2345'));
  assert.equal(await vista.getByRole('link', { name: 'Crear equipo' }).first().getAttribute('href'), '/entrar?volver=' + encodeURIComponent('/#equipos?crear'));
  await entrar.click();
  await page.fill('form#email input[type="email"]', 'nika@correo.test');
  await page.click('form#email button[type="submit"]');
  await page.fill('form#codigo input[name="code"]', int.otp.get('nika@correo.test') ?? '123456');
  await page.click('form#codigo button[type="submit"]');
  await page.waitForURL((u) => new URL(u).hash === '#equipos?codigo=ABCD2345');
  assert.equal(await page.locator('dialog[open]').getByLabel('Código de invitación').inputValue(), 'ABCD2345');
  assert.deepEqual(errores, []);
});

test('si algo falla se dice y se puede reintentar; la sesión se renueva sola', async (t) => {
  // El acceso dura 61 s y el módulo lo renueva cuando le quedan menos de 60: al segundo ya hay que renovarlo.
  const { int, estado, page, vista, errores } = await preparar(t, { antes: (int, estado) => { int.duracion = 61; estado.falla = (p) => p === '/mis-equipos'; } });
  const alerta = vista.getByRole('alert');
  await alerta.filter({ hasText: 'No se pudieron cargar tus equipos' }).waitFor();
  estado.falla = null;
  await page.waitForTimeout(1200);
  const antes = int.refreshes;
  await boton(vista, 'Reintentar').click();
  const ficha = vista.locator('.va-me-equipo');
  await ficha.waitFor();
  assert.equal(int.refreshes, antes + 1, 'renueva el acceso caducado en vez de fallar');
  assert.equal(int.revocaciones, 0);

  estado.falla = (p) => p === '/equipos/codigo';
  await boton(ficha, 'Cambiar código').click();
  const dialogo = page.locator('dialog[open]');
  await boton(dialogo, 'Cambiar código').click();
  await dialogo.getByRole('alert').filter({ hasText: 'Inténtalo de nuevo' }).waitFor();
  assert.equal(await ficha.locator('.va-me-codigo').innerText(), 'ABCD2345');
  assert.deepEqual(errores, []);
});

test('en el móvil nada se sale', async (t) => {
  const { page, vista } = await preparar(t, { movil: true, equipos: [equipo({ nombre: 'EquipoConUnNombreLarguisimoSin32' })] });
  await vista.locator('.va-me-equipo').waitFor();
  assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= 390));
  await boton(vista, 'Crear equipo').first().click();
  const caja = await page.locator('dialog[open]').boundingBox();
  assert.ok(caja.x >= 0 && caja.x + caja.width <= 390, 'el formulario cabe');
});
