// La cáscara de la web es de VANTS: cabecera arriba con tres zonas (Equipo, Compite y Gana) y, debajo, las
// páginas de la zona en la que estás. No queda nada de la maqueta con la que empezó.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const jugador = { sub: 'google-oauth2|111', name: 'Nombre de acceso' };
const raiz = (ruta) => new URL('../' + ruta, import.meta.url);

async function preparar(t, { sesion = false, movil = false } = {}) {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/', { cookie: sesion ? e.int.crearSesion(jugador) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.locator(`html[data-va-sesion="${sesion ? 'si' : 'no'}"]`).waitFor({ state: 'attached' });
  const ir = async (ruta) => {
    await page.goto(baseNavegador(e) + '/#' + ruta);
    await page.locator(`#va-page[data-route="${ruta}"]`).waitFor();
  };
  return { e, page, ir, errores };
}
const enlaces = (nav) => nav.getByRole('link').evaluateAll((as) => as.map((a) => [a.textContent.trim(), a.getAttribute('href')]));

test('tres zonas arriba y las páginas de la tuya debajo, sin columna a la izquierda', async (t) => {
  const { page, ir, errores } = await preparar(t);
  const zonas = page.getByRole('navigation', { name: 'Zonas' });
  assert.deepEqual(await enlaces(zonas), [['Equipo', '#plantilla'], ['Compite', '#torneos'], ['Gana', '#recompensas']]);
  const casos = {
    ranking: ['Compite', [['Torneos', '#torneos'], ['Sala 5v5', '#sala'], ['Ranking', '#ranking'], ['Equipos', '#equipos']]],
    novedades: ['Equipo', [['Plantilla', '#plantilla'], ['Highlights', '#cs2/clips'], ['Novedades', '#novedades']]],
    planes: ['Gana', [['Recompensas', '#recompensas'], ['Planes', '#planes']]],
  };
  for (const [ruta, [zona, paginas]] of Object.entries(casos)) {
    await ir(ruta);
    const de = page.getByRole('navigation', { name: 'Páginas de ' + zona });
    assert.deepEqual(await enlaces(de), paginas, ruta);
    assert.equal(await de.locator('[aria-current="page"]').getAttribute('href'), '#' + ruta);
    assert.equal((await zonas.locator('[data-activa]').allTextContents()).join().trim(), zona);
  }
  // Las secciones sin zona (soporte, tu cuenta) no marcan ninguna.
  await ir('soporte');
  assert.equal(await zonas.locator('[data-activa]').count(), 0);
  assert.equal(await page.locator('.va-cab-paginas').isVisible(), false);
  // Todo el contenido queda debajo de la cabecera y centrado: nada a su izquierda.
  const [cabecera, principal] = await Promise.all(['header#va-cabecera', '#va-page'].map((s) => page.locator(s).boundingBox()));
  assert.ok(principal.y >= cabecera.height - 1, 'el contenido empieza debajo de la cabecera');
  assert.equal(await page.locator('#root > aside').count(), 0);
  assert.deepEqual(errores, []);
});

test('Opciones abre Configuración y Conexiones conserva una sola pestaña en ordenador y móvil', async (t) => {
  const { page, errores } = await preparar(t, { sesion: true });
  for (const width of [1920, 1152, 390, 360]) {
    await page.setViewportSize({ width, height: width === 1920 ? 1080 : 844 });
    const movil = width < 1024;
    if (movil) await page.locator('#va-barra button').click();
    const opciones = page.locator(movil ? '#va-menu' : '#va-rail').getByRole('link', { name: 'Opciones', exact: true });
    await opciones.click();
    const nav = page.getByRole('navigation', { name: 'Configuración' });
    await page.locator('#va-page[data-route="configuracion"]').waitFor();
    await nav.getByRole('link', { name: 'Conexiones' }).click();
    await page.locator('#va-page[data-route="configuracion/conexiones"]').waitFor();
    assert.equal(await nav.locator('[aria-current]').innerText(), 'Conexiones');
    assert.equal(await page.locator('.va-cab-paginas').isVisible(), false);
    assert.equal(await page.locator('[data-zona][data-activa]').count(), 0);
    assert.equal(await page.locator('#va-rail a[aria-current="location"]').count(), 1);
    const cuentas = page.locator('[data-cx="cuentas"]');
    await cuentas.locator('[data-red="steam"]').waitFor();
    const filas = await cuentas.locator('.va-cx-cuenta').evaluateAll((lista) => lista.map((el) => el.offsetTop));
    assert.ok(filas.length >= 2);
    assert.equal(filas[0] === filas[1], !movil, width + ' px');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.deepEqual(errores, []);
});

test('sin sesión se entra desde la cabecera; con sesión salen tus créditos, tu comunidad y tu nombre', async (t) => {
  const { page } = await preparar(t);
  const cabecera = page.locator('header#va-cabecera');
  await cabecera.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForURL('**/entrar');

  const con = await preparar(t, { sesion: true });
  const suya = con.page.locator('header#va-cabecera');
  assert.equal(await suya.getByRole('link', { name: '980 créditos' }).getAttribute('href'), '#perfil?movimientos');
  assert.ok(await suya.getByRole('button', { name: 'Abrir mensajes' }).isVisible());
  await con.ir('recompensas');
  assert.deepEqual(await enlaces(con.page.getByRole('navigation', { name: 'Páginas de Gana' })), [['Recompensas', '#recompensas'], ['Logros', '#perfil/logros'], ['Planes', '#planes']]);
  await suya.getByRole('button', { name: 'Jhoan', exact: true }).click();
  await con.page.locator('dialog.drawer[open]').waitFor();
  await con.page.keyboard.press('Escape');
  await suya.getByRole('button', { name: 'Buscar' }).click();
  await con.page.getByRole('dialog', { name: 'Buscar en VANTS' }).waitFor();
  assert.deepEqual(con.errores, []);
});

test('la cabecera cabe en una línea en cualquier ordenador, también con todos los accesos de la sesión', async (t) => {
  const { page } = await preparar(t, { sesion: true });
  await page.locator('.va-cab-creditos:not([hidden])').waitFor();
  for (const ancho of [1024, 1100, 1200, 1280, 1366, 1440, 1920]) {
    await page.setViewportSize({ width: ancho, height: 800 });
    const partidos = await page.locator('#va-cabecera .va-cab-fila').locator('a:visible, button:visible').evaluateAll((es) =>
      es.filter((el) => {
        const texto = document.createRange();
        texto.selectNodeContents(el);
        return new Set([...texto.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round((r.top + r.bottom) / 24))).size > 1;
      }).map((el) => el.textContent.trim()));
    assert.deepEqual(partidos, [], ancho + ' px');
    const fila = await page.locator('.va-cab-fila').evaluate((el) => [el.scrollWidth, el.clientWidth]);
    assert.ok(fila[0] <= fila[1], `${ancho} px: la fila mide ${fila}`);
  }
});

test('tu comunidad va en una columna a la derecha, debajo de tu nombre y alineada con él, sin tapar nada', async (t) => {
  const { page, ir, errores } = await preparar(t, { sesion: true });
  const caja = (sel) => page.locator(sel).boundingBox();
  await page.locator('#va-rail').waitFor();
  for (const ancho of [1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width: ancho, height: 800 });
    const [cuenta, foto, columna, fila] = await Promise.all(['.va-cab-util .profile', '.va-cab-util .profile img', '#va-rail', '.va-cab-fila'].map(caja));
    assert.ok(Math.abs(columna.x + columna.width - ancho) <= 1, `${ancho}: pegada a la derecha`);
    assert.ok(columna.y >= fila.y + fila.height - 1, `${ancho}: debajo de la cabecera`);
    assert.ok(Math.abs(cuenta.x - columna.x) <= 1 && Math.abs(cuenta.width - columna.width) <= 1, `${ancho}: tu nombre es su cabeza`);
    const iconos = await page.locator('#va-rail :is(button, a) svg').evaluateAll((es) => es.map((el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y]; }));
    assert.equal(iconos.length, 7);
    assert.ok(iconos.every(([x]) => Math.abs(x - (foto.x + foto.width / 2)) <= 1), `${ancho}: los iconos caen bajo tu foto (${iconos.map(([x]) => x)} y ${foto.x + foto.width / 2})`);
    assert.ok(iconos.every(([, y], i) => !i || y > iconos[i - 1][1] + 20), `${ancho}: uno debajo de otro`);
  }
  // Ninguna sección queda debajo de la columna, tampoco las que van a todo lo ancho.
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const ruta of ['inicio', 'plataformas', 'ranking', 'guia', 'configuracion/conexiones']) {
    await ir(ruta);
    const [columna, ...resto] = await Promise.all(['#va-rail', '#va-page', '#va-pie'].map(caja));
    for (const r of resto) assert.ok(r.x + r.width <= columna.x + 1, ruta);
    assert.equal(await page.evaluate(() => document.scrollingElement.scrollWidth), 1280, ruta);
  }
  // Los paneles se abren a su lado, no encima.
  await page.locator('#va-rail').getByRole('button', { name: 'Amigos' }).click();
  const [columna, panel] = [await caja('#va-rail'), await caja('#va-social')];
  assert.ok(Math.abs(panel.x + panel.width - columna.x) <= 1);
  assert.deepEqual(errores, []);
});

test('al pulsar una zona no queda ningún recuadro; con el teclado sí se ve dónde estás', async (t) => {
  const { page } = await preparar(t);
  const zona = page.getByRole('navigation', { name: 'Zonas' }).getByRole('link', { name: 'Equipo' });
  await zona.click();
  await page.locator('#va-page[data-route="plantilla"]').waitFor();
  await page.keyboard.press('Shift'); // cualquier tecla, como la de hacer una captura, encendía el recuadro
  assert.deepEqual(await zona.evaluate((el) => [getComputedStyle(el).outlineStyle, getComputedStyle(el).boxShadow]), ['none', 'none']);
  await page.getByRole('link', { name: 'VANTS, ir al inicio' }).first().focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid');
});

test('en el móvil Torneos va en el centro de la barra y nada se sale de la pantalla', async (t) => {
  const { page, ir, errores } = await preparar(t, { movil: true });
  assert.deepEqual(await enlaces(page.locator('#va-barra')), [['Inicio', '#inicio'], ['Plantilla', '#plantilla'], ['Torneos', '#torneos'], ['Sala 5v5', '#sala']]);
  for (const ruta of ['inicio', 'ranking', 'guia', 'configuracion/conexiones', 'plataformas', 'equipos', 'recompensas', 'planes']) {
    await ir(ruta);
    await page.waitForTimeout(150);
    const ancho = await page.evaluate(() => document.scrollingElement.scrollWidth);
    assert.ok(ancho <= 390, `${ruta} mide ${ancho}`);
  }
  assert.deepEqual(errores, []);
});

test('la identidad es roja, negra y blanca: ni el verde ni la letra anteriores quedan en ninguna hoja', async () => {
  for (const hoja of ['interfaz.css', 'identidad.css', 'base.css', 'documento.css']) {
    const css = await readFile(raiz('public/arena/' + hoja), 'utf8');
    assert.doesNotMatch(css, /#bdff|--lime|Chakra|border-radius:\s*[1-9]/i, hoja);
  }
  const portada = await readFile(raiz('public/index.html'), 'utf8');
  assert.ok(portada.length < 12000, 'la portada ya no lleva la maqueta compilada: ' + portada.length);
  assert.doesNotMatch(portada, /createRoot|Caracas Open|DEMO/);
});
