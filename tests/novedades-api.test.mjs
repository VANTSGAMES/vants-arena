// GET /api/arena/novedades: lo nuevo en VANTS, de más reciente a más antiguo.
// - Mejoras de la web nueva: lista propia de src/novedades.js (lo que ya se ha lanzado, con su fecha).
// - Anuncios que publica VANTS: /api/articles del Worker antiguo (binding VANTS_WEB), sin los de demostración.
// - Torneos próximos y en curso: /api/tournaments del Worker antiguo.
// - Eventos de la comunidad: /eventos?todos=1 de vants-integraciones (binding VANTS_INT).
// Cada fuente puede fallar sola: `fuentes` dice cuál falló y lo demás sigue.
// GET /api/arena/novedades/<slug>: el anuncio entero (/api/articles/<slug>), sin el autor. Si el Worker antiguo
// no lo da (hoy esa ruta suya devuelve la página web), se busca en la lista y sale sin cuerpo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';

const articulo = (extra = {}) => ({
  slug: 'copa-de-invierno', titulo: 'Abrimos la Copa de Invierno', resumen: 'Inscripciones hasta el 10 de enero.',
  autor: 'nick-privado', game: 'cs2', publicado_at: '2026-12-20T18:00:00.000Z', is_demo: false, id: 'interno',
  ...extra,
});
const torneo = (extra = {}) => ({
  slug: 'copa-cs2-enero', nombre: 'Copa CS2 de enero', descripcion: 'Texto largo', game: { slug: 'cs2', nombre: 'Counter-Strike 2' },
  estado: 'upcoming', location_type: 'online', max_teams: 16, starts_at: '2027-01-16T20:00:00Z', is_demo: false,
  creador_sub: 'google-oauth2|privado',
  ...extra,
});
const evento = (extra = {}) => ({
  id: 'ev-noche', titulo: 'Noche de comunidad', tipo: 'comunidad', descripcion: 'Partidas abiertas con el equipo de VANTS.',
  juego: 'valorant', lugar: 'Discord de VANTS', url: 'https://discord.gg/vants', empieza: '2026-12-28T19:00:00Z',
  termina: null, autor_sub: 'google-oauth2|privado',
  ...extra,
});

function servicios() {
  const s = {
    llamadas: [],
    fallos: new Set(),
    articulos: [articulo(), articulo({ slug: 'demo', titulo: 'Anuncio de demostración', is_demo: true })],
    proximos: [torneo(), torneo({ slug: 'demo-copa', nombre: 'Copa de demostración', is_demo: true })],
    enCurso: [torneo({ slug: 'liga-valorant', nombre: 'Liga VALORANT', estado: 'ongoing', game: { slug: 'valorant' }, location_type: 'lan', max_teams: null, starts_at: '2026-12-21T18:00:00Z' })],
    eventos: [evento(), evento({ id: 'sin-fecha', titulo: 'Sin fecha', empieza: 'mañana' })],
    detalle: { ...articulo(), cuerpo: 'Primera línea.\n\nSegunda línea con <b>etiquetas</b>.' },
    legado(request) {
      const url = new URL(request.url);
      s.llamadas.push(['web', request.method, url.pathname + url.search, request.headers.get('cookie'), request.headers.get('authorization')].join(' '));
      if (url.pathname === '/api/articles') {
        if (s.fallos.has('anuncios')) return new Response('caído', { status: 502 });
        const pag = Number(url.searchParams.get('pag') || 1);
        const items = s.paginas ? s.paginas[pag - 1] ?? [] : s.articulos;
        return Response.json({ ok: true, data: { pag, items, total: items.length } });
      }
      if (url.pathname === '/api/tournaments') {
        if (s.fallos.has('torneos')) return Response.json({ ok: true, data: 'no es una lista' });
        const lista = url.searchParams.get('estado') === 'ongoing' ? s.enCurso : s.proximos;
        return Response.json({ ok: true, data: { items: lista } });
      }
      if (url.pathname.startsWith('/api/articles/')) {
        if (s.fallos.has('detalle')) return new Response('caído', { status: 500 });
        // Así responde hoy el Worker antiguo: su ruta del anuncio entero no llega a ejecutarse y sale la página web.
        if (s.fallos.has('detalle-html')) return new Response('<!doctype html><title>VANTS</title>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
        const slug = url.pathname.split('/').pop();
        if (slug === s.detalle.slug) return Response.json({ ok: true, data: s.detalle });
        if (slug === 'demo') return Response.json({ ok: true, data: { ...s.detalle, slug: 'demo', is_demo: true } });
        return Response.json({ ok: false, error: 'no_encontrado' }, { status: 404 });
      }
      return new Response('desconocido', { status: 404 });
    },
    int(request) {
      const url = new URL(request.url);
      s.llamadas.push(['int', request.method, url.pathname + url.search, request.headers.get('cookie'), request.headers.get('authorization')].join(' '));
      if (url.pathname !== '/eventos') return new Response('desconocido', { status: 404 });
      if (s.fallos.has('eventos')) return new Response('caído', { status: 503 });
      return Response.json({ ok: true, eventos: s.eventos });
    },
  };
  return s;
}

async function entorno(t, opciones = {}) {
  const s = servicios();
  const e = await crearEntorno({ ...opciones, int: { fetch: (r) => s.int(r) }, legado: { fetch: (r) => s.legado(r) } });
  t.after(() => e.dispose());
  return { e, s };
}

const pedir = (e, ruta, init) => e.mf.dispatchFetch('https://arena.vants.cc' + ruta, init);

test('las novedades juntan mejoras, anuncios, torneos y eventos, de más reciente a más antigua', async (t) => {
  const { e, s } = await entorno(t);
  const r = await pedir(e, '/api/arena/novedades', { headers: { cookie: 'vants_session=secreta', authorization: 'Bearer secreto' } });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
  const texto = await r.text();
  const d = JSON.parse(texto);
  assert.equal(d.ok, true);
  assert.deepEqual(d.fuentes, { anuncios: true, torneos: true, eventos: true });

  const deFuera = d.novedades.filter((n) => n.tipo !== 'mejora');
  assert.deepEqual(deFuera, [
    { id: 'torneo-copa-cs2-enero', tipo: 'torneo', slug: 'copa-cs2-enero', titulo: 'Copa CS2 de enero', fecha: '2027-01-16T20:00:00.000Z', estado: 'upcoming', juego: 'cs2', modalidad: 'online', plazas: 16 },
    { id: 'evento-ev-noche', tipo: 'evento', titulo: 'Noche de comunidad', resumen: 'Partidas abiertas con el equipo de VANTS.', fecha: '2026-12-28T19:00:00.000Z', lugar: 'Discord de VANTS', enlace: 'https://discord.gg/vants', juego: 'valorant' },
    { id: 'torneo-liga-valorant', tipo: 'torneo', slug: 'liga-valorant', titulo: 'Liga VALORANT', fecha: '2026-12-21T18:00:00.000Z', estado: 'ongoing', juego: 'valorant', modalidad: 'lan' },
    { id: 'anuncio-copa-de-invierno', tipo: 'anuncio', slug: 'copa-de-invierno', titulo: 'Abrimos la Copa de Invierno', resumen: 'Inscripciones hasta el 10 de enero.', fecha: '2026-12-20T18:00:00.000Z', juego: 'cs2' },
  ]);

  // Las mejoras de la web nueva: todas con fecha, título, resumen, sección y arte propios.
  const mejoras = d.novedades.filter((n) => n.tipo === 'mejora');
  assert.ok(mejoras.length >= 8, 'hay al menos ocho mejoras lanzadas');
  for (const m of mejoras) {
    assert.match(m.id, /^mejora-[a-z0-9-]+$/);
    assert.ok(Date.parse(m.fecha) > Date.parse('2026-12-01') && Date.parse(m.fecha) < Date.now(), m.id);
    assert.ok(m.titulo.length > 10 && m.titulo.length <= 90, m.id);
    assert.ok(m.resumen.length > 20 && m.resumen.length <= 220, m.id);
    assert.match(m.enlace, /^(#[a-z0-9/]*(\?[a-z]+)?|\/[a-z]+)$/, m.id);
    assert.match(m.arte, /^(arena|core|crown|duo|formats|live|player|store|team|venue|vs)$/, m.id);
  }
  assert.ok(mejoras.some((m) => m.enlace === '#recompensas'));

  // Orden: de más reciente a más antigua, sin repetir.
  const fechas = d.novedades.map((n) => Date.parse(n.fecha));
  assert.deepEqual(fechas, [...fechas].sort((a, b) => b - a));
  assert.equal(new Set(d.novedades.map((n) => n.id)).size, d.novedades.length);

  for (const prohibido of ['nick-privado', '|privado', 'interno', 'is_demo', 'autor', 'demostración', 'Texto largo', 'Sin fecha', 'insignias antiguas', 'vants-logros-db']) {
    assert.ok(!texto.includes(prohibido), prohibido);
  }
  assert.deepEqual(s.llamadas.sort(), [
    'int GET /eventos?todos=1  ',
    'web GET /api/articles?pag=1&porPagina=50  ',
    'web GET /api/tournaments?estado=ongoing&porPagina=100  ',
    'web GET /api/tournaments?estado=upcoming&porPagina=100  ',
  ]);
  assert.equal((await pedir(e, '/api/arena/novedades', { method: 'POST' })).status, 405);
});

test('si una fuente falla, las demás siguen y la respuesta no se guarda en caché', async (t) => {
  const { e, s } = await entorno(t);
  s.fallos = new Set(['anuncios', 'eventos']);
  let r = await pedir(e, '/api/arena/novedades');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  let d = await r.json();
  assert.deepEqual(d.fuentes, { anuncios: false, torneos: true, eventos: false });
  assert.deepEqual([...new Set(d.novedades.map((n) => n.tipo))].sort(), ['mejora', 'torneo']);

  s.fallos = new Set(['anuncios', 'torneos', 'eventos']);
  r = await pedir(e, '/api/arena/novedades');
  d = await r.json();
  assert.equal(d.ok, true);
  assert.deepEqual(d.fuentes, { anuncios: false, torneos: false, eventos: false });
  assert.ok(d.novedades.length >= 8 && d.novedades.every((n) => n.tipo === 'mejora'));

  // Sin nada publicado: solo las mejoras, y todas las fuentes bien.
  s.fallos = new Set();
  s.articulos = [];
  s.proximos = [];
  s.enCurso = [];
  s.eventos = [];
  d = await (await pedir(e, '/api/arena/novedades')).json();
  assert.deepEqual(d.fuentes, { anuncios: true, torneos: true, eventos: true });
  assert.ok(d.novedades.every((n) => n.tipo === 'mejora'));
});

test('los datos dudosos se descartan y hay tope', async (t) => {
  const { e, s } = await entorno(t);
  s.articulos = [
    articulo({ slug: 'Mayusculas', titulo: 'Slug no válido' }),
    articulo({ slug: 'sin-fecha', publicado_at: null }),
    articulo({ slug: 'sin-titulo', titulo: '  ' }),
    articulo({ slug: 'juego-raro', game: 'Juego Raro!', titulo: 'x'.repeat(300), resumen: 'y'.repeat(500) }),
    ...Array.from({ length: 60 }, (_, i) => articulo({ slug: 'anuncio-' + i, publicado_at: `2026-11-${String((i % 28) + 1).padStart(2, '0')}T10:00:00Z` })),
  ];
  s.eventos = [evento({ id: 'url-mala', url: 'javascript:alert(1)' }), evento({ id: 'id malo' })];
  const d = await (await pedir(e, '/api/arena/novedades')).json();
  const anuncios = d.novedades.filter((n) => n.tipo === 'anuncio');
  assert.ok(!anuncios.some((n) => ['Mayusculas', 'sin-fecha', 'sin-titulo'].includes(n.slug)));
  const raro = anuncios.find((n) => n.slug === 'juego-raro');
  assert.equal(raro.titulo.length, 140);
  assert.equal(raro.resumen.length, 300);
  assert.equal(raro.juego, undefined);
  assert.equal(anuncios.length, 40, 'como mucho 40 anuncios');
  const eventos = d.novedades.filter((n) => n.tipo === 'evento');
  assert.deepEqual(eventos.map((n) => [n.id, n.enlace]), [['evento-url-mala', undefined]]);
  assert.ok(d.novedades.length <= 120);
});

test('el anuncio entero se lee por su slug, sin autor ni anuncios de demostración', async (t) => {
  const { e, s } = await entorno(t);
  let r = await pedir(e, '/api/arena/novedades/copa-de-invierno');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
  assert.deepEqual(await r.json(), {
    ok: true,
    anuncio: {
      slug: 'copa-de-invierno', titulo: 'Abrimos la Copa de Invierno', resumen: 'Inscripciones hasta el 10 de enero.',
      cuerpo: 'Primera línea.\n\nSegunda línea con <b>etiquetas</b>.', fecha: '2026-12-20T18:00:00.000Z', juego: 'cs2',
    },
  });
  assert.equal((await pedir(e, '/api/arena/novedades/demo')).status, 404);
  r = await pedir(e, '/api/arena/novedades/no-existe');
  assert.equal(r.status, 404);
  assert.deepEqual(await r.json(), { ok: false, error: 'no_encontrado' });

  const antes = s.llamadas.length;
  for (const malo of ['Mayus', 'a/b', '..', '-empieza-mal', 'x'.repeat(141)]) {
    assert.equal((await pedir(e, '/api/arena/novedades/' + malo)).status, 404, malo);
  }
  assert.equal(s.llamadas.length, antes, 'un slug no válido no llega al Worker antiguo');

  s.fallos = new Set(['detalle', 'anuncios']);
  r = await pedir(e, '/api/arena/novedades/copa-de-invierno');
  assert.equal(r.status, 502);
  assert.deepEqual(await r.json(), { ok: false, error: 'no_disponible' });
  assert.equal((await pedir(e, '/api/arena/novedades/copa-de-invierno', { method: 'POST' })).status, 405);
  assert.ok(s.llamadas.includes('web GET /api/articles/copa-de-invierno  '));
});

test('si el Worker antiguo no da el anuncio entero, se busca en la lista y sale sin cuerpo', async (t) => {
  const { e, s } = await entorno(t);
  for (const fallo of ['detalle-html', 'detalle']) {
    s.fallos = new Set([fallo]);
    s.llamadas.length = 0;
    const r = await pedir(e, '/api/arena/novedades/copa-de-invierno');
    assert.equal(r.status, 200, fallo);
    assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
    assert.deepEqual(await r.json(), {
      ok: true,
      anuncio: {
        slug: 'copa-de-invierno', titulo: 'Abrimos la Copa de Invierno', resumen: 'Inscripciones hasta el 10 de enero.',
        fecha: '2026-12-20T18:00:00.000Z', juego: 'cs2',
      },
    }, fallo);
    assert.deepEqual(s.llamadas, ['web GET /api/articles/copa-de-invierno  ', 'web GET /api/articles?pag=1  '], fallo);
  }

  s.fallos = new Set(['detalle-html']);
  let r = await pedir(e, '/api/arena/novedades/demo');
  assert.equal(r.status, 404, 'el de demostración tampoco sale por la lista');
  r = await pedir(e, '/api/arena/novedades/no-existe');
  assert.equal(r.status, 404);
  assert.deepEqual(await r.json(), { ok: false, error: 'no_encontrado' });

  // La lista va de 20 en 20: se mira página a página, hasta 5, y se para en la primera que no está llena.
  const otros = Array.from({ length: 20 }, (_, i) => articulo({ slug: 'otro-' + i, titulo: 'Otro anuncio ' + i }));
  s.paginas = [otros, [articulo()]];
  s.llamadas.length = 0;
  r = await pedir(e, '/api/arena/novedades/copa-de-invierno');
  assert.equal(r.status, 200);
  assert.equal((await r.json()).anuncio.titulo, 'Abrimos la Copa de Invierno');
  assert.deepEqual(s.llamadas.slice(1), ['web GET /api/articles?pag=1  ', 'web GET /api/articles?pag=2  ']);

  s.paginas = Array.from({ length: 9 }, () => otros);
  s.llamadas.length = 0;
  assert.equal((await pedir(e, '/api/arena/novedades/copa-de-invierno')).status, 404);
  assert.equal(s.llamadas.length, 6, 'el detalle y 5 páginas, no más');

  s.paginas = undefined;
  s.fallos = new Set(['detalle-html', 'anuncios']);
  r = await pedir(e, '/api/arena/novedades/copa-de-invierno');
  assert.equal(r.status, 502);
  assert.deepEqual(await r.json(), { ok: false, error: 'no_disponible' });
});

test('la entrada de producción lo sirve en vants.cc y arena.vants.cc', async (t) => {
  const { e } = await entorno(t, { web: true });
  for (const host of ['https://vants.cc', 'https://arena.vants.cc']) {
    const lista = await e.mf.dispatchFetch(host + '/api/arena/novedades');
    assert.equal(lista.status, 200, host);
    assert.ok((await lista.json()).novedades.some((n) => n.tipo === 'anuncio'));
    const uno = await e.mf.dispatchFetch(host + '/api/arena/novedades/copa-de-invierno');
    assert.equal(uno.status, 200, host);
  }
});
