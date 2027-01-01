// VALORANT en el navegador. La plantilla, las pruebas para el equipo y el directorio usan jugadores inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const RANGOS = ['Radiante', 'Inmortal', 'Ascendente', 'Diamante', 'Platino', 'Oro', 'Oro', 'Plata', 'Bronce', 'Bronce', 'Bronce', 'Bronce'];
const gente = () => RANGOS.map((rango, i) => ({
  pos: i + 1, nombre: i ? 'Jugador ' + (i + 1) : '<b>Uno</b>', rango, avatar: i % 2 ? `https://cdn.discordapp.com/${i}.png` : null,
  ...(i === 0 && { pid: 'a501bcf3d4e67890' }),
}));
const texto = async (loc) => (await loc.textContent()).replace(/\s+/g, ' ').trim();

async function preparar(t, ruta, { sesion = false, ancho = 1440, falla = false } = {}) {
  const estado = { falla };
  const e = await crearEntorno({ int: crearIntFalso() });
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/legal', { cookie: sesion ? e.int.crearSesion({ sub: 'google-oauth2|444', name: 'Runa' }) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.route('**/api/arena/ranking', (r) => (estado.falla ? r.fulfill({ status: 502, body: '' })
    : r.fulfill({ json: { ok: true, cs2: { jugadores: [] }, valorant: { jugadores: estado.gente ?? gente() } } })));
  await page.setViewportSize({ width: ancho, height: 900 });
  await page.goto(baseNavegador(e) + '/' + ruta);
  return { e, page, errores, estado };
}
const sinDesborde = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('la plantilla es una ciudad: cada torre enseña a quién hay en ese rango y el puesto libre', async (t) => {
  const { page, errores } = await preparar(t, '#plantilla');
  const torres = page.locator('[data-torre]');
  await torres.first().waitFor();
  assert.equal(await page.title(), 'VANTS · La plantilla');
  assert.deepEqual(await torres.evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label'))), [
    'Hierro: puesto libre', 'Bronce: 4 jugadores', 'Plata: 1 jugador', 'Oro: 2 jugadores', 'Platino: 1 jugador', 'Diamante: 1 jugador',
    'Ascendente: 1 jugador', 'Inmortal: 1 jugador', 'Radiante: 1 jugador',
  ]);
  assert.equal(await page.locator('[data-torre] [data-luz]').count(), 12, 'una ventana encendida por jugador');
  assert.match(await texto(page.locator('.va-pv h1 + p')), /^12 jugadores de VALORANT/);
  const quien = page.locator('.va-ci-gente');
  assert.match(await texto(quien), /^Radiante.*<b>Uno<\/b>/, 'se abre por la más alta y el nombre va como texto');
  assert.equal(await quien.locator('[data-jugador]').getAttribute('href'), '#u/a501bcf3d4e67890');
  await page.getByRole('button', { name: 'Bronce: 4 jugadores' }).click();
  assert.equal(await quien.locator('li:not([data-libre])').count(), 4);
  assert.equal(await page.locator('[data-torre][aria-pressed="true"]').getAttribute('data-torre'), 'Bronce');
  await page.getByRole('button', { name: 'Hierro: puesto libre' }).click();
  assert.match(await texto(quien), /^Hierro Este puesto es para ti/);
  assert.deepEqual(errores, []);
});

test('si la plantilla falla se reintenta; sin cuenta, el puesto elegido viaja con el acceso', async (t) => {
  const { page, errores, estado } = await preparar(t, '#plantilla?prueba', { falla: true, ancho: 390 });
  await page.getByRole('alert').getByText('No se pudo cargar la plantilla').waitFor();
  estado.falla = false;
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await page.locator('[data-torre]').first().waitFor();
  assert.ok(await sinDesborde(page));
  await page.getByRole('radio', { name: /Centinela/ }).check({ force: true });
  const volver = new URL(await page.getByRole('link', { name: 'Entrar y pedir la prueba' }).getAttribute('href'), 'https://vants.cc').searchParams.get('volver');
  assert.equal(volver, '/#plantilla?prueba&puesto=centinela');
  assert.match(volver, /^\/#[a-z][a-z0-9\/?=&_-]{0,150}$/i, 'lo que admite entrar.html');
  assert.deepEqual(errores, []);
});

test('la prueba para el equipo llega a VANTS como una consulta, con el puesto, el rango y el horario', async (t) => {
  const { page, errores } = await preparar(t, '#plantilla?prueba&puesto=iniciador', { sesion: true });
  const enviadas = [];
  let respuesta = { status: 429, json: { ok: false, error: 'demasiadas_consultas' } };
  await page.route('**/api/arena/soporte/enviar', (r) => (enviadas.push(r.request().postDataJSON()), r.fulfill(respuesta)));
  const form = page.locator('#va-prueba');
  const enviar = form.getByRole('button', { name: 'Enviar mi prueba' });
  assert.ok(await form.getByRole('radio', { name: /Iniciador/ }).isChecked());
  await enviar.click();
  assert.equal(await texto(form.getByRole('status')), 'Dinos cuándo puedes jugar.');
  assert.equal(enviadas.length, 0);
  await form.getByLabel('Tu rango').selectOption('Diamante');
  await form.getByLabel('Cuándo puedes jugar').fill('Lunes a jueves');
  await form.getByLabel('Cuéntanos de ti').fill('Juego Sova y Fade.');
  await enviar.click();
  await form.getByText('Espera a que el equipo te responda').waitFor();
  assert.equal(await form.getByLabel('Cuándo puedes jugar').inputValue(), 'Lunes a jueves', 'si falla no se pierde lo escrito');
  respuesta = { json: { ok: true, id: 'S-12' } };
  await enviar.click();
  await form.getByText('Prueba S-12 enviada.').waitFor();
  assert.deepEqual(enviadas.at(-1), {
    categoria: 'Torneos y equipos', asunto: 'Prueba de VALORANT: Iniciador',
    mensaje: 'Puesto: Iniciador\nRango: Diamante\nHorario: Lunes a jueves\nJuego Sova y Fade.',
  });
  assert.deepEqual(errores, []);
});

test('la lista busca nombres y rangos, abre el perfil correcto y se puede volver a la ciudad', async (t) => {
  const { page, errores } = await preparar(t, '#plantilla', { ancho: 360 });
  const dir = page.locator('[data-filtros]');
  await dir.getByRole('searchbox').fill('UNO');
  const perfil = dir.getByRole('link');
  await perfil.waitFor();
  assert.equal(await perfil.getAttribute('href'), '#u/a501bcf3d4e67890');
  assert.equal(await perfil.locator('b b').count(), 0, 'el nombre se escapa');
  await dir.locator('[data-rango]').selectOption('Bronce');
  assert.match(await texto(dir.getByRole('status')), /Sin resultados/);
  await dir.getByRole('searchbox').fill('');
  assert.equal(await dir.locator('li').count(), 4);
  await dir.locator('[data-orden]').selectOption('asc');
  assert.match(await texto(dir.locator('li').first()), /Jugador 12/);
  assert.ok(await sinDesborde(page));
  await dir.locator('[data-ciudad-btn]').click();
  await page.locator('[data-torre]').first().waitFor();
  assert.equal(await dir.getByRole('searchbox').inputValue(), '');
  assert.deepEqual(errores, []);
});
