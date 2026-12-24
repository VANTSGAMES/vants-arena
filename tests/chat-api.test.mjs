// El chat: GET /api/arena/chat (tus canales), ?canal=<id> (sus mensajes) y POST /enviar, /borrar, /denunciar, /bloquear, /leido,
// /moderar y /entrada; y la sala en directo (Durable Object SalaChat) por WebSocket.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { AJENO, CUARTO, DUENO, PID_DUENO, entrar, EQUIPO, equipoPublicado, JHOAN, montarChat, OTRO } from './helpers/chat-falso.mjs';

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const textos = (d) => d.mensajes.map((m) => m.texto);
const haceSegundos = (n) => new Date(Date.now() - n * 1000).toISOString();

async function preparar(t, opciones = {}) {
  const int = montarChat(crearIntFalso());
  const e = await crearEntorno({ int, plataforma: equipoPublicado, dueno: PID_DUENO, ...opciones });
  t.after(() => e.dispose());
  // Como si todo lo escrito hasta ahora fuera de hace un minuto largo: el límite de velocidad no molesta a la prueba.
  const pasa = (segundos = 90) => e.db.prepare('UPDATE arena_mensajes SET creado = ?').bind(haceSegundos(segundos)).run();
  return { e, int, pasa, sql: (s, ...v) => e.db.prepare(s).bind(...v).run(), uno: (s, ...v) => e.db.prepare(s).bind(...v).first() };
}

test('sin sesión no hay chat', async (t) => {
  const { e } = await preparar(t);
  assert.equal((await fetch(e.url + '/api/arena/chat')).status, 401);
  assert.equal((await fetch(e.url + '/api/arena/chat?canal=es')).status, 401);
  for (const accion of ['enviar', 'borrar', 'denunciar', 'bloquear', 'leido', 'moderar', 'entrada']) {
    assert.equal((await fetch(e.url + '/api/arena/chat/' + accion, { method: 'POST', body: '{}' })).status, 401, accion);
  }
});

test('chat global: todos leen y escriben, con el nombre y la foto de cada uno y sin nada privado', async (t) => {
  const { e } = await preparar(t);
  const [jhoan, ajeno] = await Promise.all([entrar(e, JHOAN), entrar(e, AJENO)]);
  const vacio = await jhoan.chat('es');
  assert.equal(vacio.status, 200);
  assert.deepEqual(vacio.d.canal, { id: 'es', tipo: 'global' });
  assert.deepEqual(vacio.d.mensajes, []);
  assert.equal(vacio.d.yo.moderador, false);

  const r = await jhoan.enviar('es', '  Hola\n a todos <b>  ');
  assert.equal(r.status, 200);
  assert.equal(r.d.mensaje.texto, 'Hola a todos <b>');
  const { d, texto } = await ajeno.chat('es');
  assert.deepEqual(textos(d), ['Hola a todos <b>']);
  const [m] = d.mensajes;
  assert.deepEqual(m.autor, { pid: vacio.d.yo.pid, nick: 'Jhoan', foto: 'https://img.test/111-viva.png', alias: 'jhoan', fundador: false });
  assert.ok(Math.abs(Date.parse(m.creado) - Date.now()) < 20000);
  assert.notEqual(d.yo.pid, m.autor.pid);
  assert.doesNotMatch(texto + r.texto, /google-oauth2|privado@|SECRETO1/);
  // Cada idioma, el suyo.
  assert.deepEqual((await ajeno.chat('en')).d.mensajes, []);
});

test('el chat de equipo es solo de sus jugadores', async (t) => {
  const { e } = await preparar(t);
  const [jhoan, otro, ajeno] = await Promise.all([entrar(e, JHOAN), entrar(e, OTRO), entrar(e, AJENO)]);
  await jhoan.enviar(EQUIPO, 'A las 8 entrenamos');
  const { d } = await otro.chat(EQUIPO);
  assert.deepEqual(textos(d), ['A las 8 entrenamos']);
  assert.deepEqual(d.canal, { id: EQUIPO, tipo: 'equipo', slug: 'los-v', nombre: 'Los V', tag: 'LV', juego: 'cs2', logo: '/int/equipos/logo/los-v?v=1', capitan: false, pais: 'VE' });
  for (const r of [await ajeno.chat(EQUIPO), await ajeno.enviar(EQUIPO, 'cuela'), await ajeno.hacer('entrada', { canal: EQUIPO }), await ajeno.hacer('leido', { canal: EQUIPO, id: 1 })]) {
    assert.deepEqual([r.status, r.d.error], [403, 'canal_ajeno']);
    assert.doesNotMatch(r.texto, /entrenamos/);
  }
  for (const canal of ['otro', 'equipo-', 'equipo-LOS', '../es', 'equipo-los-v2']) {
    assert.ok([403, 404].includes((await jhoan.chat(encodeURIComponent(canal))).status), canal);
  }
});

test('tus canales, con lo que tienes sin leer y el último mensaje', async (t) => {
  const { e } = await preparar(t);
  const [jhoan, otro, ajeno] = await Promise.all([entrar(e, JHOAN), entrar(e, OTRO), entrar(e, AJENO)]);
  await jhoan.enviar(EQUIPO, 'uno');
  const dos = await jhoan.enviar(EQUIPO, 'dos');
  const antes = (await otro.chat()).d;
  assert.equal(antes.canales.length, 1);
  assert.equal(antes.canales[0].id, EQUIPO);
  assert.equal(antes.canales[0].sin_leer, 2);
  assert.equal(antes.canales[0].ultimo.nick, 'Jhoan');
  assert.equal(antes.canales[0].ultimo.texto, 'dos');
  assert.equal((await jhoan.chat()).d.canales[0].sin_leer, 0, 'lo tuyo no cuenta');
  assert.equal((await otro.hacer('leido', { canal: EQUIPO, id: dos.d.mensaje.id })).status, 200);
  assert.equal((await otro.chat()).d.canales[0].sin_leer, 0);
  // Leer algo más viejo no desmarca nada.
  await otro.hacer('leido', { canal: EQUIPO, id: 1 });
  assert.equal((await otro.chat()).d.canales[0].sin_leer, 0);
  assert.deepEqual((await ajeno.chat()).d.canales, []);
});

test('lo que se escribe se limpia y tiene un tope', async (t) => {
  const { e, pasa } = await preparar(t);
  const jhoan = await entrar(e, JHOAN);
  for (const malo of ['', '   ', '\u200b\u202e', '\u200d\ufe0f', null, 7]) {
    assert.equal((await jhoan.enviar('es', malo)).d.error, 'mensaje_vacio', JSON.stringify(malo));
  }
  assert.equal((await jhoan.enviar('es', 'a'.repeat(501))).d.error, 'mensaje_largo');
  assert.equal((await jhoan.enviar('es', '\u202eal rev\u0000és\u200b')).d.mensaje.texto, 'al revés');
  // Los emojis compuestos llegan enteros y las letras con decenas de tildes encima no tapan a los demás.
  assert.equal((await jhoan.enviar('es', '👨‍👩‍👧 ❤️')).d.mensaje.texto, '👨‍👩‍👧 ❤️');
  await pasa();
  assert.ok((await jhoan.enviar('es', 'Z' + '\u0301\u0302\u0303\u0304'.repeat(20))).d.mensaje.texto.length <= 4);
});

test('nadie inunda el chat: ni muy rápido ni con lo mismo, tampoco a la vez', async (t) => {
  const { e, pasa } = await preparar(t);
  const jhoan = await entrar(e, JHOAN);
  await jhoan.chat('es');
  const rafaga = await Promise.all(Array.from({ length: 12 }, (_, i) => jhoan.enviar('es', 'mensaje ' + i)));
  assert.equal(rafaga.filter((r) => r.status === 200).length, 5);
  assert.ok(rafaga.filter((r) => r.status !== 200).every((r) => r.status === 429 && r.d.error === 'muy_rapido'));
  assert.equal((await jhoan.enviar('en', 'en otro canal tampoco')).status, 429);
  await pasa();
  assert.equal((await jhoan.enviar('es', 'otra vez')).status, 200);
  assert.deepEqual([(await jhoan.enviar('es', 'otra vez'))].map((r) => [r.status, r.d.error])[0], [429, 'muy_rapido']);
  assert.equal((await jhoan.enviar('en', 'otra vez')).status, 200);
});

test('páginas hacia atrás y solo lo nuevo hacia delante', async (t) => {
  const { e, sql } = await preparar(t);
  const jhoan = await entrar(e, JHOAN);
  const { pid } = (await jhoan.chat('es')).d.yo;
  for (let i = 1; i <= 70; i++) await sql("INSERT INTO arena_mensajes (canal, autor, texto, creado, cambio) VALUES ('es', ?, ?, ?, ?)", pid, 'm' + i, haceSegundos(1000 - i), i);
  const ultima = (await jhoan.chat('es')).d;
  assert.deepEqual([ultima.mensajes.length, ultima.mensajes[0].texto, ultima.mensajes.at(-1).texto, ultima.hay_mas], [50, 'm21', 'm70', true]);
  const anterior = (await jhoan.chat('es', '&antes=' + ultima.mensajes[0].id)).d;
  assert.deepEqual([anterior.mensajes.length, anterior.mensajes.at(-1).texto, anterior.hay_mas], [20, 'm20', false]);
  assert.deepEqual((await jhoan.chat('es', '&desde=' + ultima.cambio)).d.mensajes, []);
  await jhoan.enviar('es', 'nuevo');
  await jhoan.hacer('borrar', { id: ultima.mensajes[0].id });
  const cambios = (await jhoan.chat('es', '&desde=' + ultima.cambio)).d;
  assert.deepEqual(cambios.mensajes.map((m) => [m.texto, m.borrado]), [[undefined, true], ['nuevo', undefined]]);
  assert.ok(cambios.cambio > ultima.cambio);
  // Los de hace más de 90 días ya no salen y se van borrando.
  await sql("UPDATE arena_mensajes SET creado = '2026-01-01T00:00:00.000Z' WHERE id <= 60");
  assert.equal((await jhoan.chat('es')).d.mensajes[0].texto, 'm61');
  await sql("UPDATE arena_mensajes SET creado = ? WHERE id > 60", haceSegundos(90));
  await jhoan.enviar('es', 'limpia');
  assert.equal((await e.db.prepare("SELECT COUNT(*) AS n FROM arena_mensajes WHERE creado < '2026-02-01'").first()).n, 40);
});

test('cada uno borra lo suyo; el capitán, lo de su equipo', async (t) => {
  const { e, uno } = await preparar(t);
  const [jhoan, otro, ajeno] = await Promise.all([entrar(e, JHOAN), entrar(e, OTRO), entrar(e, AJENO)]);
  const suyo = (await ajeno.enviar('es', 'privado mío')).d.mensaje.id;
  assert.deepEqual([(await jhoan.hacer('borrar', { id: suyo }))].map((r) => [r.status, r.d.error])[0], [403, 'no_es_tuyo']);
  assert.equal((await ajeno.hacer('borrar', { id: suyo })).status, 200);
  assert.deepEqual((await jhoan.chat('es')).d.mensajes, []);
  assert.equal((await uno('SELECT texto FROM arena_mensajes WHERE id = ?', suyo)).texto, '', 'no se queda guardado');
  const deOtro = (await otro.enviar(EQUIPO, 'fuera de sitio')).d.mensaje.id;
  const deJhoan = (await jhoan.enviar(EQUIPO, 'del capitán')).d.mensaje.id;
  assert.equal((await otro.hacer('borrar', { id: deJhoan })).status, 403);
  assert.equal((await ajeno.hacer('borrar', { id: deJhoan })).status, 403);
  assert.equal((await jhoan.hacer('borrar', { id: deOtro })).status, 200);
  assert.deepEqual(textos((await otro.chat(EQUIPO)).d), ['del capitán']);
  for (const id of [99999, -1, 'x', null]) assert.ok([400, 404].includes((await jhoan.hacer('borrar', { id })).status));
});

test('tres denuncias ocultan un mensaje hasta que el dueño lo revisa', async (t) => {
  const { e } = await preparar(t);
  const [jhoan, otro, ajeno, cuarto, dueno] = await Promise.all([JHOAN, OTRO, AJENO, CUARTO, DUENO].map((u) => entrar(e, u)));
  await dueno.pedir('ficha');
  const { id } = (await jhoan.enviar('es', 'polémico')).d.mensaje;
  assert.equal((await jhoan.hacer('denunciar', { id })).d.error, 'es_tuyo');
  for (let i = 0; i < 4; i++) await otro.hacer('denunciar', { id });
  await ajeno.hacer('denunciar', { id });
  assert.equal((await jhoan.chat('es')).d.mensajes.length, 1, 'el mismo jugador cuenta una vez');
  await cuarto.hacer('denunciar', { id });
  assert.equal((await ajeno.chat('es')).d.mensajes.length, 0);
  const visto = (await dueno.chat('es')).d;
  assert.equal(visto.yo.moderador, true);
  assert.deepEqual([visto.mensajes[0].texto, visto.mensajes[0].oculto], ['polémico', true]);
  assert.equal((await jhoan.hacer('moderar', { id, hacer: 'restaurar' })).d.error, 'solo_moderador');
  assert.equal((await dueno.hacer('moderar', { id, hacer: 'restaurar' })).status, 200);
  assert.equal((await ajeno.chat('es')).d.mensajes.length, 1);
  await dueno.hacer('denunciar', { id });
  assert.equal((await ajeno.chat('es')).d.mensajes.length, 1, 'ya revisado, las denuncias no lo vuelven a ocultar');
});

test('el dueño borra cualquier mensaje del chat global y silencia a quien molesta', async (t) => {
  const { e, sql } = await preparar(t);
  const [jhoan, dueno] = await Promise.all([entrar(e, JHOAN), entrar(e, DUENO)]);
  await dueno.pedir('ficha');
  const { id, autor } = (await jhoan.enviar('es', 'insulto')).d.mensaje;
  assert.equal((await dueno.hacer('borrar', { id })).status, 200);
  assert.equal((await jhoan.hacer('moderar', { id, hacer: 'silenciar', horas: 24 })).status, 403);
  assert.equal((await dueno.hacer('moderar', { id, hacer: 'silenciar', horas: 5 })).status, 400);
  assert.equal((await dueno.hacer('moderar', { id, hacer: 'silenciar', horas: 24 })).status, 200);
  const r = await jhoan.enviar('en', 'sigo');
  assert.deepEqual([r.status, r.d.error], [403, 'silenciado']);
  assert.ok(Date.parse(r.d.hasta) - Date.now() > 23 * 3600000);
  assert.equal((await jhoan.chat('es')).d.yo.silenciado, r.d.hasta);
  assert.equal((await jhoan.enviar(EQUIPO, 'en mi equipo sí')).status, 200);
  await sql('UPDATE arena_silencios SET hasta = ?', haceSegundos(1));
  assert.equal((await jhoan.enviar('es', 'ya puedo')).status, 200);
  await dueno.hacer('moderar', { id, hacer: 'silenciar', horas: 24 });
  assert.equal((await dueno.hacer('moderar', { pid: autor.pid, hacer: 'dejar_hablar' })).status, 200);
  assert.equal((await jhoan.enviar('es', 'gracias')).status, 200);
});

test('bloquear a alguien se recuerda en tu cuenta', async (t) => {
  const { e } = await preparar(t);
  const [jhoan, ajeno] = await Promise.all([entrar(e, JHOAN), entrar(e, AJENO)]);
  const { autor } = (await ajeno.enviar('es', 'pesado')).d.mensaje;
  assert.deepEqual((await jhoan.hacer('bloquear', { pid: autor.pid, bloquear: true })).d.bloqueados, [{ pid: autor.pid, nick: 'Ajeno' }]);
  assert.deepEqual((await jhoan.chat('es')).d.bloqueados, [{ pid: autor.pid, nick: 'Ajeno' }]);
  assert.deepEqual((await ajeno.chat('es')).d.bloqueados, []);
  assert.deepEqual((await jhoan.hacer('bloquear', { pid: autor.pid, bloquear: false })).d.bloqueados, []);
  assert.equal((await jhoan.hacer('bloquear', { pid: (await jhoan.chat('es')).d.yo.pid, bloquear: true })).status, 400);
  assert.equal((await jhoan.hacer('bloquear', { pid: 'google-oauth2|333', bloquear: true })).status, 400);
});

test('imágenes: solo en el chat de equipo, con un enlace que no se adivina, y se borran con el mensaje', async (t) => {
  const { e, uno } = await preparar(t);
  const jhoan = await entrar(e, JHOAN);
  assert.equal((await jhoan.enviar('es', '', { imagen: PIXEL })).d.error, 'imagen_no_permitida');
  assert.equal((await jhoan.enviar(EQUIPO, '', { imagen: 'data:image/svg+xml;base64,PHN2Zz4=' })).d.error, 'imagen_invalida');
  assert.equal((await jhoan.enviar(EQUIPO, '', { imagen: 'data:image/png;base64,' + 'A'.repeat(260000) })).d.error, 'imagen_grande');
  const { mensaje } = (await jhoan.enviar(EQUIPO, '', { imagen: PIXEL })).d;
  assert.match(mensaje.imagen, /^\/api\/arena\/chat\/imagen\/[0-9a-f]{32}$/);
  const r = await fetch(e.url + mensaje.imagen);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'image/png');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.match(r.headers.get('cache-control'), /private/);
  assert.equal((await r.arrayBuffer()).byteLength, 70);
  await jhoan.hacer('borrar', { id: mensaje.id });
  assert.equal((await fetch(e.url + mensaje.imagen)).status, 404);
  assert.equal((await uno('SELECT COUNT(*) AS n FROM arena_chat_imagenes')).n, 0);
});

// ── En directo ──
async function conectar(e, jugador, canal, { entrada, origen = e.url } = {}) {
  entrada ??= (await jugador.hacer('entrada', { canal })).d.entrada;
  const r = await e.mf.dispatchFetch(`${e.url}/api/arena/chat/ws?canal=${canal}&entrada=${entrada}`, { headers: { upgrade: 'websocket', origin: origen } });
  if (r.status !== 101) return { status: r.status, entrada };
  const ws = r.webSocket;
  const recibidos = [];
  let cerrado = null;
  ws.addEventListener('message', (m) => recibidos.push(m.data === 'pong' ? 'pong' : JSON.parse(m.data)));
  ws.addEventListener('close', (c) => (cerrado = c.code));
  ws.accept();
  const espera = async (vale, plazo = 5000) => {
    const fin = Date.now() + plazo;
    for (;;) {
      const m = recibidos.find(vale);
      if (m) return m;
      if (Date.now() > fin) throw new Error('no llegó; recibido: ' + JSON.stringify(recibidos));
      await new Promise((ok) => setTimeout(ok, 20));
    }
  };
  return { status: 101, ws, recibidos, espera, entrada, cerrado: () => cerrado };
}

test('los mensajes llegan en directo a quien tiene el chat abierto', async (t) => {
  const { e } = await preparar(t);
  const [jhoan, otro] = await Promise.all([entrar(e, JHOAN), entrar(e, OTRO)]);
  const a = await conectar(e, jhoan, EQUIPO);
  const b = await conectar(e, otro, EQUIPO);
  const ambos = await a.espera((m) => m.tipo === 'presentes' && m.total === 2);
  assert.deepEqual(ambos.jugadores.map((j) => j.nick).sort(), ['Jhoan', 'OtroJugador']);
  const { mensaje } = (await jhoan.enviar(EQUIPO, 'en directo')).d;
  const llega = await b.espera((m) => m.tipo === 'mensaje');
  assert.deepEqual(llega.mensaje, mensaje);
  assert.ok(llega.cambio >= 1);
  await jhoan.hacer('borrar', { id: mensaje.id });
  assert.equal((await b.espera((m) => m.tipo === 'quitar')).id, mensaje.id);
  a.ws.send('ping');
  await a.espera((m) => m === 'pong');
  // Lo que mande un navegador por aquí no llega a nadie: se escribe por /enviar.
  b.ws.send(JSON.stringify({ tipo: 'mensaje', mensaje: { texto: 'falso' } }));
  b.ws.close(1000);
  await a.espera((m) => m.tipo === 'presentes' && m.total === 1 && a.recibidos.indexOf(m) > a.recibidos.indexOf(ambos));
  assert.equal(a.recibidos.some((m) => m.mensaje?.texto === 'falso'), false);
});

test('la entrada de producción deja pasar la conexión hasta la sala', async (t) => {
  const { e } = await preparar(t, { web: true });
  const r = await e.mf.dispatchFetch('https://vants.cc/api/arena/chat/ws?canal=es&entrada=' + 'a'.repeat(32), { headers: { upgrade: 'websocket', origin: 'https://vants.cc' } });
  assert.deepEqual([r.status, (await r.json()).error], [403, 'entrada_no_valida']);
});

test('a la sala se entra con una entrada de un solo uso, de su canal y desde esta web', async (t) => {
  const { e } = await preparar(t);
  const [jhoan, ajeno] = await Promise.all([entrar(e, JHOAN), entrar(e, AJENO)]);
  const bien = await conectar(e, jhoan, 'es');
  assert.equal(bien.status, 101);
  assert.equal((await conectar(e, jhoan, 'es', { entrada: bien.entrada })).status, 403);
  assert.equal((await conectar(e, jhoan, 'es', { entrada: 'inventada' })).status, 403);
  const { entrada } = (await ajeno.hacer('entrada', { canal: 'es' })).d;
  assert.equal((await conectar(e, ajeno, EQUIPO, { entrada })).status, 403);
  assert.equal((await conectar(e, ajeno, 'es', { origen: 'https://malo.test' })).status, 403);
  assert.equal((await fetch(e.url + '/api/arena/chat/ws?canal=es&entrada=' + entrada)).status, 426);
  // En el global se dice cuántos hay, no quiénes.
  const p = await bien.espera((m) => m.tipo === 'presentes');
  assert.deepEqual(p, { tipo: 'presentes', total: 1, jugadores: [] });
});

test('si la sala no responde, el mensaje se guarda igual', async (t) => {
  const { e } = await preparar(t, { salas: false });
  const jhoan = await entrar(e, JHOAN);
  assert.equal((await jhoan.enviar('es', 'llega igual')).status, 200);
  assert.deepEqual(textos((await jhoan.chat('es')).d), ['llega igual']);
  assert.deepEqual([(await jhoan.hacer('entrada', { canal: 'es' }))].map((r) => [r.status, r.d.error])[0], [503, 'sala_no_disponible']);
});

test('escribir en el chat global en días distintos cuenta para el logro Conversador', async (t) => {
  const { e, sql } = await preparar(t);
  const jhoan = await entrar(e, JHOAN);
  const { pid } = (await jhoan.chat('es')).d.yo;
  const dia = (n) => new Date(Date.UTC(2026, 11, n, 16)).toISOString();
  const pon = (canal, n, estado = 'visible') => sql('INSERT INTO arena_mensajes (canal, autor, texto, creado, estado, cambio) VALUES (?, ?, ?, ?, ?, 1)', canal, pid, 'x', dia(n), estado);
  for (const n of [1, 1, 2, 3, 4]) await pon(n % 2 ? 'es' : 'en', n);
  await pon(EQUIPO, 5); // el de equipo no cuenta
  await pon('es', 6, 'borrado');
  const nivel = async () => (await jhoan.pedir('logros')).d.logros.conversador?.nivel ?? 0;
  assert.equal(await nivel(), 0);
  await pon('es', 7);
  await sql("UPDATE arena_logros_datos SET revisada = '2026-01-01T00:00:00.000Z'");
  assert.equal(await nivel(), 1);
});

test('si su ficha cambia de identificador, sus mensajes siguen siendo suyos', async (t) => {
  const { e } = await preparar(t);
  const ajeno = await entrar(e, AJENO);
  const { id, autor } = (await ajeno.enviar('es', 'antes de juntarlas')).d.mensaje;
  // Como si guardara el que compartía con una cuenta vinculada.
  await e.db.batch(['arena_fichas SET pid', 'arena_accesos SET pid', 'arena_mensajes SET autor'].map((c) => e.db.prepare(`UPDATE ${c} = 'abcdef0123456789'`)));
  await ajeno.pedir('yo');
  const { d } = await ajeno.chat('es');
  assert.equal(d.yo.pid, autor.pid);
  assert.equal(d.mensajes[0].autor.pid, d.yo.pid);
  assert.equal(d.mensajes[0].autor.nick, 'Ajeno');
  assert.equal((await ajeno.hacer('borrar', { id })).status, 200);
});
