// La ventana del chat (public/arena/chat.js), junto a la columna de comunidad: dos jugadores del mismo equipo hablando en directo,
// el chat global por idioma, los menús y lo que pasa cuando algo falla.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { AJENO, DUENO, PID_DUENO, entrar, EQUIPO, equipoPublicado, JHOAN, montarChat, OTRO } from './helpers/chat-falso.mjs';
import { abrir, baseNavegador } from './helpers/navegador.mjs';

const boton = (p, name) => p.getByRole('button', { name, exact: true });
const opcion = (p, name) => p.getByRole('menuitem', { name, exact: true });

async function preparar(t, opciones = {}) {
  const int = montarChat(crearIntFalso());
  const e = await crearEntorno({ int, plataforma: equipoPublicado, dueno: PID_DUENO, ...opciones });
  t.after(() => e.dispose());
  const errores = [];
  async function navegador(user, { movil = false } = {}) {
    const { browser, page } = await abrir(e, '/', { cookie: int.crearSesion(user) });
    t.after(() => browser.close());
    page.setDefaultTimeout(8000);
    page.on('pageerror', (err) => errores.push(err.message));
    await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    const chat = page.locator('#va-chat');
    const input = chat.getByPlaceholder('Escribe un mensaje');
    const escribir = async (texto) => {
      await input.fill(texto);
      await input.press('Enter');
    };
    return { page, chat, input, escribir };
  }
  return { e, int, navegador, errores };
}

test('dos jugadores del mismo equipo hablan en directo', async (t) => {
  const { navegador, errores } = await preparar(t);
  const [a, b] = await Promise.all([navegador(JHOAN), navegador(OTRO)]);
  // Con un solo equipo, su botón de la columna abre el chat.
  await boton(a.page.locator('#va-rail'), 'Chat de equipo').click();
  await a.chat.getByText('Todavía no ha escrito nadie').waitFor();
  const titulo = a.chat.locator('.va-ch-titulo');
  assert.match(await titulo.innerText(), /Los V\s*LV/i);
  assert.equal(await titulo.locator('.va-bandera').getAttribute('src'), '/ui/banderas/ve.svg');
  assert.equal(await titulo.locator('img').first().getAttribute('src'), '/int/equipos/logo/los-v?v=1');
  await a.chat.locator('.va-ch-presentes').getByText('1 jugador', { exact: true }).waitFor();
  assert.equal(await boton(a.page.locator('#va-rail'), 'Chat de equipo').getAttribute('aria-pressed'), 'true');

  await boton(b.page.locator('#va-rail'), 'Chat de equipo').click();
  await a.chat.locator('.va-ch-presentes').getByText('2 jugadores').waitFor();
  assert.equal(await a.chat.locator('.va-ch-presentes img').count(), 2);
  await a.escribir('<img src=x onerror=alert(1)> A las 8');
  const llega = b.chat.locator('.va-ch-mensaje');
  await llega.getByText('<img src=x onerror=alert(1)> A las 8').waitFor();
  assert.match(await llega.innerText(), /Jhoan/);
  assert.equal(await llega.getByRole('link', { name: 'Jhoan' }).getAttribute('href'), '#u/jhoan');
  assert.equal(await llega.locator('.va-ch-globo img').count(), 0);
  assert.equal(await a.chat.locator('.va-ch-propio').count(), 1);
  assert.equal(await a.input.inputValue(), '');
  await b.escribir('Vale');
  await a.chat.getByText('Vale').waitFor();

  // Borrar lo tuyo lo quita en los dos lados.
  await a.chat.locator('.va-ch-propio').hover();
  await a.chat.locator('.va-ch-propio [data-opciones]').click();
  await opcion(a.chat, 'Borrar mensaje').click();
  await b.chat.getByText('A las 8').waitFor({ state: 'detached' });
  assert.deepEqual(errores, []);
});

test('el menú, minimizar con lo que llega, los emojis y cerrar', async (t) => {
  const { e, navegador, errores } = await preparar(t);
  const otro = await entrar(e, OTRO);
  await otro.enviar(EQUIPO, 'antes de entrar');
  const { page, chat, input } = await navegador(JHOAN);
  const rail = page.locator('#va-rail');
  // Hay algo sin leer de tu equipo: un punto en su botón, que se va al abrirlo.
  await rail.locator('[data-social="equipos"][data-pendiente]').waitFor();
  await boton(rail, 'Chat de equipo').click();
  await chat.getByText('antes de entrar').waitFor();
  await rail.locator('[data-social="equipos"]:not([data-pendiente])').waitFor();

  await boton(chat, 'Opciones del chat').click();
  assert.deepEqual(await chat.getByRole('menuitem').allInnerTexts(), ['Ir al equipo', 'Configuración de mensajes']);
  await page.keyboard.press('Escape');
  assert.equal(await chat.getByRole('menuitem').count(), 0);
  assert.equal(await chat.isVisible(), true, 'Escape cierra primero el menú');
  await boton(chat, 'Abrir emojis').click();
  await boton(chat, '🔥').click();
  assert.equal(await input.inputValue(), '🔥');

  await chat.locator('.va-ch-presentes').getByText('1 jugador', { exact: true }).waitFor();
  await boton(chat, 'Minimizar chat').click();
  assert.equal(await input.isVisible(), false);
  await otro.enviar(EQUIPO, 'mientras estaba minimizado');
  await chat.locator('.va-ch-chapa').getByText('1', { exact: true }).waitFor();
  await boton(chat, 'Abrir chat').click();
  await chat.getByText('mientras estaba minimizado').waitFor();
  assert.equal(await chat.locator('.va-ch-chapa').isVisible(), false);
  assert.equal(await input.inputValue(), '🔥', 'lo que estabas escribiendo sigue ahí');

  await boton(chat, 'Opciones del chat').click();
  await opcion(chat, 'Ir al equipo').click();
  await page.locator('#va-page[data-route="equipos?mios"], #va-page[data-route="equipos"]').waitFor();
  assert.equal(await chat.isVisible(), true, 'el chat sigue al cambiar de sección');
  await boton(rail, 'Chat de equipo').click();
  assert.equal(await chat.isVisible(), false);
  assert.deepEqual(errores, []);
});

test('el chat global va por idiomas; se denuncia, se bloquea y se desbloquea', async (t) => {
  const { e, navegador, errores } = await preparar(t);
  const ajeno = await entrar(e, AJENO);
  await ajeno.enviar('es', 'molesto');
  await ajeno.enviar('en', 'hello');
  const { page, chat, escribir } = await navegador(JHOAN);
  await boton(page.locator('#va-rail'), 'Chat global').click();
  await chat.getByText('molesto').waitFor();
  assert.equal(await boton(chat, '#español').getAttribute('aria-pressed'), 'true');
  await boton(chat, '#english').click();
  await chat.getByText('hello').waitFor();
  assert.equal(await chat.getByText('molesto').count(), 0);
  await boton(chat, '#español').click();
  await chat.getByText('molesto').waitFor();

  const opciones = async (nombre) => {
    await chat.locator('.va-ch-mensaje').first().hover();
    await chat.locator('[data-opciones]').first().click();
    if (nombre) await opcion(chat, nombre).click();
  };
  await opciones();
  assert.deepEqual(await chat.getByRole('menuitem').allInnerTexts(), ['Ver perfil', 'Denunciar', 'Bloquear a Ajeno']);
  await opcion(chat, 'Denunciar').click();
  await boton(page.locator('dialog'), 'Denunciar').click();
  await chat.getByText('Hemos recibido tu denuncia').waitFor();
  assert.equal((await e.db.prepare('SELECT COUNT(*) AS n FROM arena_denuncias').first()).n, 1);
  await opciones('Bloquear a Ajeno');
  await boton(page.locator('dialog'), 'Bloquear').click();
  await chat.getByText('Todavía no ha escrito nadie').waitFor();
  await boton(chat, 'Opciones del chat').click();
  await opcion(chat, 'Configuración de mensajes').click();
  await boton(page.locator('dialog'), 'Desbloquear').click();
  await chat.getByText('molesto').waitFor();
  await boton(page.locator('dialog'), 'Listo').click();

  // Las imágenes, solo en el equipo.
  await boton(chat, 'Añadir').click();
  assert.equal(await chat.getByRole('menuitem', { name: /Imagen/ }).isDisabled(), true);
  await page.keyboard.press('Escape');
  // Si vas muy rápido te lo dice y no pierdes lo escrito.
  for (let i = 0; i < 6; i++) await escribir('línea ' + i);
  await chat.getByText('Vas muy rápido').waitFor();
  assert.match(await chat.getByPlaceholder('Escribe un mensaje').inputValue(), /línea/);
  assert.deepEqual(errores, []);
});

test('imagen en el chat de equipo', async (t) => {
  const { navegador, errores } = await preparar(t);
  const { page, chat } = await navegador(JHOAN);
  await boton(page.locator('#va-rail'), 'Chat de equipo').click();
  await chat.getByText('Todavía no ha escrito nadie').waitFor();
  const png = Buffer.from(await page.evaluate(() => {
    const l = document.createElement('canvas');
    l.width = 2000;
    l.height = 1000;
    l.getContext('2d').fillRect(0, 0, 2000, 1000);
    return l.toDataURL('image/png').split(',')[1];
  }), 'base64');
  await chat.locator('[type="file"]').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png });
  const imagen = chat.locator('.va-ch-globo img');
  await imagen.waitFor();
  await page.waitForFunction(() => document.querySelector('.va-ch-globo img').naturalWidth === 1280);
  await chat.locator('[type="file"]').setInputFiles({ name: 'mala.png', mimeType: 'image/png', buffer: Buffer.from('no es una imagen') });
  await chat.getByText('Esa imagen no se puede abrir').waitFor();
  assert.deepEqual(errores, []);
});

test('el dueño modera; sin sala en directo el chat sigue; y en el móvil cabe', async (t) => {
  const { e, navegador, errores } = await preparar(t, { salas: false });
  const [ajeno, dueno] = await Promise.all([entrar(e, AJENO), entrar(e, DUENO)]);
  await dueno.pedir('ficha');
  await ajeno.enviar('es', 'insulto');
  const { page, chat, escribir } = await navegador(DUENO, { movil: true });
  await boton(page, 'Abrir comunidad').click();
  await boton(page.locator('#va-social'), 'Chat global').click();
  await chat.getByText('insulto').waitFor();
  await chat.locator('[data-opciones]').first().click();
  await opcion(chat, 'Silenciar 24 horas').click();
  await chat.getByText('no podrá escribir en el chat global durante 24 horas').waitFor();
  assert.equal((await ajeno.enviar('es', 'más')).d.error, 'silenciado');
  await escribir('Aquí no se insulta');
  await chat.locator('.va-ch-propio').getByText('Aquí no se insulta').waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const caja = await chat.locator('form').boundingBox();
  assert.ok(caja.x >= 0 && caja.x + caja.width <= 390 && caja.y + caja.height <= 844, JSON.stringify(caja));
  await boton(chat, 'Cerrar chat').click();
  assert.equal(await chat.isVisible(), false);
  assert.deepEqual(errores, []);
});
