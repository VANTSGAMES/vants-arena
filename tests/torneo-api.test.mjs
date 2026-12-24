// GET /api/arena/torneos/<slug>: la ficha de un torneo. /api/arena/competir: inscribirse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { cuadro, equipo, montarTorneos, torneo } from './helpers/torneo-falso.mjs';

const RUNA = { sub: 'google-oauth2|333', name: 'Runa' };

async function preparar(t, inicial) {
  const int = crearIntFalso();
  const { estado, vants } = montarTorneos(int, inicial);
  const e = await crearEntorno({ int, web: true, bindings: { PLATAFORMA: vants } });
  t.after(() => e.dispose());
  let token;
  async function pedir(ruta, { sesion = false, cuerpo, metodo, host = 'vants.cc' } = {}) {
    if (sesion && !token) {
      const r = await e.mf.dispatchFetch('https://vants.cc/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + int.crearSesion(RUNA), origin: 'https://vants.cc' } });
      token = (await r.json()).access_token;
    }
    const r = await e.mf.dispatchFetch(`https://${host}/api/arena/${ruta}`, {
      method: metodo ?? (cuerpo ? 'POST' : 'GET'),
      headers: { 'CF-Connecting-IP': '203.0.113.7', ...(sesion ? { authorization: 'Bearer ' + token } : {}), ...(cuerpo ? { 'content-type': 'application/json' } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
    const texto = await r.text();
    return { status: r.status, texto, d: JSON.parse(texto), cache: r.headers.get('cache-control') };
  }
  return { estado, pedir };
}
const hechas = (estado, clave) => estado.pedidas.filter(([c]) => c === clave);

test('la ficha lleva el torneo, sus equipos, el cuadro y los partidos, sin nada interno', async (t) => {
  const partido = (extra) => ({ game: { slug: 'cs2' }, tournament_slug: 'copa-cs2-enero', equipos: { a: 'Equipo 1', b: 'Equipo 2' }, score: { a: 13, b: 2 }, estado: 'finished', best_of: 1, empieza_at: '2027-01-16T20:00:00Z', is_demo: false, ...extra });
  const { estado, pedir } = await preparar(t, {
    equipos: [equipo(1), equipo(2), equipo(4), equipo(3, { status: 'pendiente' })],
    cuadro: cuadro(),
    partidos: [partido(), partido({ tournament_slug: 'otro' }), partido({ is_demo: true }), partido({ estado: 'upcoming', score: null, equipos: { a: 'Equipo 1', b: 'Equipo 4' }, best_of: 3 })],
  });
  const r = await pedir('torneos/copa-cs2-enero');
  assert.equal(r.status, 200);
  assert.equal(r.cache, 'public, max-age=15');
  assert.deepEqual(r.d.torneo, { slug: 'copa-cs2-enero', nombre: 'Copa <b>CS2</b> de enero', juego: 'cs2', nombreJuego: 'Counter-Strike 2', estado: 'upcoming', region: 'LATAM',
    modalidad: 'online', premio: { valor: 500, moneda: 'USD' }, cuota: 0, plazas: 8, empieza: '2027-01-16T20:00:00.000Z', formato: 'Eliminación simple', descripcion: 'Cuatro días.\nMapas a veto.' });
  assert.deepEqual(r.d.equipos, [{ nombre: 'Equipo 1', tag: 'E1', region: 'LATAM' }, { nombre: 'Equipo 2', tag: 'E2', region: 'LATAM' }, { nombre: 'Equipo 4', tag: 'E4', region: 'LATAM' }]);
  assert.equal(r.d.pendientes, 1);
  // El cuadro va por rondas y con nombres, aunque el servicio guarde el identificador del equipo.
  assert.deepEqual(r.d.cuadro.map((l) => [l.ronda, l.a, l.b, l.puntosA, l.puntosB, l.estado, l.ganador]), [
    ['q', 'Equipo 1', 'Equipo 2', 13, 2, 'final', 'a'],
    ['q', 'Equipo 3', 'Equipo 4', 5, 13, 'final', 'b'],
    ['s', 'Equipo 1', 'Equipo 4', 13, 9, 'final', 'a'],
    ['f', 'Equipo 1', null, null, null, 'en_curso', null],
  ]);
  assert.deepEqual(r.d.partidos, [
    { a: 'Equipo 1', b: 'Equipo 4', estado: 'upcoming', empieza: '2027-01-16T20:00:00.000Z', mejorDe: 3 },
    { a: 'Equipo 1', b: 'Equipo 2', puntosA: 13, puntosB: 2, estado: 'finished', empieza: '2027-01-16T20:00:00.000Z', mejorDe: 1 },
  ]);
  assert.doesNotMatch(r.texto, /Capitán|0000-4000|captain|source|is_demo|created_at/);
  // El límite de vants-integraciones es por conexión: se le dice la del jugador.
  assert.equal(hechas(estado, 'GET /api/torneos/bracket')[0][2]['cf-connecting-ip'], '203.0.113.7');
});

test('un torneo que no existe, de ejemplo o sin publicar da 404; si el servicio falla, 503', async (t) => {
  const { estado, pedir } = await preparar(t);
  for (const slug of ['no-esta', 'de-ejemplo', 'sin-aprobar', 'MAL', '..%2Fgames', 'a'.repeat(41)]) {
    const r = await pedir('torneos/' + slug);
    assert.deepEqual([r.status, r.d.error], [404, 'torneo_no_existe'], slug);
  }
  assert.equal(hechas(estado, 'GET /api/torneos/bracket').length, 0, 'sin torneo no se pide lo demás');
  estado.cae.add('/api/tournaments/copa-cs2-enero');
  assert.equal((await pedir('torneos/copa-cs2-enero')).status, 503);
  estado.cae = new Set(['/api/torneos/bracket', '/api/matches']);
  const r = await pedir('torneos/copa-cs2-enero');
  assert.deepEqual([r.status, r.d.cuadro, r.d.partidos, r.d.pendientes, r.cache], [200, null, null, null, 'no-store'], 'lo que falla va a null y no se guarda');
  assert.equal(r.d.equipos.length, 2, 'los confirmados vienen con la ficha');
});

test('competir: tus inscripciones y tus equipos', async (t) => {
  const { estado, pedir } = await preparar(t, {
    inscripciones: [{ id: 'x', slug: 'copa-cs2-enero', name: 'Runas', tag: 'RUN', status: 'confirmado' }],
    misEquipos: [{ slug: 'runas', nombre: 'Runas', tag: 'RUN', juego: 'cs2', region: 'LATAM', capitan: true, codigo: 'ABCD2345',
      miembros: [{ id: RUNA.sub, nick: 'Runa', rol: 'capitan', yo: true }, { id: 'vants|kairo', nick: 'Kairo', rol: 'jugador' }] }],
  });
  const r = await pedir('competir', { sesion: true });
  assert.deepEqual(r.d, { ok: true, inscripciones: [{ torneo: 'copa-cs2-enero', equipo: 'Runas', tag: 'RUN', estado: 'confirmado' }],
    equipos: [{ nombre: 'Runas', tag: 'RUN', juego: 'cs2', region: 'LATAM', capitan: 'Runa' }] });
  estado.cae = new Set(['/mis-equipos']);
  const parcial = await pedir('competir', { sesion: true });
  assert.deepEqual([parcial.d.equipos, parcial.d.inscripciones.length], [null, 1], 'lo que falla va a null');
  assert.deepEqual([(await pedir('competir')).status, (await pedir('competir/inscribir', { cuerpo: {} })).status], [401, 401]);
  // Los torneos los publica VANTS: no hay acción para crearlos ni proponerlos.
  for (const otra of ['borrar', 'proponer', 'crear']) assert.equal((await pedir('competir/' + otra, { sesion: true, cuerpo: {} })).status, 404, otra);
});

const INSCRIPCION = { torneo: 'copa-cs2-enero', equipo: ' Runas del Sur ', tag: 'run', capitan: 'Runa', region: 'LATAM' };

test('inscribir un equipo: queda pendiente y se manda el correo', async (t) => {
  const { estado, pedir } = await preparar(t);
  const r = await pedir('competir/inscribir', { sesion: true, cuerpo: INSCRIPCION });
  assert.deepEqual([r.status, r.d], [200, { ok: true, inscripcion: { torneo: 'copa-cs2-enero', equipo: 'Runas del Sur', tag: 'RUN', estado: 'pendiente' } }]);
  const [[, cuerpo, cabeceras]] = hechas(estado, 'POST /api/torneos/inscribir');
  assert.deepEqual(cuerpo, { torneo: 'copa-cs2-enero', juego: 'cs2', equipo: 'Runas del Sur', tag: 'RUN', capitan: 'Runa', region: 'LATAM' });
  assert.equal(cabeceras['cf-connecting-ip'], '203.0.113.7');
  assert.deepEqual(estado.correos, [{ torneo: 'copa-cs2-enero' }]);
  // El correo es un extra: si falla, la inscripción vale igual. Y con una inscripción viva no se hace otra.
  const otra = await pedir('competir/inscribir', { sesion: true, cuerpo: { ...INSCRIPCION, equipo: 'Otro' } });
  assert.deepEqual([otra.status, otra.d.error], [409, 'ya_inscrito']);
  estado.inscripciones[0].status = 'rechazado';
  estado.cae.add('/email/inscripcion');
  assert.equal((await pedir('competir/inscribir', { sesion: true, cuerpo: { ...INSCRIPCION, equipo: 'Otro' } })).status, 200);
});

test('no se puede inscribir en un torneo cerrado, lleno o que no existe, ni con datos que no valen', async (t) => {
  const { estado, pedir } = await preparar(t);
  const error = async (cambios) => {
    const r = await pedir('competir/inscribir', { sesion: true, cuerpo: { ...INSCRIPCION, ...cambios } });
    return [r.status, r.d.error];
  };
  assert.deepEqual(await error({ equipo: 'ab' }), [400, 'equipo_invalido']);
  assert.deepEqual(await error({ equipo: '<b>Runas' }), [400, 'equipo_invalido']);
  assert.deepEqual(await error({ tag: 'R' }), [400, 'tag_invalido']);
  assert.deepEqual(await error({ tag: 'RU-N' }), [400, 'tag_invalido']);
  assert.deepEqual(await error({ capitan: ' ' }), [400, 'capitan_invalido']);
  assert.deepEqual(await error({ torneo: 'no-esta' }), [404, 'torneo_no_existe']);
  assert.deepEqual(await error({ torneo: 'sin-aprobar' }), [404, 'torneo_no_existe']);
  estado.torneos.push(torneo({ slug: 'en-marcha', estado: 'ongoing' }), torneo({ slug: 'lleno', max_teams: 2 }));
  assert.deepEqual(await error({ torneo: 'en-marcha' }), [409, 'inscripciones_cerradas']);
  assert.deepEqual(await error({ torneo: 'lleno' }), [409, 'torneo_lleno']);
  assert.equal(hechas(estado, 'POST /api/torneos/inscribir').length, 0, 'nada de esto llega al servicio');
  assert.deepEqual(await error({ equipo: 'EQUIPO 1' }), [409, 'equipo_ya_inscrito']);
  estado.baneado = true;
  assert.deepEqual(await error({}), [403, 'cuenta_bloqueada_anticheat']);
  estado.cae.add('/mis-inscripciones');
  assert.deepEqual(await error({}), [503, 'servicio_no_disponible'], 'sin saber si ya lo estás no se inscribe dos veces');
});
