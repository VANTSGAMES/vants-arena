// /api/arena/mis-equipos: tus equipos y su gestión (crear, unirse, salir, retirar, código y logo) sin salir de
// Arena. Lo hace vants-integraciones; aquí se comprueba que nunca sale el identificador de cuenta de nadie, que
// los permisos y los errores llegan claros y que cada acción devuelve la lista ya actualizada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { montarEquipos } from './helpers/equipos-falso.mjs';

const RUNA = { sub: 'google-oauth2|333', name: 'Runa' };
const KAIRO = { sub: 'vants|kairo', name: 'Kairo' };
const NIKA = { sub: 'google-oauth2|555', name: 'Nika' };
const PNG = 'data:image/png;base64,iVBORw0KGgo=';

const losPrueba = () => ({
  slug: 'los-prueba', nombre: 'Los Prueba', tag: 'LP', juego: 'cs2', region: 'LATAM', codigo: 'ABCD2345',
  logo_url: 'https://int.vants.cc/equipos/logo/los-prueba?v=abc1',
  miembros: [
    { sub: RUNA.sub, nick: 'Runa', rol: 'capitan', unido: '2026-11-01 10:00:00' },
    { sub: KAIRO.sub, nick: 'Kairo', rol: 'jugador', unido: '2026-11-02 10:00:00' },
  ],
});

async function preparar(t, opciones = {}) {
  const int = crearIntFalso();
  const estado = montarEquipos(int, { equipos: [losPrueba()], ficha: { Kairo: { nivel: 7, elo: 1650, avatar: 'https://img.test/k.png' } }, ...opciones });
  const e = await crearEntorno({ int, web: true });
  t.after(() => e.dispose());
  const tokens = new Map();
  async function token(user) {
    if (!tokens.has(user.sub)) {
      const r = await e.mf.dispatchFetch('https://vants.cc/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + int.crearSesion(user), origin: 'https://vants.cc' } });
      tokens.set(user.sub, (await r.json()).access_token);
    }
    return tokens.get(user.sub);
  }
  async function pedir(user, accion = '', cuerpo, init = {}) {
    const r = await e.mf.dispatchFetch('https://vants.cc/api/arena/mis-equipos' + (accion && '/' + accion), {
      method: accion ? 'POST' : 'GET',
      headers: { ...(user ? { authorization: 'Bearer ' + (await token(user)) } : {}), ...(accion ? { 'content-type': 'application/json' } : {}) },
      body: accion ? JSON.stringify(cuerpo ?? {}) : undefined,
      ...init,
    });
    const texto = await r.text();
    return { status: r.status, texto, d: JSON.parse(texto), cache: r.headers.get('cache-control') };
  }
  return { e, estado, pedir };
}
const nadie = (texto) => assert.doesNotMatch(texto, /google-oauth2|vants\||auth0|pid-interno|"pid"/, 'nunca sale el identificador de nadie');

test('GET devuelve tus equipos con su plantilla, sin identificadores de cuenta', async (t) => {
  const { pedir } = await preparar(t);
  const r = await pedir(RUNA);
  assert.equal(r.status, 200);
  assert.equal(r.cache, 'no-store');
  nadie(r.texto);
  const [eq] = r.d.equipos;
  assert.deepEqual(
    { ...eq, miembros: eq.miembros.map(({ id, ...m }) => m) },
    {
      slug: 'los-prueba', nombre: 'Los Prueba', tag: 'LP', juego: 'cs2', region: 'LATAM', logo: '/int/equipos/logo/los-prueba?v=abc1',
      capitan: true, codigo: 'ABCD2345',
      miembros: [
        { nick: 'Runa', rol: 'capitan', unido: '2026-11-01 10:00:00', yo: true },
        { nick: 'Kairo', rol: 'jugador', unido: '2026-11-02 10:00:00', yo: false, nivel: 7, elo: 1650, avatar: 'https://img.test/k.png' },
      ],
    },
  );
  assert.equal(eq.miembros[0].id, undefined, 'a uno mismo no se le retira');
  assert.match(eq.miembros[1].id, /^[0-9a-f]{16}$/);

  const deKairo = await pedir(KAIRO);
  nadie(deKairo.texto);
  assert.equal(deKairo.d.equipos[0].capitan, false);
  assert.equal(deKairo.d.equipos[0].codigo, undefined, 'el código solo lo ve el capitán');
  assert.ok(deKairo.d.equipos[0].miembros.every((m) => m.id === undefined));
  assert.deepEqual((await pedir(NIKA)).d, { ok: true, equipos: [] });
});

test('crear un equipo: valida, avisa de lo que falla y devuelve la lista con el equipo nuevo', async (t) => {
  const { estado, pedir } = await preparar(t);
  const bueno = { nombre: '  Cobras  ', tag: 'cbr', juego: 'valorant', region: 'Norteamérica', capitan_sub: 'intruso' };
  for (const [cambio, error, status] of [
    [{ nombre: 'C' }, 'nombre_invalido', 400],
    [{ tag: 'C-1' }, 'tag_invalido', 400],
    [{ juego: 'ajedrez' }, 'juego_invalido', 400],
    [{ juego: 'cs2' }, 'ya_tienes_equipo', 409],
    [{ nombre: 'los prueba' }, 'nombre_en_uso', 409],
  ]) {
    const r = await pedir(RUNA, 'crear', { ...bueno, ...cambio });
    assert.deepEqual([r.status, r.d], [status, { ok: false, error }], error);
  }
  const r = await pedir(RUNA, 'crear', bueno);
  assert.equal(r.status, 200);
  nadie(r.texto);
  assert.equal(r.d.slug, 'cobras');
  assert.deepEqual(r.d.equipos.map((e) => [e.slug, e.tag, e.juego, e.region, e.codigo]), [
    ['los-prueba', 'LP', 'cs2', 'LATAM', 'ABCD2345'],
    ['cobras', 'CBR', 'valorant', 'Norteamérica', 'NUEVO001'],
  ]);
  const enviado = estado.pedidas.findLast(([m, p]) => m === 'POST' && p === '/equipos')[2];
  assert.deepEqual(enviado, { nombre: 'Cobras', tag: 'CBR', juego: 'valorant', region: 'Norteamérica' }, 'solo se pasan los campos del formulario');
});

test('unirse con el código', async (t) => {
  const { pedir } = await preparar(t);
  for (const [codigo, error, status] of [['ABC', 'codigo_invalido', 400], [{ $ne: 1 }, 'codigo_invalido', 400], ['ZZZZ9999', 'codigo_no_existe', 404]]) {
    const r = await pedir(NIKA, 'unirse', { codigo });
    assert.deepEqual([r.status, r.d.error], [status, error]);
  }
  const r = await pedir(NIKA, 'unirse', { codigo: ' abcd2345 ' });
  assert.equal(r.status, 200);
  assert.equal(r.d.slug, 'los-prueba');
  assert.deepEqual(r.d.equipos[0].miembros.map((m) => m.nick), ['Runa', 'Kairo', 'Nika']);
  assert.equal((await pedir(NIKA, 'unirse', { codigo: 'ABCD2345' })).d.error, 'ya_eres_miembro');
});

test('el capitán retira a un jugador por su id; los demás no pueden', async (t) => {
  const { estado, pedir } = await preparar(t);
  const id = (await pedir(RUNA)).d.equipos[0].miembros[1].id;
  assert.deepEqual([(await pedir(KAIRO, 'expulsar', { slug: 'los-prueba', id })).d.error, estado.avisos.length], ['solo_capitan', 0]);
  assert.equal((await pedir(RUNA, 'expulsar', { slug: 'los-prueba', id: '0'.repeat(16) })).d.error, 'jugador_no_encontrado');
  assert.equal((await pedir(RUNA, 'expulsar', { slug: 'los-prueba', id: KAIRO.sub })).d.error, 'datos_invalidos', 'el identificador de cuenta no sirve');
  assert.equal((await pedir(RUNA, 'expulsar', { slug: 'otro', id })).d.error, 'equipo_no_existe');
  const r = await pedir(RUNA, 'expulsar', { slug: 'los-prueba', id });
  assert.equal(r.status, 200);
  nadie(r.texto);
  assert.deepEqual(r.d.equipos[0].miembros.map((m) => m.nick), ['Runa']);
  assert.deepEqual(estado.avisos, [KAIRO.sub]);
});

test('código nuevo, salir y disolver', async (t) => {
  const { pedir } = await preparar(t);
  assert.equal((await pedir(KAIRO, 'codigo', { slug: 'los-prueba' })).d.error, 'solo_capitan');
  assert.equal((await pedir(RUNA, 'codigo', { slug: 'los-prueba' })).d.equipos[0].codigo, 'NUEVO001');
  assert.equal((await pedir(NIKA, 'salir', { slug: 'los-prueba' })).d.error, 'no_eres_miembro');
  assert.equal((await pedir(RUNA, 'salir', { slug: '../admin' })).d.error, 'datos_invalidos');
  const sale = await pedir(RUNA, 'salir', { slug: 'los-prueba' });
  assert.deepEqual(sale.d, { ok: true, disuelto: false, equipos: [] });
  const deKairo = (await pedir(KAIRO)).d.equipos[0];
  assert.equal(deKairo.capitan, true, 'la capitanía pasa al siguiente');
  assert.deepEqual((await pedir(KAIRO, 'salir', { slug: 'los-prueba' })).d, { ok: true, disuelto: true, equipos: [] });
});

test('el logo es una imagen del dispositivo, nunca una dirección de otra web', async (t) => {
  const { estado, pedir } = await preparar(t);
  for (const cuerpo of [{ url: 'https://rastreador.test/x.png' }, { imagen: 'https://rastreador.test/x.png' }, { imagen: 'data:image/svg+xml;base64,PHN2Zz4=' }, {}]) {
    assert.deepEqual([(await pedir(RUNA, 'logo', { slug: 'los-prueba', ...cuerpo })).d.error], ['imagen_invalida']);
  }
  assert.equal((await pedir(RUNA, 'logo', { slug: 'los-prueba', imagen: 'data:image/png;base64,' + 'A'.repeat(700_004) })).d.error, 'imagen_grande');
  assert.equal(estado.pedidas.filter(([, p]) => p === '/equipos/logo').length, 0, 'nada de eso llega al servicio');
  const r = await pedir(RUNA, 'logo', { slug: 'los-prueba', imagen: PNG });
  assert.match(r.d.equipos[0].logo, /^\/int\/equipos\/logo\/los-prueba\?v=\d+$/);
  assert.equal((await pedir(RUNA, 'logo', { slug: 'los-prueba', quitar: true })).d.equipos[0].logo, null);
});

test('sin sesión, con el servicio caído y con peticiones que no tocan', async (t) => {
  const { e, estado, pedir } = await preparar(t);
  assert.deepEqual([(await pedir(null)).status, (await pedir(null)).d.error], [401, 'sin_sesion']);
  assert.equal((await pedir(null, 'crear', {})).d.error, 'sin_sesion');
  assert.equal((await pedir(RUNA, 'borrar-todo', {})).status, 404);
  assert.equal((await pedir(RUNA, 'constructor', {})).status, 404);
  assert.equal((await pedir(RUNA, '', null, { method: 'DELETE' })).status, 405);
  assert.equal((await pedir(RUNA, 'crear', null, { method: 'GET', body: undefined })).status, 405);
  assert.equal((await pedir(RUNA, 'crear', null, { body: 'no es json' })).d.error, 'cuerpo_invalido');
  assert.equal((await pedir(RUNA, 'crear', { nombre: 'x'.repeat(9000) })).d.error, 'cuerpo_grande');
  estado.falla = (p) => p === '/mis-equipos';
  assert.deepEqual([(await pedir(RUNA)).status, (await pedir(RUNA)).d.error], [503, 'servicio_no_disponible']);
  const hecho = await pedir(RUNA, 'codigo', { slug: 'los-prueba' });
  assert.deepEqual([hecho.status, hecho.d.ok, hecho.d.equipos], [200, true, null], 'la acción se hizo aunque no se pueda releer la lista');
  const r = await e.mf.dispatchFetch('https://vants-web.vants.workers.dev/api/arena/mis-equipos');
  assert.equal(r.status, 404);
});
