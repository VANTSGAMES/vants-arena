import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { sha16 } from '../src/huella.js';
import { subjectsDeCuenta } from '../src/yo.js';

async function tokenDe(e, user) {
  const rt = e.int.crearSesion(user);
  const r = await fetch(e.url + '/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + rt } });
  return (await r.json()).access_token;
}
const yo = (e, token) => fetch(e.url + '/api/arena/yo', token ? { headers: { authorization: 'Bearer ' + token } } : {});

test('GET /api/arena/yo', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google', picture: 'https://pic.test/111.png' };

  await t.test('sin Authorization → 401 sin_sesion', async () => {
    const r = await yo(e);
    assert.equal(r.status, 401);
    assert.deepEqual(await r.json(), { ok: false, error: 'sin_sesion' });
  });

  await t.test('token inválido → 401', async () => {
    const r = await yo(e, 'at-inventado');
    assert.equal(r.status, 401);
    assert.equal((await r.json()).error, 'sin_sesion');
  });

  await t.test('jugador migrado ve sus datos', async () => {
    const r = await yo(e, await tokenDe(e, JHOAN));
    assert.equal(r.status, 200);
    const d = await r.json();
    assert.equal(d.ok, true);
    assert.equal(d.nuevo, false);
    assert.equal(d.jugador.nick, 'Jhoan');
    assert.equal(d.jugador.foto, 'https://img.test/111-viva.png');
    // Créditos y equipos salen en vivo de vants-integraciones, no de la copia de la migración (saldo 250).
    assert.equal(d.creditos.saldo, 980);
    assert.equal(d.creditos.racha, 3);
    assert.equal(d.creditos.movimientos.length, 10);
    assert.deepEqual(d.creditos.movimientos[0], { delta: 120, motivo: 'bono-12', creado: '2026-12-12 10:00:00' });
    const fechas = d.creditos.movimientos.map((m) => m.creado);
    assert.deepEqual(fechas, [...fechas].sort().reverse());
    assert.deepEqual(d.equipos, [
      { slug: 'los-v', nombre: 'Los V', tag: 'LV', juego: 'cs2', region: 'LATAM', logo: null, rol: 'capitan', unido: '2026-11-01 10:00:00' },
    ]);
  });

  await t.test('no muestra datos de otro jugador', async () => {
    const texto = await (await yo(e, await tokenDe(e, JHOAN))).text();
    for (const ajeno of ['999', 'otros', 'OtroJugador', 'OtroPublico', 'mov-de-otros', 'img.test/222', 'google-oauth2|', 'SECRETO1', 'interno']) {
      assert.ok(!texto.includes(ajeno), ajeno);
    }
  });

  await t.test('no muestra datos no atribuibles', async () => {
    const respuestas = [
      await (await yo(e, await tokenDe(e, JHOAN))).text(),
      await (await yo(e, await tokenDe(e, { sub: 'vants|otro-nuevo', name: 'Otro Nuevo' }))).text(),
    ];
    for (const texto of respuestas) {
      for (const fantasma of ['777', 'Fantasma', 'mov-fantasma']) assert.ok(!texto.includes(fantasma), fantasma);
    }
  });

  await t.test('nunca devuelve emails ni logros', async () => {
    const texto = await (await yo(e, await tokenDe(e, JHOAN))).text();
    assert.ok(!texto.includes('@'));
    assert.ok(!texto.includes('medalla'));
  });

  await t.test('sin perfil de arena usa perfiles_publicos', async () => {
    await e.db.prepare("DELETE FROM arena_profiles WHERE legacy_subject = 'google-oauth2|222'").run();
    const d = await (await yo(e, await tokenDe(e, { sub: 'google-oauth2|222', name: 'Token222' }))).json();
    assert.equal(d.jugador.nick, 'OtroPublico');
  });

  await t.test('jugador nuevo', async () => {
    const nuevo = { sub: 'vants|nuevo', name: 'Nuevo Jugador', picture: 'https://pic.test/nuevo.png' };
    const d1 = await (await yo(e, await tokenDe(e, nuevo))).json();
    assert.equal(d1.nuevo, true);
    assert.deepEqual(d1.creditos, { saldo: 0, racha: 0, movimientos: [] });
    assert.deepEqual(d1.equipos, []);
    assert.equal(d1.jugador.nick, 'Nuevo Jugador');
    assert.equal(d1.jugador.foto, 'https://pic.test/nuevo.png');
    const d2 = await (await yo(e, await tokenDe(e, nuevo))).json();
    assert.equal(d2.nuevo, false);
    const fila = await e.db.prepare('SELECT id FROM arena_accounts WHERE id = ?').bind('vants|nuevo').first();
    assert.equal(fila.id, 'vants|nuevo');
  });

  await t.test('si /auth/me falla (5xx) → 503 sesion_no_disponible, no 401 (evita el bucle /perfil ↔ /entrar)', async () => {
    const token = await tokenDe(e, JHOAN);
    e.int.fallarMe = 500;
    try {
      const r = await yo(e, token);
      assert.equal(r.status, 503);
      assert.equal((await r.json()).error, 'sesion_no_disponible');
    } finally {
      e.int.fallarMe = false;
    }
  });

  await t.test('si no se pueden leer los créditos o los equipos, el perfil llega igual y lo dice con null', async () => {
    e.int.fallan.add('/creditos');
    let d = await (await yo(e, await tokenDe(e, JHOAN))).json();
    assert.deepEqual([d.ok, d.jugador.nick, d.creditos, d.equipos.length], [true, 'Jhoan', null, 1], 'nunca se enseña la copia antigua');
    e.int.fallan = new Set(['/mis-equipos']);
    d = await (await yo(e, await tokenDe(e, JHOAN))).json();
    assert.deepEqual([d.ok, d.creditos.saldo, d.equipos], [true, 980, null]);
    e.int.fallan.clear();
  });

  await t.test('la foto: la que subiste; si no, la de la cuenta con la que entras; y si no hay, la de una vinculada', async () => {
    const foto = async (user) => (await (await yo(e, await tokenDe(e, user))).json()).jugador.foto;
    const sinFoto = { sub: 'vants|sin-foto', name: 'SinFoto' };
    assert.equal(await foto(sinFoto), null);
    e.int.fotos.set(sinFoto.sub, { avatar: 'https://img.test/de-faceit.png', propia: false });
    assert.equal(await foto(sinFoto), 'https://img.test/de-faceit.png');
    assert.equal(await foto({ ...sinFoto, picture: 'https://pic.test/google.png' }), 'https://pic.test/google.png');
    e.int.fotos.set(sinFoto.sub, { avatar: 'https://img.test/propia.png', propia: true });
    assert.equal(await foto({ ...sinFoto, picture: 'https://pic.test/google.png' }), 'https://img.test/propia.png');
    e.int.fotos.set(sinFoto.sub, { avatar: 'http://img.test/sin-cifrar.png', propia: true });
    assert.equal(await foto(sinFoto), null);
    // Si el servicio no responde, la de la cuenta: nunca la copia antigua.
    e.int.fallan.add('/perfil/foto');
    assert.equal(await foto(JHOAN), JHOAN.picture);
    e.int.fallan.clear();
  });

  await t.test('sin cabeceras CORS y no-store', async () => {
    const r = await yo(e, await tokenDe(e, JHOAN));
    await r.arrayBuffer();
    assert.equal(r.headers.get('access-control-allow-origin'), null);
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });
});

test('subjectsDeCuenta y sha16', async () => {
  assert.deepEqual(
    subjectsDeCuenta('google-oauth2|111', [
      { provider: 'google', provider_subject: '111' },
      { provider: 'email', provider_subject: 'alguien@correo.test' },
      { provider: 'google', provider_subject: '444' },
      { provider: 'discord', provider_subject: '555' },
    ]),
    ['google-oauth2|111', 'google-oauth2|444'],
  );
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('google-oauth2|111'));
  const esperado = [...new Uint8Array(b)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
  assert.equal(await sha16('google-oauth2|111'), esperado);
  assert.equal(esperado, 'e620228b1ea91f51');
});
