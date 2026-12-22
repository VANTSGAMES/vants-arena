// La ficha de un torneo (#torneos?<slug>), la inscripción y «Proponer torneo» (#torneos?proponer), dentro de Arena.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';
import { cuadro, equipo, montarTorneos, torneo } from './helpers/torneo-falso.mjs';

const RUNA = { sub: 'google-oauth2|333', name: 'Runa' };
const RUNAS = { slug: 'runas', nombre: 'Runas del Sur', tag: 'RUN', juego: 'cs2', region: 'LATAM Sur', capitan: true, codigo: 'ABCD2345', miembros: [{ id: RUNA.sub, nick: 'Runa_7', rol: 'capitan', yo: true }] };

async function preparar(t, { ruta = '/#torneos?copa-cs2-enero', sesion = true, movil = false, ...inicial } = {}) {
  const int = crearIntFalso();
  const { estado, vants } = montarTorneos(int, inicial);
  const e = await crearEntorno({ int, bindings: { VANTS_WEB: vants } });
  t.after(() => e.dispose());
  const { page, browser, context } = await abrir(e, '/ui/vants-emblema-v.png', { cookie: sesion ? int.crearSesion(RUNA) : undefined });
  t.after(() => browser.close());
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseNavegador(e) });
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + ruta);
  const vista = page.locator('#va-page[data-route="torneos"]');
  await vista.waitFor();
  return { e, page, vista, estado, errores };
}
const texto = async (loc) => (await loc.innerText()).replace(/\s+/g, ' ').trim();
const hechas = (estado, clave) => estado.pedidas.filter(([c]) => c === clave);

test('la ficha enseña el torneo, sus equipos, el cuadro y los partidos', async (t) => {
  const { e, page, vista, errores } = await preparar(t, {
    sesion: false,
    equipos: [equipo(1), equipo(2), equipo(4), equipo(3, { status: 'pendiente', name: '<i>Tres</i>' })],
    cuadro: cuadro(),
    partidos: [{ tournament_slug: 'copa-cs2-enero', equipos: { a: 'Equipo 1', b: 'Equipo 4' }, score: null, estado: 'upcoming', best_of: 3, empieza_at: '2027-01-17T18:30:00Z', is_demo: false }],
  });
  await vista.getByRole('heading', { level: 1, name: 'Copa <b>CS2</b> de enero' }).waitFor();
  assert.equal(await page.title(), 'VANTS · Copa <b>CS2</b> de enero');
  const datos = await texto(vista.locator('.va-td-datos'));
  for (const d of [/Empieza sábado, 16 de enero de 2027.*20:00/i, /Premio \$500/i, /Plazas 3 de 8/i, /Inscripción Gratis/i, /Región LATAM/i, /Formato Eliminación simple/i]) assert.match(datos, d);
  assert.match(await texto(vista), /Cuatro días\. Mapas a veto\./);
  assert.deepEqual(await vista.locator('.va-td-equipos li').allInnerTexts().then((l) => l.map((s) => s.replace(/\s+/g, ' ').trim())), ['E1 Equipo 1', 'E2 Equipo 2', 'E4 Equipo 4']);

  await vista.getByRole('tab', { name: 'Cuadro' }).click();
  const rondas = vista.locator('.va-td-ronda');
  assert.deepEqual(await rondas.getByRole('heading').allTextContents(), ['Cuartos de final', 'Semifinales', 'Final']);
  assert.match(await texto(rondas.nth(0)), /Equipo 1 \(gana\) 13 Equipo 2 2 <i>Tres<\/i> 5 Equipo 4 \(gana\) 13/);
  assert.match(await texto(rondas.nth(2)), /En juego Equipo 1 – Por decidir –/i);
  assert.equal(await rondas.nth(0).locator('[data-gana]').count(), 2);

  await vista.getByRole('tab', { name: 'Partidos' }).click();
  assert.match(await texto(vista.getByRole('tabpanel')), /Equipo 1.*Equipo 4/);
  assert.match(await texto(vista.getByRole('tabpanel')), /17 ene.*18:30.*Mejor de 3/i);

  await vista.getByRole('button', { name: 'Compartir' }).click();
  await vista.getByRole('status').filter({ hasText: 'Enlace copiado' }).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), baseNavegador(e) + '/torneos/copa-cs2-enero');

  // Sin sesión se entra y se vuelve aquí.
  await vista.getByRole('tab', { name: 'Resumen' }).click();
  assert.equal(await vista.getByRole('link', { name: 'Entra para inscribirte' }).getAttribute('href'), '/entrar?volver=%2F%23torneos%3Fcopa-cs2-enero');
  assert.equal(await vista.locator('form').count(), 0);
  assert.equal(await vista.locator('a[href^="/torneos"]').count(), 0, 'nada lleva a la web anterior');
  await vista.getByRole('link', { name: 'Todos los torneos' }).click();
  await vista.getByRole('heading', { level: 1, name: 'Torneos de VANTS' }).waitFor();
  assert.deepEqual(errores, []);
});

test('inscribir tu equipo: se rellena solo, lo que falla se dice y queda pendiente', async (t) => {
  const { page, vista, estado, errores } = await preparar(t, { misEquipos: [RUNAS, { ...RUNAS, slug: 'otro', nombre: 'De VALORANT', juego: 'valorant' }] });
  const form = vista.locator('form');
  await form.waitFor();
  const equipoTuyo = form.getByLabel('Inscribir a');
  assert.deepEqual(await equipoTuyo.locator('option').allTextContents(), ['Runas del Sur', 'Otro equipo'], 'solo los equipos de ese juego');
  const valores = () => Promise.all(['Nombre del equipo', 'Etiqueta', 'Capitán', 'Región'].map((l) => form.getByLabel(l).inputValue()));
  assert.deepEqual(await valores(), ['Runas del Sur', 'RUN', 'Runa_7', 'LATAM Sur']);
  await equipoTuyo.selectOption({ label: 'Otro equipo' });
  assert.deepEqual(await valores(), ['', '', '', 'LATAM']);
  await form.getByRole('button', { name: 'Inscribir equipo' }).click();
  await form.getByRole('alert').filter({ hasText: 'Escribe el nombre del equipo' }).waitFor();
  await form.getByLabel('Nombre del equipo').fill('Equipo 1');
  await form.getByLabel('Etiqueta').fill('x');
  await form.getByLabel('Capitán').fill('Runa_7');
  await form.getByRole('button', { name: 'Inscribir equipo' }).click();
  await form.getByRole('alert').filter({ hasText: /etiqueta.*2 a 4/i }).waitFor();
  await form.getByLabel('Etiqueta').fill('xyz');
  await form.getByRole('button', { name: 'Inscribir equipo' }).click();
  await form.getByRole('alert').filter({ hasText: 'Ya hay un equipo con ese nombre en este torneo' }).waitFor();
  await equipoTuyo.selectOption({ label: 'Runas del Sur' });
  await form.getByRole('button', { name: 'Inscribir equipo' }).click();
  const panel = vista.locator('[data-inscripcion]');
  await panel.getByText('Pendiente de revisión').waitFor();
  assert.match(await texto(panel), /Runas del Sur \[RUN\]/);
  assert.equal(await vista.locator('form').count(), 0);
  assert.deepEqual(hechas(estado, 'POST /api/torneos/inscribir').at(-1)[1], { torneo: 'copa-cs2-enero', juego: 'cs2', equipo: 'Runas del Sur', tag: 'RUN', capitan: 'Runa_7', region: 'LATAM Sur' });
  // Al volver a entrar sigue diciendo que ya estás.
  await page.reload();
  await panel.getByText('Pendiente de revisión').waitFor();
  assert.deepEqual(errores, []);
});

test('si no se puede inscribir, se dice por qué', async (t) => {
  const { e, page, vista, estado } = await preparar(t, { torneos: [torneo({ slug: 'en-marcha', estado: 'ongoing' }), torneo({ slug: 'lleno', max_teams: 2 }), torneo({ slug: 'en-revision', estado: 'pendiente' }), torneo()] });
  const panel = vista.locator('[data-inscripcion]');
  await panel.getByText('No tienes equipo de CS2').waitFor();
  assert.equal(await panel.getByRole('link', { name: 'Crear equipo' }).getAttribute('href'), '#equipos?crear');
  await page.goto(baseNavegador(e) + '/#torneos?en-marcha');
  await panel.getByText('Las inscripciones están cerradas').waitFor();
  await page.goto(baseNavegador(e) + '/#torneos?lleno');
  await panel.getByText('No quedan plazas').waitFor();
  await page.goto(baseNavegador(e) + '/#torneos?no-existe');
  await vista.getByRole('heading', { name: 'Este torneo no existe' }).waitFor();
  await page.goto(baseNavegador(e) + '/#torneos?en-revision');
  await vista.getByRole('heading', { name: 'Este torneo está en revisión' }).waitFor();
  estado.cae.add('/api/tournaments/copa-cs2-enero');
  await page.goto(baseNavegador(e) + '/#torneos?copa-cs2-enero');
  await vista.getByRole('heading', { name: 'No se pudo cargar el torneo' }).waitFor();
  estado.cae.clear();
  estado.cae.add('/mis-inscripciones');
  await vista.getByRole('button', { name: 'Reintentar' }).click();
  await panel.getByText('No se ha podido comprobar si ya estás inscrito').waitFor();
  estado.cae.clear();
  await panel.getByRole('button', { name: 'Reintentar' }).click();
  await panel.locator('form').waitFor();
});

const rellenar = async (vista) => {
  await vista.getByLabel('Nombre del torneo').fill('Copa de Runa');
  await vista.getByLabel('Juego').selectOption('valorant');
  await vista.getByLabel('Formato').selectOption('Doble eliminación');
  await vista.getByLabel('Equipos').selectOption('16');
  await vista.getByLabel('Empieza').fill('2030-02-01T20:00');
  await vista.getByLabel('Premio').fill('100 USD');
};

test('proponer un torneo: se envía a revisión y sale en «Mis torneos»', async (t) => {
  const { vista, estado, errores } = await preparar(t, { ruta: '/#torneos' });
  await vista.getByRole('link', { name: 'Proponer torneo' }).click();
  await vista.getByRole('heading', { level: 1, name: 'Propón un torneo' }).waitFor();
  const enviar = vista.getByRole('button', { name: 'Enviar propuesta' });
  await enviar.click();
  await vista.getByRole('alert').filter({ hasText: 'Ponle nombre' }).waitFor();
  await rellenar(vista);
  await vista.getByLabel('Empieza').fill('2020-02-01T20:00');
  await enviar.click();
  await vista.getByRole('alert').filter({ hasText: 'Elige una fecha que no haya pasado' }).waitFor();
  await vista.getByLabel('Empieza').fill('2030-02-01T20:00');
  await enviar.click();
  await vista.getByRole('status').filter({ hasText: /Copa de Runa.*en revisión/ }).waitFor();
  const [, cuerpo] = hechas(estado, 'POST /torneos/crear')[0];
  assert.deepEqual(cuerpo, { nombre: 'Copa de Runa', juego: 'valorant', formato: 'Doble eliminación', region: 'LATAM', plazas: 16, premio: '100 USD', inicio: '2030-02-01T20:00:00.000Z', reglas: null });
  await vista.getByRole('link', { name: 'Ver mis torneos' }).click();
  await vista.locator('[data-lista="propuestos"]').getByText('Copa de Runa').waitFor();
  assert.deepEqual(errores, []);
});

test('si la propuesta entra por soporte, se dice dónde seguirla; sin plan, cómo conseguirlo', async (t) => {
  const { page, vista, estado } = await preparar(t, { ruta: '/#torneos?proponer', admitePropuestas: false });
  await rellenar(vista);
  await vista.getByRole('button', { name: 'Enviar propuesta' }).click();
  await vista.getByRole('status').filter({ hasText: 'VNT-100001' }).waitFor();
  assert.equal(await vista.getByRole('link', { name: 'Ver tus consultas' }).getAttribute('href'), '#soporte');
  estado.plan = false;
  await page.reload();
  await vista.getByText('Para proponer un torneo hace falta un plan').waitFor();
  assert.equal(await vista.getByRole('link', { name: 'Canjear PASE S4 con créditos' }).getAttribute('href'), '#recompensas?canje');
  assert.equal(await vista.locator('form').count(), 0);
});

test('sin sesión, proponer pide entrar; y en el móvil todo cabe a lo ancho', async (t) => {
  const { e, page, vista, errores } = await preparar(t, { sesion: false, movil: true, ruta: '/#torneos?proponer', equipos: [equipo(1), equipo(2), equipo(4)], cuadro: cuadro() });
  assert.equal(await vista.getByRole('link', { name: 'Entra para proponer un torneo' }).getAttribute('href'), '/entrar?volver=%2F%23torneos%3Fproponer');
  const cabe = async (donde) => assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, donde);
  await cabe('proponer');
  await page.goto(baseNavegador(e) + '/#torneos?copa-cs2-enero');
  await vista.locator('.va-td-datos').waitFor();
  await cabe('ficha');
  await vista.getByRole('tab', { name: 'Cuadro' }).click();
  await cabe('cuadro');
  assert.deepEqual(errores, []);
});
