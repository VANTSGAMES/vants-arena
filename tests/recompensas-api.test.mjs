// GET /api/arena/recompensas: lo público de Recompensas.
// - Los sorteos que publica VANTS: los eventos de tipo «sorteo» de vants-integraciones
//   (/eventos?todos=1), separados en próximos y finalizados, con solo los campos que se pintan.
// - La tabla de créditos de VANTS (torneos, clips, bono diario y PASE), que integraciones solo
//   da con sesión y aquí es una copia de sus reglas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';

const evento = (extra = {}) => ({
  id: 'ev-enero', titulo: 'Sorteo de skins de enero', tipo: 'sorteo',
  descripcion: 'Entre los equipos inscritos en la Copa CS2 de enero.', juego: 'cs2', lugar: 'Discord de VANTS',
  url: 'https://discord.gg/vants', empieza: '2027-01-20T23:00:00Z', termina: '2027-01-21T00:00:00Z',
  creado: '2026-12-01 10:00:00', autor_sub: 'google-oauth2|privado',
  ...extra,
});

const REGLAS = {
  premios: [
    { motivo: 'inscripcion', creditos: 20 },
    { motivo: 'partido', creditos: 10 },
    { motivo: 'finalista', creditos: 100 },
    { motivo: 'campeon', creditos: 250 },
    { motivo: 'clip', creditos: 5 },
  ],
  clipsDia: 3,
  carrera: { creditos: [150, 100, 50], rivales: 3 },
  bono: { minimo: 10, maximo: 50, racha: 2, rachaMaxima: 12 },
  pase: { coste: 500, dias: 7 },
};

function servicio() {
  const s = {
    llamadas: [],
    fallo: null,
    eventos: [evento()],
    fetch(request) {
      s.llamadas.push([request.method, request.url, request.headers.get('cookie'), request.headers.get('authorization')].join(' '));
      if (new URL(request.url).pathname !== '/eventos') return new Response('desconocido', { status: 404 });
      if (s.fallo === 'caido') return new Response('caído', { status: 502 });
      if (s.fallo === 'raro') return Response.json({ ok: true, eventos: 'no es una lista' });
      return Response.json({ ok: true, eventos: s.eventos });
    },
  };
  return s;
}

async function entorno(t, opciones = {}) {
  const s = servicio();
  const e = await crearEntorno({ ...opciones, int: { fetch: (request) => s.fetch(request) } });
  t.after(() => e.dispose());
  return { e, s };
}

test('los sorteos salen de los eventos de VANTS, separados y solo con lo que se pinta', async (t) => {
  const { e, s } = await entorno(t);
  s.eventos = [
    evento(),
    evento({ id: 'ev-torneo', tipo: 'torneo', titulo: 'Copa de enero' }), // no es un sorteo
    evento({ id: 'ev-diciembre', tipo: ' Sorteo ', titulo: 'Sorteo de diciembre', descripcion: null, juego: null, lugar: null,
      url: null, empieza: '2025-12-20T23:00:00Z', termina: null }),
  ];
  const r = await fetch(e.url + '/api/arena/recompensas?todos=0', {
    headers: { cookie: 'vants_rt=privado', authorization: 'Bearer privado' },
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
  const datos = await r.json();
  assert.deepEqual(datos, {
    ok: true,
    sorteos: {
      proximos: [
        {
          id: 'ev-enero', titulo: 'Sorteo de skins de enero', juego: 'cs2',
          descripcion: 'Entre los equipos inscritos en la Copa CS2 de enero.', lugar: 'Discord de VANTS',
          empieza: '2027-01-20T23:00:00.000Z', termina: '2027-01-21T00:00:00.000Z', enlace: 'https://discord.gg/vants',
        },
      ],
      finalizados: [{ id: 'ev-diciembre', titulo: 'Sorteo de diciembre', empieza: '2025-12-20T23:00:00.000Z' }],
    },
    ...REGLAS,
  });
  // Ni quién lo creó, ni la dirección privada de integraciones, ni lo que mande el cliente.
  assert.doesNotMatch(JSON.stringify(datos), /privado|creado|autor|int\.vants\.cc|tipo/);
  assert.deepEqual(s.llamadas, ['GET https://int.vants.cc/eventos?todos=1  ']);
  assert.equal((await fetch(e.url + '/api/arena/recompensas', { method: 'POST' })).status, 405);
});

test('los datos dudosos se descartan, cada lista tiene tope y orden', async (t) => {
  const { e, s } = await entorno(t);
  s.eventos = [
    evento({ id: '"><script>' }), // identificador raro: fuera
    evento({ id: 'sin-titulo', titulo: '   ' }), // sin título: fuera
    evento({ id: 'sin-fecha', empieza: 'mañana' }), // sin fecha: fuera
    evento({ id: 'raro', titulo: 't'.repeat(150), descripcion: 'd'.repeat(400), lugar: 'l'.repeat(100), juego: 'CS 2!',
      url: 'javascript:alert(1)', termina: 'nunca', empieza: '2027-02-01T20:00:00Z' }),
    evento({ id: 'http', url: 'http://vants.cc/sorteo', empieza: '2027-01-10T20:00:00Z', termina: null }),
  ];
  const datos = await (await fetch(e.url + '/api/arena/recompensas')).json();
  assert.deepEqual(datos.sorteos, {
    proximos: [
      { id: 'http', titulo: 'Sorteo de skins de enero', juego: 'cs2', descripcion: 'Entre los equipos inscritos en la Copa CS2 de enero.',
        lugar: 'Discord de VANTS', empieza: '2027-01-10T20:00:00.000Z' },
      { id: 'raro', titulo: 't'.repeat(120), descripcion: 'd'.repeat(240), lugar: 'l'.repeat(80), empieza: '2027-02-01T20:00:00.000Z' },
    ],
    finalizados: [],
  });

  const dia = (i, anio) => `${anio}-03-${String(i + 1).padStart(2, '0')}T20:00:00Z`;
  s.eventos = [
    ...Array.from({ length: 20 }, (_, i) => evento({ id: 'futuro-' + i, empieza: dia(i, 2027), termina: null })),
    ...Array.from({ length: 20 }, (_, i) => evento({ id: 'pasado-' + i, empieza: dia(i, 2025), termina: null })),
  ].reverse();
  const muchos = (await (await fetch(e.url + '/api/arena/recompensas')).json()).sorteos;
  assert.equal(muchos.proximos.length, 12);
  assert.equal(muchos.finalizados.length, 12);
  assert.deepEqual(muchos.proximos.slice(0, 2).map((x) => x.id), ['futuro-0', 'futuro-1'], 'el más cercano primero');
  assert.deepEqual(muchos.finalizados.slice(0, 2).map((x) => x.id), ['pasado-19', 'pasado-18'], 'el más reciente primero');
});

test('si los eventos fallan, la tabla de créditos sigue y los sorteos quedan sin datos', async (t) => {
  const { e, s } = await entorno(t);
  for (const fallo of ['caido', 'raro']) {
    s.fallo = fallo;
    const r = await fetch(e.url + '/api/arena/recompensas');
    assert.equal(r.status, 200, fallo);
    assert.equal(r.headers.get('cache-control'), 'no-store', fallo);
    assert.deepEqual(await r.json(), { ok: true, sorteos: null, ...REGLAS }, fallo);
  }
  s.fallo = null;
  s.eventos = [];
  assert.deepEqual((await (await fetch(e.url + '/api/arena/recompensas')).json()).sorteos, { proximos: [], finalizados: [] });
});

test('la entrada de producción lo sirve en vants.cc y arena.vants.cc', async (t) => {
  const { e } = await entorno(t, { web: true });
  for (const host of ['https://vants.cc', 'https://arena.vants.cc']) {
    const r = await e.mf.dispatchFetch(host + '/api/arena/recompensas');
    assert.equal(r.status, 200, host);
    assert.equal((await r.json()).sorteos.proximos.length, 1);
  }
});

test('en producción el bono diario llega a integraciones con la sesión y solo por POST', async (t) => {
  const { e, s } = await entorno(t, { web: true });
  const r = await e.mf.dispatchFetch('https://arena.vants.cc/int/creditos/bono', {
    method: 'POST',
    headers: { Authorization: 'Bearer prueba', Accept: 'application/json' },
  });
  assert.equal(r.status, 404); // el falso solo conoce /eventos: lo que importa es que la petición le llegó
  assert.deepEqual(s.llamadas, ['POST https://int.vants.cc/creditos/bono  Bearer prueba']);
});
