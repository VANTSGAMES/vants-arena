// Difusión en la columna de comunidad (abrirla, el overlay con su vista previa, cerrarla y las anteriores), la página /overlay
// que se pone en OBS y los directos en la ficha de un torneo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { enVivo, montarDifusion, partidaFaceit } from './helpers/difusion-falso.mjs';
import { cuadro, equipo, montarTorneos, torneo } from './helpers/torneo-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan' };

async function preparar(t, { movil = false, difusion, torneos, panel = true } = {}) {
  const int = crearIntFalso();
  const copa = montarTorneos(int, torneos);
  const estado = montarDifusion(int, difusion);
  const e = await crearEntorno({ int, plataforma: { fetch: copa.vants }, entrada: 'tests/helpers/revisor-prueba.js' });
  t.after(() => e.dispose());
  const { page, context, browser } = await abrir(e, '/ui/vants-emblema-v.png', { cookie: int.crearSesion(JHOAN) });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto(baseNavegador(e) + '/');
  const social = page.locator('#va-social');
  const abrirPanel = async () => {
    if (movil) {
      await page.getByRole('button', { name: 'Abrir comunidad' }).click();
      await social.getByRole('button', { name: 'Difusión' }).click();
    } else await page.locator('#va-rail').getByRole('button', { name: 'Difusión' }).click();
  };
  if (panel) await abrirPanel();
  const abrirDifusion = async () => {
    await social.getByRole('button', { name: 'Abrir difusión' }).click();
    const d = page.getByRole('dialog', { name: 'Abrir difusión' });
    await d.getByRole('radio', { name: /feisreal/ }).check();
    await d.getByRole('checkbox').check();
    await d.getByRole('button', { name: 'Abrir difusión' }).click();
    await social.getByText('Esperando señal').waitFor();
  };
  return { e, page, context, social, estado, errores, abrirPanel, abrirDifusion, copa: copa.estado, vista: page.locator('.va-dif-vista') };
}

test('abrir: elige canal, confirma el retraso y empieza la cuenta atrás', async (t) => {
  const { page, social, errores } = await preparar(t);
  await social.getByRole('button', { name: 'Abrir difusión' }).click();
  const d = page.getByRole('dialog', { name: 'Abrir difusión' });
  const enviar = d.getByRole('button', { name: 'Abrir difusión' });
  assert.equal(await d.getByRole('radio', { name: /feisreal/ }).isChecked(), true, 'con un solo canal ya viene elegido');
  assert.ok(await d.getByRole('radio', { name: /feisreal/ }).evaluate((n) => n.offsetWidth < 30), 'el botón de elegir no se come el sitio del canal');
  assert.equal(await enviar.isDisabled(), true, 'falta confirmar el retraso');
  assert.equal(await d.getByRole('link', { name: 'Vincular Twitch' }).getAttribute('href'), '#configuracion/conexiones?twitch');
  assert.match(await d.innerText(), /180 segundos/);
  await d.getByRole('checkbox').check();
  await enviar.click();
  await d.waitFor({ state: 'detached' });
  await social.getByText('Esperando señal').waitFor();
  assert.match(await social.innerText(), /feisreal/);
  const cuenta = social.locator('[data-cuenta]');
  const antes = await cuenta.innerText();
  assert.match(antes, /^(29:\d\d|30:00)$/);
  await page.waitForFunction((v) => document.querySelector('[data-cuenta]').textContent !== v, antes);
  await social.getByText('Sin partidas todavía').waitFor();
  assert.deepEqual(errores, []);
});

test('si se cerró sola porque no llegó la señal, lo dice hasta que lo lees', async (t) => {
  const { e, page, social, abrirPanel, abrirDifusion, errores } = await preparar(t);
  await abrirDifusion();
  await e.db.prepare("UPDATE arena_difusiones SET estado = 'terminada', terminada = creada").run();
  await page.keyboard.press('Escape');
  await abrirPanel();
  const aviso = social.getByRole('status').filter({ hasText: '30 minutos' });
  await aviso.waitFor();
  await social.getByRole('button', { name: 'Abrir difusión' }).waitFor();
  await aviso.getByRole('button', { name: 'Entendido' }).click();
  await aviso.waitFor({ state: 'detached' });
  await page.keyboard.press('Escape');
  await abrirPanel();
  await social.getByRole('button', { name: 'Abrir difusión' }).waitFor();
  assert.equal(await aviso.count(), 0);
  assert.deepEqual(errores, []);
});

test('sin canales, lleva a vincularlos; si no se pueden leer, deja reintentar', async (t) => {
  const { social, estado, page, abrirPanel } = await preparar(t, { difusion: { canales: { twitch: null, kick: null } } });
  await social.getByRole('link', { name: 'Vincular Kick' }).waitFor();
  assert.equal(await social.getByRole('button', { name: 'Abrir difusión' }).count(), 0);
  estado.cae.add('/yo');
  await page.keyboard.press('Escape');
  await abrirPanel();
  await social.getByRole('alert').waitFor();
  estado.cae.clear();
  estado.canales = { twitch: 'feis_tv', kick: null };
  await social.getByRole('button', { name: 'Reintentar' }).click();
  await social.getByRole('button', { name: 'Abrir difusión' }).waitFor();
});

test('el overlay: diseños con su tamaño, idioma, vista previa y enlace para OBS', async (t) => {
  const { page, social, vista, abrirDifusion, errores } = await preparar(t);
  await abrirDifusion();
  const previa = vista.locator('.vo');
  await previa.waitFor();
  assert.deepEqual(await previa.evaluate((n) => [n.offsetWidth, n.offsetHeight]), [900, 90]);
  assert.match(await previa.innerText(), /1690/);
  assert.ok(await vista.evaluate((n) => { const a = n.getBoundingClientRect(); const b = document.querySelector('#va-social').getBoundingClientRect(); return a.right <= b.left + 1; }), 'la vista previa no tapa el panel');
  for (const [nombre, ancho, alto] of [['Compacto', 360, 70], ['Ficha', 264, 300], ['Barra', 900, 90]]) {
    await social.getByRole('radio', { name: new RegExp(nombre) }).check();
    await page.waitForFunction(([w, h]) => { const n = document.querySelector('.va-dif-vista .vo'); return n?.offsetWidth === w && n.offsetHeight === h; }, [ancho, alto]);
    assert.ok((await social.innerText()).includes(`${ancho} × ${alto}`), nombre);
    if (nombre === 'Ficha') assert.equal(await previa.locator('.vo-nick').evaluate((n) => getComputedStyle(n).color), 'rgb(255, 255, 255)');
  }
  await social.getByLabel('Idioma del overlay').selectOption('en');
  await previa.getByText('LIVE').waitFor();
  // La elección se guarda: sigue al volver a abrir el panel.
  await page.keyboard.press('Escape');
  assert.equal(await vista.count(), 0);
  await page.locator('#va-rail').getByRole('button', { name: 'Difusión' }).click();
  await previa.getByText('LIVE').waitFor();
  await social.getByText('Ponerlo en OBS').click();
  assert.match(await social.innerText(), /fuente[\s\S]*Navegador/);
  await social.getByRole('button', { name: 'Copiar enlace' }).click();
  await social.getByText('Enlace copiado').waitFor();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^http:\/\/localhost:\d+\/overlay#[0-9a-f]{32}$/);
  // Al plegar el overlay se quita la vista previa y se ve la web.
  await social.getByText('Overlay', { exact: true }).click();
  await vista.waitFor({ state: 'hidden' });
  assert.deepEqual(errores, []);
});

test('torneo y automático: sin torneo lo dice; con torneo, enseña el recorrido y el cuadro', async (t) => {
  const { page, social, vista, abrirDifusion, copa } = await preparar(t, {
    torneos: { torneos: [torneo({ estado: 'ongoing' })], cuadro: cuadro(), equipos: [1, 2, 3, 4].map((n) => equipo(n)), inscripciones: [] },
  });
  await abrirDifusion();
  await social.getByRole('radio', { name: 'Torneo', exact: true }).check({ force: true });
  await vista.getByText('Aparecerá cuando tu equipo esté en un torneo').waitFor();
  assert.equal(await vista.locator('.vo').count(), 0);
  copa.inscripciones = [{ id: 'x', slug: 'copa-cs2-enero', name: 'Equipo 1', tag: 'E1', status: 'confirmado' }];
  await social.getByRole('button', { name: 'Cerrar difusión' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar difusión' }).click();
  await abrirDifusion();
  await vista.getByText('Copa <b>CS2</b> de enero').waitFor();
  assert.match(await vista.innerText(), /13[\s\S]*2/);
  await social.getByRole('radio', { name: /Cuadro/ }).check();
  await page.waitForFunction(() => { const n = document.querySelector('.va-dif-vista .vo'); return n?.offsetWidth === 600 && n.offsetHeight === 560; });
  assert.match(await vista.innerText(), /Equipo 4/);
  assert.ok(await vista.locator('.vo-rondas').evaluate((n) => n.offsetHeight > 400), 'las rondas ocupan todo el alto');
  await social.getByRole('radio', { name: 'Automático', exact: true }).check({ force: true });
  await page.waitForFunction(() => document.querySelector('.va-dif-vista .vo')?.offsetWidth === 900);
  assert.equal(await social.getByRole('radio', { name: /Cuadro|Barra/ }).count(), 0, 'en automático no se elige diseño');
});

test('en vivo, partidas, cerrar y las anteriores', async (t) => {
  const { page, e, social, estado, abrirDifusion, abrirPanel } = await preparar(t);
  await abrirDifusion();
  estado.directos = [enVivo('kick', 'feisreal', { espectadores: 41 })];
  estado.faceit = { elo: 1715, nivel: 8, partidas: [partidaFaceit('1-b', true, 1), partidaFaceit('1-a', false, 0.5)] };
  await e.db.prepare("UPDATE arena_difusiones SET revisada = '2020-01-01T00:00:00.000Z'").run();
  await page.keyboard.press('Escape');
  await abrirPanel();
  await social.getByText('En directo').waitFor();
  assert.match(await social.innerText(), /41 espectadores/);
  assert.match(await social.innerText(), /1 victoria[\s\S]*1 derrota/);
  await social.getByRole('button', { name: 'Cerrar difusión' }).click();
  const d = page.getByRole('dialog', { name: 'Cerrar difusión' });
  await d.getByRole('button', { name: 'Cerrar difusión' }).click();
  await social.getByRole('status').filter({ hasText: 'Difusión cerrada' }).waitFor();
  assert.equal(await page.locator('.va-dif-vista').count(), 0);
  await social.getByRole('button', { name: 'Ver mis difusiones' }).click();
  const una = social.locator('.va-dif-lista li');
  await una.waitFor();
  assert.match(await una.innerText(), /feisreal[\s\S]*1 victoria[\s\S]*1 derrota[\s\S]*41/);
  await social.getByRole('button', { name: 'Volver a Difusión' }).click();
  await social.getByRole('button', { name: 'Abrir difusión' }).waitFor();
});

test('en el móvil la vista previa va dentro del panel y nada se sale de la pantalla', async (t) => {
  const { page, vista, abrirDifusion, errores } = await preparar(t, { movil: true });
  await abrirDifusion();
  await vista.locator('.vo').waitFor();
  const caja = await vista.locator('.vo').evaluate((n) => { const r = n.getBoundingClientRect(); const p = document.querySelector('#va-social').getBoundingClientRect(); return [r.left >= p.left, r.right <= p.right + 1, r.width > 250]; });
  assert.deepEqual(caja, [true, true, true]);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errores, []);
});

test('/overlay: transparente, sin sesión, aparece y desaparece con la difusión', async (t) => {
  const { e, page, context, social, abrirDifusion, errores } = await preparar(t);
  await abrirDifusion();
  await social.getByRole('button', { name: 'Copiar enlace' }).click();
  await social.getByText('Enlace copiado').waitFor();
  const enlace = await page.evaluate(() => navigator.clipboard.readText());
  await context.clearCookies();
  const obs = await context.newPage();
  await obs.clock.install();
  obs.on('pageerror', (err) => errores.push(err.message));
  const pedidas = [];
  obs.on('request', (r) => pedidas.push(new URL(r.url()).pathname));
  await obs.setViewportSize({ width: 900, height: 90 });
  await obs.goto(enlace);
  const marcador = obs.locator('.vo');
  await marcador.getByText('1690').waitFor();
  assert.deepEqual(await marcador.evaluate((n) => { const r = n.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }), [0, 0, 900, 90]);
  assert.equal(await obs.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgba(0, 0, 0, 0)');
  assert.ok(await obs.evaluate(() => document.documentElement.scrollWidth <= 900 && document.documentElement.scrollHeight <= 90), 'sin barras de desplazamiento');
  assert.ok(!pedidas.some((p) => p.startsWith('/auth/')), 'no usa la sesión');
  await e.db.prepare("UPDATE arena_difusiones SET elo = 1722").run();
  await obs.clock.runFor(21000);
  await marcador.getByText('1722').waitFor();
  await e.db.prepare("UPDATE arena_difusiones SET estado = 'terminada'").run();
  await obs.clock.runFor(21000);
  await marcador.waitFor({ state: 'detached' });
  assert.equal((await obs.locator('body').innerText()).trim(), '', 'en OBS no queda ningún texto');
  // Abierto en un navegador normal, explica para qué es; con un enlace mal copiado, lo dice.
  await obs.setViewportSize({ width: 1280, height: 800 });
  await obs.reload();
  await obs.getByText('Tu overlay está listo').waitFor();
  await obs.goto(enlace.slice(0, -4) + 'zzzz');
  await obs.reload();
  await obs.getByText('Este enlace no es de ningún overlay').waitFor();
  assert.deepEqual(errores, []);
});

test('la ficha del torneo enseña los directos de quien juega', async (t) => {
  const { page, e, estado, abrirDifusion } = await preparar(t, {
    torneos: { torneos: [torneo({ estado: 'ongoing' })], inscripciones: [{ id: 'x', slug: 'copa-cs2-enero', name: 'Equipo 1', tag: 'E1', status: 'confirmado' }] },
  });
  await abrirDifusion();
  estado.directos = [enVivo('kick', 'feisreal')];
  await e.db.prepare("UPDATE arena_difusiones SET revisada = '2020-01-01T00:00:00.000Z'").run();
  await fetch(e.url + '/__revisor/hora');
  await page.goto(baseNavegador(e) + '/#torneos?copa-cs2-enero');
  const enlace = page.locator('#va-page[data-route="torneos"]').getByRole('link', { name: /feisreal/ });
  await enlace.waitFor();
  assert.equal(await enlace.getAttribute('href'), 'https://kick.com/feisreal');
  assert.match(await enlace.innerText(), /Equipo 1/);
});
