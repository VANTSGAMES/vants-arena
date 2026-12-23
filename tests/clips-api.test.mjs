// /api/arena/clips: pedir el clip de una partida y ver los tuyos. Quién puede y cuántos lo decide vants-integraciones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { DEMO, LISTO, montarClips } from './helpers/clips-falso.mjs';

async function crear(t) {
  const int = crearIntFalso();
  const estado = montarClips(int);
  const e = await crearEntorno({ int, web: true });
  t.after(() => e.dispose());
  const s = await e.mf.dispatchFetch('https://vants.cc/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + int.crearSesion({ sub: 'google-oauth2|111', name: 'Jhoan' }), origin: 'https://vants.cc' } });
  const sesion = { authorization: 'Bearer ' + (await s.json()).access_token };
  const pedir = async (ruta, cuerpo, cabeceras = sesion) => {
    const r = await e.mf.dispatchFetch('https://vants.cc/api/arena/' + ruta, { method: cuerpo ? 'POST' : 'GET', headers: { ...cabeceras, 'content-type': 'application/json' }, body: cuerpo && JSON.stringify(cuerpo) });
    return { status: r.status, cache: r.headers.get('cache-control'), d: await r.json() };
  };
  return { e, estado, pedir };
}

test('GET: lo que te queda y tus clips, solo con enlaces de Allstar', async (t) => {
  const { estado, pedir } = await crear(t);
  Object.assign(estado, { usados: 3, vuelve: '2026-12-30T05:00:00Z', clips: [
    { estado: 'creando', url: null, creado: '2026-12-23T05:00:00Z' },
    LISTO,
    { ...LISTO, url: 'https://allstar.gg.malo.example/iframe?clip=1' },
    { ...LISTO, miniatura: 'https://otra.example/a.jpg', url: LISTO.url.replace('6b2b', '7c2b') },
    { estado: 'fallo', url: null, creado: '2026-12-21T05:00:00Z', interno: 'privado' },
    { estado: 'raro' }, null,
  ] });
  const r = await pedir('clips');
  assert.deepEqual([r.status, r.cache], [200, 'no-store']);
  assert.deepEqual(r.d, { ok: true, limite: 3, usados: 3, steam: true, vuelve: '2026-12-30T05:00:00.000Z', clips: [
    { estado: 'creando', fecha: '2026-12-23T05:00:00.000Z' },
    { estado: 'listo', fecha: '2026-12-22T23:20:01.000Z', titulo: 'Nuke 3K', poster: LISTO.miniatura, enlace: LISTO.url, id: 'allstar-6b2b0343cbbdb485ae3f0dc5' },
    { estado: 'listo', fecha: '2026-12-22T23:20:01.000Z', titulo: 'Nuke 3K', enlace: LISTO.url.replace('6b2b', '7c2b'), id: 'allstar-7c2b0343cbbdb485ae3f0dc5' },
    { estado: 'fallo', fecha: '2026-12-21T05:00:00.000Z' },
  ] });
});

test('POST pedir: pasa el enlace y enseña por qué no, si no se puede', async (t) => {
  const { estado, pedir } = await crear(t);
  assert.deepEqual((await pedir('clips/pedir', { demo: ` ${DEMO} `, sub: 'otro' })).d, { ok: true });
  assert.deepEqual(estado.pedidas, [DEMO]);
  for (const [codigo, status] of [['demo_invalida', 400], ['plan_requerido', 403], ['steam_requerido', 409], ['ya_pedida', 409], ['demo_caducada', 410], ['demo_rechazada', 422], ['limite_semanal', 429]]) {
    estado.rechazo = [codigo, status];
    const r = await pedir('clips/pedir', { demo: DEMO });
    assert.deepEqual([r.status, r.d], [status, { ok: false, error: codigo }]);
  }
  estado.rechazo = ['allstar_no_disponible', 503];
  assert.deepEqual((await pedir('clips/pedir', { demo: DEMO })).d, { ok: false, error: 'servicio_no_disponible' });
});

test('sin sesión, 401; y las rutas de Allstar no se abren desde internet', async (t) => {
  const { e, pedir } = await crear(t);
  assert.equal((await pedir('clips', null, {})).status, 401);
  assert.equal((await pedir('clips/pedir', { demo: DEMO }, {})).status, 401);
  assert.equal((await pedir('clips/pedir')).status, 405);
  for (const ruta of ['pedir', 'mios']) {
    const r = await e.mf.dispatchFetch('https://vants.cc/int/allstar/' + ruta, { method: ruta === 'pedir' ? 'POST' : 'GET' });
    assert.equal(r.status, 404, ruta);
  }
});
