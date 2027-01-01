// Configuración dentro de Arena: tu nombre, tu foto y tus redes (#configuracion), y tus cuentas vinculadas y
// canales (#configuracion/conexiones), sin pasar por /perfil/ajustes ni /perfil/cuentas de la web anterior.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearConAjustes } from './helpers/ajustes-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google', picture: 'https://pic.test/111.png' };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

async function preparar(t, { ruta = 'configuracion', sesion = JHOAN, movil = false, inicial, antes } = {}) {
  const { e, int, estado } = await crearConAjustes(t, inicial, { web: false });
  antes?.(estado);
  const { page, browser, context } = await abrir(e, '/', { cookie: sesion ? int.crearSesion(sesion) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.locator(`html[data-va-sesion="${sesion ? 'si' : 'no'}"]`).waitFor({ state: 'attached' });
  await page.goto(baseNavegador(e) + '/#' + ruta);
  const vista = page.locator('#va-page');
  await vista.locator('h1').waitFor();
  return { e, estado, page, context, vista, errores };
}
const boton = (p, name) => p.getByRole('button', { name, exact: true });
const texto = async (loc) => (await loc.innerText()).replace(/\s+/g, ' ').trim();
const hechas = (estado, ruta) => estado.pedidas.filter(([, m, p]) => m === 'POST' && p === ruta).map(([, , , cuerpo]) => cuerpo);
const red = (vista, clave) => vista.locator(`[data-red="${clave}"]`);
// El nombre accesible incluye la cuenta («Vincular Kick»): fuera de su fila también se sabe cuál es.
const NOMBRES = { steam: 'Steam', discord: 'Discord', epic: 'Epic Games', kick: 'Kick', riot: 'Riot Games', youtube: 'YouTube' };
const accion = (vista, clave, verbo) => boton(red(vista, clave), `${verbo} ${NOMBRES[clave]}`);

test('cambiar el nombre se ve al momento en toda la web', async (t) => {
  const { estado, page, vista, errores } = await preparar(t);
  estado.ocupados.add('kairo');
  await boton(vista, 'Cambiar nombre').click();
  const d = page.locator('dialog[open]');
  const campo = d.getByLabel('Nombre de jugador');
  assert.equal(await campo.inputValue(), 'Jhoan');
  assert.equal(await boton(d, 'Guardar').isDisabled(), true, 'sin cambios no hay nada que guardar');
  await campo.fill('con espacios');
  assert.equal(await boton(d, 'Guardar').isDisabled(), true);
  await campo.fill('Kairo');
  await boton(d, 'Guardar').click();
  await d.getByRole('alert').filter({ hasText: 'ya lo usa otro jugador' }).waitFor();
  await campo.fill('Jhoan_V4');
  await boton(d, 'Guardar').click();
  await d.waitFor({ state: 'detached' });
  await vista.getByRole('status').filter({ hasText: 'Nombre cambiado' }).waitFor();
  assert.equal(estado.nombres.get(JHOAN.sub), 'Jhoan_V4');
  assert.equal(await vista.locator('.va-profile .va-person h2').innerText(), 'Jhoan_V4');
  await page.locator('header button.profile').filter({ hasText: 'Jhoan_V4' }).waitFor();
  assert.equal(await page.getAttribute('button.profile', 'aria-label'), 'Jhoan_V4');
  // El perfil, sin recargar la página, ya lo enseña.
  await page.evaluate(() => (location.hash = '#perfil'));
  await vista.locator('.va-pf-datos h1', { hasText: 'Jhoan_V4' }).waitFor();
  assert.deepEqual(errores, []);
});

test('la foto se recorta en el navegador, cambia en toda la web y se puede quitar', async (t) => {
  const { estado, page, vista } = await preparar(t);
  const cabecera = vista.locator('.va-profile .va-avatar img');
  await boton(vista, 'Quitar foto').waitFor();
  const elegir = vista.getByLabel('Cambiar foto');
  await elegir.setInputFiles({ name: 'rota.png', mimeType: 'image/png', buffer: Buffer.from('no es una imagen') });
  await vista.getByRole('alert').filter({ hasText: 'No se pudo leer esa imagen' }).waitFor();
  assert.equal(hechas(estado, '/perfil/foto').length, 0);
  await elegir.setInputFiles({ name: 'yo.png', mimeType: 'image/png', buffer: PNG });
  await vista.getByRole('status').filter({ hasText: 'Foto cambiada' }).waitFor();
  assert.match(hechas(estado, '/perfil/foto')[0].imagen, /^data:image\/webp;base64,/);
  const nueva = estado.fotos.get(JHOAN.sub).avatar;
  assert.equal(await cabecera.getAttribute('src'), nueva);
  await page.locator(`header button.profile img[src="${nueva}"]`).waitFor();
  await boton(vista, 'Quitar foto').click();
  await vista.getByRole('status').filter({ hasText: 'Foto quitada' }).waitFor();
  assert.equal(await cabecera.getAttribute('src'), JHOAN.picture, 'vuelve la de la cuenta con la que entras');
  await boton(vista, 'Quitar foto').waitFor({ state: 'hidden' });
  await page.locator(`header button.profile img[src="${JHOAN.picture}"]`).waitFor();
});

test('una foto con mucho detalle cabe también en los navegadores que no escriben WebP', async (t) => {
  const { page } = await preparar(t);
  const { grande, logo } = await page.evaluate(async () => {
    const original = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function (tipo, calidad) {
      return original.call(this, tipo === 'image/webp' ? 'image/png' : tipo, calidad); // como Safari
    };
    const { recortar } = await import('/arena/imagen.js');
    const ruido = (lado) => {
      const lienzo = new OffscreenCanvas(lado, lado);
      const datos = new ImageData(lado, lado);
      for (let i = 0; i < datos.data.length; i++) datos.data[i] = i % 4 === 3 ? 255 : (i * 2654435761) >>> 24;
      lienzo.getContext('2d').putImageData(datos, 0, 0);
      return lienzo.convertToBlob({ type: 'image/png' });
    };
    return { grande: await recortar(await ruido(900), 512), logo: await recortar(new Blob([await (await fetch('/ui/vants-emblema-v.png')).arrayBuffer()]), 64) };
  });
  assert.match(grande, /^data:image\/jpeg;base64,/);
  assert.ok(grande.length < 400_000, String(grande.length));
  assert.match(logo, /^data:image\/png;base64,/, 'un logo pequeño conserva la transparencia');
});

test('las redes se guardan juntas y dicen cuál no vale', async (t) => {
  const { estado, page, vista } = await preparar(t, {
    antes: (s) => s.publico.set(JHOAN.sub, { banner: 'https://img.test/banner.png', redes: { twitch: 'jhoantv', x: '"><img src=x>' } }),
  });
  const form = vista.getByRole('form', { name: 'Redes' });
  await form.locator('input:enabled').first().waitFor();
  assert.equal(await form.getByLabel('Twitch').inputValue(), 'jhoantv');
  assert.equal(await form.getByLabel('X', { exact: true }).inputValue(), '"><img src=x>', 'el valor se escapa');
  await form.getByLabel('X', { exact: true }).fill('javascript:alert(1)');
  await boton(form, 'Guardar redes').click();
  await form.getByRole('alert').filter({ hasText: 'X' }).waitFor();
  assert.equal(await form.getByLabel('X', { exact: true }).evaluate((i) => i === document.activeElement), true);
  await form.getByLabel('X', { exact: true }).fill('@jhoan');
  await form.getByLabel('Instagram').fill('instagram.com/jhoan');
  await boton(form, 'Guardar redes').click();
  await form.getByRole('status').filter({ hasText: 'Redes guardadas' }).waitFor();
  assert.deepEqual(estado.publico.get(JHOAN.sub), {
    banner: 'https://img.test/banner.png',
    redes: { twitch: 'jhoantv', x: '@jhoan', instagram: 'https://instagram.com/jhoan' },
  });
  assert.equal(await page.locator('#va-page img[src=x]').count(), 0);
});

test('Conexiones enseña cada cuenta, vincula en la página del proveedor y desconecta', async (t) => {
  const { estado, page, context, vista, errores } = await preparar(t, {
    ruta: 'configuracion/conexiones',
    antes(s) {
      s.vinculos.set(JHOAN.sub, [{ platform: 'discord', handle: '<i>jhoan</i>' }, { platform: 'twitch', handle: 'jhoantv' }]);
      s.epic.set(JHOAN.sub, 'JhoanEpic');
    },
  });
  await red(vista, 'discord').getByText('<i>jhoan</i>').waitFor();
  assert.match(await texto(red(vista, 'epic')), /Epic Games JhoanEpic Vinculada Desconectar/i);
  assert.match(await texto(red(vista, 'riot')), /cuando Riot apruebe/i);
  assert.equal(await red(vista, 'riot').getByRole('button').count(), 0);

  await t.test('desconectar pide confirmación y avisa de lo que cambia al entrar con Discord', async () => {
    await accion(vista, 'discord', 'Desconectar').click();
    const d = page.locator('dialog[open]');
    assert.match(await texto(d), /cuenta nueva/i);
    await boton(d, 'Cancelar').click();
    assert.equal(hechas(estado, '/fn/linker/api/link/unlink').length, 0);
    await accion(vista, 'epic', 'Desconectar').click();
    assert.doesNotMatch(await texto(d), /cuenta nueva/i);
    await boton(d, 'Desconectar').click();
    await vista.getByRole('status').filter({ hasText: 'Epic Games desconectada' }).waitFor();
    await accion(vista, 'epic', 'Vincular').waitFor();
    assert.equal(estado.epic.size, 0);
    assert.equal(await accion(vista, 'epic', 'Vincular').evaluate((b) => b === document.activeElement), true, 'el foco sigue en su fila');
  });

  await t.test('vincular lleva a la página oficial', async () => {
    await context.route('https://id.kick.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<h1>Kick</h1>' }));
    estado.falla = (p) => p.endsWith('/start');
    await accion(vista, 'kick', 'Vincular').click();
    await vista.getByRole('alert').filter({ hasText: 'No se pudo abrir Kick' }).waitFor();
    estado.falla = null;
    await accion(vista, 'kick', 'Vincular').click();
    await page.waitForURL('https://id.kick.com/oauth/authorize?state=estado-kick');
    assert.deepEqual(hechas(estado, '/fn/linker/api/link/start').at(-1), { platform: 'kick', return_to: 'https://vants.cc/es/settings/connections' });
  });
  assert.deepEqual(errores, []);
});

test('al volver del proveedor se ve si la cuenta quedó vinculada o por qué no', async (t) => {
  const { e, page, vista } = await preparar(t, {
    ruta: 'configuracion/conexiones?linked=twitch',
    antes: (s) => s.vinculos.set(JHOAN.sub, [{ platform: 'twitch', handle: 'jhoantv' }]),
  });
  await vista.getByRole('status').filter({ hasText: 'Twitch vinculada' }).waitFor();
  assert.equal(new URL(page.url()).hash, '#configuracion/conexiones', 'al recargar no se repite el aviso');
  for (const [motivo, aviso] of [
    ['cancelado', /cancelado la autorización/i], ['epic_state', /ha caducado/i], ['epic_ya_vinculada', /ya está en otro perfil/i],
    ['intercambio_epic_400_corrective_action_required_PRIVACY_POLICY_ACCEPTANCE', /política de privacidad/i], ['proveedor_raro', /No se ha podido vincular/i],
  ]) {
    await page.goto(baseNavegador(e) + '/es/settings/connections?linkerr=' + motivo);
    await vista.getByRole('alert').filter({ hasText: aviso }).waitFor();
  }
  await red(vista, 'twitch').getByText('jhoantv').waitFor();
});

test('YouTube se vincula, vuelve a esta pestaña con el resultado y se desconecta', async (t) => {
  const { e, estado, page, context, vista, errores } = await preparar(t, { ruta: 'configuracion/conexiones' });
  // Google devuelve a /perfil/creditos?youtube=…, que abre /youtube. `vuelta`: con qué responde.
  let vuelta;
  await context.route('https://accounts.google.com/**', (r) => r.fulfill({ status: 302, headers: { location: `${baseNavegador(e)}/perfil/creditos?youtube=${vuelta}` } }));
  for (const [respuesta, aviso] of [['cancelado', /cancelado la autorización/i], ['error&motivo=permiso', /marca esa casilla/i], ['error&motivo=estado', /ha caducado/i], ['error&motivo=google_token_500', /No se ha podido vincular/i]]) {
    vuelta = respuesta;
    await accion(vista, 'youtube', 'Vincular').click();
    await vista.getByRole('alert').filter({ hasText: aviso }).waitFor();
  }
  vuelta = 'conectado';
  estado.youtube.set(JHOAN.sub, '');
  await accion(vista, 'youtube', 'Vincular').click();
  await vista.getByRole('status').filter({ hasText: 'Cuenta de YouTube vinculada' }).waitFor();
  assert.equal(new URL(page.url()).hash, '#configuracion/conexiones');
  assert.match(await texto(red(vista, 'youtube')), /publicar en tu canal .* Vinculada Desconectar/i, 'sin nombre de canal se dice para qué sirve');

  await accion(vista, 'youtube', 'Desconectar').click();
  const d = page.locator('dialog[open]');
  assert.match(await texto(d), /siguen en YouTube/i);
  await boton(d, 'Desconectar').click();
  await vista.getByRole('status').filter({ hasText: 'YouTube desconectada' }).waitFor();
  assert.equal(estado.youtube.size, 0);

  // Quien conecta desde VANTS PC llega sin haber pasado por aquí: sigue viendo la página que le manda a la app.
  await page.goto(baseNavegador(e) + '/perfil/creditos?youtube=conectado');
  await page.getByRole('heading', { name: 'YouTube conectado' }).waitFor();
  await page.getByText('volver a VANTS PC').waitFor();
  assert.deepEqual(errores, []);
});

test('Allstar va en la lista de cuentas: dice qué falta, se conecta, busca tus clips y se desconecta', async (t) => {
  const { estado, page, vista, errores } = await preparar(t, { ruta: 'configuracion/conexiones?allstar' });
  const fila = red(vista, 'allstar');
  assert.equal(await vista.locator('[data-cx="cuentas"] > [data-red]').last().getAttribute('data-red'), 'allstar');
  await fila.getByText('Vincula primero tu cuenta de Steam').waitFor();
  await page.waitForFunction(() => document.activeElement?.closest('[data-red="allstar"]')); // ?allstar la deja a la vista
  // Lo que falta está en la misma página: el botón lleva a esa cuenta.
  await boton(fila, 'Ir a Steam').click();
  assert.equal(await page.evaluate(() => document.activeElement.closest('[data-red]').dataset.red), 'steam');

  const pasos = {
    sin_discord: [/Vincula tu cuenta de Discord/, 'Ir a Discord'],
    otra_cuenta: [/otra cuenta de VANTS/, 'Ir a Steam'],
    fuera_servidor: [/servidor de Discord de VANTS/, null],
  };
  for (const [paso, [dice, lleva]] of Object.entries(pasos)) {
    estado.allstar.set(JHOAN.sub, { estado: paso, visible: true, clips: 0 });
    await page.reload();
    await fila.getByText(dice).waitFor();
    if (lleva) await boton(fila, lleva).waitFor();
  }
  assert.equal(await fila.getByRole('link', { name: 'Entrar en el Discord' }).getAttribute('href'), 'https://discord.gg/7HdrQffZUj');

  // Con lo demás en orden se conecta aquí mismo, diciendo antes quién verá los clips.
  estado.allstar.set(JHOAN.sub, { estado: 'desconectado', conectada: false, visible: true, clips: 0 });
  await page.reload();
  await boton(fila, 'Conectar Allstar').click();
  const d = page.locator('dialog[open]');
  assert.match(await texto(d), /otros jugadores/i);
  await boton(d, 'Conectar').click();
  await fila.getByRole('status').filter({ hasText: 'Allstar conectada' }).waitFor();
  await fila.getByText('Conectada', { exact: true }).waitFor();
  await fila.getByText('Allstar no nos ha dado ningún clip de CS2 de tu cuenta de Steam').waitFor();
  const abrirla = fila.getByRole('link', { name: 'Abrir Allstar' });
  assert.deepEqual([await abrirla.getAttribute('href'), await abrirla.getAttribute('rel')], ['https://allstar.gg/connectedaccounts', 'noopener noreferrer']);
  estado.allstarNuevos = 4;
  await boton(fila, 'Buscar clips').click();
  await fila.getByText('4 clips en VANTS').waitFor();
  assert.equal(await fila.getByRole('link', { name: 'Ver tus clips' }).getAttribute('href'), '#cs2/clips/manage');
  assert.equal(hechas(estado, '/allstar/revisar').length, 1);

  await boton(fila, 'Desconectar Allstar').click();
  assert.match(await texto(d), /En tu cuenta de Allstar no cambia nada/i);
  await boton(d, 'Desconectar').click();
  await fila.getByRole('status').filter({ hasText: 'Allstar desconectada' }).waitFor();
  assert.equal(await boton(fila, 'Conectar Allstar').evaluate((b) => b === document.activeElement), true);
  assert.equal(await fila.getByRole('link', { name: 'Ver tus clips' }).count(), 0);
  assert.deepEqual(errores, []);
});

test('Riot se vincula aceptando antes que tus estadísticas serán públicas', async (t) => {
  const { estado, page, context, vista } = await preparar(t, { ruta: 'configuracion/conexiones?riot', inicial: { riotListo: true } });
  await context.route('https://auth.riotgames.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<h1>Riot</h1>' }));
  const vincular = accion(vista, 'riot', 'Vincular');
  await vincular.waitFor();
  await page.waitForFunction(() => document.activeElement?.closest('[data-red="riot"]'), null, { timeout: 3000 });
  await vincular.click();
  const d = page.locator('dialog[open]');
  assert.match(await texto(d), /podrán verlas otros jugadores/i);
  assert.equal(await boton(d, 'Continuar con Riot').isDisabled(), true);
  await d.getByRole('checkbox').check();
  await boton(d, 'Continuar con Riot').click();
  await page.waitForURL('https://auth.riotgames.com/authorize?state=estado-riot');
  assert.equal(hechas(estado, '/riot/conectar').length, 1);
});

test('los canales de directo se guardan y se validan', async (t) => {
  const { estado, vista } = await preparar(t, {
    ruta: 'configuracion/conexiones',
    antes: (s) => s.canales.set(JHOAN.sub, { twitch: 'jhoantv', kick: null }),
  });
  const form = vista.getByRole('form', { name: 'Canales de directo' });
  await form.locator('input:enabled').first().waitFor();
  assert.equal(await form.getByLabel('Canal de Twitch').inputValue(), 'jhoantv');
  await form.getByLabel('Canal de Kick').fill('mi canal');
  await boton(form, 'Guardar canales').click();
  await form.getByRole('alert').filter({ hasText: 'Kick' }).waitFor();
  await form.getByLabel('Canal de Kick').fill('https://kick.com/Jhoan_Live');
  await boton(form, 'Guardar canales').click();
  await form.getByRole('status').filter({ hasText: 'Canales guardados' }).waitFor();
  assert.deepEqual(estado.canales.get(JHOAN.sub), { twitch: 'jhoantv', kick: 'jhoan_live' });
  assert.equal(await form.getByLabel('Canal de Kick').inputValue(), 'jhoan_live');
});

test('si algo no responde se dice y se puede reintentar', async (t) => {
  const { estado, page, vista } = await preparar(t, { ruta: 'configuracion/conexiones', antes: (s) => (s.falla = () => true) });
  await vista.getByText('No se ha podido comprobar', { exact: false }).first().waitFor();
  assert.equal(await vista.getByRole('form', { name: 'Canales de directo' }).locator('input:enabled').count(), 0, 'sin leer los canales no se pisan');
  estado.falla = null;
  await boton(vista, 'Reintentar').click();
  await accion(vista, 'steam', 'Vincular').waitFor();
  estado.falla = () => true;
  await page.evaluate(() => (location.hash = '#configuracion'));
  const redes = vista.getByRole('form', { name: 'Redes' });
  await redes.getByRole('alert').filter({ hasText: 'No se pudieron cargar' }).waitFor();
  assert.equal(await redes.locator('input:enabled').count(), 0);
});

test('solo Riot dice «Próximamente»: si a otra plataforma le falla algo, se dice y se puede reintentar', async (t) => {
  const { estado, vista, errores } = await preparar(t, { ruta: 'configuracion/conexiones', antes: (s) => (s.plataformas = { twitch: 'falta TWITCH_CLIENT_ID' }) });
  await accion(vista, 'kick', 'Vincular').waitFor();
  const pronto = () => vista.locator('[data-red]').filter({ hasText: /próximamente/i }).evaluateAll((f) => f.map((x) => x.dataset.red));
  assert.deepEqual(await pronto(), ['riot']);
  assert.match(await texto(red(vista, 'twitch')), /^Twitch Ahora mismo no se puede vincular\.$/);
  estado.plataformas = {};
  await boton(vista, 'Reintentar').click();
  await boton(red(vista, 'twitch'), 'Vincular Twitch').waitFor();
  assert.deepEqual(await pronto(), ['riot']);
  assert.equal(await boton(vista, 'Reintentar').count(), 0, 'que Riot esté pendiente no es un fallo');
  assert.deepEqual(errores, []);
});

test('Conexiones no pide una URL de intercambio que no se puede poner: cada cuenta dice su estado una sola vez', async (t) => {
  for (const sesion of [JHOAN, null]) {
    const { vista, errores } = await preparar(t, { ruta: 'configuracion/conexiones', sesion });
    await red(vista, 'steam').waitFor();
    if (sesion) await accion(vista, 'steam', 'Vincular').waitFor();
    assert.doesNotMatch(await texto(vista), /intercambio|pendiente de conexión/i);
    assert.equal(await vista.getByRole('heading', { name: 'Contactos', exact: true }).count(), sesion ? 1 : 0, 'los contactos siguen en su sitio');
    assert.deepEqual(errores, []);
  }
});

test('entre pestañas de Configuración solo se mueve el contenido: sin corte de pantalla y sin perder el sitio ni el foco', async (t) => {
  for (const ancho of [360, 1920]) {
    const { page, vista, errores } = await preparar(t);
    await page.setViewportSize({ width: ancho, height: 844 });
    await page.evaluate(() => {
      const antes = document.startViewTransition.bind(document);
      window.cortes = 0;
      document.startViewTransition = (f) => (window.cortes++, antes(f));
    });
    // En la misma tarea en la que cambia: qué se mueve, dónde está el foco y cuánto se ha desplazado la página.
    const cambiar = (nombre) => vista.getByRole('link', { name: nombre, exact: true }).evaluate(async (a) => {
      a.focus({ preventScroll: true });
      scrollTo(0, 40);
      const cambio = new Promise((r) => addEventListener('hashchange', r, { once: true }));
      a.click();
      await cambio;
      return {
        mueve: document.getAnimations().filter((x) => !(x instanceof CSSTransition) && !(x instanceof CSSAnimation)).map((x) => x.effect.target.closest('nav') !== null),
        foco: document.activeElement.textContent.trim(), cortes: window.cortes, alto: scrollY,
      };
    });
    const r = await cambiar('Conexiones');
    assert.equal(r.cortes, 0, 'sin corte a pantalla completa');
    assert.ok(r.mueve.length > 0 && !r.mueve.includes(true), 'se mueve el contenido, no las pestañas');
    assert.equal(r.foco, 'Conexiones');
    assert.equal(r.alto, 40);
    await accion(vista, 'steam', 'Vincular').click({ trial: true });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const quieta = await cambiar('Seguridad');
    assert.deepEqual([quieta.mueve, quieta.foco, quieta.alto], [[], 'Seguridad', 40]);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => (location.hash = '#guia'));
    await page.locator('#va-page[data-route="guia"]').waitFor();
    assert.equal(await page.evaluate(() => window.cortes), 1, 'al salir de Configuración sí hay corte');
    assert.deepEqual(errores, []);
  }
});

test('en el móvil cabe todo y sin sesión solo se ofrece entrar', async (t) => {
  const { page, vista } = await preparar(t, { movil: true });
  await boton(vista, 'Quitar foto').waitFor();
  const cabe = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  assert.ok(await cabe());
  await page.evaluate(() => (location.hash = '#configuracion/conexiones'));
  await accion(vista, 'steam', 'Vincular').waitFor();
  assert.ok(await cabe());

  const invitado = await preparar(t, { sesion: null, ruta: 'configuracion/conexiones' });
  await invitado.vista.getByRole('link', { name: 'Entrar', exact: true }).first().waitFor();
  assert.equal(await invitado.vista.getByRole('button', { name: 'Vincular' }).count(), 0);
  assert.equal(await invitado.vista.getByRole('link', { name: 'Entrar', exact: true }).first().getAttribute('href'), '/entrar?volver=%2F%23configuracion%2Fconexiones');
  await invitado.page.evaluate(() => (location.hash = '#configuracion'));
  await invitado.vista.getByText('Vista de invitado').waitFor();
  assert.equal(await boton(invitado.vista, 'Cambiar nombre').count(), 0);
  // La portada lee datos públicos de `vants`; de la cuenta no se pide nada.
  assert.deepEqual(invitado.estado.pedidas.filter(([servicio]) => servicio !== 'web'), []);
  assert.deepEqual(invitado.errores, []);
});
