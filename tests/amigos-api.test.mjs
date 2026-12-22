// Amigos, seguir, la tarjeta de un jugador, el buscador y los mensajes privados (src/amigos.js y src/chat.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { AJENO, CUARTO, entrar, JHOAN, montarChat, OTRO } from './helpers/chat-falso.mjs';

async function preparar(t) {
  const int = montarChat(crearIntFalso());
  const e = await crearEntorno({ int });
  t.after(() => e.dispose());
  const sql = async (q, ...v) => (await e.db.prepare(q).bind(...v).all()).results;
  const jugador = async (user) => {
    const j = await entrar(e, user);
    const { ficha } = (await j.pedir('yo')).d;
    const [{ pid }] = await sql('SELECT pid FROM arena_accesos WHERE sub = ?', user.sub);
    const hacer = (accion, cuerpo) => j.pedir('amigos/' + accion, cuerpo);
    return { ...j, chatear: j.hacer, hacer, pid, alias: ficha.alias, amigos: async () => (await j.pedir('amigos')).d, tarjeta: async (quien) => (await j.pedir('tarjeta/' + quien)).d };
  };
  const publico = async (ruta) => {
    const r = await fetch(e.url + '/api/arena/' + ruta);
    return { status: r.status, cache: r.headers.get('cache-control'), d: await r.json() };
  };
  return { e, sql, jugador, publico };
}
const pids = (lista) => lista.map((j) => j.pid);

test('hace falta sesión, y la lista empieza vacía', async (t) => {
  const { e, jugador, publico } = await preparar(t);
  assert.equal((await publico('amigos')).status, 401);
  assert.equal((await fetch(e.url + '/api/arena/amigos/pedir', { method: 'POST', body: '{}' })).status, 401);
  const jhoan = await jugador(JHOAN);
  assert.deepEqual(await jhoan.amigos(), { ok: true, amigos: [], recibidas: [], enviadas: [], siguiendo: [], bloqueados: [] });
});

test('una solicitud se envía, se ve en los dos lados y al aceptarla son amigos', async (t) => {
  const { jugador } = await preparar(t);
  const [jhoan, otro] = [await jugador(JHOAN), await jugador(OTRO)];
  assert.deepEqual((await jhoan.hacer('pedir', { pid: otro.pid })).d.relacion, { amistad: 'enviada', sigue: false });
  // Repetirla no la duplica.
  assert.equal((await jhoan.hacer('pedir', { pid: otro.pid })).status, 200);
  assert.deepEqual(pids((await jhoan.amigos()).enviadas), [otro.pid]);
  const recibida = (await otro.amigos()).recibidas;
  assert.deepEqual(recibida.map(({ pid, alias, nick }) => ({ pid, alias, nick })), [{ pid: jhoan.pid, alias: jhoan.alias, nick: 'Jhoan' }]);
  // Quien la envió no se la puede aceptar a sí mismo.
  assert.equal((await jhoan.hacer('aceptar', { pid: otro.pid })).d.error, 'sin_solicitud');
  assert.equal((await otro.hacer('aceptar', { pid: jhoan.pid })).d.relacion.amistad, 'amigos');
  for (const [uno, dos] of [[jhoan, otro], [otro, jhoan]]) {
    const lista = await uno.amigos();
    assert.deepEqual([pids(lista.amigos), lista.recibidas, lista.enviadas], [[dos.pid], [], []]);
    assert.match(lista.amigos[0].visto, /^\d{4}-/);
  }
  const { ficha } = (await jhoan.pedir('yo')).d;
  assert.deepEqual([ficha.amigos, ficha.solicitudes], [1, 0]);
  // Cualquiera de los dos la deshace.
  assert.equal((await otro.hacer('quitar', { pid: jhoan.pid })).d.relacion.amistad, null);
  assert.deepEqual((await jhoan.amigos()).amigos, []);
});

test('si los dos se la piden, ya son amigos; rechazar y retirar la borran', async (t) => {
  const { jugador, sql } = await preparar(t);
  const [jhoan, otro, ajeno] = [await jugador(JHOAN), await jugador(OTRO), await jugador(AJENO)];
  await jhoan.hacer('pedir', { pid: otro.pid });
  assert.equal((await otro.hacer('pedir', { pid: jhoan.pid })).d.relacion.amistad, 'amigos');
  assert.equal((await sql('SELECT COUNT(*) AS n FROM arena_amistades'))[0].n, 1);
  await ajeno.hacer('pedir', { pid: jhoan.pid });
  assert.equal((await jhoan.pedir('yo')).d.ficha.solicitudes, 1);
  await jhoan.hacer('quitar', { pid: ajeno.pid });
  assert.deepEqual((await ajeno.amigos()).enviadas, []);
  await ajeno.hacer('pedir', { pid: jhoan.pid });
  await ajeno.hacer('quitar', { pid: jhoan.pid });
  assert.deepEqual((await jhoan.amigos()).recibidas, []);
});

test('no vale con uno mismo, con datos raros ni con quien no ha entrado', async (t) => {
  const { jugador } = await preparar(t);
  const jhoan = await jugador(JHOAN);
  for (const accion of ['pedir', 'aceptar', 'quitar', 'seguir']) {
    for (const pid of [jhoan.pid, 'x', 7, undefined]) assert.equal((await jhoan.hacer(accion, { pid, seguir: true })).status, 400, `${accion} ${pid}`);
  }
  assert.deepEqual([(await jhoan.hacer('pedir', { pid: 'a'.repeat(16) })).status, (await jhoan.hacer('pedir', { pid: 'a'.repeat(16) })).d.error], [404, 'jugador_no_existe']);
});

test('hay un tope de solicitudes sin contestar', async (t) => {
  const { jugador, sql } = await preparar(t);
  const [jhoan, otro] = [await jugador(JHOAN), await jugador(OTRO)];
  for (let i = 0; i < 50; i++) await sql("INSERT INTO arena_amistades (de, para, estado, creada) VALUES (?, ?, 'pedida', '2026-12-01')", jhoan.pid, String(i).padStart(16, '0'));
  assert.deepEqual([(await jhoan.hacer('pedir', { pid: otro.pid })).status, (await jhoan.hacer('pedir', { pid: otro.pid })).d.error], [409, 'demasiadas_solicitudes']);
  assert.deepEqual((await otro.amigos()).recibidas, []);
});

test('seguir suma en la tarjeta del otro y se deshace', async (t) => {
  const { jugador, publico } = await preparar(t);
  const [jhoan, otro] = [await jugador(JHOAN), await jugador(OTRO)];
  assert.equal((await jhoan.hacer('seguir', { pid: otro.pid, seguir: 'si' })).status, 400);
  assert.deepEqual((await jhoan.hacer('seguir', { pid: otro.pid, seguir: true })).d.relacion, { amistad: null, sigue: true });
  await jhoan.hacer('seguir', { pid: otro.pid, seguir: true });
  assert.equal((await publico('tarjeta/' + otro.pid)).d.jugador.seguidores, 1);
  assert.deepEqual(pids((await jhoan.amigos()).siguiendo), [otro.pid]);
  await jhoan.hacer('seguir', { pid: otro.pid, seguir: false });
  assert.equal((await publico('tarjeta/' + otro.pid)).d.jugador.seguidores, 0);
});

test('la tarjeta se ve sin sesión, por dirección o por pid, y con sesión dice qué tienes con él', async (t) => {
  const { jugador, publico, sql } = await preparar(t);
  const [jhoan, otro] = [await jugador(JHOAN), await jugador(OTRO)];
  await sql(`UPDATE arena_fichas SET pais = 'VE', plan = 'pro', publico = '{"nivel":8,"creador":{"red":"twitch","usuario":"otro","url":"https://www.twitch.tv/otro"}}' WHERE pid = ?`, otro.pid);
  const abierta = await publico('tarjeta/' + otro.alias);
  assert.deepEqual(abierta.d, {
    ok: true,
    jugador: {
      pid: otro.pid, alias: otro.alias, nick: 'OtroJugador', foto: abierta.d.jugador.foto, pais: 'VE', nivel: 8, fundador: false, plan: 'pro',
      creador: { red: 'twitch', usuario: 'otro', url: 'https://www.twitch.tv/otro' }, seguidores: 0,
    },
  });
  assert.deepEqual((await publico('tarjeta/' + otro.pid)).d, abierta.d);
  assert.match(abierta.cache, /public/);
  assert.deepEqual((await jhoan.tarjeta(otro.pid)).relacion, { amistad: null, sigue: false });
  assert.equal((await jhoan.tarjeta(jhoan.pid)).relacion.propia, true);
  assert.equal((await publico('tarjeta/nadie-aqui')).status, 404);
  assert.equal((await publico('tarjeta/..%2f')).status, 404);
  // Con el perfil oculto solo quedan su nombre y su foto, y solo por su pid.
  await sql('UPDATE arena_fichas SET oculta = 1 WHERE pid = ?', otro.pid);
  assert.deepEqual(Object.keys((await publico('tarjeta/' + otro.pid)).d.jugador).sort(), ['foto', 'nick', 'oculta', 'pid']);
  assert.equal((await publico('tarjeta/' + otro.alias)).status, 404);
});

test('bloquear rompe la amistad, y el bloqueado no se entera', async (t) => {
  const { jugador } = await preparar(t);
  const [jhoan, otro] = [await jugador(JHOAN), await jugador(OTRO)];
  await jhoan.hacer('pedir', { pid: otro.pid });
  await otro.hacer('aceptar', { pid: jhoan.pid });
  await otro.hacer('seguir', { pid: jhoan.pid, seguir: true });
  await jhoan.chatear('bloquear', { pid: otro.pid, bloquear: true });
  assert.deepEqual((await otro.amigos()).amigos, []);
  assert.deepEqual((await otro.amigos()).siguiendo, []);
  assert.equal((await jhoan.tarjeta(otro.pid)).relacion.bloqueado, true);
  assert.deepEqual((await jhoan.amigos()).bloqueados, [{ pid: otro.pid, nick: 'OtroJugador' }]);
  // Su solicitud sale como enviada, pero a quien le bloqueó no le llega.
  assert.equal((await otro.hacer('pedir', { pid: jhoan.pid })).d.relacion.amistad, 'enviada');
  assert.deepEqual((await jhoan.amigos()).recibidas, []);
  assert.equal((await jhoan.pedir('yo')).d.ficha.solicitudes, 0);
  assert.equal((await otro.tarjeta(jhoan.pid)).relacion.bloqueado, undefined);
  assert.deepEqual([(await jhoan.hacer('pedir', { pid: otro.pid })).status, (await jhoan.hacer('pedir', { pid: otro.pid })).d.error], [409, 'bloqueado']);
});

test('el buscador encuentra jugadores por nombre o dirección, y no a los ocultos', async (t) => {
  const { jugador, publico, sql } = await preparar(t);
  const [jhoan, otro] = [await jugador(JHOAN), await jugador(OTRO)];
  const buscar = async (q) => (await publico('buscar?q=' + encodeURIComponent(q))).d.jugadores;
  assert.deepEqual((await buscar('otro')).map(({ pid, alias, nick }) => ({ pid, alias, nick })), [{ pid: otro.pid, alias: otro.alias, nick: 'OtroJugador' }]);
  assert.deepEqual(pids(await buscar('JHO')), [jhoan.pid]);
  assert.deepEqual(pids(await buscar('jugador')), [otro.pid]);
  // Los comodines son letras normales.
  assert.deepEqual([await buscar('%%'), await buscar('__'), await buscar("' OR 1=1")], [[], [], []]);
  for (const q of ['', 'a', 'x'.repeat(41)]) assert.equal((await publico('buscar?q=' + q)).status, 400);
  await sql('UPDATE arena_fichas SET oculta = 1 WHERE pid = ?', otro.pid);
  assert.deepEqual(await buscar('otro'), []);
});

test('entre amigos hay mensajes privados; los demás no pueden leerlos ni escribir', async (t) => {
  const { jugador } = await preparar(t);
  const [jhoan, otro, ajeno] = [await jugador(JHOAN), await jugador(OTRO), await jugador(AJENO)];
  const canal = 'privado-' + [jhoan.pid, otro.pid].sort().join('-');
  assert.equal((await jhoan.chat(canal)).d.error, 'no_sois_amigos');
  await jhoan.hacer('pedir', { pid: otro.pid });
  assert.equal((await jhoan.enviar(canal, 'hola')).d.error, 'no_sois_amigos');
  await otro.hacer('aceptar', { pid: jhoan.pid });
  assert.equal((await jhoan.amigos()).amigos[0].canal, canal);
  assert.equal((await jhoan.enviar(canal, '¿Jugamos?')).status, 200);
  for (const accion of [() => ajeno.chat(canal), () => ajeno.enviar(canal, 'x'), () => ajeno.chatear('entrada', { canal })]) {
    const r = await accion();
    assert.deepEqual([r.status, r.d.error], [403, 'canal_ajeno']);
  }
  // Tampoco con los pid al revés.
  assert.equal((await jhoan.chat('privado-' + [jhoan.pid, otro.pid].sort().reverse().join('-'))).status, 404);
  const abierto = (await otro.chat(canal)).d;
  assert.deepEqual([abierto.canal.tipo, abierto.canal.con.pid, abierto.mensajes.map((m) => m.texto)], ['privado', jhoan.pid, ['¿Jugamos?']]);
  const suyo = () => otro.chat().then((r) => r.d.canales.find((c) => c.id === canal));
  assert.deepEqual([(await suyo()).sin_leer, (await suyo()).ultimo.texto], [1, '¿Jugamos?']);
  await otro.chatear('leido', { canal, id: abierto.mensajes[0].id });
  assert.equal((await suyo()).sin_leer, 0);
  // Una conversación sin mensajes no sale en la lista; y al dejar de ser amigos se cierra.
  await ajeno.hacer('pedir', { pid: otro.pid });
  await otro.hacer('aceptar', { pid: ajeno.pid });
  assert.equal((await ajeno.chat()).d.canales.length, 0);
  await jhoan.hacer('quitar', { pid: otro.pid });
  assert.equal((await otro.chat(canal)).d.error, 'no_sois_amigos');
  assert.equal(await suyo(), undefined);
});

test('nadie borra ni denuncia lo de una conversación que no es suya', async (t) => {
  const { jugador } = await preparar(t);
  const [jhoan, otro, ajeno] = [await jugador(JHOAN), await jugador(OTRO), await jugador(AJENO)];
  await jhoan.hacer('pedir', { pid: otro.pid });
  await otro.hacer('aceptar', { pid: jhoan.pid });
  const canal = (await jhoan.amigos()).amigos[0].canal;
  const { mensaje } = (await jhoan.enviar(canal, 'Solo para ti')).d;
  for (const accion of ['borrar', 'denunciar']) assert.equal((await ajeno.chatear(accion, { id: mensaje.id })).status, 403, accion);
  assert.equal((await otro.chatear('borrar', { id: mensaje.id })).d.error, 'no_es_tuyo');
  assert.equal((await jhoan.chatear('borrar', { id: mensaje.id })).status, 200);
});

test('los amigos cuentan para su logro', async (t) => {
  const { jugador } = await preparar(t);
  const [jhoan, otro] = [await jugador(JHOAN), await jugador(OTRO)];
  await jhoan.hacer('pedir', { pid: otro.pid });
  await otro.hacer('aceptar', { pid: jhoan.pid });
  assert.equal((await jhoan.pedir('logros')).d.logros['de-confianza']?.nivel, 1);
});

test('al juntarse dos cuentas, los amigos y a quién sigue se van con ella', async (t) => {
  const { jugador, sql, e } = await preparar(t);
  const [otro, cuarto] = [await jugador(OTRO), await jugador(CUARTO)];
  await cuarto.hacer('pedir', { pid: otro.pid });
  await otro.hacer('aceptar', { pid: cuarto.pid });
  await cuarto.hacer('seguir', { pid: otro.pid, seguir: true });
  await cuarto.enviar((await cuarto.amigos()).amigos[0].canal, 'Sigo aquí');
  const nuevo = 'b'.repeat(16);
  const { mudarComunidad } = await import('../src/comunidad-tablas.js');
  await sql('UPDATE arena_accesos SET pid = ? WHERE sub = ?', nuevo, CUARTO.sub);
  await sql('UPDATE arena_fichas SET pid = ? WHERE pid = ?', nuevo, cuarto.pid);
  await e.db.batch(mudarComunidad({ DB: e.db }, cuarto.pid, nuevo));
  const [amigo] = (await otro.amigos()).amigos;
  assert.equal(amigo.pid, nuevo);
  assert.deepEqual((await otro.chat(amigo.canal)).d.mensajes.map((m) => m.texto), ['Sigo aquí']);
  assert.equal((await otro.tarjeta(otro.pid)).jugador.seguidores, 1);
});
