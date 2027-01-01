// /api/arena/organizar: el dueño de VANTS lleva los torneos oficiales. /api/arena/competir/asistencia: el capitán dice que su equipo está.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { AJENO, DUENO, PID_DUENO, entrar } from './helpers/chat-falso.mjs';
import { capitan, enMinutos, idEquipo, montarCopa, prepararCopa } from './helpers/copa-falsa.mjs';

async function preparar(t, copa) {
  const int = crearIntFalso();
  let e;
  const dobles = montarCopa(int, () => e.db);
  e = await crearEntorno({ int, dueno: PID_DUENO, bindings: { PLATAFORMA: dobles.plataforma } });
  t.after(() => e.dispose());
  await dobles.crear();
  const slug = copa === null ? null : await prepararCopa(e.db, copa);
  const dueno = await entrar(e, DUENO);
  return { e, slug, dueno, ...dobles, hacer: (accion, cuerpo) => dueno.pedir('organizar/' + accion, { torneo: slug, ...cuerpo }), ver: async () => (await dueno.pedir('organizar?torneo=' + slug)).d };
}
const cruces = (d) => d.cuadro.map((c) => [c.ronda, c.slot, c.a, c.b, c.puntosA, c.puntosB, c.ganador]);

test('solo el dueño organiza', async (t) => {
  const { e, slug } = await preparar(t);
  const ajeno = await entrar(e, AJENO);
  for (const r of [await ajeno.pedir('organizar?torneo=' + slug), await ajeno.pedir('organizar/sortear', { torneo: slug }), await ajeno.pedir('organizar/equipo', { equipo: idEquipo(1), estado: 'rechazado' })]) {
    assert.deepEqual([r.status, r.d.error], [403, 'solo_organizador']);
  }
  assert.equal((await ajeno.pedir('yo')).d.organiza, undefined);
  assert.equal((await (await entrar(e, DUENO)).pedir('yo')).d.organiza, true);
  assert.equal((await fetch(e.url + '/api/arena/organizar?torneo=' + slug)).status, 401);
});

test('abrir un torneo lo publica una sola vez, aunque se pulse dos', async (t) => {
  const { e, dueno, avisos } = await preparar(t, null);
  const empieza = enMinutos(60 * 24 * 7);
  const copa = { nombre: 'Copa VANTS de VALORANT', juego: 'valorant', plazas: 4, empieza, formato: '5v5', descripcion: 'Cuatro equipos.', reglas: 'Una.\nDos.' };
  for (const [mal, error] of [[{ nombre: 'ab' }, 'nombre_invalido'], [{ empieza: enMinutos(-5) }, 'fecha_invalida'], [{ empieza: 'mañana' }, 'fecha_invalida'], [{ plazas: 5 }, 'plazas_invalidas'], [{ juego: 'ajedrez' }, 'juego_invalido']]) {
    const r = await dueno.pedir('organizar/abrir', { ...copa, ...mal });
    assert.deepEqual([r.status, r.d.error], [400, error]);
  }
  const r = await dueno.pedir('organizar/abrir', copa);
  assert.deepEqual(r.d, { ok: true, torneo: 'copa-vants-de-valorant' });
  assert.deepEqual([(await dueno.pedir('organizar/abrir', copa)).d.error, avisos], ['ya_abierto', [['todos', 'Copa VANTS de VALORANT']]]);
  const ficha = (await (await fetch(e.url + '/api/arena/torneos/copa-vants-de-valorant')).json());
  assert.deepEqual([ficha.torneo.estado, ficha.torneo.plazas, ficha.torneo.region, ficha.torneo.empieza, ficha.torneo.reglas], ['upcoming', 4, 'LATAM', new Date(empieza).toISOString(), 'Una.\nDos.']);
});

test('ve quién pide plaza, sin su cuenta, y la da o la niega sin pasarse de plazas', async (t) => {
  const { ver, hacer, avisos, cae, dueno, slug } = await preparar(t, { equipos: 6, confirmados: 3 });
  const { equipos } = await ver();
  assert.deepEqual(equipos.map((x) => [x.nombre, x.tag, x.capitan, x.estado, x.listo]).slice(2, 4), [['Equipo 3', 'E3', 'Capi 3', 'confirmado', false], ['Equipo 4', 'E4', 'Capi 4', 'pendiente', false]]);
  assert.match(equipos[0].pid, /^[0-9a-f]{16}$/);
  assert.doesNotMatch((await dueno.pedir('organizar?torneo=' + slug)).texto, /google-oauth2|auth0/);

  cae.add('/admin/inscripcion');
  assert.equal((await hacer('equipo', { equipo: idEquipo(4), estado: 'confirmado' })).status, 503);
  cae.clear();
  const r = await hacer('equipo', { equipo: idEquipo(4), estado: 'confirmado' });
  assert.equal(r.d.equipos.find((x) => x.nombre === 'Equipo 4').estado, 'confirmado');
  assert.equal((await hacer('equipo', { equipo: idEquipo(5), estado: 'confirmado' })).d.error, 'torneo_lleno');
  assert.equal((await hacer('equipo', { equipo: idEquipo(5), estado: 'rechazado' })).status, 200);
  assert.equal((await hacer('equipo', { equipo: idEquipo(5), estado: 'jefe' })).status, 400);
  assert.equal((await hacer('equipo', { equipo: 'no-existe', estado: 'confirmado' })).status, 404);
  assert.deepEqual(avisos, [[idEquipo(4), 'confirmado'], [idEquipo(5), 'rechazado']]);
});

test('el capitán confirma que su equipo está desde una hora antes', async (t) => {
  const { e, slug } = await preparar(t, { equipos: 2, confirmados: 1, empieza: enMinutos(61) });
  const [uno, dos, otro] = [await entrar(e, capitan(1)), await entrar(e, capitan(2)), await entrar(e, AJENO)];
  const estoy = (quien) => quien.pedir('competir/asistencia', { torneo: slug });
  assert.deepEqual([(await estoy(uno)).status, (await estoy(uno)).d.error], [409, 'asistencia_cerrada']);
  await e.db.prepare('UPDATE pt_torneos SET starts_at = ?').bind(enMinutos(59)).run();
  assert.equal((await estoy(otro)).d.error, 'sin_plaza');
  assert.equal((await estoy(dos)).d.error, 'sin_plaza');
  assert.deepEqual((await estoy(uno)).d, { ok: true, listo: true });
  assert.equal((await estoy(uno)).status, 200);
  const ficha = await (await fetch(e.url + '/api/arena/torneos/' + slug)).json();
  assert.deepEqual(ficha.equipos, [{ nombre: 'Equipo 1', tag: 'E1', region: 'LATAM', listo: true }]);
});

test('el sorteo solo cuenta a los que están, y cierra la inscripción', async (t) => {
  const { ver, hacer, e, slug } = await preparar(t, { listos: 3 });
  assert.deepEqual([(await hacer('sortear')).d.error, (await ver()).cuadro], ['faltan_equipos', []]);
  // También lo puede marcar quien organiza, si el capitán avisa por Discord; y quitar, si no aparece.
  assert.equal((await hacer('asistencia', { equipo: idEquipo(4), listo: true })).d.equipos[3].listo, true);
  assert.equal((await hacer('asistencia', { equipo: idEquipo(4), listo: false })).d.equipos[3].listo, false);
  await hacer('asistencia', { equipo: idEquipo(4), listo: true });
  const { d } = await hacer('sortear');
  assert.equal(d.estado, 'ongoing');
  assert.deepEqual(d.cuadro.map((c) => c.ronda + c.slot), ['s0', 's1', 'f0']);
  assert.deepEqual(d.cuadro.slice(0, 2).flatMap((c) => [c.a, c.b]).sort(), ['Equipo 1', 'Equipo 2', 'Equipo 3', 'Equipo 4']);
  const antes = cruces(d);
  assert.equal((await hacer('sortear')).d.error, 'torneo_empezado');
  assert.deepEqual(cruces(await ver()), antes);
  assert.equal((await hacer('equipo', { equipo: idEquipo(1), estado: 'rechazado' })).d.error, 'torneo_empezado');
  assert.equal((await (await fetch(e.url + '/api/arena/torneos/' + slug)).json()).torneo.estado, 'ongoing');
});

test('los resultados hacen avanzar a quien gana, y el último cierra el torneo con su campeón', async (t) => {
  const { ver, hacer, e, slug } = await preparar(t, { listos: 4 });
  const [s0, s1] = (await hacer('sortear')).d.cuadro;
  const anotar = (ronda, slot, puntosA, puntosB) => hacer('resultado', { ronda, slot, puntosA, puntosB });
  for (const [a, b] of [[13, 13], [-1, 13], [1.5, 13], ['13', 2], [13, 100]]) assert.equal((await anotar('s', 0, a, b)).d.error, 'marcador_invalido');
  assert.equal((await anotar('f', 0, 2, 0)).d.error, 'cruce_incompleto');
  assert.equal((await anotar('q', 0, 2, 0)).status, 404);

  // La segunda semifinal acaba antes: la primera no se entera (disparador tm_avanza).
  await anotar('s', 1, 13, 7);
  assert.deepEqual(cruces(await ver()), [['s', 0, s0.a, s0.b, null, null, null], ['s', 1, s1.a, s1.b, 13, 7, 'a'], ['f', 0, null, s1.a, null, null, null]]);
  await anotar('s', 0, 9, 13);
  assert.deepEqual(cruces(await ver()).slice(0, 1).concat(cruces(await ver()).slice(2)), [['s', 0, s0.a, s0.b, 9, 13, 'b'], ['f', 0, s0.b, s1.a, null, null, null]]);
  // Un marcador mal escrito se corrige mientras no se haya jugado la final.
  await anotar('s', 0, 13, 9);
  assert.equal((await ver()).cuadro[2].a, s0.a);

  const { d } = await anotar('f', 0, 1, 2);
  assert.deepEqual([d.estado, d.cuadro[2].ganador], ['finished', 'b']);
  assert.equal((await anotar('s', 0, 9, 13)).d.error, 'ronda_cerrada');
  assert.equal((await anotar('s', 0, 13, 11)).status, 200);
  // Lo que lee vants-integraciones para repartir los créditos: los cruces con el identificador de cada equipo.
  const { results } = await e.db.prepare("SELECT ronda, ganador, team_b FROM tournament_matches WHERE estado = 'final' AND ronda = 'f'").all();
  assert.match(results[0].ganador, /^0{7}\d-0000-4000/);
  assert.equal(results[0].ganador, results[0].team_b);
  const ficha = await (await fetch(e.url + '/api/arena/torneos/' + slug)).json();
  assert.deepEqual([ficha.torneo.estado, ficha.cuadro.find((c) => c.ronda === 'f').ganador], ['finished', 'b']);
});

test('antes de empezar se puede mover de día o cancelar', async (t) => {
  const { hacer, e, slug } = await preparar(t, { listos: 2 });
  const nueva = enMinutos(60 * 48);
  assert.equal((await hacer('cambiar', { empieza: enMinutos(-1) })).d.error, 'fecha_invalida');
  assert.equal((await hacer('cambiar', { empieza: nueva })).status, 200);
  const r = await hacer('cambiar', { empieza: nueva });
  // Con otro día, quien había confirmado que estaba tiene que volver a decirlo.
  assert.deepEqual(r.d.equipos.map((x) => x.listo), [false, false, false, false]);
  assert.equal((await (await fetch(e.url + '/api/arena/torneos/' + slug)).json()).torneo.empieza, new Date(nueva).toISOString());
  assert.equal((await hacer('cambiar', { cancelar: true })).d.estado, 'cancelled');
  assert.equal((await fetch(e.url + '/api/arena/torneos/' + slug)).status, 404);
  assert.equal((await hacer('cambiar', { empieza: nueva })).d.error, 'torneo_empezado');
  assert.equal((await hacer('cambiar', { torneo: 'otro', empieza: nueva })).status, 404);
});
