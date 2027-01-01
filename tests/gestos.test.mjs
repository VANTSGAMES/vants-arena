// Los gestos cortos (gestos.js): el rango que llega, la plaza que se reserva y el turno de mapas que cambia. Reglas de
// docs/casa-vants.md: el dato va antes que el efecto, de 160 a 360 ms, una sola vez, se corta al siguiente toque y no se mueve nada con
// «reducir movimiento», bajo consumo, ahorro de datos o la pestaña oculta. Los jugadores son inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';
import { montarTorneos } from './helpers/torneo-falso.mjs';

const RUNA = { sub: 'google-oauth2|333', name: 'Runa' };
const RUNAS = { slug: 'runas', nombre: 'Runas del Sur', tag: 'RUN', juego: 'cs2', region: 'LATAM Sur', capitan: true, codigo: 'ABCD2345', miembros: [{ id: RUNA.sub, nick: 'Runa_7', rol: 'capitan', yo: true }] };
const ZONAS = { rango: '[data-rango-inicio]', torneo: '[data-inscripcion]', copa: '[data-copas]', mapas: '[data-parte="mapas"]' };
const gente = ['Radiante', 'Inmortal', 'Oro', 'Plata'].map((rango, i) => ({ pos: i + 1, nombre: 'Jugador ' + (i + 1), rango, avatar: null }));

async function preparar(t, ruta, { sesion = true, antes } = {}) {
  const int = crearIntFalso();
  const { vants } = montarTorneos(int, { misEquipos: [RUNAS] });
  const e = await crearEntorno({ int, bindings: { PLATAFORMA: vants } });
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/legal', { cookie: sesion ? int.crearSesion(RUNA) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  // Apunta cada animación de código con lo que se leía en ese momento en su zona.
  await page.addInitScript((zonas) => {
    const animar = Element.prototype.animate;
    window.gestos = [];
    Element.prototype.animate = function (marcos, o) {
      const zona = Object.keys(zonas).find((z) => this.closest(zonas[z]));
      const a = animar.call(this, marcos, o);
      if (zona) window.gestos.push({ zona, leia: this.closest(zonas[zona]).textContent, fin: (o.delay ?? 0) + o.duration, veces: o.iterations ?? 1, a });
      return a;
    };
  }, ZONAS);
  await page.route('**/api/arena/ranking', (r) => r.fulfill({ json: { ok: true, cs2: { jugadores: [] }, valorant: { jugadores: gente } } }));
  await antes?.(page);
  await page.goto(baseNavegador(e) + '/' + ruta);
  return { page, errores };
}
const hechos = (page, zona) => page.evaluate((z) => window.gestos.filter((g) => g.zona === z).map(({ leia, fin, veces, a }) => ({ leia: leia.replace(/\s+/g, ' ').trim(), fin, veces, sigue: a.playState === 'running' })), zona);
const olvidar = (page) => page.evaluate(() => void (window.gestos.length = 0));
function cumple(lista, dato) {
  assert.ok(lista.length, 'hay gesto');
  for (const g of lista) {
    assert.match(g.leia, dato, 'el dato ya estaba pintado');
    assert.ok(g.fin <= 360, `termina en ${g.fin} ms`);
    assert.equal(g.veces, 1, 'no se repite');
  }
  assert.ok(Math.max(...lista.map((g) => g.fin)) >= 160, 'se llega a ver');
}
const ficha = (valorant) => (page) => page.route('**/api/arena/ficha', (r) => r.fulfill({ json: { ok: true, jugador: { valorant } } }));
// Diez invitados no hacen falta: con cuatro de la plantilla ya hay equipos y mapas.
async function abrirMapas(page) {
  await page.getByRole('button', { name: 'Elegir al azar' }).click();
  await page.getByRole('button', { name: 'Armar los equipos' }).click();
  await page.getByRole('button', { name: 'Lanzar la moneda' }).waitFor();
}
const libre = '[data-mapa]:not(:disabled)';

test('al recibir el rango se enciende su emblema una vez; volver a Inicio no lo repite', async (t) => {
  const { page, errores } = await preparar(t, '', { antes: ficha({ rango: 'Oro 2', pos: 37 }) });
  const caja = page.locator('[data-rango-inicio]');
  await caja.getByText('Oro 2', { exact: true }).waitFor();
  cumple(await hechos(page, 'rango'), /Oro 2.*Puesto 37/);
  await olvidar(page);
  await page.evaluate(() => (location.hash = '#sala'));
  await page.locator('[data-parte="jugadores"] h2').waitFor();
  await page.evaluate(() => (location.hash = '#inicio'));
  await caja.getByText('Oro 2', { exact: true }).waitFor();
  assert.deepEqual(await hechos(page, 'rango'), [], 'ya lo tenía');
  assert.deepEqual(errores, []);
});

test('sin rango o si falla la consulta no se celebra nada', async (t) => {
  const { page, errores } = await preparar(t, '', { antes: ficha({}) });
  await page.locator('[data-rango-inicio]').getByText('Sin rango', { exact: true }).waitFor();
  assert.deepEqual(await hechos(page, 'rango'), []);
  await page.unroute('**/api/arena/ficha');
  await page.route('**/api/arena/ficha', (r) => r.fulfill({ status: 503, body: '' }));
  await page.reload();
  await page.locator('[data-rango-inicio]').getByRole('button', { name: 'Reintentar' }).waitFor();
  assert.deepEqual(await hechos(page, 'rango'), []);
  assert.deepEqual(errores, []);
});

test('inscribir al equipo se confirma con una señal breve y el foco va a la confirmación; un error no la lanza', async (t) => {
  const { page, errores } = await preparar(t, '#torneos?copa-cs2-enero');
  const panel = page.locator('[data-inscripcion]');
  const enviar = panel.getByRole('button', { name: 'Inscribir equipo' });
  await panel.getByLabel('Etiqueta').fill('x');
  await enviar.click();
  await panel.getByRole('alert').filter({ hasText: /etiqueta/i }).waitFor();
  assert.deepEqual(await hechos(page, 'torneo'), []);
  await panel.getByLabel('Etiqueta').fill('RUN');
  await enviar.click();
  await panel.getByText('Pendiente de revisión').waitFor();
  cumple(await hechos(page, 'torneo'), /Runas del Sur \[RUN\].*Pendiente de revisión/);
  assert.match(await page.evaluate(() => document.activeElement.textContent), /Runas del Sur/);
  // Al volver a entrar la inscripción ya estaba: se lee igual, sin señal.
  await page.reload();
  await panel.getByText('Pendiente de revisión').waitFor();
  assert.deepEqual(await hechos(page, 'torneo'), []);
  assert.deepEqual(errores, []);
});

test('apuntarse a una copa de la comunidad también se confirma, y se dice con palabras', async (t) => {
  const copa = (jugadores) => ({ id: 'c1', nombre: 'Copa del viernes', juego: 'valorant', plazas: 4, estado: 'abierta', autor: 'otro', jugadores, cruces: [] });
  let dentro = [];
  const { page, errores } = await preparar(t, '#torneos', { antes: (p) => p.route(/\/api\/arena\/copas(\/|$|\?)/, (r) => {
    if (r.request().method() === 'POST') dentro = [{ pid: 'yo', nick: 'Runa' }];
    return r.fulfill({ json: { ok: true, yo: 'yo', copas: [copa(dentro)], limite: { maximo: 1, plazas: 4 }, usados: 0 } });
  }) });
  const fila = page.locator('[data-copas] article');
  await fila.getByRole('button', { name: 'Inscribirme' }).click();
  await fila.getByRole('button', { name: 'Salir del torneo' }).waitFor();
  cumple(await hechos(page, 'copa'), /1 de 4 plazas/);
  assert.equal(await page.locator('[data-aviso-copas]').textContent(), 'Estás dentro de «Copa del viernes».');
  assert.deepEqual(errores, []);
});

test('el turno de mapas cambia con un gesto que se corta al siguiente toque y al salir', async (t) => {
  const { page, errores } = await preparar(t, '#sala', { sesion: false });
  await abrirMapas(page);
  await page.getByRole('button', { name: 'Lanzar la moneda' }).click();
  cumple(await hechos(page, 'mapas'), /quita un mapa/);
  await olvidar(page);
  // Dos toques en la misma tarea: los dos cuentan y solo queda vivo el segundo gesto.
  const r = await page.evaluate((libre) => {
    const turno = () => document.querySelector('.va-sl-turno').textContent;
    const antes = turno();
    document.querySelector(libre).click();
    const primero = window.gestos.length;
    const medio = turno();
    document.querySelector(libre).click();
    return { turnos: [antes, medio, turno()], fuera: document.querySelectorAll('[data-fuera]').length, vivos: window.gestos.map((g) => g.a.playState !== 'idle'), primero };
  }, libre);
  assert.equal(r.fuera, 2);
  assert.equal(r.turnos[0], r.turnos[2]);
  assert.notEqual(r.turnos[0], r.turnos[1]);
  assert.ok(r.primero > 0 && r.vivos.length > r.primero);
  assert.deepEqual(r.vivos, r.vivos.map((_, i) => i >= r.primero), 'el primero se corta entero');
  cumple(await hechos(page, 'mapas'), /quita un mapa/);
  // Salir a mitad no deja nada en marcha ni piezas sueltas.
  const quedan = await page.evaluate(async (libre) => {
    document.querySelector(libre).click();
    const estos = window.gestos.slice(-2);
    location.hash = '#torneos';
    await new Promise((listo) => addEventListener('hashchange', () => setTimeout(listo, 700), { once: true }));
    return { vivos: estos.filter((g) => g.a.playState === 'running').length, luces: document.querySelectorAll('.va-luz').length };
  }, libre);
  assert.deepEqual(quedan, { vivos: 0, luces: 0 });
  assert.deepEqual(errores, []);
});

test('con movimiento reducido, bajo consumo, ahorro de datos o la pestaña oculta no se mueve nada y se lee lo mismo', async (t) => {
  const { page, errores } = await preparar(t, '#sala', { sesion: false });
  await abrirMapas(page);
  const jugar = async () => {
    await page.getByRole('button', { name: 'Lanzar la moneda' }).click();
    await page.locator(libre).first().click();
    const lee = [await page.locator('[data-fuera]').count(), /quita un mapa/.test(await page.locator('.va-sl-turno').textContent())];
    const n = (await hechos(page, 'mapas')).length;
    await page.getByRole('button', { name: 'Empezar de nuevo' }).click();
    await olvidar(page);
    return [n, lee];
  };
  const [normal, seLee] = await jugar();
  assert.ok(normal > 0);
  const tapar = (objeto, clave, valor) => page.evaluate(([o, c, v]) => Object.defineProperty(o === 'document' ? document : navigator, c, { configurable: true, get: () => v }), [objeto, clave, valor]);
  const modos = {
    'movimiento reducido': [() => page.emulateMedia({ reducedMotion: 'reduce' }), () => page.emulateMedia({ reducedMotion: 'no-preference' })],
    'bajo consumo': [() => page.evaluate(() => document.documentElement.classList.add('va-lite')), () => page.evaluate(() => document.documentElement.classList.remove('va-lite'))],
    'ahorro de datos': [() => tapar('navigator', 'connection', { saveData: true }), () => tapar('navigator', 'connection', { saveData: false })],
    'pestaña oculta': [() => tapar('document', 'hidden', true), () => tapar('document', 'hidden', false)],
  };
  for (const [modo, [poner, quitar]] of Object.entries(modos)) {
    await poner();
    assert.deepEqual(await jugar(), [0, seLee], modo);
    await quitar();
  }
  assert.deepEqual(errores, []);
});
