// La carrera de la semana y la del día: los puntos de las partidas terminadas en Jugar, dentro de GET /api/arena/ranking.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tramos } from '../src/carrera.js';
import { leerRanking } from '../src/ranking.js';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { entrar, JHOAN, OTRO } from './helpers/chat-falso.mjs';

const MINUTO = 60000;
const iso = (ms) => new Date(ms).toISOString();

test('el día y la semana van con la hora de Venezuela, y la semana empieza el lunes', () => {
  const en = (fecha) => {
    const t = tramos(Date.parse(fecha));
    return [t.dia.desde, t.dia.hasta, t.semana.desde, t.semana.hasta];
  };
  const semana = ['2026-12-21T04:00:00.000Z', '2026-12-28T04:00:00.000Z'];
  assert.deepEqual(en('2026-12-22T11:48:00Z'), ['2026-12-22T04:00:00.000Z', '2026-12-23T04:00:00.000Z', ...semana]);
  assert.deepEqual(en('2026-12-21T04:00:00Z'), ['2026-12-21T04:00:00.000Z', '2026-12-22T04:00:00.000Z', ...semana]);
  assert.deepEqual(en('2026-12-28T03:59:59Z'), ['2026-12-27T04:00:00.000Z', '2026-12-28T04:00:00.000Z', ...semana]);
});

async function preparar(t) {
  const int = crearIntFalso();
  const e = await crearEntorno({ int });
  t.after(() => e.dispose());
  const sql = (texto, ...v) => e.db.prepare(texto).bind(...v).run();
  let n = 0;
  // La partida la forman `a` contra `b`, y se apunta `minutos` después.
  const partida = async ({ modo = 'duelo', a, b, puntos = [13, 5], fin, minutos = 30, estado = 'terminada' }) => {
    const id = 'p' + ++n;
    await sql("INSERT INTO arena_partidas (id, modo, region, mapa, estado, puntos_a, puntos_b, creada, terminada) VALUES (?, ?, 'latam-norte', 'Mirage', ?, ?, ?, ?, ?)",
      id, modo, estado, ...puntos, iso(fin - minutos * MINUTO), iso(fin));
    for (const [equipo, quienes] of [[1, a], [2, b]])
      for (const sub of quienes) await sql('INSERT INTO arena_partida_jugadores (partida, sub, equipo, nick) VALUES (?, ?, ?, ?)', id, sub, equipo, 'Nick ' + sub.slice(-1));
  };
  const leer = async () => {
    const texto = await (await fetch(e.url + '/api/arena/ranking')).text();
    return { texto, c: JSON.parse(texto).carrera };
  };
  return { e, sql, partida, leer };
}

test('jugar suma uno y ganar suma tres, sin enseñar de quién es cada cuenta', async (t) => {
  const { e, sql, partida, leer } = await preparar(t);
  const vacia = (await leer()).c;
  assert.deepEqual([vacia.semana.total, vacia.semana.jugadores, vacia.semana.duelos, vacia.dia.total, vacia.dia.jugadores], [0, [], [], 0, []]);

  const jhoan = await entrar(e, JHOAN);
  const otro = await entrar(e, OTRO);
  const { alias } = (await jhoan.pedir('yo')).d.ficha;
  await otro.pedir('yo');
  const { pid } = (await jhoan.pedir('tarjeta/' + alias)).d.jugador;
  await sql('UPDATE arena_fichas SET oculta = 1 WHERE pid <> ?', pid);

  const hoy = Date.parse(vacia.dia.desde);
  const lunes = Date.parse(vacia.semana.desde);
  const sinFicha = 'google-oauth2|777';
  await partida({ a: [JHOAN.sub], b: [OTRO.sub], fin: hoy });
  await partida({ modo: 'pareja', a: [JHOAN.sub, sinFicha], b: [OTRO.sub, 'google-oauth2|8'], puntos: [4, 9], fin: hoy });
  await partida({ a: [JHOAN.sub], b: [sinFicha], puntos: [12, 12], fin: hoy });
  // No cuentan: la de la semana pasada, la que no se jugó y la que se apuntó nada más formarse.
  await partida({ a: [OTRO.sub], b: [JHOAN.sub], fin: lunes - 1000 });
  await partida({ a: [OTRO.sub], b: [JHOAN.sub], fin: hoy, estado: 'sin_resultado' });
  await partida({ a: [OTRO.sub], b: [JHOAN.sub], fin: hoy, minutos: 4 });

  const { c, texto } = await leer();
  const [primero, segundo, tercero, cuarto] = c.semana.jugadores;
  assert.equal(c.semana.total, 4);
  assert.deepEqual([primero.pos, primero.pid, primero.puntos, primero.jugadas, primero.ganadas], [1, pid, 5, 3, 1]);
  assert.equal(primero.nombre, 'Jhoan'); // el de su ficha, no el que tenía al jugar
  // El que tiene el perfil oculto sale con su nombre, sin enlace a su perfil.
  assert.deepEqual([segundo.pos, segundo.puntos, segundo.pid], [2, 4, undefined]);
  assert.deepEqual([tercero.nombre, tercero.puntos, tercero.ganadas, tercero.pid], ['Nick 8', 3, 1, undefined]);
  assert.deepEqual([cuarto.nombre, cuarto.puntos, cuarto.jugadas], ['Nick 7', 2, 2]);
  assert.deepEqual(c.dia.jugadores, c.semana.jugadores.map(({ premio, faltan, ...j }) => j));
  // Los duelos llevan su propia cuenta.
  assert.deepEqual(c.semana.duelos.map((j) => [j.nombre, j.puntos, j.jugadas]), [['Jhoan', 4, 2], [segundo.nombre, 1, 1], ['Nick 7', 1, 1]]);
  assert.doesNotMatch(texto, /google-oauth2|"sub"/);
});

test('las dos cuentas de una persona suman juntas', async (t) => {
  const { e, sql, partida, leer } = await preparar(t);
  const jhoan = await entrar(e, JHOAN);
  const { alias } = (await jhoan.pedir('yo')).d.ficha;
  const { pid } = (await jhoan.pedir('tarjeta/' + alias)).d.jugador;
  await sql("INSERT INTO arena_accesos (sub, pid) VALUES ('steam|1', ?)", pid);
  const hoy = Date.parse((await leer()).c.dia.desde);
  await partida({ a: [JHOAN.sub], b: ['google-oauth2|8'], fin: hoy });
  await partida({ a: ['google-oauth2|8'], b: ['steam|1'], puntos: [2, 13], fin: hoy });
  const { semana } = (await leer()).c;
  assert.deepEqual(semana.jugadores.map((j) => [j.pid, j.puntos]), [[pid, 6], [undefined, 2]]);
});

test('cobran los tres primeros que se han enfrentado a tres rivales distintos', async (t) => {
  const { partida, leer } = await preparar(t);
  const { carrera, hoy } = await leer().then(({ c }) => ({ carrera: c, hoy: Date.parse(c.dia.desde) }));
  assert.deepEqual(carrera.premios, { creditos: [15, 10, 5], rivales: 3 });
  // 1 gana cinco veces, siempre al mismo; 2 gana a tres distintos; 3 pierde con tres distintos.
  for (let i = 0; i < 5; i++) await partida({ a: ['steam|1'], b: ['steam|9'], fin: hoy });
  for (const rival of [4, 5, 6]) await partida({ a: ['steam|2'], b: ['steam|' + rival], fin: hoy });
  for (const rival of [4, 5, 6]) await partida({ a: ['steam|3'], b: ['steam|' + rival], puntos: [1, 13], fin: hoy });
  const { c } = await leer();
  assert.deepEqual(c.semana.jugadores.slice(0, 2).map((j) => [j.nombre, j.puntos, j.premio, j.faltan]), [['Nick 1', 15, undefined, 2], ['Nick 2', 9, 15, undefined]]);
  assert.deepEqual(c.semana.jugadores.filter((j) => j.premio).map((j) => [j.nombre, j.premio]), [['Nick 2', 15], ['Nick 3', 10]]);
  assert.ok([...c.dia.jugadores, ...c.semana.duelos].every((j) => !('premio' in j || 'faltan' in j)), 'solo se premia la semana entera');
});

test('al cerrar la semana se piden los premios una vez, y si el servicio falla se vuelve a intentar', async (t) => {
  const { e, partida } = await preparar(t);
  // Se cierra la semana en curso, que aún está abierta para el Worker de prueba: con una fecha fija, al pasar ese día la
  // visita que crea las tablas ya la daría por pagada.
  const { semana } = tramos(Date.now());
  const lunes = Date.parse(semana.hasta);
  const [cerrada, siguiente] = [semana.desde, semana.hasta].map((x) => x.slice(0, 10));
  await fetch(e.url + '/api/arena/ranking'); // crea las tablas
  for (const rival of [4, 5, 6]) await partida({ a: ['steam|2'], b: ['steam|' + rival], fin: lunes - 1000 });
  for (const rival of [4, 5, 6]) await partida({ a: ['steam|3'], b: ['steam|' + rival], puntos: [1, 13], fin: lunes - 7 * 86400000 });
  // Ya es de la semana nueva: no cuenta para la que se cierra.
  for (const rival of [4, 5, 6]) await partida({ a: ['steam|7'], b: ['steam|' + rival], fin: lunes });

  const pedidos = [];
  let estado = 200;
  const env = {
    DB: e.db,
    VANTS_INT: {
      async fetch(request) {
        const { hostname, pathname } = new URL(request.url);
        if (hostname !== 'interno') return new Response('no', { status: 502 });
        pedidos.push([request.method, pathname, await request.json()]);
        return Response.json({ ok: estado === 200 }, { status: estado });
      },
    },
  };
  const visita = async (ahora) => {
    t.mock.timers.setTime(ahora);
    const tareas = [];
    assert.equal((await leerRanking(env, { waitUntil: (p) => tareas.push(p) })).status, 200);
    await Promise.all(tareas);
    return pedidos.splice(0);
  };
  t.mock.method(console, 'error', () => {});
  t.mock.timers.enable({ apis: ['Date'], now: lunes });

  assert.deepEqual(await visita(Date.parse('2026-12-20T12:00:00Z')), [], 'las semanas de antes de haber premios no se pagan');
  assert.deepEqual(await visita(lunes - 1000), [], 'la semana sigue abierta');
  estado = 502;
  const pedido = ['POST', '/premios/carrera', { semana: cerrada, ganadores: [{ sub: 'steam|2', creditos: 15 }, { sub: 'steam|3', creditos: 10 }] }];
  assert.deepEqual(await visita(lunes), [pedido]);
  estado = 200;
  assert.deepEqual(await visita(lunes + 1000), [pedido]);
  assert.deepEqual(await visita(lunes + 2000), []);
  const { pagarSemana } = await import('../src/carrera.js?otro-proceso');
  await pagarSemana(env, lunes + 3000);
  assert.deepEqual(pedidos, [], 'otro proceso también sabe que está pagada');
  // Una semana sin nadie que cobre se cierra sin pedir nada.
  await e.db.prepare('DELETE FROM arena_partida_jugadores').run();
  assert.deepEqual(await visita(lunes + 7 * 86400000), []);
  const pagadas = (await e.db.prepare('SELECT semana FROM arena_carrera_pagos ORDER BY semana').all()).results.map((f) => f.semana);
  assert.deepEqual(pagadas.slice(-2), [cerrada, siguiente]);
  assert.ok(pagadas[0] >= '2026-12-21', 'ninguna de antes de haber premios');
});

test('actividad, rivales, rachas y campeones solo cuentan marcadores cerrados y no filtran cuentas', async t => {
  const { partida, leer } = await preparar(t);
  const hoy = Date.parse((await leer()).c.dia.desde);
  const jugar = (min, extra={}) => partida({a:['steam|1'], b:['steam|2'], fin:hoy+min*MINUTO, ...extra});
  await jugar(-1);
  await jugar(1);
  await jugar(2);
  await jugar(3, {puntos:[4,8]});
  await jugar(4, {estado:'disputa'});
  await jugar(5, {estado:'pendiente'});
  await jugar((Date.now()-hoy)/MINUTO, {estado:'en_juego'});
  const {c, texto} = await leer();
  assert.equal(c.actividad.filter(p=>p.estado==='terminada').length,4);
  assert.equal(c.actividad.filter(p=>p.estado==='en_juego').length,1);
  assert.equal(c.actividad.find(p=>p.estado==='en_juego').a, null);
  assert.equal(c.rachas[0].nombre,'Nick 1');
  assert.ok(c.rachas[0].racha >= 2);
  assert.equal(c.rivales[0].jugadas, c.semana.jugadores[0].jugadas);
  assert.equal(c.campeones[0].nombre,'Nick 1');
  assert.equal(c.fama[0].titulos,1);
  assert.doesNotMatch(texto,/steam\||"sub"|reportada_por/);
});

test('hora doble de Caracas según el inicio de partida, sin duplicar derrotas', async t => {
  const { e, partida, leer } = await preparar(t);
  await leer();
  const { leerCarrera } = await import('../src/carrera.js');
  for (const hora of ['21:59','22:00','23:59']) {
    await partida({a:['steam|1'], b:['steam|2'], fin:Date.parse('2027-01-06T'+hora+':00Z')+10*MINUTO, minutos:10});
  }
  await partida({a:['steam|1'], b:['steam|2'], fin:Date.parse('2027-01-07T00:10:00Z'), minutos:10});
  const c = await leerCarrera({DB:e.db}, Date.parse('2027-01-07T01:00:00Z'));
  assert.deepEqual(c.dia.jugadores.map(j=>j.puntos),[18,4]);
  assert.equal(c.semana.jugadores[0].puntos,18);
});
