// GET /api/arena/highlights: el muro de Highlights con datos reales.
// - Primero los clips públicos que sube la comunidad (vants-integraciones /clips/comunidad). El
//   vídeo y la portada se sirven desde vants.cc/int, y solo se aceptan si son archivos de VANTS.
// - Con ellos, por fecha, los clips de Allstar de los jugadores (vants-integraciones /allstar/comunidad), con su autor,
//   los destacados marcados y, si hay más, `siguiente` para pedir los que siguen (?antes=).
// - Detrás, los últimos vídeos del YouTube de VANTS (Worker antiguo, /api/youtube/ultimos).
// - Solo los campos que se pintan: sin identificadores de cuenta ni datos internos del clip.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';

const A = 'a'.repeat(32);
const B = 'b'.repeat(32);
const clip = (extra = {}) => ({
  id: A, origen: 'subido', kv: true, plataforma: 'subido',
  url: 'https://vants.cc/int/clips/archivo/' + A, video: 'https://vants.cc/int/clips/archivo/' + A,
  miniatura: 'https://vants.cc/int/clips/mini/' + A, embed: null,
  titulo: 'Ace en Mirage', juego: 'cs2', creado: '2026-12-08T10:00:00.000Z', autor: 'emiz', publico: true, propio: false,
  ...extra,
});
const ALLSTAR = 'https://allstar.gg/iframe?clip=6b2b0343cbbdb485ae3f0dc5&known=false&platform=VANTSGG&useCase=POTG';
const allstar = (extra = {}) => ({
  url: ALLSTAR, titulo: 'Nuke 3K', miniatura: 'https://media2.allstar.gg/6b29/thumbs/6b2b_thumb.jpg', creado: '2026-12-22T23:20:01Z',
  ...extra,
});
const video = (extra = {}) => ({
  id: 'D9e9QhXmWkg', titulo: 'El mejor centinela de Valorant: nadie lo supera #valorant #shorts',
  fecha: '2026-09-01T13:19:51+00:00', mini: 'https://i.ytimg.com/vi/D9e9QhXmWkg/hqdefault.jpg', dur: 0, vistas: 0,
  ...extra,
});

function servicios() {
  const s = {
    llamadas: [],
    fallos: new Set(),
    clips: [clip()],
    allstar: [],
    extra: {},
    videos: [video()],
    registrar(request) {
      s.llamadas.push([request.method, request.url, request.headers.get('cookie'), request.headers.get('authorization')].join(' '));
    },
    int(request) {
      s.registrar(request);
      const fuente = { '/clips/comunidad': 'clips', '/allstar/comunidad': 'allstar' }[new URL(request.url).pathname];
      if (!fuente || s.fallos.has(fuente)) return new Response('caído', { status: 502 });
      return Response.json({ ok: true, clips: s[fuente], ...(fuente === 'allstar' && s.extra) });
    },
    web(request) {
      s.registrar(request);
      if (new URL(request.url).pathname !== '/api/youtube/ultimos' || s.fallos.has('youtube')) return new Response('caído', { status: 502 });
      return Response.json({ ok: true, fuente: 'rss', canal: { id: 'UC123', titulo: 'VANTS' }, videos: s.videos });
    },
  };
  return s;
}

async function entorno(t, opciones = {}) {
  const s = servicios();
  const e = await crearEntorno({
    ...opciones,
    int: { fetch: (request) => s.int(request) },
    bindings: { VANTS_WEB: (request) => s.web(request) },
  });
  t.after(() => e.dispose());
  return { e, s };
}

test('los clips de la comunidad van primero y detrás los vídeos de YouTube, solo con lo que se pinta', async (t) => {
  const { e, s } = await entorno(t);
  const r = await fetch(e.url + '/api/arena/highlights?juego=cs2', { headers: { cookie: 'vants_rt=privado', authorization: 'Bearer privado' } });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
  const datos = await r.json();
  assert.deepEqual(datos, {
    ok: true,
    highlights: [
      {
        id: 'clip-' + A, fuente: 'clip', titulo: 'Ace en Mirage', autor: 'emiz', juego: 'cs2', fecha: '2026-12-08T10:00:00.000Z',
        video: '/int/clips/archivo/' + A, poster: '/int/clips/mini/' + A,
      },
      {
        id: 'yt-D9e9QhXmWkg', fuente: 'youtube', titulo: 'El mejor centinela de Valorant: nadie lo supera', juego: 'valorant',
        fecha: '2026-09-01T13:19:51.000Z', poster: 'https://i.ytimg.com/vi/D9e9QhXmWkg/hqdefault.jpg',
        youtube: 'D9e9QhXmWkg', enlace: 'https://www.youtube.com/watch?v=D9e9QhXmWkg',
      },
    ],
  });
  // Ni datos internos del clip, ni la dirección privada de integraciones, ni lo que mande el cliente.
  assert.doesNotMatch(JSON.stringify(datos), /kv|plataforma|propio|publico|embed|int\.vants\.cc|https:\/\/vants\.cc|privado|vistas/);
  assert.deepEqual(s.llamadas.sort(), [
    'GET https://int.vants.cc/allstar/comunidad  ',
    'GET https://int.vants.cc/clips/comunidad  ',
    'GET https://vants.cc/api/youtube/ultimos  ',
  ]);
  assert.equal((await fetch(e.url + '/api/arena/highlights', { method: 'POST' })).status, 405);
});

test('los datos dudosos se descartan y la lista tiene tope', async (t) => {
  const { e, s } = await entorno(t);
  s.clips = [
    clip({ url: 'javascript:alert(1)', video: null }), // no es un archivo de VANTS: fuera
    clip({ url: 'https://malo.example/clips/archivo/' + A, video: null }), // otro sitio: fuera
    clip({ id: B, url: 'https://int.vants.cc/clips/archivo/' + B, video: null, miniatura: 'https://vants.cc/int/clips/mini/' + A, // portada de otro clip
      titulo: '  ', autor: 'x'.repeat(60), juego: 'otro', creado: 'ayer' }),
    clip({ id: B, url: 'https://int.vants.cc/clips/archivo/' + B, video: null, titulo: 'Repetido' }), // mismo vídeo: fuera
    clip({ titulo: 't'.repeat(150), juego: 'Valorant!', miniatura: 'http://vants.cc/int/clips/mini/' + A, autor: null }),
  ];
  s.videos = [
    video({ id: '"><script>' }),
    video({ id: 'abcdefghijk', titulo: '#shorts #gaming', fecha: 7 }),
    video({ id: 'lmnopqrstuv', titulo: 'Clutch en CS2 contra cinco' }),
    video({ id: 'episodio005', titulo: 'EL INICIO DEL DUELISTA EP #5  #valorant #parati' }), // «#5» no es una etiqueta
  ];
  const datos = await (await fetch(e.url + '/api/arena/highlights')).json();
  assert.deepEqual(datos.highlights, [
    { id: 'clip-' + B, fuente: 'clip', titulo: 'Clip de la comunidad', autor: 'x'.repeat(40), video: '/int/clips/archivo/' + B },
    { id: 'clip-' + A, fuente: 'clip', titulo: 't'.repeat(100), fecha: '2026-12-08T10:00:00.000Z', video: '/int/clips/archivo/' + A },
    {
      id: 'yt-abcdefghijk', fuente: 'youtube', titulo: 'Vídeo de VANTS', poster: 'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg',
      youtube: 'abcdefghijk', enlace: 'https://www.youtube.com/watch?v=abcdefghijk',
    },
    {
      id: 'yt-lmnopqrstuv', fuente: 'youtube', titulo: 'Clutch en CS2 contra cinco', juego: 'cs2', fecha: '2026-09-01T13:19:51.000Z',
      poster: 'https://i.ytimg.com/vi/lmnopqrstuv/hqdefault.jpg', youtube: 'lmnopqrstuv', enlace: 'https://www.youtube.com/watch?v=lmnopqrstuv',
    },
    {
      id: 'yt-episodio005', fuente: 'youtube', titulo: 'EL INICIO DEL DUELISTA EP #5', juego: 'valorant', fecha: '2026-09-01T13:19:51.000Z',
      poster: 'https://i.ytimg.com/vi/episodio005/hqdefault.jpg', youtube: 'episodio005', enlace: 'https://www.youtube.com/watch?v=episodio005',
    },
  ]);

  const hex = (i) => i.toString(16).padStart(32, '0');
  s.clips = Array.from({ length: 30 }, (_, i) => clip({ id: hex(i), url: 'https://vants.cc/int/clips/archivo/' + hex(i), video: null }));
  s.videos = Array.from({ length: 12 }, (_, i) => video({ id: 'video' + String(i).padStart(6, '0') }));
  const muchos = await (await fetch(e.url + '/api/arena/highlights')).json();
  assert.equal(muchos.highlights.length, 24);
  assert.ok(muchos.highlights.every((h) => h.fuente === 'clip'), 'los clips de la comunidad van primero');
});

test('los clips de Allstar se mezclan por fecha con los de la comunidad y van antes que YouTube', async (t) => {
  const { e, s } = await entorno(t);
  s.clips = [clip({ creado: '2026-12-22T23:30:00.000Z' }), clip({ id: B, url: 'https://vants.cc/int/clips/archivo/' + B, video: null })];
  s.allstar = [allstar()];
  const { highlights } = await (await fetch(e.url + '/api/arena/highlights')).json();
  assert.deepEqual(highlights.map((h) => h.id), ['clip-' + A, 'allstar-6b2b0343cbbdb485ae3f0dc5', 'clip-' + B, 'yt-D9e9QhXmWkg']);
  assert.deepEqual(highlights[1], {
    id: 'allstar-6b2b0343cbbdb485ae3f0dc5', fuente: 'allstar', titulo: 'Nuke 3K', juego: 'cs2', fecha: '2026-12-22T23:20:01.000Z',
    poster: 'https://media2.allstar.gg/6b29/thumbs/6b2b_thumb.jpg', enlace: ALLSTAR,
  });
});

test('de Allstar solo se aceptan su reproductor y sus miniaturas', async (t) => {
  const { e, s } = await entorno(t);
  s.clips = [];
  s.videos = [];
  s.allstar = [
    allstar({ url: ALLSTAR.replace('allstar.gg', 'allstar.gg.malo.example') }),
    allstar({ url: ALLSTAR.replace('https', 'http') }),
    allstar({ url: 'https://allstar.gg/otra?clip=6b2b0343cbbdb485ae3f0dc5' }),
    allstar({ url: 'https://allstar.gg/iframe?clip="><script>' }),
    allstar({ url: 'javascript:alert(1)' }),
    allstar({ url: null }),
    allstar({ miniatura: 'https://malo.example/a.jpg', titulo: ' ', creado: 'ayer' }),
    allstar(), // repetido
  ];
  const { highlights } = await (await fetch(e.url + '/api/arena/highlights')).json();
  assert.deepEqual(highlights, [{ id: 'allstar-6b2b0343cbbdb485ae3f0dc5', fuente: 'allstar', titulo: 'Jugada de CS2', juego: 'cs2', enlace: ALLSTAR }]);
});

const N = (n) => ALLSTAR.replace('6b2b0343cbbdb485ae3f0dc5', 'clip' + n);

test('un clip de Allstar lleva a su autor, y los destacados salen marcados y sin repetirse', async (t) => {
  const { e, s } = await entorno(t);
  s.clips = [];
  s.videos = [];
  const ana = { autor: 'Ana', pid: 'a1'.repeat(8), avatar: 'https://img.test/ana.png' };
  s.allstar = [allstar({ url: N(1), ...ana }), allstar({ url: N(2), autor: ' ', pid: '../x', avatar: 'javascript:alert(1)', creado: '2026-12-21T10:00:00Z' })];
  s.extra = { destacados: [allstar({ url: N(1), ...ana }), allstar({ url: N(9), autor: 'Beto', creado: '2026-12-15T10:00:00Z' })], siguiente: null };
  const datos = await (await fetch(e.url + '/api/arena/highlights')).json();
  assert.deepEqual(datos.highlights.map((h) => [h.id, h.autor, h.jugador, h.avatar, h.destacado]), [
    ['allstar-clip1', 'Ana', 'a1'.repeat(8), 'https://img.test/ana.png', true],
    ['allstar-clip2', undefined, undefined, undefined, undefined],
    ['allstar-clip9', 'Beto', undefined, undefined, true],
  ]);
  assert.equal('siguiente' in datos, false);
});

test('el nombre, la foto y si hay enlace al perfil salen de la ficha del jugador', async (t) => {
  const { e, s } = await entorno(t);
  s.clips = [];
  s.videos = [];
  const [con, oculto, sinNada, sinFicha] = ['a1', 'b2', 'c3', 'd4'].map((x) => x.repeat(8));
  await fetch(e.url + '/api/arena/jugador/' + con); // crea las tablas
  const alta = "INSERT INTO arena_fichas (pid, alias, nick, foto, oculta, creada, actualizada) VALUES (?, ?, ?, ?, ?, '2026-12-01', '2026-12-01')";
  await e.db.prepare(alta).bind(con, 'ana', 'Ana Nueva', 'https://img.test/nueva.png', 0).run();
  await e.db.prepare(alta).bind(oculto, 'beto', 'Beto', null, 1).run();
  s.allstar = [
    allstar({ url: N(1), autor: 'Ana', pid: con, avatar: 'https://img.test/vieja.png' }), allstar({ url: N(2), autor: null, pid: oculto }),
    allstar({ url: N(3), autor: null, pid: sinNada }), allstar({ url: N(4), autor: 'Dani', pid: sinFicha }), allstar({ url: N(5) }),
  ];
  const { highlights } = await (await fetch(e.url + '/api/arena/highlights')).json();
  assert.deepEqual(highlights.map((h) => [h.autor, h.jugador, h.avatar]), [
    ['Ana Nueva', con, 'https://img.test/nueva.png'],
    ['Beto', undefined, undefined], // su perfil está oculto
    ['Jugador de VANTS', undefined, undefined], // todavía no tiene perfil
    ['Dani', sinFicha, undefined],
    [undefined, undefined, undefined],
  ]);
});

test('«Cargar más» pide los que siguen, y ninguno se queda por el camino', async (t) => {
  const { e, s } = await entorno(t);
  const cursor = '2026-12-01T10:00:00Z_abc123';
  s.allstar = Array.from({ length: 24 }, (_, i) => allstar({ url: N(i) }));
  s.extra = { siguiente: cursor };
  const datos = await (await fetch(e.url + '/api/arena/highlights')).json();
  assert.equal(datos.siguiente, cursor);
  assert.equal(datos.highlights.filter((h) => h.fuente === 'allstar').length, 24, 'los de la comunidad no quitan sitio a los de Allstar');

  s.llamadas.length = 0;
  s.allstar = [allstar({ url: N(30) })];
  s.extra = { siguiente: null, destacados: [allstar({ url: N(31) })] };
  const mas = await fetch(e.url + '/api/arena/highlights?antes=' + encodeURIComponent(cursor));
  assert.deepEqual((await mas.json()).highlights.map((h) => h.id), ['allstar-clip30']);
  assert.deepEqual(s.llamadas, ['GET https://int.vants.cc/allstar/comunidad?antes=2026-12-01T10%3A00%3A00Z_abc123  ']);

  s.fallos.add('allstar');
  assert.equal((await fetch(e.url + '/api/arena/highlights?antes=' + encodeURIComponent(cursor))).status, 503);
  assert.equal((await fetch(e.url + '/api/arena/highlights?antes=../clips')).status, 200, 'un valor que no vale es la primera página');
});

test('si falla una fuente quedan los de las otras; si fallan todas, 503', async (t) => {
  const { e, s } = await entorno(t);
  s.fallos.add('youtube');
  let datos = await (await fetch(e.url + '/api/arena/highlights')).json();
  assert.deepEqual(datos.highlights.map((h) => h.fuente), ['clip']);

  s.fallos = new Set(['clips']);
  datos = await (await fetch(e.url + '/api/arena/highlights')).json();
  assert.deepEqual(datos.highlights.map((h) => h.fuente), ['youtube']);

  s.fallos = new Set();
  s.clips = [];
  s.videos = [];
  assert.deepEqual(await (await fetch(e.url + '/api/arena/highlights')).json(), { ok: true, highlights: [] });

  s.fallos = new Set(['clips', 'youtube', 'allstar']);
  const r = await fetch(e.url + '/api/arena/highlights');
  assert.equal(r.status, 503);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await r.json(), { ok: false, error: 'servicio_no_disponible' });
});

test('la entrada de producción lo sirve en vants.cc y arena.vants.cc', async (t) => {
  const { e } = await entorno(t, { web: true });
  for (const host of ['https://vants.cc', 'https://arena.vants.cc']) {
    const r = await e.mf.dispatchFetch(host + '/api/arena/highlights');
    assert.equal(r.status, 200, host);
    assert.equal((await r.json()).highlights.length, 2);
  }
});
