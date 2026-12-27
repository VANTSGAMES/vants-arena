// Jugar con sesión (#cs2/play) con la cola propia de VANTS (/api/arena/jugar), con la forma de la
// pantalla de la web de referencia: título con el modo, selector de modo, huecos de la sala (tú en el
// centro, los demás huecos para invitar o que se completan solos), Buscar con ajustes de región y,
// al emparejar, la partida con mapa, equipos y el resultado. Nada de «Simulación local».
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google' };
const BEA = { sub: 'vants|bea', name: 'Bea' };
const CARLA = { sub: 'vants|carla', name: 'Carla' };

async function navegador(t, e, user, { movil = false, ruta = '/#cs2/play' } = {}) {
  const { browser, page } = await abrir(e, '/', { cookie: e.int.crearSesion(user) });
  t.after(() => browser.close());
  page.setDefaultTimeout(9000);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.locator('html[data-va-sesion="si"]').waitFor({ state: 'attached' });
  await page.goto(baseNavegador(e) + ruta);
  return { page, errores };
}

async function verSala(page) {
  const vista = page.locator('#va-page[data-route="cs2/play"] .va-jg');
  await vista.locator('.va-jg-huecos, .va-jg-partida').first().waitFor();
  return vista;
}

test('Jugar con la cola de VANTS', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());

  await t.test('tu sala: modo, huecos, tú en el centro, Buscar y región; sin la demo', async (t) => {
    const { page, errores } = await navegador(t, e, JHOAN);
    const vista = await verSala(page);
    assert.equal(await page.title(), 'VANTS · Jugar');
    assert.equal(await vista.locator('h1').textContent(), 'Escuadra');
    const modo = vista.getByLabel('Modo');
    assert.equal(await modo.inputValue(), 'equipo');
    assert.deepEqual(await modo.locator('option').allTextContents(), ['1V1 · Duelo', '2V2 · Pareja', '5V5 · Escuadra']);

    const huecos = vista.locator('.va-jg-huecos > li');
    assert.equal(await huecos.count(), 5);
    const tu = huecos.nth(2);
    assert.match(await tu.innerText(), /Jhoan/);
    assert.equal(await tu.locator('img').getAttribute('src'), 'https://img.test/111-viva.png');
    assert.equal(await tu.getByLabel('Líder de la sala').count(), 1);
    assert.equal(await vista.getByRole('button', { name: 'Invitar' }).count(), 4);
    assert.equal(await vista.getByText('Se completa solo').count(), 4);

    assert.equal(await vista.getByRole('button', { name: 'Buscar', exact: true }).isEnabled(), true);
    assert.match(await vista.locator('.va-jg-linea').innerText(), /LATAM Norte · mapa al azar/);
    const texto = await page.locator('body').innerText();
    assert.doesNotMatch(texto, /Simulación local|FEISS|AUTOFILL/);
    assert.deepEqual(errores, []);
  });

  await t.test('el modo elegido en Inicio abre la sala correspondiente', async (t) => {
    const { page } = await navegador(t, e, CARLA, { ruta: '/#cs2/play?modo=pareja' });
    const vista = await verSala(page);
    await vista.locator('h1', { hasText: 'Pareja' }).waitFor();
    assert.equal(await vista.getByLabel('Modo').inputValue(), 'pareja');
  });

  await t.test('invitar: el enlace mete al amigo en tu sala y los dos lo ven', async (t) => {
    const a = await navegador(t, e, JHOAN);
    const vista = await verSala(a.page);
    await vista.getByRole('button', { name: 'Invitar' }).first().click();
    const dialogo = a.page.locator('dialog#va-jg-invitar[open]');
    const enlace = await dialogo.getByLabel('Enlace de invitación').inputValue();
    const codigo = await dialogo.locator('.va-jg-codigo-grande').textContent();
    assert.match(codigo, /^[A-HJ-NP-Z2-9]{6}$/);
    assert.equal(enlace, baseNavegador(e) + '/#cs2/play?sala=' + codigo);
    await dialogo.getByRole('button', { name: 'Cerrar' }).click();

    const b = await navegador(t, e, BEA, { ruta: '/#cs2/play?sala=' + codigo });
    const vistaB = await verSala(b.page);
    await vistaB.locator('.va-jg-huecos > li', { hasText: 'Jhoan' }).waitFor();
    assert.equal(new URL(b.page.url()).hash, '#cs2/play');
    // El invitado no lanza la búsqueda ni cambia el modo.
    assert.equal(await vistaB.getByRole('button', { name: 'Esperando al líder' }).isDisabled(), true);
    assert.equal(await vistaB.getByLabel('Modo').isDisabled(), true);
    // El líder ve llegar a Bea sin recargar.
    await vista.locator('.va-jg-huecos > li', { hasText: 'Bea' }).waitFor();
    assert.equal(await vista.getByRole('button', { name: 'Invitar' }).count(), 3);

    // Bea sale y vuelve a su propia sala.
    await vistaB.getByRole('button', { name: 'Salir de la sala' }).click();
    await vistaB.getByRole('button', { name: 'Buscar', exact: true }).waitFor();
    assert.equal(await vistaB.locator('.va-jg-huecos > li', { hasText: 'Jhoan' }).count(), 0);
    await vista.locator('.va-jg-huecos > li', { hasText: 'Bea' }).waitFor({ state: 'detached' });
  });

  await t.test('unirse con un código que no existe lo explica', async (t) => {
    const { page } = await navegador(t, e, CARLA);
    const vista = await verSala(page);
    await vista.getByRole('button', { name: 'Unirme con un código' }).click();
    const dialogo = page.locator('dialog#va-jg-codigo[open]');
    await dialogo.getByLabel('Código de la sala').fill('zzzzzz');
    await dialogo.getByRole('button', { name: 'Unirme', exact: true }).click();
    await dialogo.getByRole('alert').filter({ hasText: 'No hay ninguna sala con ese código.' }).waitFor();
  });

  await t.test('modo, región, buscar y cancelar', async (t) => {
    const { page } = await navegador(t, e, CARLA);
    const vista = await verSala(page);
    await vista.getByLabel('Modo').selectOption('duelo');
    await vista.locator('h1', { hasText: 'Duelo' }).waitFor();
    assert.equal(await vista.locator('.va-jg-huecos > li').count(), 1);
    assert.equal(await vista.getByRole('button', { name: 'Invitar' }).count(), 0);

    await vista.getByRole('button', { name: 'Región y mapa' }).click();
    const dialogo = page.locator('dialog#va-jg-region[open]');
    await dialogo.getByLabel('LATAM Sur').check();
    await dialogo.getByRole('button', { name: 'Guardar' }).click();
    await vista.locator('.va-jg-linea', { hasText: 'LATAM Sur · mapa al azar' }).waitFor();

    await vista.getByRole('button', { name: 'Buscar', exact: true }).click();
    const estado = vista.locator('.va-jg-estado');
    await estado.getByText('Buscando partida').waitFor();
    assert.match(await estado.innerText(), /\d\d:\d\d/);
    assert.match(await estado.innerText(), /1 jugador buscando 1V1 en LATAM Sur/);
    assert.match(await estado.innerText(), /Invita a un amigo o sigue esperando/);
    assert.equal(await vista.getByLabel('Modo').isDisabled(), true);
    await vista.getByRole('button', { name: 'Cancelar búsqueda' }).click();
    await vista.getByRole('button', { name: 'Buscar', exact: true }).waitFor();
  });

  await t.test('emparejar: los dos ven la partida, uno propone y el otro confirma antes de volver a la sala', async (t) => {
    const a = await navegador(t, e, JHOAN);
    const b = await navegador(t, e, BEA);
    const vistaA = await verSala(a.page);
    const vistaB = await verSala(b.page);
    for (const v of [vistaA, vistaB]) {
      await v.getByLabel('Modo').selectOption('duelo');
      await v.locator('h1', { hasText: 'Duelo' }).waitFor();
    }
    await vistaA.getByRole('button', { name: 'Buscar', exact: true }).click();
    await vistaA.locator('.va-jg-estado').getByText('Buscando partida').waitFor();
    await vistaB.getByRole('button', { name: 'Buscar', exact: true }).click();

    const partidaB = vistaB.locator('.va-jg-partida');
    await partidaB.getByRole('heading', { name: 'Partida encontrada' }).waitFor();
    const partidaA = vistaA.locator('.va-jg-partida');
    await partidaA.getByRole('heading', { name: 'Partida encontrada' }).waitFor();
    assert.match(await partidaA.innerText(), /(Mirage|Dust II|Nuke|Inferno|Anubis) · LATAM Norte · 1V1/);
    const equipoA = partidaA.locator('[data-equipo="1"]');
    const equipoB = partidaA.locator('[data-equipo="2"]');
    assert.match(await equipoA.innerText(), /Equipo A[\s\S]*Jhoan[\s\S]*Tú/i);
    assert.match(await equipoB.innerText(), /Equipo B[\s\S]*Bea/i);
    assert.equal(
      await partidaA.getByRole('link', { name: 'Discord de VANTS' }).getAttribute('href'),
      'https://discord.gg/7HdrQffZUj',
    );

    await partidaA.getByLabel('Rondas del equipo A').fill('13');
    await partidaA.getByLabel('Rondas del equipo B').fill('9');
    await partidaA.getByRole('button', { name: 'Guardar resultado' }).click();
    await partidaA.getByText('Pendiente de confirmación').waitFor();
    assert.equal(await partidaA.getByRole('button', { name: 'Confirmar resultado' }).count(), 0);
    await partidaB.getByRole('button', { name: 'Confirmar resultado' }).click();
    await partidaA.getByText('Ganó el equipo A · 13–9').waitFor();
    // Cada jugador ve sus ascensos aunque el resultado lo haya apuntado el otro.
    const aviso = a.page.locator('.vp-aviso');
    await Promise.all([
      aviso.locator('b', { hasText: 'Acero I' }).waitFor().then(async () => {
        await aviso.getByRole('button', { name: 'Siguiente ascenso' }).click();
        await aviso.locator('b', { hasText: 'Nivel 1' }).waitFor();
      }),
      partidaB.getByText('Ganó el equipo A · 13–9').waitFor(),
      b.page.locator('.vp-aviso b', { hasText: 'Nivel 1' }).waitFor(),
    ]);
    await partidaB.getByRole('button', { name: 'Volver a la sala' }).click();
    await vistaB.getByRole('button', { name: 'Buscar', exact: true }).waitFor();
  });

  await t.test('si la sala no carga, lo dice y se puede reintentar', async (t) => {
    const { page } = await navegador(t, e, CARLA, { ruta: '/' });
    let fallar = true;
    await page.route('**/api/arena/jugar', (r) => (fallar ? r.fulfill({ status: 500, body: '{}' }) : r.continue()));
    await page.goto(baseNavegador(e) + '/#cs2/play');
    const aviso = page.locator('#va-page .va-jg [role="alert"]');
    await aviso.getByText('No se pudo cargar tu sala.').waitFor();
    fallar = false;
    await aviso.getByRole('button', { name: 'Reintentar' }).click();
    await verSala(page);
  });

  await t.test('móvil: los cinco huecos caben sin salirse de la pantalla', async (t) => {
    const { page } = await navegador(t, e, { sub: 'vants|movil', name: 'Movil' }, { movil: true });
    const vista = await verSala(page);
    assert.equal(await vista.locator('.va-jg-huecos > li').count(), 5);
    const medidas = await page.evaluate(() => ({
      ancho: innerWidth,
      scroll: document.documentElement.scrollWidth,
      fuera: [...document.querySelectorAll('.va-jg-huecos > li, .va-jg-buscar')].filter(
        (n) => n.getBoundingClientRect().right > innerWidth + 1 || n.getBoundingClientRect().left < -1,
      ).length,
    }));
    assert.ok(medidas.scroll <= medidas.ancho, JSON.stringify(medidas));
    assert.equal(medidas.fuera, 0);
  });
});
