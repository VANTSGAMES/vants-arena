// Tus clips (#cs2/clips/manage): pedir el clip de una partida de CS2 a Allstar y ver los tuyos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { CONEXION, DEMO, LISTO, montarClips, PROPIO } from './helpers/clips-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

async function preparar(t, { inicial, movil = false } = {}) {
  const int = crearIntFalso();
  const estado = montarClips(int, inicial);
  const e = await crearEntorno({ int });
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/ui/vants-emblema-v.png', { cookie: int.crearSesion({ sub: 'google-oauth2|111', name: 'Jhoan' }) });
  t.after(() => browser.close());
  page.setDefaultTimeout(6000);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + '/#cs2/clips/manage');
  const vista = page.locator('#va-page[data-route="cs2/clips/manage"]');
  await vista.locator('.va-mis-clips[aria-busy="false"]').waitFor();
  return { page, vista, estado, errores, dialogo: page.getByRole('dialog', { name: 'Pedir clip' }) };
}
const lista = (vista) => vista.locator('.va-mis-clips');

test('con un plan de pago pides el clip de una partida, ves que se está creando y luego lo reproduces', async (t) => {
  const { page, vista, estado, errores, dialogo } = await preparar(t);
  assert.match(await vista.innerText(), /Te quedan 3 clips esta semana/);
  await lista(vista).getByText('Todavía no tienes clips').waitFor();
  await vista.getByRole('button', { name: 'Pedir clip' }).click();
  // Antes de pedirlo se sabe qué sale, dónde se ve y de dónde sacar el enlace.
  assert.match(await dialogo.innerText(), /con tu cuenta de Steam[\s\S]*tu mejor jugada[\s\S]*Highlights/i);
  const steam = dialogo.getByRole('link', { name: 'tus partidas en Steam' });
  assert.equal(await steam.getAttribute('href'), 'https://steamcommunity.com/my/gcpd/730/?tab=matchhistorypremier');
  assert.equal(await steam.getAttribute('target'), '_blank');
  const abierta = page.context().waitForEvent('page');
  await steam.click();
  await (await abierta).close();
  assert.ok(await dialogo.isVisible(), 'abrir Steam no cierra el diálogo');
  await dialogo.getByLabel('Enlace de la partida').fill(DEMO);
  await dialogo.getByRole('button', { name: 'Pedir clip' }).click();
  await dialogo.waitFor({ state: 'detached' });
  assert.deepEqual(estado.pedidas, [DEMO]);
  await lista(vista).getByText('Allstar está creando tu clip').waitFor();
  await vista.getByText('Te quedan 2 clips esta semana').waitFor();

  estado.clips = [LISTO];
  await page.reload();
  const clip = lista(vista).locator('section', { hasText: 'Nuke 3K' });
  assert.equal(await clip.locator('iframe').count(), 0, 'Allstar no se carga hasta que se pulsa');
  await clip.getByRole('button', { name: 'Ver Nuke 3K' }).click();
  const src = new URL(await clip.locator('iframe').getAttribute('src'));
  assert.deepEqual([src.origin, src.searchParams.get('clip')], ['https://allstar.gg', '6b2b0343cbbdb485ae3f0dc5']);
  assert.deepEqual(errores, []);
});

test('mientras se crea, la lista se actualiza sola', async (t) => {
  const { page, vista, estado } = await preparar(t, { inicial: { usados: 1 } });
  await page.clock.install();
  await vista.getByRole('button', { name: 'Pedir clip' }).click();
  const d = page.getByRole('dialog', { name: 'Pedir clip' });
  await d.getByLabel('Enlace de la partida').fill(DEMO);
  await d.getByRole('button', { name: 'Pedir clip' }).click();
  await lista(vista).getByText('Allstar está creando tu clip').waitFor();
  estado.clips = [LISTO];
  await page.clock.runFor(31000);
  await lista(vista).getByText('Nuke 3K').waitFor();
});

test('sin plan de pago se dice cómo conseguirlo y no hay botón', async (t) => {
  const { vista } = await preparar(t, { inicial: { limite: 0 } });
  assert.match(await vista.innerText(), /3 clips a la semana con PRO y 6 con CREATOR/);
  assert.equal(await vista.getByRole('link', { name: 'Ver planes' }).getAttribute('href'), '#planes');
  assert.equal(await vista.getByRole('button', { name: 'Pedir clip' }).count(), 0);
});

test('sin Steam vinculado se lleva a vincularlo antes de pedir', async (t) => {
  const { vista } = await preparar(t, { inicial: { steam: false } });
  assert.match(await vista.innerText(), /Vincula tu cuenta de Steam/);
  assert.equal(await vista.getByRole('link', { name: 'Vincular Steam' }).getAttribute('href'), '#configuracion/conexiones?steam');
  assert.equal(await vista.getByRole('button', { name: 'Pedir clip' }).count(), 0);
});

test('al gastar los de la semana se dice cuándo vuelve el siguiente', async (t) => {
  const { vista } = await preparar(t, { inicial: { usados: 3, vuelve: '2026-12-30T15:00:00Z' } });
  assert.match(await vista.innerText(), /Ya has pedido tus 3 clips de esta semana\. Podrás pedir otro el 30 de diciembre/);
  assert.equal(await vista.getByRole('button', { name: 'Pedir clip' }).count(), 0);
});

test('si no se puede pedir se explica y el enlace sigue escrito', async (t) => {
  const { vista, estado, dialogo } = await preparar(t);
  await vista.getByRole('button', { name: 'Pedir clip' }).click();
  await dialogo.getByLabel('Enlace de la partida').fill('una cosa');
  const enviar = dialogo.getByRole('button', { name: 'Pedir clip' });
  for (const [rechazo, texto] of [
    [['demo_invalida', 400], /no es el enlace de descarga de una partida de Steam/i],
    [['demo_caducada', 410], /ya no está en los servidores de Valve/i],
    [['demo_rechazada', 422], /Allstar no ha podido leer/i],
    [['ya_pedida', 409], /Ya has pedido el clip de esa partida/i],
    [['allstar_no_disponible', 503], /No se ha gastado ninguno/],
  ]) {
    estado.rechazo = rechazo;
    await enviar.click();
    await dialogo.getByRole('alert').filter({ hasText: texto }).waitFor();
  }
  assert.equal(await dialogo.getByLabel('Enlace de la partida').inputValue(), 'una cosa');
});

test('un clip que falló no cuenta, y con los servicios caídos se dice; en el móvil cabe todo', async (t) => {
  const { page, vista, estado } = await preparar(t, { movil: true, inicial: { clips: [{ estado: 'fallo', creado: '2026-12-21T05:00:00Z' }, LISTO] } });
  assert.match(await lista(vista).innerText(), /Allstar no pudo crear este clip[\s\S]*No cuenta en tu límite/);
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  estado.caido = true;
  await page.reload();
  await vista.getByRole('alert').filter({ hasText: 'No se pudieron cargar tus clips' }).waitFor();
  assert.equal(await vista.getByRole('button', { name: 'Pedir clip' }).count(), 0);
});

const tarjeta = (vista) => vista.getByRole('region', { name: 'Tus clips de Allstar' });

test('los que ya tienes en Allstar salen solos: los buscas, los ves y los ocultas uno a uno o todos', async (t) => {
  const { vista, estado, errores } = await preparar(t, { inicial: { conexion: { ...CONEXION, estado: 'pendiente', clips: 0, revisado: null } } });
  assert.match(await tarjeta(vista).innerText(), /Todo listo/);
  estado.nuevos = [{ ...PROPIO, titulo: '<b>Mirage</b> 4K' }];
  await tarjeta(vista).getByRole('button', { name: 'Buscar clips' }).click();
  await tarjeta(vista).getByText('1 clip nuevo').waitFor();
  const clip = lista(vista).locator('section', { hasText: '<b>Mirage</b> 4K' });
  await clip.getByRole('button', { name: 'Ocultar' }).click();
  await clip.getByText('Oculto: solo lo ves tú').waitFor();
  await clip.getByRole('button', { name: 'Mostrar' }).click();
  await clip.getByRole('button', { name: 'Ocultar' }).waitFor();
  assert.deepEqual(estado.cambios, [['7c2b0343cbbdb485ae3f0dc5', false], ['7c2b0343cbbdb485ae3f0dc5', true]]);
  await clip.getByRole('button', { name: 'Ver <b>Mirage</b> 4K' }).click();
  assert.match(await clip.locator('iframe').getAttribute('src'), /^https:\/\/allstar\.gg\/iframe\?clip=7c2b/);

  await tarjeta(vista).getByRole('button', { name: 'Ocultar todos' }).click();
  await tarjeta(vista).getByText('Tus clips de Allstar están ocultos').waitFor();
  assert.deepEqual(estado.cambios.at(-1), ['todos', false]);
  await tarjeta(vista).getByRole('button', { name: 'Mostrarlos' }).waitFor();
  assert.deepEqual(errores, []);
});

test('sin conectar se lleva a Conexiones y no se pueden pedir clips; si se acaba de buscar o Allstar no responde, se dice', async (t) => {
  const { page, vista, estado } = await preparar(t, { inicial: { conexion: { estado: 'desconectado', conectada: false, visible: true, clips: 0, revisado: null } } });
  const conectar = tarjeta(vista).getByRole('link', { name: 'Conectar Allstar' });
  assert.equal(await conectar.getAttribute('href'), '#configuracion/conexiones?allstar');
  assert.equal(await tarjeta(vista).getByRole('button').count(), 0);
  await vista.getByText('Conecta Allstar, que es quien hace el vídeo').waitFor();
  assert.equal(await vista.getByRole('button', { name: 'Pedir clip' }).count(), 0);

  estado.conexion = { ...CONEXION, estado: 'sin_clips', clips: 0 };
  await page.reload();
  const buscar = tarjeta(vista).getByRole('button', { name: 'Buscar clips' });
  for (const [codigo, status, dice] of [['muy_pronto', 429, /acabamos de buscar/i], ['pausa', 503, /Allstar no responde/]]) {
    estado.rechazo = [codigo, status];
    await buscar.click();
    await tarjeta(vista).getByRole('alert').filter({ hasText: dice }).waitFor();
    assert.ok(await buscar.isEnabled());
  }
});
