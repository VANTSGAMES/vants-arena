// Lo social en pantalla: la tarjeta de un jugador (tarjeta.js), el panel de amigos (amigos.js), los mensajes privados, los botones
// de un perfil ajeno y el buscador (buscador.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { AJENO, entrar, equipoPublicado, JHOAN, montarChat, OTRO } from './helpers/chat-falso.mjs';
import { abrir } from './helpers/navegador.mjs';

const boton = (p, name) => p.getByRole('button', { name, exact: true });

async function preparar(t) {
  const int = montarChat(crearIntFalso());
  const e = await crearEntorno({ int, plataforma: equipoPublicado });
  t.after(() => e.dispose());
  const errores = [];
  async function navegador(user, ruta = '/', { movil = false } = {}) {
    const { browser, page } = await abrir(e, ruta, user ? { cookie: int.crearSesion(user) } : {});
    t.after(() => browser.close());
    page.setDefaultTimeout(8000);
    page.on('pageerror', (err) => errores.push(err.message));
    await page.setViewportSize(movil ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    return page;
  }
  async function jugador(user) {
    const j = await entrar(e, user);
    const { alias } = (await j.pedir('yo')).d.ficha;
    const { pid } = (await j.pedir('tarjeta/' + alias)).d.jugador;
    return { ...j, alias, pid, amigo: (accion, otro, mas) => j.pedir('amigos/' + accion, { pid: otro.pid, ...mas }) };
  }
  return { e, int, navegador, jugador, errores };
}

test('al pasar por un nombre sale su tarjeta: seguir, pedir amistad, aceptarla y hablar en privado', async (t) => {
  const { navegador, jugador, errores } = await preparar(t);
  const [jhoan, otro] = [await jugador(JHOAN), await jugador(OTRO)];
  await otro.enviar('es', 'Buenas');
  const a = await navegador(JHOAN);
  await boton(a.locator('#va-rail'), 'Chat global').click();
  await a.locator('#va-chat').getByText('1 jugador', { exact: true }).waitFor(); // ya no se mueve nada debajo del ratón
  await a.locator('#va-chat').getByRole('link', { name: 'OtroJugador' }).hover();
  const tarjeta = a.getByRole('dialog', { name: 'OtroJugador' });
  await tarjeta.waitFor();
  assert.equal(await tarjeta.getByRole('link', { name: 'Ver perfil' }).getAttribute('href'), '#u/' + otro.alias);
  await boton(tarjeta, 'Seguir').click();
  await boton(tarjeta, 'Siguiendo').waitFor();
  await boton(tarjeta, 'Agregar amigo').click();
  await boton(tarjeta, 'Solicitud enviada').waitFor();
  // Se cierra al salir de ella.
  await a.mouse.move(400, 300);
  await tarjeta.waitFor({ state: 'detached' });

  const b = await navegador(OTRO);
  const amigosDeB = boton(b.locator('#va-rail'), 'Amigos');
  await b.locator('#va-rail [data-social="amigos"][data-pendiente]').waitFor();
  await amigosDeB.click();
  const panel = b.locator('#va-social');
  await panel.getByText('Solicitudes', { exact: true }).waitFor();
  await boton(panel, 'Aceptar a Jhoan').click();
  await panel.locator('[data-amigo-fila]').getByText('Jhoan').waitFor();
  await b.locator('#va-rail [data-social="amigos"]:not([data-pendiente])').waitFor();
  // Su fila abre la conversación.
  await boton(panel, 'Escribir a Jhoan').click();
  const chat = b.locator('#va-chat');
  assert.match(await chat.locator('.va-ch-titulo').innerText(), /Jhoan/);
  await chat.getByPlaceholder('Escribe un mensaje').fill('¿Entramos?');
  await chat.getByPlaceholder('Escribe un mensaje').press('Enter');
  await chat.locator('.va-ch-propio').getByText('¿Entramos?').waitFor();

  // Al otro le sale sin leer entre sus mensajes, y al abrirla se ve.
  await a.reload();
  await a.locator('#va-rail [data-social="chats"][data-pendiente]').waitFor();
  await boton(a.locator('#va-rail'), 'Abrir mensajes').click();
  await a.locator('#va-social .va-contact', { hasText: '¿Entramos?' }).click();
  await a.locator('#va-chat').getByText('¿Entramos?').waitFor();
  assert.equal((await jhoan.pedir('amigos')).d.amigos[0].pid, otro.pid);
  assert.deepEqual(errores, []);
});

test('el panel de amigos: vacío, retirar una solicitud y quitar a un amigo', async (t) => {
  const { navegador, jugador, errores } = await preparar(t);
  const [jhoan, otro, ajeno] = [await jugador(JHOAN), await jugador(OTRO), await jugador(AJENO)];
  const page = await navegador(JHOAN);
  const abrirPanel = () => boton(page.locator('#va-rail'), 'Amigos').click();
  const panel = page.locator('#va-social');
  await abrirPanel();
  await panel.getByText('Aún no tienes amigos').waitFor();
  await boton(panel, 'Buscar jugadores').click();
  await page.getByRole('dialog', { name: 'Buscar en VANTS' }).waitFor();
  await page.keyboard.press('Escape');

  await jhoan.amigo('pedir', ajeno);
  await jhoan.amigo('pedir', otro);
  await otro.amigo('aceptar', jhoan);
  await page.reload();
  await abrirPanel();
  await panel.getByText('Acaba de entrar').waitFor();
  await boton(panel, 'Retirar la solicitud a Ajeno').click();
  await panel.getByText('Ajeno').waitFor({ state: 'detached' });
  await boton(panel, 'Opciones de OtroJugador').click();
  await page.getByRole('menuitem', { name: 'Quitar de amigos' }).click();
  await boton(page.getByRole('dialog', { name: 'Quitar a OtroJugador' }), 'Quitar').click();
  await panel.getByText('Aún no tienes amigos').waitFor();
  assert.deepEqual((await jhoan.pedir('amigos')).d.enviadas, []);
  assert.deepEqual(errores, []);
});

test('en el perfil de otro están los mismos botones; sin sesión llevan a entrar', async (t) => {
  const { navegador, jugador, errores } = await preparar(t);
  const [, otro] = [await jugador(JHOAN), await jugador(OTRO)];
  const page = await navegador(JHOAN, '/#u/' + otro.alias);
  const cabecera = page.locator('.va-pf-portada');
  await boton(cabecera, 'Seguir').click();
  await boton(cabecera, 'Siguiendo').waitFor();
  await cabecera.getByText('1 seguidor', { exact: true }).waitFor();
  await boton(cabecera, 'Agregar amigo').click();
  await boton(cabecera, 'Solicitud enviada').click();
  await boton(cabecera, 'Agregar amigo').waitFor();

  const fuera = await navegador(null, '/#u/' + otro.alias);
  assert.equal(await fuera.locator('.va-pf-portada').getByRole('link', { name: 'Seguir' }).getAttribute('href'), '/entrar?volver=' + encodeURIComponent('/#u/' + otro.alias));
  assert.deepEqual(errores, []);
});

test('el buscador encuentra jugadores y secciones, y se maneja con el teclado', async (t) => {
  const { navegador, jugador, errores } = await preparar(t);
  const otro = await jugador(OTRO);
  const page = await navegador(JHOAN);
  const dialogo = page.getByRole('dialog', { name: 'Buscar en VANTS' });
  await page.locator('#va-rail').waitFor();
  await page.getByRole('button', { name: 'Buscar', exact: true }).first().click();
  await dialogo.waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 1); // la de la demo no se abre
  const campo = dialogo.getByPlaceholder('Jugadores, equipos, torneos o secciones');
  await campo.fill('otroj');
  const fila = dialogo.getByRole('option', { name: /OtroJugador/ });
  await fila.waitFor();
  await campo.press('Enter');
  await page.waitForURL('**/#u/' + otro.alias);
  await dialogo.waitFor({ state: 'detached' });
  await page.locator('.va-pf-portada').waitFor();

  await page.keyboard.press('Control+k');
  await campo.fill('rec');
  await dialogo.getByRole('option', { name: 'Recompensas' }).waitFor();
  await campo.fill('zzzzzz');
  await dialogo.getByText('No hay nada con «zzzzzz»').waitFor();
  await campo.fill('ran');
  await dialogo.getByRole('option', { name: 'Ranking' }).waitFor();
  await campo.press('ArrowDown');
  await campo.press('ArrowUp');
  await campo.press('Enter');
  await page.waitForURL('**/#ranking');
  assert.deepEqual(errores, []);
});

test('Configuración enseña tus contactos de verdad y deja desbloquear', async (t) => {
  const { navegador, jugador, errores } = await preparar(t);
  const [jhoan, otro, ajeno] = [await jugador(JHOAN), await jugador(OTRO), await jugador(AJENO)];
  await jhoan.hacer('bloquear', { pid: ajeno.pid, bloquear: true });
  await jhoan.amigo('seguir', otro, { seguir: true });
  const page = await navegador(JHOAN, '/#configuracion/conexiones');
  const contactos = page.locator('[data-contactos]');
  await contactos.getByText('Ajeno').waitFor();
  assert.match(await contactos.innerText(), /OtroJugador/);
  await boton(contactos, 'Desbloquear a Ajeno').click();
  await contactos.getByText('No has bloqueado a nadie').waitFor();
  await boton(contactos, 'Dejar de seguir a OtroJugador').click();
  await contactos.getByText('No sigues a nadie').waitFor();
  assert.deepEqual((await jhoan.pedir('amigos')).d.bloqueados, []);
  assert.deepEqual(errores, []);
});

test('en el móvil no hay tarjeta: tocar el nombre lleva a su perfil', async (t) => {
  const { navegador, jugador } = await preparar(t);
  const otro = await jugador(OTRO);
  await otro.enviar('es', 'Buenas');
  const page = await navegador(JHOAN, '/', { movil: true });
  await page.locator('#va-mobile').click();
  await page.locator('#va-social [data-social="global"]').click();
  await page.locator('#va-chat').getByRole('link', { name: 'OtroJugador' }).click();
  await page.waitForURL('**/#u/' + otro.alias);
  assert.equal(await page.locator('#va-tarjeta').count(), 0);
});

test('invitar a un amigo a tu sala le llega por el chat, y con un clic entra', async (t) => {
  const { navegador, jugador, errores } = await preparar(t);
  const [jhoan, otro] = [await jugador(JHOAN), await jugador(OTRO)];
  await jhoan.amigo('pedir', otro);
  await otro.amigo('aceptar', jhoan);
  const a = await navegador(JHOAN, '/#cs2/play');
  await a.locator('#va-page').getByRole('button', { name: 'Invitar' }).first().click();
  const dialogo = a.locator('dialog#va-jg-invitar[open]');
  await boton(dialogo, 'Invitar a OtroJugador').click();
  await dialogo.getByText('Invitación enviada').waitFor();
  assert.ok(await boton(dialogo, 'Invitar a OtroJugador').isDisabled());

  const b = await navegador(OTRO);
  await boton(b.locator('#va-rail'), 'Abrir mensajes').click();
  const conversacion = b.locator('#va-social .va-contact', { hasText: 'Jhoan' });
  await conversacion.getByLabel('1 sin leer').waitFor();
  assert.equal(await conversacion.getByLabel('1 sin leer').count(), 1);
  await conversacion.click();
  await conversacion.getByLabel('1 sin leer').waitFor({ state: 'detached' }); // ya está leída
  const entra = b.locator('#va-chat').getByRole('link', { name: 'Entrar en la sala' });
  assert.match(await entra.getAttribute('href'), /^#cs2\/play\?sala=[A-Z0-9]{6}$/);
  await entra.click();
  await b.locator('#va-page').getByText('Jhoan', { exact: true }).first().waitFor();
  await a.keyboard.press('Escape');
  await a.locator('#va-page').getByText('OtroJugador', { exact: true }).first().waitFor();
  assert.deepEqual(errores, []);
});
