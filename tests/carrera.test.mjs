// La carrera de la semana se retiró con la cola de partidas (31/12/2026): ya no se enseña, pero la última semana jugada se paga.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pagarSemana, semanaDe } from '../src/carrera.js';
import { asegurarTablas } from '../src/partidas-tablas.js';
import { leerRanking } from '../src/ranking.js';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';

const MINUTO = 60000;
const iso = (ms) => new Date(ms).toISOString();

test('la semana va con la hora de Venezuela y empieza el lunes', () => {
  const semana = { desde: '2026-12-21T04:00:00.000Z', hasta: '2026-12-28T04:00:00.000Z' };
  for (const fecha of ['2026-12-22T11:48:00Z', '2026-12-21T04:00:00Z', '2026-12-28T03:59:59Z']) assert.deepEqual(semanaDe(Date.parse(fecha)), semana, fecha);
});

async function preparar(t) {
  const e = await crearEntorno({ int: crearIntFalso() });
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
  return { e, sql, partida };
}

test('al cerrar la semana se piden los premios una vez, y si el servicio falla se vuelve a intentar', async (t) => {
  const { e, partida } = await preparar(t);
  // Se cierra la semana en curso, que aún está abierta para el Worker de prueba: con una fecha fija, al pasar ese día la
  // visita que crea las tablas ya la daría por pagada.
  const semana = semanaDe(Date.now());
  const lunes = Date.parse(semana.hasta);
  const [cerrada, siguiente] = [semana.desde, semana.hasta].map((x) => x.slice(0, 10));
  await asegurarTablas({ DB: e.db });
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
    assert.equal((await leerRanking(env, { waitUntil: (p) => tareas.push(p) })).status, 503);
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

test('las dos cuentas de una persona suman juntas, la hora doble vale 6 y una partida sin jugar no cuenta', async (t) => {
  const { e, sql, partida } = await preparar(t);
  await (await import('../src/partidas-tablas.js?otra-base')).asegurarTablas({ DB: e.db }); // el módulo recuerda la primera base
  const pedidos = [];
  const env = { DB: e.db, VANTS_INT: { fetch: async (r) => (pedidos.push(await r.json()), Response.json({ ok: true })) } };
  await sql('CREATE TABLE IF NOT EXISTS arena_accesos (sub TEXT PRIMARY KEY, pid TEXT)');
  await sql("INSERT INTO arena_accesos (sub, pid) VALUES ('steam|1', 'uno'), ('steam|11', 'uno')");
  const a = (hora) => Date.parse('2027-01-06T' + hora + ':00Z') + 10 * MINUTO;
  // 1 gana dos con una cuenta y una con la otra (9); 2 gana dos en la hora doble (12). Los dos, a tres rivales o más.
  await partida({ a: ['steam|1'], b: ['steam|4'], fin: a('12:00'), minutos: 10 });
  await partida({ a: ['steam|1'], b: ['steam|5'], fin: a('12:20'), minutos: 10 });
  await partida({ a: ['steam|11'], b: ['steam|6'], fin: a('12:40'), minutos: 10 });
  await partida({ a: ['steam|2'], b: ['steam|4', 'steam|5'], fin: a('22:00'), minutos: 10 });
  await partida({ a: ['steam|2'], b: ['steam|6'], fin: a('23:40'), minutos: 10 });
  // No cuentan: la que se apuntó nada más formarse y la que quedó sin resultado.
  for (const rival of [4, 5, 6]) await partida({ a: ['steam|3'], b: ['steam|' + rival], fin: a('13:00'), minutos: 4 });
  for (const rival of [4, 5, 6]) await partida({ a: ['steam|3'], b: ['steam|' + rival], fin: a('13:00'), minutos: 30, estado: 'sin_resultado' });
  await pagarSemana(env, Date.parse('2027-01-11T05:00:00Z'));
  assert.deepEqual(pedidos.map((p) => p.ganadores.slice(0, 2).map((g) => g.creditos)), [[15, 10]]);
  const [primero, segundo] = pedidos[0].ganadores;
  assert.equal(primero.sub, 'steam|2');
  assert.match(segundo.sub, /^steam\|11?$/);
});
