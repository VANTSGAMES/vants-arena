// GET /api/arena/inicio: los datos reales de la portada que no tienen ruta propia en la Arena.
// - jugadores: cuántas cuentas tiene la web nueva (arena_accounts en D1). Solo la cifra. No se usa
//   /jugadores de vants-integraciones: tarda unos 14 s sin caché y trae XP y sellos antiguos.
// - directos: los canales de Twitch y Kick de la comunidad, primero los que están en directo.
// - jugadas: clips públicos de la comunidad y, detrás, los últimos vídeos del YouTube oficial.
// El ranking y los torneos ya tienen sus rutas (/api/arena/ranking y /api/arena/torneos).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';

const canal = (extra = {}) => ({
  plataforma: 'twitch', canal: 'vantsgg', nombre: 'vantsgg', en_vivo: true, titulo: 'Scrims de CS2',
  juego: 'Counter-Strike', espectadores: 42, miniatura: 'https://static-cdn.jtvnw.net/previews/vantsgg-640x360.jpg',
  url: 'https://www.twitch.tv/vantsgg', desde: '2026-12-21T03:00:00Z', actualizado: '2026-12-21 04:46:45', ...extra,
});

const clip = (extra = {}) => ({
  id: 'a'.repeat(32), origen: 'subido', kv: true, plataforma: 'subido',
  url: 'https://vants.cc/int/clips/archivo/' + 'a'.repeat(32), titulo: 'Ace en Mirage', juego: 'cs2',
  miniatura: 'https://vants.cc/int/clips/mini/' + 'a'.repeat(32), embed: null, video: null,
  creado: '2026-12-20T18:00:00.000Z', autor: 'Runa', publico: true, propio: false, ...extra,
});

const video = (extra = {}) => ({
  id: 'D9e9QhXmWkg', titulo: 'El mejor centinela de VALORANT', fecha: '2026-09-01T13:19:51+00:00',
  mini: 'https://i.ytimg.com/vi/D9e9QhXmWkg/hqdefault.jpg', dur: 0, vistas: 0, ...extra,
});

function servicios() {
  const s = {
    llamadas: [],
    fallos: new Set(),
    directos: { ok: true, directos: [canal(), canal({ plataforma: 'kick', canal: 'feis_vants', nombre: 'Feis', en_vivo: false,
      titulo: null, juego: null, espectadores: null, miniatura: null, url: 'https://kick.com/feis_vants', desde: null })] },
    clips: { ok: true, clips: [clip()] },
    youtube: { ok: true, fuente: 'rss', canal: { id: 'UC123', titulo: 'VANTS' }, videos: [video()] },
    responder(clave, request) {
      const url = new URL(request.url);
      s.llamadas.push([request.method, url.href, request.headers.get('cookie'), request.headers.get('authorization')].join(' '));
      if (s.fallos.has(clave)) return new Response('caído', { status: 502 });
      return Response.json(s[clave]);
    },
    int(request) {
      const ruta = new URL(request.url).pathname;
      const clave = { '/directos': 'directos', '/clips/comunidad': 'clips' }[ruta];
      if (ruta === '/jugadores') s.llamadas.push('GET ' + request.url + ' (no debe pedirse)');
      return clave ? s.responder(clave, request) : Response.json({ ok: false }, { status: 404 });
    },
    web(request) {
      return new URL(request.url).pathname === '/api/youtube/ultimos'
        ? s.responder('youtube', request)
        : Response.json({ ok: false }, { status: 404 });
    },
  };
  return s;
}

async function entorno(t, opciones = {}) {
  const s = servicios();
  const e = await crearEntorno({
    ...opciones,
    int: { fetch: (request) => s.int(request) },
    bindings: { PLATAFORMA: (request) => s.web(request) },
  });
  t.after(() => e.dispose());
  return { e, s };
}

test('la portada recibe solo la cifra de jugadores, los directos y las jugadas', async (t) => {
  const { e, s } = await entorno(t);
  // datos.sql trae dos cuentas; con una más la cifra no puede salir de ningún otro sitio.
  await e.db.prepare("INSERT INTO arena_accounts (id) VALUES ('vants|tercera')").run();
  const r = await fetch(e.url + '/api/arena/inicio?x=1', { headers: { cookie: 'vants_rt=privado', authorization: 'Bearer privado' } });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
  const datos = await r.json();
  assert.deepEqual(datos, {
    ok: true,
    jugadores: 3,
    directos: [
      {
        plataforma: 'twitch', canal: 'vantsgg', nombre: 'vantsgg', enVivo: true, titulo: 'Scrims de CS2',
        juego: 'Counter-Strike', espectadores: 42, miniatura: 'https://static-cdn.jtvnw.net/previews/vantsgg-640x360.jpg',
        url: 'https://www.twitch.tv/vantsgg', desde: '2026-12-21T03:00:00.000Z',
      },
      { plataforma: 'kick', canal: 'feis_vants', nombre: 'Feis', enVivo: false, url: 'https://kick.com/feis_vants' },
    ],
    jugadas: [
      {
        fuente: 'clip', titulo: 'Ace en Mirage', autor: 'Runa', juego: 'cs2', fecha: '2026-12-20T18:00:00.000Z',
        miniatura: 'https://vants.cc/int/clips/mini/' + 'a'.repeat(32), url: 'https://vants.cc/int/clips/archivo/' + 'a'.repeat(32),
      },
      {
        fuente: 'youtube', titulo: 'El mejor centinela de VALORANT', fecha: '2026-09-01T13:19:51.000Z',
        miniatura: 'https://i.ytimg.com/vi/D9e9QhXmWkg/hqdefault.jpg', url: 'https://www.youtube.com/watch?v=D9e9QhXmWkg',
      },
    ],
  });
  // Ni XP antigua, ni identificadores internos, ni lo que el cliente mande.
  assert.doesNotMatch(JSON.stringify(datos), /xp|vants\||google-oauth2|privado|UC123/);
  assert.deepEqual(s.llamadas.sort(), [
    'GET https://int.vants.cc/clips/comunidad  ',
    'GET https://int.vants.cc/directos  ',
    'GET https://vants.cc/api/youtube/ultimos  ',
  ]);
  assert.equal((await fetch(e.url + '/api/arena/inicio', { method: 'POST' })).status, 405);
});

test('los datos dudosos se descartan y las listas tienen tope', async (t) => {
  const { e, s } = await entorno(t);
  s.directos.directos = [
    canal({ plataforma: 'youtube' }), // plataforma desconocida: fuera
    canal({ canal: '../admin' }), // canal no válido: fuera
    canal({
      canal: 'raro', nombre: 'n'.repeat(80), en_vivo: 1, titulo: 't'.repeat(200), juego: 'j'.repeat(90),
      espectadores: -3, miniatura: 'http://inseguro.example/a.jpg', url: 'https://phishing.example/raro', desde: 'ayer',
    }),
  ];
  s.clips.clips = [clip({ url: 'javascript:alert(1)' }), clip({ titulo: ' ', url: 'https://vants.cc/a', miniatura: 'http://x' })];
  s.youtube.videos = [video({ id: '"><script>' }), video({ id: 'abcdefghijk', titulo: 'x'.repeat(150), mini: 'https://malo.example/a.jpg', fecha: 7 })];
  const datos = await (await fetch(e.url + '/api/arena/inicio')).json();
  assert.deepEqual(datos.directos, [{
    plataforma: 'twitch', canal: 'raro', nombre: 'n'.repeat(40), enVivo: true, titulo: 't'.repeat(100),
    juego: 'j'.repeat(40), url: 'https://www.twitch.tv/raro',
  }]);
  assert.deepEqual(datos.jugadas, [
    { fuente: 'clip', titulo: 'Clip de la comunidad', autor: 'Runa', juego: 'cs2', fecha: '2026-12-20T18:00:00.000Z', url: 'https://vants.cc/a' },
    {
      fuente: 'youtube', titulo: 'x'.repeat(100), miniatura: 'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg',
      url: 'https://www.youtube.com/watch?v=abcdefghijk',
    },
  ]);

  await e.db.batch(Array.from({ length: 30 }, (_, i) =>
    e.db.prepare('INSERT INTO integ_canales (auth0_sub, twitch) VALUES (?, ?)').bind('prueba|canal' + i, 'canal' + i)));
  s.directos.directos = Array.from({ length: 30 }, (_, i) => canal({ canal: 'canal' + i }));
  s.clips.clips = Array.from({ length: 20 }, () => clip());
  s.youtube.videos = Array.from({ length: 20 }, () => video());
  const muchos = await (await fetch(e.url + '/api/arena/inicio')).json();
  assert.equal(muchos.directos.length, 12);
  assert.equal(muchos.jugadas.length, 12);
  assert.ok(muchos.jugadas.every((j) => j.fuente === 'clip'), 'los clips de la comunidad van primero');
});

test('si falla una fuente se sirven las demás; si fallan todas, 503', async (t) => {
  const { e, s } = await entorno(t);
  s.fallos.add('youtube');
  // Sin la tabla de cuentas la cifra no se puede contar.
  await e.db.prepare('ALTER TABLE arena_accounts RENAME TO arena_accounts_fuera').run();
  let r = await fetch(e.url + '/api/arena/inicio');
  assert.equal(r.status, 200);
  let datos = await r.json();
  assert.equal(datos.jugadores, null);
  assert.equal(datos.directos.length, 2);
  assert.deepEqual(datos.jugadas.map((j) => j.fuente), ['clip'], 'sin YouTube quedan los clips');

  s.fallos.add('clips');
  datos = await (await fetch(e.url + '/api/arena/inicio')).json();
  assert.equal(datos.jugadas, null);

  s.fallos.add('directos');
  r = await fetch(e.url + '/api/arena/inicio');
  assert.equal(r.status, 503);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await r.json(), { ok: false, error: 'servicio_no_disponible' });
});

test('la entrada de producción lo sirve en vants.cc y arena.vants.cc', async (t) => {
  const { e } = await entorno(t, { web: true });
  for (const host of ['https://vants.cc', 'https://arena.vants.cc']) {
    const r = await e.mf.dispatchFetch(host + '/api/arena/inicio');
    assert.equal(r.status, 200, host);
    assert.equal((await r.json()).jugadores, 2);
  }
});

test('Inicio agrupa por cuenta, conserva ambas redes y descarta canales antiguos antes del límite', async (t) => {
  const { e, s } = await entorno(t);
  s.directos.directos = [
    ...Array.from({ length: 15 }, (_, i) => canal({ canal: 'retirado' + i })),
    canal({ canal: 'anterior' }),
    canal({ canal: 'amanecer', nombre: 'Amanecer', en_vivo: false }),
    canal({ plataforma: 'kick', canal: 'noche', nombre: 'Noche', en_vivo: true }),
    canal({ plataforma: 'kick', canal: 'NOCHE', en_vivo: false }),
    canal({ plataforma: 'kick', canal: 'amanecer', nombre: 'Amanecer', en_vivo: false }),
  ];
  const datos = await (await fetch(e.url + '/api/arena/inicio')).json();
  assert.deepEqual(datos.directos.map((d) => d.url), ['https://kick.com/noche', 'https://kick.com/amanecer']);
  assert.equal(datos.directos[0].enVivo, true);
  assert.deepEqual(datos.directos[0].otroCanal, {
    plataforma: 'twitch', canal: 'amanecer', enVivo: false, url: 'https://www.twitch.tv/amanecer',
  });
  assert.ok(!datos.directos[1].otroCanal, 'el mismo alias en otra cuenta no mezcla perfiles');
  assert.doesNotMatch(JSON.stringify(datos.directos), /prueba\||auth0_sub|anterior|retirado/);

  await e.db.prepare("DELETE FROM integ_canales WHERE auth0_sub = 'prueba|doble'").run();
  s.directos.directos = [canal({ canal: 'amanecer' }), canal({ plataforma: 'kick', canal: 'noche' })];
  assert.deepEqual((await (await fetch(e.url + '/api/arena/inicio')).json()).directos, []);
  await e.db.prepare('DROP TABLE integ_canales').run();
  const parcial = await (await fetch(e.url + '/api/arena/inicio')).json();
  assert.equal(parcial.directos, null, 'si falla la consulta, se puede reintentar sin mostrar históricos');
  assert.ok(parcial.jugadas.length);
});

test('un canal compartido por dos perfiles aparece una vez sin asociarle otras redes', async (t) => {
  const { e, s } = await entorno(t);
  await e.db.prepare("INSERT INTO integ_canales VALUES ('prueba|compartido', 'amanecer', NULL)").run();
  s.directos.directos = [
    canal({ canal: 'amanecer' }), canal({ canal: 'Amanecer' }),
    canal({ plataforma: 'kick', canal: 'noche' }),
  ];
  const datos = await (await fetch(e.url + '/api/arena/inicio')).json();
  assert.deepEqual(datos.directos.map((d) => d.canal), ['amanecer', 'noche']);
  assert.ok(datos.directos.every((d) => !d.otroCanal));
});
