// /api/arena/ajustes: tu nombre, tu foto y tus redes, sin salir de Arena. El nombre lo guarda vants-integraciones
// (la fuente de los equipos y los torneos) y Arena se queda su copia; la foto y las redes, vants-integraciones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearConAjustes } from './helpers/ajustes-falso.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google', picture: 'https://pic.test/111.png' };
const NUEVO = { sub: 'vants|recien', name: 'Recien_Llegado' };
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const VACIAS = { twitch: '', youtube: '', x: '', tiktok: '', instagram: '' };
const nadie = (texto) => assert.doesNotMatch(texto, /google-oauth2|vants\||pid-interno|"pid"|"banner"/);

test('GET dice si la foto es tuya y qué redes tienes; lo que no responde sale como null', async (t) => {
  const { estado, pedir } = await crearConAjustes(t);
  estado.publico.set(JHOAN.sub, { banner: 'https://img.test/banner.png', redes: { twitch: 'jhoantv', x: '@jhoan', inventada: 'no' } });
  let r = await pedir(JHOAN, 'ajustes');
  assert.equal(r.status, 200);
  assert.equal(r.cache, 'no-store');
  assert.deepEqual(r.d, { ok: true, fotoPropia: true, redes: { ...VACIAS, twitch: 'jhoantv', x: '@jhoan' } });
  nadie(r.texto);
  assert.deepEqual((await pedir(NUEVO, 'ajustes')).d, { ok: true, fotoPropia: false, redes: VACIAS });

  estado.falla = (p) => p === '/perfil/publico';
  assert.deepEqual((await pedir(JHOAN, 'ajustes')).d, { ok: true, fotoPropia: true, redes: null });
  estado.falla = (p) => p === '/perfil/foto';
  assert.equal((await pedir(JHOAN, 'ajustes')).d.fotoPropia, null);
});

test('cambiar el nombre: se guarda en VANTS y en Arena, y se ve en tu perfil y en tu sala', async (t) => {
  const { e, estado, pedir } = await crearConAjustes(t);
  assert.equal((await pedir(JHOAN, 'jugar')).d.sala.miembros[0].nick, 'Jhoan');
  const r = await pedir(JHOAN, 'ajustes/nombre', { nombre: '  Jhoan_V4  ' }, { cabeceras: { 'cf-connecting-ip': '203.0.113.9' } });
  assert.deepEqual([r.status, r.d], [200, { ok: true, nombre: 'Jhoan_V4' }]);
  const [servicio, , ruta, cuerpo, cabeceras] = estado.pedidas.find((p) => p[0] === 'web');
  assert.deepEqual([servicio, ruta, cuerpo], ['web', '/api/account/perfil', { nickname: 'Jhoan_V4' }]);
  assert.equal(cabeceras['cf-connecting-ip'], '203.0.113.9', 'el límite de peticiones es por jugador, no por el Worker');
  const fila = await e.db.prepare("SELECT nickname FROM arena_profiles WHERE legacy_subject = 'google-oauth2|111'").first();
  assert.equal(fila.nickname, 'Jhoan_V4');
  assert.equal((await pedir(JHOAN, 'yo')).d.jugador.nick, 'Jhoan_V4');
  assert.equal((await pedir(JHOAN, 'jugar')).d.sala.miembros[0].nick, 'Jhoan_V4');
});

test('el nombre que no vale no llega a VANTS, y si VANTS lo rechaza Arena no lo cambia', async (t) => {
  const { e, estado, pedir } = await crearConAjustes(t);
  for (const nombre of ['', 'ab', 'con espacios', 'Ñandú', 'a'.repeat(21), '<b>hola</b>', 7, null]) {
    const r = await pedir(JHOAN, 'ajustes/nombre', { nombre });
    assert.deepEqual([r.status, r.d.error], [400, 'nick_invalido'], String(nombre));
  }
  assert.equal(estado.pedidas.filter((p) => p[0] === 'web').length, 0);
  estado.ocupados.add('kairo');
  assert.deepEqual((await pedir(JHOAN, 'ajustes/nombre', { nombre: 'Kairo' })).d, { ok: false, error: 'nick_ocupado' });
  estado.limite = true;
  const r = await pedir(JHOAN, 'ajustes/nombre', { nombre: 'Otro_Nick' });
  assert.deepEqual([r.status, r.d.error], [429, 'demasiados_intentos']);
  estado.limite = false;
  estado.falla = (p) => p === '/api/account/perfil';
  assert.equal((await pedir(JHOAN, 'ajustes/nombre', { nombre: 'Otro_Nick' })).status, 503);
  const fila = await e.db.prepare("SELECT nickname FROM arena_profiles WHERE legacy_subject = 'google-oauth2|111'").first();
  assert.equal(fila.nickname, 'Jhoan');
});

test('subir y quitar la foto: se ve al momento en tu perfil y en tu sala', async (t) => {
  const { pedir } = await crearConAjustes(t);
  await pedir(JHOAN, 'jugar');
  const r = await pedir(JHOAN, 'ajustes/foto', { imagen: PNG });
  assert.equal(r.status, 200);
  nadie(r.texto);
  assert.match(r.d.foto, /^https:\/\/vants\.cc\/int\/foto\/[0-9a-f]{16}\?v=\d+$/);
  assert.equal(r.d.fotoPropia, true);
  assert.equal((await pedir(JHOAN, 'yo')).d.jugador.foto, r.d.foto);
  assert.equal((await pedir(JHOAN, 'jugar')).d.sala.miembros[0].foto, r.d.foto);
  // Al quitarla vuelve la de la cuenta con la que entras.
  const q = await pedir(JHOAN, 'ajustes/foto', { quitar: true });
  assert.deepEqual(q.d, { ok: true, foto: JHOAN.picture, fotoPropia: false });
  assert.equal((await pedir(JHOAN, 'yo')).d.jugador.foto, JHOAN.picture);
});

test('una foto que no vale dice por qué', async (t) => {
  const { estado, pedir } = await crearConAjustes(t);
  for (const imagen of ['', 'hola', 'data:text/html;base64,PGI+', 'data:image/svg+xml;base64,PHN2Zz4=', 'https://img.test/a.png', 9]) {
    assert.deepEqual((await pedir(JHOAN, 'ajustes/foto', { imagen })).d.error, 'imagen_invalida', String(imagen));
  }
  const enorme = 'data:image/png;base64,' + 'A'.repeat(400_004);
  const r = await pedir(JHOAN, 'ajustes/foto', { imagen: enorme });
  assert.deepEqual([r.status, r.d.error], [413, 'imagen_grande']);
  assert.equal(estado.pedidas.filter((p) => p[1] === 'POST').length, 0);
});

test('una cuenta sin perfil en VANTS lo crea con su nombre antes de guardar la foto', async (t) => {
  const { estado, pedir } = await crearConAjustes(t);
  estado.sinPerfil.add(NUEVO.sub);
  const r = await pedir(NUEVO, 'ajustes/foto', { imagen: PNG });
  assert.equal(r.status, 200, r.texto);
  assert.equal(r.d.fotoPropia, true);
  assert.equal(estado.nombres.get(NUEVO.sub), 'Recien_Llegado');
  assert.deepEqual(estado.publico.get(NUEVO.sub), { banner: null, redes: {} });

  // Con un nombre que VANTS no admite, primero hay que elegir uno.
  const conEspacios = { sub: 'vants|otro', name: 'Otro Nuevo' };
  estado.sinPerfil.add(conEspacios.sub);
  const s = await pedir(conEspacios, 'ajustes/foto', { imagen: PNG });
  assert.deepEqual([s.status, s.d.error], [409, 'falta_nombre']);
  estado.ocupados.add('ocupado');
  const ocupado = { sub: 'vants|ocupado', name: 'Ocupado' };
  estado.sinPerfil.add(ocupado.sub);
  assert.equal((await pedir(ocupado, 'ajustes/foto', { imagen: PNG })).d.error, 'falta_nombre');
});

test('guardar las redes conserva el banner y admite usuarios o enlaces de cada red', async (t) => {
  const { estado, pedir } = await crearConAjustes(t);
  estado.publico.set(JHOAN.sub, { banner: 'https://img.test/banner.png', redes: { twitch: 'viejo', tiktok: '@viejo' } });
  const r = await pedir(JHOAN, 'ajustes/redes', {
    redes: { twitch: ' jhoantv ', youtube: 'https://www.youtube.com/@Jhoan', x: '@jhoan', instagram: 'jhoan.gg', inventada: 'x' },
  });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(r.d, { ok: true, redes: { twitch: 'jhoantv', youtube: 'https://www.youtube.com/@Jhoan', x: '@jhoan', tiktok: '', instagram: 'jhoan.gg' } });
  nadie(r.texto);
  assert.deepEqual(estado.publico.get(JHOAN.sub), {
    banner: 'https://img.test/banner.png',
    redes: { twitch: 'jhoantv', youtube: 'https://www.youtube.com/@Jhoan', x: '@jhoan', instagram: 'jhoan.gg' },
  });
  // El enlace se puede pegar sin https:// o con http://.
  const p = await pedir(JHOAN, 'ajustes/redes', { redes: { twitch: 'twitch.tv/jhoantv', x: 'http://twitter.com/jhoan' } });
  assert.deepEqual([p.d.redes.twitch, p.d.redes.x, p.d.redes.instagram], ['https://twitch.tv/jhoantv', 'https://twitter.com/jhoan', '']);
  const antes = structuredClone(estado.publico.get(JHOAN.sub));
  for (const [red, valor] of [
    ['x', 'javascript:alert(1)'], ['twitch', 'https://phishing.test/jhoantv'], ['youtube', 'https://youtube.com.phishing.test/@a'],
    ['instagram', 'dos palabras'], ['tiktok', '<img src=x>'], ['twitch', 'https://yo:clave@twitch.tv/jhoantv'], ['x', 5],
  ]) {
    const m = await pedir(JHOAN, 'ajustes/redes', { redes: { [red]: valor } });
    assert.deepEqual([m.status, m.d.error, m.d.red], [400, 'red_invalida', red], String(valor));
  }
  assert.equal((await pedir(JHOAN, 'ajustes/redes', { redes: 'todas' })).d.error, 'datos_invalidos');
  // Si no se puede leer el banner no se guarda nada: se perdería.
  estado.falla = (p) => p === '/perfil/publico';
  assert.equal((await pedir(JHOAN, 'ajustes/redes', { redes: {} })).status, 503);
  assert.deepEqual(estado.publico.get(JHOAN.sub), antes);
});

test('hace falta sesión, cada acción es POST y el dominio de prueba no la atiende', async (t) => {
  const { estado, pedir } = await crearConAjustes(t);
  assert.deepEqual([(await pedir(null, 'ajustes')).status, (await pedir(null, 'ajustes/nombre', { nombre: 'Jhoan_V4' })).status], [401, 401]);
  assert.equal((await pedir(JHOAN, 'ajustes/nombre')).status, 405);
  assert.equal((await pedir(JHOAN, 'ajustes', { nombre: 'x' })).status, 405);
  assert.equal((await pedir(JHOAN, 'ajustes/banner', { banner: 'x' })).status, 404);
  assert.equal((await pedir(JHOAN, 'ajustes', undefined, { base: 'https://vants-web.vants.workers.dev' })).status, 404);
  assert.equal(estado.pedidas.filter((p) => p[1] === 'POST').length, 0);
});
