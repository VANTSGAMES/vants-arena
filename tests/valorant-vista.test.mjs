// VALORANT en el navegador: la plantilla (la ciudad por rangos y la prueba para el equipo) y la sala 5v5 entera, de elegir a los
// jugadores al cartel. Los jugadores son inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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

test('la sala: de elegir a los jugadores al cartel, con equipos parejos y los mapas por turnos', async (t) => {
  const { page, errores } = await preparar(t, '#sala');
  const armar = page.getByRole('button', { name: 'Armar los equipos' });
  await page.locator('[data-jugador-sala]').first().waitFor();
  assert.ok(await armar.isDisabled());
  for (const i of [0, 1, 2]) await page.locator('[data-jugador-sala]').nth(i).click();
  assert.match(await texto(page.locator('.va-sl-sigue').first()), /Falta uno/);
  await page.getByLabel('Invitado').fill('Prima');
  await page.getByLabel('Rango').selectOption('Inmortal');
  await page.getByRole('button', { name: 'Añadir' }).click();
  assert.equal(await page.locator('[data-jugador-sala][aria-pressed="true"]').count(), 4);
  await armar.click();
  const lado = (l) => page.locator(`.va-sl-equipo[data-lado="${l}"] li b`).allTextContents();
  assert.deepEqual([...(await lado('a')), ...(await lado('b'))].sort(), ['<b>Uno</b>', 'Jugador 2', 'Jugador 3', 'Prima'].sort());
  // Uno de cada lado cambia de equipo.
  const [a, b] = [(await lado('a'))[0], (await lado('b'))[0]];
  await page.locator('.va-sl-equipo[data-lado="a"] button').first().click();
  await page.locator('.va-sl-equipo[data-lado="b"] button').first().click();
  assert.ok((await lado('a')).includes(b) && (await lado('b')).includes(a));
  await page.getByLabel('Nombre del equipo blanco').fill('Guaicaipuro');

  // Mapas: al mejor de 3.
  await page.getByRole('radio', { name: 'Al mejor de 3' }).check({ force: true });
  await page.getByRole('button', { name: 'Lanzar la moneda' }).click();
  const turno = page.locator('.va-sl-turno');
  assert.match(await texto(turno), /(Guaicaipuro|Caribe) quita un mapa/);
  const mapa = (n) => page.locator(`[data-mapa="${n}"]`);
  await mapa('Abyss').click();
  await mapa('Bind').click();
  assert.match(await texto(turno), /elige un mapa para jugar/);
  await mapa('Haven').click();
  assert.match(await texto(turno), /elige de qué lado empieza en Haven/);
  assert.ok(await mapa('Lotus').isDisabled(), 'antes se decide el lado');
  await page.getByRole('button', { name: 'Atacante' }).click();
  await page.getByRole('button', { name: 'Deshacer' }).click();
  assert.match(await texto(turno), /elige de qué lado empieza en Haven/);
  await page.getByRole('button', { name: 'Defensor' }).click();
  await mapa('Lotus').click();
  await page.getByRole('button', { name: 'Atacante' }).click();
  await mapa('Corrode').click();
  await mapa('Sunset').click();
  assert.match(await texto(turno), /^Mapas listos/);
  assert.deepEqual(await page.locator('[data-juega]').evaluateAll((bs) => bs.map((x) => [x.dataset.mapa, x.dataset.juega])), [['Haven', '1'], ['Lotus', '2'], ['Summit', '3']]);
  assert.equal(await mapa('Haven').evaluate((x) => getComputedStyle(x).filter), 'none', 'el que se juega queda en rojo, no en gris');

  // Cartel: una imagen de verdad, y el texto para Discord.
  const [bajada] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar imagen' }).click()]);
  assert.equal(bajada.suggestedFilename(), 'vants-valorant-5v5.png');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (x) => (window.copiado = x) }, configurable: true }));
  await page.getByRole('button', { name: 'Copiar para Discord' }).click();
  await page.getByText('Copiado. Pégalo en el Discord.').waitFor();
  const copiado = await page.evaluate(() => window.copiado);
  assert.match(copiado, /Guaicaipuro[\s\S]*Caribe[\s\S]*Haven[\s\S]*Lotus[\s\S]*Summit/);

  // Al recargar sigue donde estaba; si cambia quién juega, se empieza otra vez.
  await page.reload();
  await page.getByText('Mapas listos.').waitFor();
  await page.locator('[data-jugador-sala][aria-pressed="true"]').first().click();
  assert.equal(await page.locator('.va-sl-duelo').count(), 0);
  assert.deepEqual(errores, []);
});

test('la sala guarda a las personas, no su puesto: si cambia el ranking, siguen siendo las mismas', async (t) => {
  const { page, estado } = await preparar(t, '#sala');
  for (const n of ['Jugador 2', 'Jugador 3']) await page.locator('[data-jugador-sala]', { hasText: n }).first().click();
  estado.gente = gente().reverse().map((j, i) => ({ ...j, pos: i + 1 }));
  await page.reload();
  const elegidos = page.locator('[data-jugador-sala][aria-pressed="true"] b');
  await elegidos.first().waitFor();
  assert.deepEqual((await elegidos.allTextContents()).sort(), ['Jugador 2', 'Jugador 3']);
});

test('el cartel descargado nunca sale vacío, aunque sus imágenes tarden', async (t) => {
  const { e, page } = await preparar(t, 'legal');
  let soltar;
  const llega = new Promise((si) => (soltar = si));
  await page.route('**/ui/val-sala.webp', async (r) => (await llega, r.continue()));
  await page.goto(baseNavegador(e) + '/#sala?prueba');
  const boton = page.getByRole('button', { name: 'Descargar imagen' });
  await boton.waitFor();
  const bajada = page.waitForEvent('download');
  await boton.click();
  await page.waitForTimeout(300);
  soltar();
  const datos = (await readFile(await (await bajada).path())).toString('base64');
  const pinta = await page.evaluate(async (b64) => {
    const i = new Image();
    i.src = 'data:image/png;base64,' + b64;
    await i.decode();
    const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d');
    c.drawImage(i, 0, 0);
    return [c.getImageData(20, 420, 1, 1).data, c.getImageData(1060, 420, 1, 1).data].map((d) => [...d]);
  }, datos);
  assert.deepEqual(pinta, [[255, 255, 255, 255], [229, 9, 43, 255]], 'los dos equipos, en blanco y en rojo');
});

test('la sala funciona con invitados si la plantilla falla, y de un toque con diez al azar; cabe en el móvil', async (t) => {
  const { e, page, errores, estado } = await preparar(t, '#sala', { falla: true, ancho: 360 });
  await page.getByRole('alert').getByText('No se pudo cargar la plantilla').waitFor();
  for (const n of ['Ana', 'Leo']) {
    await page.getByLabel('Invitado').fill(n);
    await page.keyboard.press('Enter');
  }
  await page.getByRole('button', { name: 'Armar los equipos' }).click();
  assert.equal(await page.locator('.va-sl-equipo li').count(), 2);
  estado.falla = false;
  await page.goto('about:blank');
  await page.goto(baseNavegador(e) + '/#sala?prueba');
  await page.locator('.va-sl-equipo').first().waitFor();
  assert.equal(await page.locator('.va-sl-equipo li').count(), 10);
  assert.equal(await page.locator('[data-jugador-sala]:not([aria-pressed="true"]):not(:disabled)').count(), 0, 'con diez no cabe nadie más');
  assert.ok(await sinDesborde(page));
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

test('el organizador marca asistencia local y puede corregir el veto sin perder la lista al recargar', async (t) => {
  const { page, errores } = await preparar(t, '#sala?prueba', { ancho: 390 });
  const confirmacion = page.locator('[data-listo]').first();
  await confirmacion.click();
  await page.getByRole('button', { name: 'Lanzar la moneda' }).click();
  await page.locator('[data-mapa="Bind"]').click();
  const pasos = page.locator('.va-sl-historial li');
  assert.match(await texto(pasos.first()), /vetó.*Bind/);
  await page.reload();
  await pasos.first().waitFor();
  assert.equal(await page.locator('[data-listo][aria-pressed="true"]').count(), 1);
  await page.locator('[data-deshacer]').click();
  assert.equal(await pasos.count(), 0);
  assert.ok(await sinDesborde(page));
  await page.locator('[data-vaciar]').click();
  assert.equal(await page.locator('[data-listo]').count(), 0);
  assert.deepEqual(errores, []);
});
