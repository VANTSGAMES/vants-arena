// La pestaña Logros del perfil (#perfil/logros, public/arena/logros.js): cuántos llevas, los que están a punto, los grupos con
// su insignia, el detalle de cada uno, los filtros y los secretos. Los datos salen de /api/arena/logros.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GRUPOS, LOGROS, SECRETOS } from '../public/arena/logros-catalogo.js';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { montarLogros } from './helpers/logros-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google', email_verified: true };
const MEDIBLES = LOGROS.filter((l) => l.metrica).length + SECRETOS;
const PRONTO = LOGROS.filter((l) => !l.metrica).length;

async function preparar(t, { inicial, movil = false, ruta = '/#perfil/logros', antes } = {}) {
  const int = crearIntFalso();
  const estado = montarLogros(int, inicial);
  const e = await crearEntorno({ int, plataforma: { fetch: estado.vants }, bindings: { VANTS_FN: estado.fn } });
  t.after(() => e.dispose());
  const { browser, page } = await abrir(e, '/', { cookie: int.crearSesion(JHOAN) });
  t.after(() => browser.close());
  page.setDefaultTimeout(9000);
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await antes?.(page);
  await page.goto(baseNavegador(e) + ruta);
  const vista = page.locator('#va-page');
  return { e, estado, page, vista, errores };
}
const tarjeta = (vista, id) => vista.locator(`[data-logro="${id}"]`);
const lista = (vista) => vista.locator('.va-lg-grupo').first().waitFor();

test('la pestaña cuenta los conseguidos y enseña cada grupo con sus insignias', async (t) => {
  const { page, vista, errores } = await preparar(t, { ruta: '/#perfil' });
  await vista.locator('.va-pf-portada').waitFor();
  assert.deepEqual(await vista.locator('nav a').allTextContents(), ['Resumen', 'Análisis', 'Historial', 'Highlights', 'Logros', 'Mis equipos']);
  await vista.locator('nav').getByRole('link', { name: 'Logros', exact: true }).click();
  await lista(vista);
  assert.equal(await vista.locator('nav [aria-current="page"]').textContent(), 'Logros');
  assert.equal(await vista.locator('.va-pf-portada h1').textContent(), 'Jhoan');

  const visibles = await vista.locator('.va-lg-grupo .vp-icono').count();
  assert.ok(visibles > 0 && visibles < 17);
  const bloqueados = vista.locator('.va-lg-grupo:not(:has([data-clase="conseguido"]))');
  assert.equal(await bloqueados.locator('.vp-simbolo').count(),0);
  assert.equal(await vista.locator('.va-lg-insignia.pendiente .vp-sello').count(),0);
  assert.ok(await vista.locator('.va-lg-insignia.pendiente .vp-candado').count()>0);
  const total = await vista.locator('.va-lg-total').innerText();
  const n = Number(total.match(/^(\d+) de/)[1]);
  assert.match(total, new RegExp(`^${n} de ${MEDIBLES} conseguidos`));
  assert.match(await vista.innerText(), new RegExp(`${PRONTO} más en camino`));
  assert.equal(await vista.locator('.va-lg-tarjeta .va-lg-insignia.conseguido').count(), n);

  // Los grupos en su orden, con los secretos al final, y su cuenta.
  assert.deepEqual(await vista.locator('.va-lg-grupo h2').allTextContents(), [...GRUPOS.map((g) => g.nombre), 'Secretos']);
  assert.match(await vista.locator('.va-lg-grupo').first().innerText(), /Primeros pasos[\s\S]*6 \/ 6/);

  // Conseguido con un nivel más por delante; sin empezar, y sin fecha todavía.
  assert.match(await tarjeta(vista, 'partidas').innerText(), /Horas de vuelo[\s\S]*412 \/ 1\.000/);
  assert.equal(await tarjeta(vista, 'partidas').locator('.va-lg-marca.si').count(), 3);
  assert.ok(await tarjeta(vista, 'partidas').locator('.va-lg-insignia.epico').count());
  assert.ok(await tarjeta(vista, 'levanta-copa').locator('.va-lg-insignia.pendiente').count());
  assert.match(await tarjeta(vista, 'levanta-copa').innerText(), /0 \/ 1/);
  assert.match(await tarjeta(vista, 'remontada').innerText(), /Pronto/i);
  assert.ok(await tarjeta(vista, 'remontada').locator('.va-lg-insignia.pronto').count());
  const caja = await tarjeta(vista, 'partidas').locator('.va-lg-insignia').boundingBox();
  assert.ok(caja.width > 70 && caja.height > 70, 'la insignia se ve grande');
  // La primera vez no se marca nada como nuevo: ya lo tenía.
  assert.equal(await vista.locator('.va-lg-nuevo').count(), 0);
  assert.match(await page.title(), /VANTS · Jhoan/);
  assert.deepEqual(errores, []);
});

test('la colección global de VANTS se puede probar en móvil y no anuncia una subida al entrar', async (t) => {
  const { page, vista } = await preparar(t, { movil: true, ruta: '/#perfil' });
  const panel = vista.locator('.vp-panel');
  await panel.locator('summary').click();
  await panel.locator('.vp-cerrada').first().waitFor();
  assert.equal(await page.locator('.vp-aviso').count(), 0);
  assert.equal(await panel.locator('button.vp-celda').count(), 0);
  assert.equal(await panel.locator('.vp-cerrada').count(), 23);
  assert.doesNotMatch(await panel.innerText(), /Cénit|Acero|Prisma/);
  assert.equal(await panel.locator('.vp-medalla').count(),0);
  assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
});

test('a punto de caer: los tres que menos te faltan', async (t) => {
  const { vista } = await preparar(t);
  await lista(vista);
  const cerca = vista.locator('.va-lg-cerca li');
  assert.equal(await cerca.count(), 3);
  for (const texto of await cerca.allInnerTexts()) {
    const [, llevas, meta] = texto.match(/([\d.,]+) \/ ([\d.,]+)/).map((x) => Number(x.replace(/\./g, '').replace(',', '.')));
    assert.ok(llevas < meta && llevas / meta > 0.8, texto);
  }
});

test('al pulsar uno se ve cada nivel, con su rareza y cuándo lo conseguiste', async (t) => {
  const { page, vista, e } = await preparar(t);
  await lista(vista);
  await tarjeta(vista, 'partidas').getByRole('button').click();
  const d = page.locator('dialog.va-lg-detalle[open]');
  await d.waitFor();
  assert.equal(await d.getByRole('heading', { level: 2 }).textContent(), 'Horas de vuelo');
  assert.match(await d.innerText(), /Juega partidas de CS2\./);
  const niveles = await d.locator('.va-lg-niveles li').allInnerTexts();
  assert.equal(niveles.length, 4);
  assert.match(niveles[0], /10[\s\S]*Común[\s\S]*Ya lo tenías al llegar/i);
  assert.match(niveles[3], /1\.000[\s\S]*Legendario[\s\S]*Te faltan 588/i);
  await page.keyboard.press('Escape');
  await d.waitFor({ state: 'detached' });

  // Otro día sube de nivel: sale como nuevo una vez y con su fecha.
  await e.db.prepare("DELETE FROM arena_logros WHERE logro = 'partidas' AND nivel = 3").run();
  await e.db.prepare("UPDATE arena_logros_datos SET revisada = '2020-01-01T00:00:00.000Z'").run();
  await page.reload();
  await lista(vista);
  assert.match(await vista.locator('.va-lg-aviso').innerText(), /Horas de vuelo/);
  assert.equal(await tarjeta(vista, 'partidas').locator('.va-lg-nuevo').count(), 1);
  await page.locator('.vp-aviso[data-tipo="insignia"]').waitFor();
  assert.match(await page.locator('.vp-aviso').innerText(), /Horas de vuelo/);
  await page.keyboard.press('Escape');
  await tarjeta(vista, 'partidas').getByRole('button').click();
  assert.match((await d.locator('.va-lg-niveles li').allInnerTexts())[2], new RegExp(String(new Date().getFullYear())));
  await page.keyboard.press('Escape');
  await page.waitForFunction(async () => true);
  await page.reload();
  await lista(vista);
  assert.equal(await vista.locator('.va-lg-nuevo').count(), 0);
});

test('los filtros: conseguidos, por conseguir y los que vienen', async (t) => {
  const { vista } = await preparar(t);
  await lista(vista);
  const filtro = (nombre) => vista.getByRole('group', { name: 'Filtrar logros' }).getByRole('button', { name: new RegExp('^' + nombre) });
  const visibles = () => vista.locator('.va-lg-tarjeta:visible').count();
  const n = Number((await vista.locator('.va-lg-total').innerText()).match(/^\d+/)[0]);
  assert.equal(await visibles(), MEDIBLES + PRONTO);
  await filtro('Conseguidos').click();
  assert.equal(await filtro('Conseguidos').getAttribute('aria-pressed'), 'true');
  assert.equal(await visibles(), n);
  await filtro('Por conseguir').click();
  assert.equal(await visibles(), MEDIBLES - n);
  assert.equal(await tarjeta(vista, 'estreno').isVisible(), false);
  await filtro('Pronto').click();
  assert.equal(await visibles(), PRONTO);
  assert.equal(await vista.locator('.va-lg-grupo').first().isVisible(), false);
});

test('los secretos no dicen cuáles son hasta que caen', async (t) => {
  const { page, vista } = await preparar(t);
  await lista(vista);
  const secretos = vista.locator('.va-lg-grupo').last();
  assert.match(await secretos.innerText(), /1 \/ 14/);
  assert.match(await tarjeta(vista, 'lechuza').innerText(), /Lechuza/);
  assert.equal(await secretos.locator('.va-lg-tarjeta').count(), SECRETOS);
  assert.doesNotMatch(await page.content(), /Martes y trece|Apoyo moral/);
});

test('sin FACEIT vinculado, se dice y se lleva a vincularlo', async (t) => {
  const { vista, estado } = await preparar(t);
  await lista(vista);
  assert.equal(await vista.getByRole('link', { name: 'Vincular FACEIT' }).count(), 0);
  assert.ok(estado.pedidas.includes('/logros/estado'));
  const otro = await preparar(t, { inicial: { vinculos: [], servicios: {
    '/logros/estado': { faceit: { activo: false, vinculado: false, valores: {} } }, '/yo': { faceit: null, faceit_vinculado: false, canales: {} } } } });
  await lista(otro.vista);
  assert.equal(await otro.vista.getByRole('link', { name: 'Vincular FACEIT' }).getAttribute('href'), '#configuracion/conexiones?faceit');
  assert.match(await otro.vista.locator('.va-lg-total').innerText(), /^\d+ de/);
});

test('si no se pueden leer, se dice y se puede reintentar', async (t) => {
  let falla = true;
  const { vista, errores } = await preparar(t, {
    antes: (page) => page.route('**/api/arena/logros', (r) => (falla ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"ok":false,"error":"error_interno"}' }) : r.continue())),
  });
  await vista.getByRole('alert').filter({ hasText: 'No se pudieron cargar tus logros' }).waitFor();
  falla = false;
  await vista.getByRole('button', { name: 'Reintentar' }).click();
  await lista(vista);
  assert.deepEqual(errores, []);
});

test('en el móvil todo cabe, y el menú de la cuenta lleva a ellos', async (t) => {
  const { page, vista } = await preparar(t, { movil: true });
  await lista(vista);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no se sale por los lados');
  const cajas = await vista.locator('.va-lg-grupo').first().locator('.va-lg-tarjeta').evaluateAll((ts) => ts.slice(0, 3).map((x) => Math.round(x.getBoundingClientRect().top)));
  assert.equal(cajas[0], cajas[1]);
  await tarjeta(vista, 'racha').getByRole('button').click();
  const caja = await page.locator('dialog.va-lg-detalle[open]').boundingBox();
  assert.ok(caja.x >= 0 && caja.x + caja.width <= 390 && caja.height <= 844);
});

test('una actualización repetida o atrasada no vuelve a celebrar y una ficha ajena nunca avisa', async t => {
  const { page, vista } = await preparar(t, { ruta: '/#perfil' });
  await vista.locator('.vp-panel').waitFor();
  const avisos = await page.evaluate(async () => {
    const { registrar } = await import('/arena/progreso.js');
    const ver = (jugadas, privada = true, pid = 'prueba') => {
      registrar({ jugador: { pid }, ficha: privada ? {} : null, progresoVants: { jugadas, ganadas: 0 } });
      const aviso = document.querySelector('.vp-aviso');
      aviso?.querySelector('button').click();
      return aviso?.dataset.tipo ?? null;
    };
    return [ver(1), ver(2, false), ver(2), ver(2), ver(1), ver(2), ver(70, true, 'otra'), ver(3)];
  });
  assert.deepEqual(avisos, [null, null, 'nivel', null, null, null, null, 'nivel']);
});

test('Logros permite simular victorias entre juegos sin cambiar la cuenta ni ocultar los logros reales', async t => {
  const { page, vista, errores } = await preparar(t, { movil:true });
  await lista(vista);
  const modulo = vista.locator('.vp-coleccion');
  await modulo.locator('[data-vp-ganar]').waitFor();
  const real = await vista.locator('.va-lg-total').innerText();
  const inicial = await modulo.locator('[data-vp-total]').innerText();
  const memoria = () => page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('vants:progreso:')));
  const antes = await memoria();
  const escrituras = [];
  page.on('request', r => { if (r.url().includes('/api/arena/') && r.method() !== 'GET') escrituras.push(r.method()); });
  assert.equal(await modulo.locator('[data-vp-item] svg.vp-medalla').count(), 0);
  await modulo.locator('[data-vp-modo]').selectOption('cero');
  await modulo.locator('[data-vp-ganar]').click();
  for (const tipo of ['rango','nivel','insignia','icono']) {
    const aviso = page.locator('.vp-aviso[data-tipo="'+tipo+'"]');
    await aviso.waitFor();
    assert.match(await aviso.innerText(), /simulación/i);
    await aviso.locator('button').click();
  }
  for (const juego of ['fortnite','valorant']) {
    await modulo.locator('[data-vp-juego]').selectOption(juego);
    await modulo.locator('[data-vp-ganar]').click();
  }
  assert.match(await modulo.locator('[data-vp-total]').innerText(), /3 victorias.+Nivel 3/);
  assert.equal(await modulo.locator('[data-vp-titulo]').textContent(), 'Oro I');
  assert.ok(await modulo.locator('.vp-podio .vp-medalla').evaluate(svg => svg.clientWidth >= 140));
  await modulo.locator('[data-vp-tab="nivel"]').click();
  assert.equal(await modulo.locator('button[data-vp-item]').count(),1);
  await modulo.locator('[data-vp-tab="icono"]').click();
  assert.equal(await modulo.locator('.vp-icono').count(),2);
  await modulo.locator('[data-vp-modo]').selectOption('cerca');
  await modulo.locator('[data-vp-ganar]').click();
  assert.equal(await page.locator('.vp-aviso b').textContent(), 'Carmesí III');
  await modulo.locator('[data-vp-salir]').click();
  assert.equal(await page.locator('.vp-aviso').count(),0);
  assert.equal(await modulo.locator('[data-vp-total]').innerText(), inicial);
  assert.equal(await vista.locator('.va-lg-total').innerText(),real);
  assert.deepEqual(await memoria(), antes);
  assert.deepEqual(escrituras, []);
  assert.deepEqual(errores, []);
  assert.ok(await modulo.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
});
