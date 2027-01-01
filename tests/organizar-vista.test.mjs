// Un torneo oficial en la web: los cuatro pasos, las reglas, el check-in del capitán y «Organizar», que solo ve el dueño.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { AJENO, DUENO, PID_DUENO } from './helpers/chat-falso.mjs';
import { capitan, enMinutos, montarCopa, prepararCopa } from './helpers/copa-falsa.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

async function preparar(t, { quien = DUENO, copa = {}, ruta = '/#torneos?copa-vants', ancho = 1440 } = {}) {
  const int = crearIntFalso();
  let e;
  const dobles = montarCopa(int, () => e.db);
  e = await crearEntorno({ int, dueno: PID_DUENO, bindings: { PLATAFORMA: dobles.plataforma } });
  t.after(() => e.dispose());
  await dobles.crear();
  if (copa) await prepararCopa(e.db, copa);
  const { page, browser } = await abrir(e, '/ui/vants-emblema-v.png', { cookie: quien ? int.crearSesion(quien) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize({ width: ancho, height: 900 });
  await page.goto(baseNavegador(e) + ruta);
  const vista = page.locator('#va-page[data-route="torneos"]');
  await vista.locator('h1:not(.va-rk-oculto)').waitFor();
  return { e, page, vista, errores, ...dobles };
}
const texto = async (loc) => (await loc.innerText()).replace(/\s+/g, ' ').trim();
const paso = (vista) => vista.locator('.va-td-fases [aria-current="step"]');

test('la ficha dice en qué paso va, enseña las reglas y no ofrece organizar a nadie más', async (t) => {
  const { vista, page, errores } = await preparar(t, { quien: AJENO, copa: { listos: 2, confirmados: 3 } });
  assert.deepEqual(await vista.locator('.va-td-fases li').allInnerTexts().then((l) => l.map((x) => x.replace(/\s+/g, ' ').trim())), ['1 Inscripción (hecho)', '2 Check-in', '3 Cuadro', '4 Campeón']);
  assert.match(await texto(paso(vista)), /Check-in/);
  assert.match(await texto(vista), /Reglas Dos por turno\. Sin trampas\./);
  assert.deepEqual(await vista.locator('.va-td-equipos li').allInnerTexts().then((l) => l.map((x) => x.replace(/\s+/g, ' ').trim())), ['E1 Equipo 1 Listo', 'E2 Equipo 2 Listo', 'E3 Equipo 3']);
  assert.equal(await vista.getByRole('tab', { name: 'Organizar' }).count(), 0);
  await page.goto(page.url().replace(/#.*/, '#torneos'));
  await vista.getByRole('heading', { level: 1, name: 'Torneos de VANTS' }).waitFor();
  assert.equal(await vista.getByRole('link', { name: 'Abrir torneo oficial' }).count(), 0);
  await page.goto(page.url().replace(/#.*/, '#torneos?organizar'));
  await vista.getByRole('heading', { level: 1, name: 'Torneos de VANTS' }).waitFor();
  assert.deepEqual(errores, []);
});

test('el capitán ve a qué hora abre el check-in y, cuando abre, confirma', async (t) => {
  const { vista, e, page } = await preparar(t, { quien: capitan(1), copa: { empieza: enMinutos(200) } });
  const caja = vista.locator('[data-inscripcion]');
  await caja.getByText(/El check-in abre .*una hora antes/).waitFor();
  assert.match(await texto(paso(vista)), /Inscripción/);
  await e.db.prepare('UPDATE pt_torneos SET starts_at = ?').bind(enMinutos(40)).run();
  await page.reload();
  await caja.getByRole('button', { name: 'Confirmar asistencia' }).click();
  await caja.getByText('Tu equipo está listo').waitFor();
  assert.match(await texto(vista.locator('.va-td-equipos li').first()), /Equipo 1 Listo/);
  assert.equal(await caja.getByRole('button').count(), 0);
});

test('el dueño abre la copa desde la web, con el aviso a la vista', async (t) => {
  const { vista, page, avisos } = await preparar(t, { copa: null, ruta: '/#torneos' });
  await vista.getByRole('link', { name: 'Abrir torneo oficial' }).click();
  await vista.getByRole('heading', { level: 1, name: 'Abrir un torneo de VANTS' }).waitFor();
  const nombre = vista.getByLabel('Nombre');
  assert.equal(await nombre.inputValue(), 'Copa VANTS de VALORANT');
  assert.match(await vista.getByLabel('Reglas').inputValue(), /Riot Games no organiza ni patrocina/);
  await nombre.fill('Copa de prueba');
  assert.match(await texto(vista.locator('[data-aviso]')), /Nuevo torneo: Copa de prueba/);
  const manana = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  await vista.getByLabel('Día y hora de Venezuela').fill(manana + 'T20:00');
  page.once('dialog', (d) => d.dismiss());
  await vista.getByRole('button', { name: 'Abrir inscripciones' }).click();
  assert.deepEqual(avisos, []);
  page.once('dialog', (d) => d.accept());
  await vista.getByRole('button', { name: 'Abrir inscripciones' }).click();
  await vista.getByRole('heading', { level: 1, name: 'Copa de prueba' }).waitFor();
  assert.deepEqual(avisos, [['todos', 'Copa de prueba']]);
  const d = await page.evaluate(() => fetch('/api/arena/torneos/copa-de-prueba').then((r) => r.json()));
  assert.equal(d.torneo.empieza, `${new Date(Date.parse(manana + 'T20:00:00-04:00')).toISOString()}`);
});

for (const ancho of [1440, 360]) {
  test(`de la inscripción al campeón sin salir de la ficha (${ancho} px)`, async (t) => {
    const { vista, page, errores, avisos } = await preparar(t, { copa: { equipos: 5, confirmados: 3, listos: 3 }, ancho });
    page.on('dialog', (d) => d.accept());
    await vista.getByRole('tab', { name: 'Organizar' }).click();
    const fila = (n) => vista.locator('.va-or-equipos li').filter({ hasText: 'Equipo ' + n });
    const empezar = vista.getByRole('button', { name: 'Sortear y empezar' });
    await empezar.waitFor();
    assert.equal(await empezar.isDisabled(), true);
    await fila(4).getByRole('button', { name: 'Dar plaza' }).click();
    await fila(4).getByText('Confirmada').waitFor();
    await fila(5).getByRole('button', { name: 'Dar plaza' }).click();
    await vista.getByRole('alert').getByText('No quedan plazas').waitFor();
    await fila(5).getByRole('button', { name: 'Rechazar' }).click();
    await fila(5).getByText('Rechazada').waitFor();
    await fila(4).getByRole('button', { name: 'Marcar listo' }).click();
    await fila(4).getByText('Listo', { exact: true }).waitFor();
    assert.equal(avisos.length, 2);
    await empezar.click();

    await vista.locator('.va-or-cruce').nth(1).waitFor();
    assert.match(await texto(paso(vista)), /Cuadro/);
    assert.equal(await vista.locator('.va-or-cruce').count(), 2);
    const anotar = async (n, a, b) => {
      const cruce = vista.locator('.va-or-cruce').nth(n);
      const [uno, dos] = [cruce.locator('input').nth(0), cruce.locator('input').nth(1)];
      await uno.fill(String(a));
      await dos.fill(String(b));
      await cruce.getByRole('button', { name: 'Guardar' }).click();
    };
    await anotar(0, 13, 13);
    await vista.getByRole('alert').getByText('No puede haber empate').waitFor();
    await anotar(0, 13, 8);
    await vista.locator('.va-or-cruce').nth(0).getByText(/^Gana Equipo/).waitFor();
    await anotar(1, 5, 13);
    await vista.locator('.va-or-cruce').nth(2).waitFor();
    await anotar(2, 2, 1);
    const campeon = vista.locator('.va-td-campeon');
    await campeon.waitFor();
    assert.match(await texto(campeon), /Campeón Equipo \d/);
    assert.match(await texto(paso(vista)), /Campeón/);
    await vista.getByRole('tab', { name: 'Cuadro' }).click();
    assert.deepEqual(await vista.locator('.va-td-ronda h2').allInnerTexts(), ['Semifinales', 'Final']);
    assert.equal(await vista.locator('.va-td-ronda [data-gana]').count(), 3);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errores, []);
  });
}

test('antes de empezar el dueño la mueve de día o la cancela, y un fallo se dice', async (t) => {
  const { vista, page, e, cae } = await preparar(t, { copa: { empieza: enMinutos(600) } });
  page.on('dialog', (d) => d.accept());
  await vista.getByRole('tab', { name: 'Organizar' }).click();
  cae.add('/admin/inscripcion');
  await vista.locator('.va-or-equipos li').first().getByRole('button', { name: 'Quitar plaza' }).click();
  await vista.getByRole('alert').getByText(/No se pudo hacer/).waitFor();
  const dia = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
  await vista.getByLabel('Día y hora de Venezuela').fill(dia + 'T19:30');
  await vista.getByRole('button', { name: 'Cambiar de día' }).click();
  await vista.getByText('Cambiado').waitFor();
  assert.equal((await e.db.prepare('SELECT starts_at FROM pt_torneos').first()).starts_at, dia.slice(0, 8) + String(Number(dia.slice(8))).padStart(2, '0') + 'T23:30:00Z');
  await vista.getByRole('button', { name: 'Cancelar torneo' }).click();
  await vista.getByRole('heading', { level: 1, name: 'Torneos de VANTS' }).waitFor();
});
