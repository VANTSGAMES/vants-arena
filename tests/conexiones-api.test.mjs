// /api/arena/conexiones: las cuentas que tienes vinculadas (y las que se pueden vincular hoy), los canales de
// directo que vigila VANTS, y las acciones: vincular, desconectar y cambiar los canales.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearConAjustes } from './helpers/ajustes-falso.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan' };
const KAIRO = { sub: 'vants|kairo', name: 'Kairo' };
const ORDEN = ['steam', 'faceit', 'discord', 'epic', 'riot', 'twitch', 'kick', 'tiktok', 'youtube'];

const conCuentas = (estado) => {
  estado.vinculos.set(JHOAN.sub, [
    { platform: 'discord', handle: 'jhoan', connected_at: '2026-12-01 10:00:00', platform_user_id: '555' },
    { platform: 'steam', handle: '<b>Jhoan</b>', connected_at: '2026-12-02 10:00:00' },
    { platform: 'twitch', handle: 'jhoantv', connected_at: '2026-12-03 10:00:00' },
  ]);
  estado.epic.set(JHOAN.sub, 'JhoanEpic');
  estado.canales.set(JHOAN.sub, { twitch: 'jhoantv', kick: null });
};
const de = (d, red) => d.cuentas.find((c) => c.red === red);

test('GET: qué tienes vinculado, qué se puede vincular y qué todavía no', async (t) => {
  const { estado, pedir } = await crearConAjustes(t);
  conCuentas(estado);
  const r = await pedir(JHOAN, 'conexiones');
  assert.equal(r.status, 200);
  assert.equal(r.cache, 'no-store');
  assert.deepEqual(r.d.cuentas.map((c) => c.red), ORDEN);
  assert.deepEqual(de(r.d, 'discord'), { red: 'discord', estado: 'vinculada', cuenta: 'jhoan' });
  assert.deepEqual(de(r.d, 'epic'), { red: 'epic', estado: 'vinculada', cuenta: 'JhoanEpic' });
  assert.deepEqual(de(r.d, 'faceit'), { red: 'faceit', estado: 'libre' });
  assert.deepEqual(de(r.d, 'riot'), { red: 'riot', estado: 'no_disponible' }, 'sin la app de Riot aprobada no se ofrece');
  assert.deepEqual(r.d.canales, { twitch: 'jhoantv', kick: null });
  assert.doesNotMatch(r.texto, /google-oauth2|epic-interno|555|connected_at/);

  estado.riotListo = true;
  assert.equal(de((await pedir(JHOAN, 'conexiones')).d, 'riot').estado, 'libre');
  estado.riot.set(JHOAN.sub, 'Jhoan#VEN');
  assert.deepEqual(de((await pedir(JHOAN, 'conexiones')).d, 'riot'), { red: 'riot', estado: 'vinculada', cuenta: 'Jhoan#VEN' });
});

test('YouTube: sin nombre hasta publicar, se vincula en Google y se desconecta solo el tuyo', async (t) => {
  const { estado, pedir } = await crearConAjustes(t);
  const youtube = async () => de((await pedir(JHOAN, 'conexiones')).d, 'youtube');
  assert.deepEqual(await youtube(), { red: 'youtube', estado: 'libre' });
  assert.deepEqual((await pedir(JHOAN, 'conexiones/vincular', { red: 'youtube' })).d, { ok: true, url: 'https://accounts.google.com/o/oauth2/v2/auth?state=estado-youtube' });
  estado.autorizar.youtube = 'https://accounts.google.com.phishing.test/o/oauth2/v2/auth';
  assert.equal((await pedir(JHOAN, 'conexiones/vincular', { red: 'youtube' })).status, 503);

  estado.youtube.set(JHOAN.sub, '').set(KAIRO.sub, 'Kairo');
  assert.deepEqual(await youtube(), { red: 'youtube', estado: 'vinculada', cuenta: '' });
  estado.youtube.set(JHOAN.sub, 'Canal de Jhoan');
  assert.deepEqual(await youtube(), { red: 'youtube', estado: 'vinculada', cuenta: 'Canal de Jhoan' });
  assert.doesNotMatch((await pedir(JHOAN, 'conexiones')).texto, /UC-interno/);
  assert.equal((await pedir(JHOAN, 'conexiones/desconectar', { red: 'youtube' })).status, 200);
  assert.deepEqual([...estado.youtube.keys()], [KAIRO.sub]);
  estado.falla = (p) => p === '/youtube/estado';
  assert.deepEqual(await youtube(), { red: 'youtube', estado: 'desconocido' });
});

test('GET: cómo está tu conexión con Allstar', async (t) => {
  const { estado, pedir } = await crearConAjustes(t);
  assert.deepEqual((await pedir(JHOAN, 'conexiones')).d.allstar, { estado: 'sin_steam', conectada: false, visible: true, clips: 0 });
  estado.allstar.set(JHOAN.sub, { estado: 'conectado', conectada: true, visible: true, clips: 7, revisado: '2026-12-23T08:00:00Z', sub: JHOAN.sub });
  const r = await pedir(JHOAN, 'conexiones');
  assert.deepEqual(r.d.allstar, { estado: 'conectado', conectada: true, visible: true, clips: 7, revisado: '2026-12-23T08:00:00.000Z' });
  estado.falla = (p) => p === '/allstar/mios';
  const sin = await pedir(JHOAN, 'conexiones');
  assert.deepEqual([sin.status, sin.d.allstar], [200, null]);
});

test('Allstar se conecta y se desconecta con permiso del jugador, y si falta algo antes no', async (t) => {
  const { estado, pedir } = await crearConAjustes(t);
  assert.deepEqual([(await pedir(JHOAN, 'conexiones/allstar', { conectar: true })).status, (await pedir(JHOAN, 'conexiones/allstar', { conectar: true })).d.error], [409, 'no_cumple']);
  estado.allstar.set(JHOAN.sub, { estado: 'desconectado', conectada: false, visible: true, clips: 0 });
  estado.allstarNuevos = 2;
  const { d } = await pedir(JHOAN, 'conexiones/allstar', { conectar: true });
  assert.deepEqual([d.conexion.estado, d.conexion.conectada, d.conexion.clips], ['conectado', true, 2]);
  assert.deepEqual((await pedir(JHOAN, 'conexiones/allstar', { conectar: false })).d, { ok: true, conexion: { estado: 'desconectado', conectada: false, visible: true, clips: 0 } });
  for (const cuerpo of [{}, { conectar: 'si' }]) assert.equal((await pedir(JHOAN, 'conexiones/allstar', cuerpo)).d.error, 'datos_invalidos');
  assert.equal((await pedir(null, 'conexiones/allstar', { conectar: true })).status, 401);
});

test('si un servicio no responde se dice, y el resto sigue', async (t) => {
  const { estado, pedir } = await crearConAjustes(t);
  conCuentas(estado);
  estado.falla = (p) => p === '/epic/yo' || p === '/yo';
  let r = await pedir(JHOAN, 'conexiones');
  assert.equal(de(r.d, 'epic').estado, 'desconocido');
  assert.equal(r.d.canales, null);
  assert.equal(de(r.d, 'discord').estado, 'vinculada');
  estado.falla = (p) => p === '/fn/linker/api/link/mine';
  r = await pedir(JHOAN, 'conexiones');
  assert.equal(r.status, 200);
  assert.deepEqual(r.d.cuentas.filter((c) => c.estado === 'desconocido').map((c) => c.red), ['steam', 'faceit', 'discord', 'twitch', 'kick', 'tiktok']);
  assert.equal(de(r.d, 'epic').estado, 'vinculada');
  // Sin saber qué proveedores funcionan hoy se ofrece vincular: el error, si lo hay, sale al pulsar.
  estado.falla = (p) => p === '/fn/linker/';
  assert.equal(de((await pedir(JHOAN, 'conexiones')).d, 'kick').estado, 'libre');
  // Lo mismo si contesta pero no dice nada de esa plataforma. Si dice que le falta algo, no se ofrece.
  estado.falla = null;
  estado.plataformas = { kick: undefined, tiktok: 'falta TIKTOK_CLIENT_KEY' };
  r = await pedir(JHOAN, 'conexiones');
  assert.deepEqual([de(r.d, 'kick').estado, de(r.d, 'tiktok').estado], ['libre', 'no_disponible']);
});

test('vincular devuelve la página oficial del proveedor y la vuelta es a tus conexiones', async (t) => {
  const { estado, pedir } = await crearConAjustes(t);
  for (const [red, oficial] of [
    ['twitch', 'https://id.twitch.tv/oauth2/authorize?state=estado-twitch'],
    ['faceit', 'https://accounts.faceit.com/?state=estado-faceit'],
    ['steam', 'https://steamcommunity.com/openid/login?state=estado-steam'],
    ['tiktok', 'https://www.tiktok.com/v2/auth/authorize/?state=estado-tiktok'],
    ['epic', 'https://www.epicgames.com/id/authorize?state=estado-epic'],
  ]) {
    const r = await pedir(JHOAN, 'conexiones/vincular', { red });
    assert.deepEqual([r.status, r.d], [200, { ok: true, url: oficial }], red);
  }
  const inicio = estado.pedidas.find((p) => p[2] === '/fn/linker/api/link/start');
  assert.deepEqual(inicio[3], { platform: 'twitch', return_to: 'https://vants.cc/es/settings/connections' });

  // Nunca se manda al jugador a una página que no sea la del proveedor.
  estado.autorizar.twitch = 'https://id.twitch.tv.phishing.test/oauth2/authorize';
  assert.equal((await pedir(JHOAN, 'conexiones/vincular', { red: 'twitch' })).status, 503);
  estado.autorizar.epic = 'http://www.epicgames.com/id/authorize';
  assert.equal((await pedir(JHOAN, 'conexiones/vincular', { red: 'epic' })).status, 503);
  for (const red of ['x', 'google', '', null, '__proto__']) {
    assert.deepEqual((await pedir(JHOAN, 'conexiones/vincular', { red })).d.error, 'datos_invalidos', String(red));
  }
});

test('Riot pide aceptar que tus estadísticas serán públicas', async (t) => {
  const { estado, pedir } = await crearConAjustes(t, { riotListo: true });
  assert.deepEqual((await pedir(JHOAN, 'conexiones/vincular', { red: 'riot' })).d, { ok: false, error: 'falta_permiso' });
  assert.equal(estado.pedidas.some((p) => p[2] === '/riot/conectar'), false);
  assert.equal((await pedir(JHOAN, 'conexiones/vincular', { red: 'riot', acepto: true })).d.url, 'https://auth.riotgames.com/authorize?state=estado-riot');
});

test('desconectar una cuenta solo toca esa y solo la tuya', async (t) => {
  const { estado, pedir } = await crearConAjustes(t, { riotListo: true });
  conCuentas(estado);
  estado.vinculos.set(KAIRO.sub, [{ platform: 'discord', handle: 'kairo' }]);
  estado.riot.set(JHOAN.sub, 'Jhoan#VEN');
  assert.deepEqual((await pedir(JHOAN, 'conexiones/desconectar', { red: 'discord' })).d, { ok: true, red: 'discord' });
  assert.deepEqual(estado.vinculos.get(JHOAN.sub).map((v) => v.platform), ['steam', 'twitch']);
  assert.equal(estado.vinculos.get(KAIRO.sub).length, 1);
  assert.equal((await pedir(JHOAN, 'conexiones/desconectar', { red: 'epic' })).status, 200);
  assert.equal((await pedir(JHOAN, 'conexiones/desconectar', { red: 'riot' })).status, 200);
  assert.deepEqual([estado.epic.size, estado.riot.size], [0, 0]);
  assert.equal((await pedir(JHOAN, 'conexiones/desconectar', { red: 'google' })).d.error, 'datos_invalidos');
  estado.falla = (p) => p.endsWith('/unlink');
  assert.equal((await pedir(JHOAN, 'conexiones/desconectar', { red: 'steam' })).status, 503);
});

test('los canales de directo admiten el nombre o el enlace del canal', async (t) => {
  const { estado, pedir } = await crearConAjustes(t);
  let r = await pedir(JHOAN, 'conexiones/canales', { twitch: ' https://www.twitch.tv/JhoanTV?x=1 ', kick: 'kick.com/jhoan_live/videos' });
  assert.deepEqual([r.status, r.d], [200, { ok: true, canales: { twitch: 'jhoantv', kick: 'jhoan_live' } }]);
  assert.deepEqual(estado.canales.get(JHOAN.sub), { twitch: 'jhoantv', kick: 'jhoan_live' });
  for (const [twitch, kick] of [['mi canal', ''], ['', 'x'], ['https://phishing.test/jhoan', ''], [7, '']]) {
    r = await pedir(JHOAN, 'conexiones/canales', { twitch, kick });
    assert.deepEqual([r.status, r.d.error], [400, 'canal_invalido'], String([twitch, kick]));
  }
  r = await pedir(JHOAN, 'conexiones/canales', { twitch: '', kick: '' });
  assert.deepEqual(r.d.canales, { twitch: null, kick: null });
});

test('hace falta sesión y el dominio de prueba no la atiende', async (t) => {
  const { estado, pedir } = await crearConAjustes(t);
  assert.equal((await pedir(null, 'conexiones')).status, 401);
  assert.equal((await pedir(null, 'conexiones/desconectar', { red: 'discord' })).status, 401);
  assert.equal((await pedir(JHOAN, 'conexiones', undefined, { base: 'https://vants-web.vants.workers.dev' })).status, 404);
  assert.equal(estado.pedidas.length, 0);
});
