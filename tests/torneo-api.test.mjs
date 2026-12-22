// GET /api/arena/torneos/<slug>: la ficha de un torneo. /api/arena/competir: inscribirse y proponer un torneo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { cuadro, equipo, montarTorneos, torneo } from './helpers/torneo-falso.mjs';

const RUNA = { sub: 'google-oauth2|333', name: 'Runa' };

async function preparar(t, inicial) {
  const int = crearIntFalso();
  const { estado, vants } = montarTorneos(int, inicial);
  const e = await crearEntorno({ int, web: true, bindings: { VANTS_WEB: vants } });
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
  // El límite del Worker antiguo es por conexión: se le dice la del jugador.
  assert.equal(hechas(estado, 'GET /api/torneos/bracket')[0][2]['cf-connecting-ip'], '203.0.113.7');
});

test('un torneo que no existe, de ejemplo o en revisión da 404; si el servicio falla, 503', async (t) => {
  const { estado, pedir } = await preparar(t);
  for (const slug of ['no-esta', 'de-ejemplo', 'MAL', '..%2Fgames', 'a'.repeat(41)]) {
    const r = await pedir('torneos/' + slug);
    assert.deepEqual([r.status, r.d.error], [404, 'torneo_no_existe'], slug);
  }
  // Una propuesta que espera el visto bueno: se dice, pero sin ninguno de sus datos.
  assert.deepEqual(await pedir('torneos/sin-aprobar').then((r) => [r.status, r.d]), [404, { ok: false, error: 'torneo_en_revision' }]);
  assert.equal(hechas(estado, 'GET /api/torneos/bracket').length, 0, 'sin torneo no se pide lo demás');
  estado.cae.add('/api/tournaments/copa-cs2-enero');
  assert.equal((await pedir('torneos/copa-cs2-enero')).status, 503);
  estado.cae = new Set(['/api/torneos/bracket', '/api/matches']);
  const r = await pedir('torneos/copa-cs2-enero');
  assert.deepEqual([r.status, r.d.cuadro, r.d.partidos, r.d.pendientes, r.cache], [200, null, null, null, 'no-store'], 'lo que falla va a null y no se guarda');
  assert.equal(r.d.equipos.length, 2, 'los confirmados vienen con la ficha');
});

test('competir: tus inscripciones, tus equipos y si puedes proponer', async (t) => {
  const { estado, pedir } = await preparar(t, {
    inscripciones: [{ id: 'x', slug: 'copa-cs2-enero', name: 'Runas', tag: 'RUN', status: 'confirmado' }],
    misEquipos: [{ slug: 'runas', nombre: 'Runas', tag: 'RUN', juego: 'cs2', region: 'LATAM', capitan: true, codigo: 'ABCD2345',
      miembros: [{ id: RUNA.sub, nick: 'Runa', rol: 'capitan', yo: true }, { id: 'vants|kairo', nick: 'Kairo', rol: 'jugador' }] }],
  });
  const r = await pedir('competir', { sesion: true });
  assert.deepEqual(r.d, { ok: true, inscripciones: [{ torneo: 'copa-cs2-enero', equipo: 'Runas', tag: 'RUN', estado: 'confirmado' }],
    equipos: [{ nombre: 'Runas', tag: 'RUN', juego: 'cs2', region: 'LATAM', capitan: 'Runa' }], plan: true });
  estado.cae = new Set(['/membresia', '/mis-equipos']);
  const parcial = await pedir('competir', { sesion: true });
  assert.deepEqual([parcial.d.equipos, parcial.d.plan, parcial.d.inscripciones.length], [null, null, 1], 'lo que falla va a null');
  assert.deepEqual([(await pedir('competir')).status, (await pedir('competir/inscribir', { cuerpo: {} })).status], [401, 401]);
  assert.equal((await pedir('competir/borrar', { sesion: true, cuerpo: {} })).status, 404);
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
  assert.deepEqual(await error({ torneo: 'sin-aprobar' }), [404, 'torneo_en_revision']);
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

const PROPUESTA = { nombre: 'Copa de Runa', juego: 'cs2', formato: 'Doble eliminación', region: 'LATAM', plazas: 16, premio: '100 USD', inicio: '2027-02-01T20:00:00.000Z', reglas: 'BO1\nSin trampas' };

test('proponer un torneo lo manda a revisión', async (t) => {
  const { estado, pedir } = await preparar(t);
  const r = await pedir('competir/proponer', { sesion: true, cuerpo: PROPUESTA });
  assert.deepEqual([r.status, r.d], [200, { ok: true, via: 'revision' }]);
  assert.deepEqual(hechas(estado, 'POST /torneos/crear')[0][1], PROPUESTA);
  assert.equal(estado.soporte.enviadas.length, 0);
});

test('si la tabla de torneos no admite propuestas, llega al equipo como consulta de soporte', async (t) => {
  const { estado, pedir } = await preparar(t, { admitePropuestas: false });
  const r = await pedir('competir/proponer', { sesion: true, cuerpo: { ...PROPUESTA, reglas: 'x'.repeat(2000) } });
  assert.deepEqual([r.status, r.d], [200, { ok: true, via: 'soporte', id: 'VNT-100001' }]);
  const [c] = estado.soporte.enviadas;
  assert.deepEqual([c.categoria, c.asunto], ['Torneos y equipos', 'Propuesta de torneo: Copa de Runa']);
  assert.ok(c.mensaje.length <= 1200, 'cabe en una consulta');
  for (const dato of [/Juego: CS2/, /Formato: Doble eliminación/, /Región: LATAM/, /Equipos: 16/, /Premio: 100 USD/, /Inicio: 2027-02-01 20:00 UTC/, /Reglas: x+…$/]) assert.match(c.mensaje, dato);
  estado.soporte.rechazo = ['demasiadas_consultas', 429];
  assert.deepEqual((await pedir('competir/proponer', { sesion: true, cuerpo: PROPUESTA })).d.error, 'demasiadas_consultas');
});

test('una propuesta sin plan o con datos que no valen se para', async (t) => {
  const { estado, pedir } = await preparar(t, { plan: false });
  const error = async (cambios) => (await pedir('competir/proponer', { sesion: true, cuerpo: { ...PROPUESTA, ...cambios } })).d.error;
  assert.equal(await error({ nombre: 'ab' }), 'nombre_invalido');
  assert.equal(await error({ juego: 'parchis' }), 'juego_invalido');
  assert.equal(await error({ formato: 'Otro' }), 'datos_invalidos');
  assert.equal(await error({ region: 'Marte' }), 'datos_invalidos');
  assert.equal(await error({ plazas: 7 }), 'datos_invalidos');
  assert.equal(await error({ inicio: 'mañana' }), 'fecha_invalida');
  assert.equal(await error({ inicio: '2020-01-01T00:00:00Z' }), 'fecha_invalida');
  assert.equal(hechas(estado, 'POST /torneos/crear').length, 0);
  assert.equal(await error({}), 'sin_plan');
  assert.equal(estado.soporte.enviadas.length, 0, 'sin plan no se manda como consulta');
});
