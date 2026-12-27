// /api/arena/jugar: la cola propia de la web nueva (salas, búsqueda, partida y resultado) en D1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';

const MAPAS = ['Mirage', 'Dust II', 'Nuke', 'Inferno', 'Anubis'];
const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google' };

async function tokenDe(e, user) {
  const rt = e.int.crearSesion(user);
  const r = await fetch(e.url + '/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + rt } });
  return (await r.json()).access_token;
}

function cliente(e, token) {
  const cab = token ? { authorization: 'Bearer ' + token } : {};
  return {
    async estado() {
      const r = await fetch(e.url + '/api/arena/jugar', { headers: cab });
      return { status: r.status, d: await r.json(), texto: '' };
    },
    async accion(nombre, cuerpo = {}) {
      const r = await fetch(e.url + '/api/arena/jugar/' + nombre, {
        method: 'POST',
        headers: { ...cab, 'content-type': 'application/json' },
        body: JSON.stringify(cuerpo),
      });
      const texto = await r.text();
      return { status: r.status, d: JSON.parse(texto), texto };
    },
  };
}

async function jugador(e, n, extra = {}) {
  return cliente(e, await tokenDe(e, { sub: 'vants|j' + n, name: 'Jugador ' + n, ...extra }));
}

test('/api/arena/jugar', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());

  await t.test('sin sesión → 401 en la consulta y en las acciones', async () => {
    const anon = cliente(e);
    assert.equal((await anon.estado()).status, 401);
    const r = await anon.accion('buscar');
    assert.equal(r.status, 401);
    assert.deepEqual(r.d, { ok: false, error: 'sin_sesion' });
  });

  await t.test('métodos: la consulta es GET y las acciones son POST', async () => {
    const tok = await tokenDe(e, JHOAN);
    const post = await fetch(e.url + '/api/arena/jugar', { method: 'POST', headers: { authorization: 'Bearer ' + tok } });
    assert.equal(post.status, 405);
    const get = await fetch(e.url + '/api/arena/jugar/buscar', { headers: { authorization: 'Bearer ' + tok } });
    assert.equal(get.status, 405);
    const otra = await fetch(e.url + '/api/arena/jugar/bailar', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(otra.status, 404);
    // El resto de /api/arena sigue siendo solo GET.
    assert.equal((await fetch(e.url + '/api/arena/ranking', { method: 'POST' })).status, 405);
  });

  await t.test('la primera vez cada jugador tiene su propia sala, con su nick y su foto', async () => {
    const { status, d } = await cliente(e, await tokenDe(e, JHOAN)).estado();
    assert.equal(status, 200);
    assert.equal(d.ok, true);
    assert.match(d.sala.codigo, /^[A-HJ-NP-Z2-9]{6}$/);
    assert.equal(d.sala.modo, 'equipo');
    assert.equal(d.sala.region, 'latam-norte');
    assert.equal(d.sala.estado, 'formando');
    assert.equal(d.sala.plazas, 5);
    assert.equal(d.sala.lider, true);
    assert.deepEqual(d.sala.miembros, [{ nick: 'Jhoan', foto: 'https://img.test/111-viva.png', lider: true, tu: true }]);
    assert.deepEqual(d.cola, { buscando: 0 });
    assert.equal(d.partida, null);
    // Siempre la misma sala.
    const otra = await cliente(e, await tokenDe(e, JHOAN)).estado();
    assert.equal(otra.d.sala.codigo, d.sala.codigo);
  });

  await t.test('una foto que no es https no se muestra', async () => {
    const c = await jugador(e, 'foto', { picture: 'http://inseguro.test/a.png' });
    assert.equal((await c.estado()).d.sala.miembros[0].foto, null);
  });

  await t.test('el líder elige modo y región; los valores raros se rechazan', async () => {
    const c = await jugador(e, 'modo');
    let r = await c.accion('sala', { modo: 'duelo', region: 'latam-sur' });
    assert.equal(r.status, 200);
    assert.equal(r.d.sala.modo, 'duelo');
    assert.equal(r.d.sala.region, 'latam-sur');
    assert.equal(r.d.sala.plazas, 1);
    r = await c.accion('sala', { modo: 'pareja', region: 'norteamerica' });
    assert.equal(r.d.sala.plazas, 2);
    assert.equal((await c.accion('sala', { modo: 'battle-royale' })).d.error, 'modo_invalido');
    assert.equal((await c.accion('sala', { region: 'marte' })).status, 400);
    const malJson = await fetch(e.url + '/api/arena/jugar/sala', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + (await tokenDe(e, { sub: 'vants|jmodo', name: 'x' })), 'content-type': 'application/json' },
      body: '{no es json',
    });
    assert.equal(malJson.status, 400);
  });

  await t.test('invitar por código: el invitado entra en la sala y el líder lo ve', async () => {
    const lider = await jugador(e, 'L1');
    const invitado = await jugador(e, 'I1');
    const { d } = await lider.estado();
    const r = await invitado.accion('unirse', { codigo: d.sala.codigo.toLowerCase() });
    assert.equal(r.status, 200);
    assert.equal(r.d.sala.codigo, d.sala.codigo);
    assert.equal(r.d.sala.lider, false);
    assert.deepEqual(r.d.sala.miembros.map((m) => [m.nick, m.lider, m.tu]), [
      ['Jugador L1', true, false],
      ['Jugador I1', false, true],
    ]);
    const visto = (await lider.estado()).d.sala.miembros.map((m) => [m.nick, m.tu]);
    assert.deepEqual(visto, [['Jugador L1', true], ['Jugador I1', false]]);
    // Nunca se ven identificadores de cuenta.
    assert.ok(!r.texto.includes('vants|'));
    // Solo el líder cambia el modo.
    assert.equal((await invitado.accion('sala', { modo: 'duelo' })).d.error, 'solo_lider');
    // Con dos jugadores la sala no cabe en un duelo.
    assert.equal((await lider.accion('sala', { modo: 'duelo' })).d.error, 'sala_grande');
  });

  await t.test('códigos que no existen y salas llenas', async () => {
    const c = await jugador(e, 'cod');
    const r = await c.accion('unirse', { codigo: 'ZZZZZZ' });
    assert.equal(r.status, 404);
    assert.equal(r.d.error, 'sala_no_encontrada');
    assert.equal((await c.accion('unirse', { codigo: '<b>' })).status, 400);
    const duelista = await jugador(e, 'duel');
    const sala = (await duelista.accion('sala', { modo: 'duelo' })).d.sala;
    const lleno = await c.accion('unirse', { codigo: sala.codigo });
    assert.equal(lleno.status, 409);
    assert.equal(lleno.d.error, 'sala_llena');
  });

  await t.test('salir: el que sale vuelve a su sala y, si sale el líder, manda el siguiente', async () => {
    const a = await jugador(e, 'Sa');
    const b = await jugador(e, 'Sb');
    const c = await jugador(e, 'Sc');
    const codigo = (await a.estado()).d.sala.codigo;
    await b.accion('unirse', { codigo });
    await c.accion('unirse', { codigo });
    const sale = await c.accion('salir');
    assert.equal(sale.status, 200);
    assert.notEqual(sale.d.sala.codigo, codigo);
    assert.deepEqual(sale.d.sala.miembros.map((m) => m.nick), ['Jugador Sc']);
    await a.accion('salir');
    const vistaB = (await b.estado()).d.sala;
    assert.equal(vistaB.codigo, codigo);
    assert.equal(vistaB.lider, true);
    assert.deepEqual(vistaB.miembros.map((m) => [m.nick, m.lider]), [['Jugador Sb', true]]);
  });

  await t.test('duelo: dos jugadores de la misma región forman partida con mapa y equipos', async () => {
    const a = await jugador(e, 'Da');
    const b = await jugador(e, 'Db');
    const otraRegion = await jugador(e, 'Dc');
    for (const c of [a, b]) await c.accion('sala', { modo: 'duelo', region: 'latam-norte' });
    await otraRegion.accion('sala', { modo: 'duelo', region: 'latam-sur' });

    const r1 = await a.accion('buscar');
    assert.equal(r1.status, 200);
    assert.equal(r1.d.sala.estado, 'buscando');
    assert.match(r1.d.sala.buscandoDesde, /^\d{4}-\d\d-\d\dT/);
    assert.deepEqual(r1.d.cola, { buscando: 1 });
    assert.equal(r1.d.partida, null);

    // Otra región no empareja.
    const r2 = await otraRegion.accion('buscar');
    assert.equal(r2.d.partida, null);
    assert.equal((await a.estado()).d.partida, null);

    const r3 = await b.accion('buscar');
    assert.equal(r3.d.sala.estado, 'emparejada');
    const p = r3.d.partida;
    assert.ok(MAPAS.includes(p.mapa), p.mapa);
    assert.equal(p.modo, 'duelo');
    assert.equal(p.region, 'latam-norte');
    assert.equal(p.estado, 'en_juego');
    assert.equal(p.resultado, null);
    assert.deepEqual(p.equipos.map((eq) => eq.map((j) => j.nick)), [['Jugador Da'], ['Jugador Db']]);
    assert.equal(p.tuEquipo, 2);
    assert.deepEqual(p.equipos[1][0], { nick: 'Jugador Db', foto: null, tu: true });
    assert.ok(!r3.texto.includes('vants|'));

    const vistaA = (await a.estado()).d;
    assert.equal(vistaA.partida.mapa, p.mapa);
    assert.equal(vistaA.partida.tuEquipo, 1);
    assert.equal((await otraRegion.estado()).d.sala.estado, 'buscando');

    // En partida no se puede ir a otra sala ni volver a buscar.
    assert.equal((await a.accion('unirse', { codigo: 'ABCDEF' })).status, 409);
    assert.equal((await a.accion('buscar')).d.error, 'en_partida');

    // Resultado: valores raros fuera; lo reporta un jugador y lo ven los dos.
    for (const malo of [{ a: 0, b: 0 }, { a: -1, b: 5 }, { a: 100, b: 2 }, { a: 1.5, b: 3 }, { a: '13', b: 2 }]) {
      assert.equal((await a.accion('resultado', malo)).status, 400, JSON.stringify(malo));
    }
    const rep = await a.accion('resultado', { a: 13, b: 9, partida: p.id });
    assert.equal(rep.status, 200);
    assert.equal(rep.d.partida.estado, 'pendiente');
    assert.equal(rep.d.partida.puedeConfirmar, false);
    const marcador = { a: 13, b: 9, partida: p.id };
    assert.ok(p.id);
    assert.equal((await a.accion('confirmar', marcador)).status, 409);
    assert.equal((await b.estado()).d.partida.puedeConfirmar, true);
    assert.equal((await b.accion('confirmar', { ...marcador, b: 6 })).status, 409);
    assert.equal((await b.accion('confirmar', { ...marcador, partida: 'otra' })).status, 409);
    assert.equal((await b.accion('confirmar', marcador)).d.partida.estado, 'terminada');
    assert.equal((await b.accion('confirmar', marcador)).status, 409);
    assert.deepEqual(rep.d.partida.resultado, { a: 13, b: 9 });
    assert.deepEqual((await b.estado()).d.partida.resultado, { a: 13, b: 9 });
    assert.equal((await b.accion('resultado', { a: 9, b: 13, partida: p.id })).d.error, 'ya_reportada');

    // Volver al lobby deja la sala lista para otra búsqueda.
    const lobby = await b.accion('lobby');
    assert.equal(lobby.d.sala.estado, 'formando');
    assert.equal(lobby.d.partida, null);
    assert.equal((await b.accion('resultado', { a: 1, b: 2 })).d.error, 'sin_partida');
  });

  await t.test('5v5: las salas van juntas en el mismo equipo y se completan con otros jugadores', async () => {
    const trio = [await jugador(e, 'T1'), await jugador(e, 'T2'), await jugador(e, 'T3')];
    const duo = [await jugador(e, 'P1'), await jugador(e, 'P2')];
    const solos = [];
    for (let i = 1; i <= 5; i++) solos.push(await jugador(e, 'S' + i));
    const codigoTrio = (await trio[0].estado()).d.sala.codigo;
    await trio[1].accion('unirse', { codigo: codigoTrio });
    await trio[2].accion('unirse', { codigo: codigoTrio });
    const codigoDuo = (await duo[0].estado()).d.sala.codigo;
    await duo[1].accion('unirse', { codigo: codigoDuo });

    // Un invitado no puede lanzar la búsqueda.
    assert.equal((await trio[1].accion('buscar')).d.error, 'solo_lider');
    await trio[0].accion('buscar');
    await duo[0].accion('buscar');
    for (const s of solos.slice(0, 4)) assert.equal((await s.accion('buscar')).d.partida, null);
    assert.deepEqual((await trio[2].estado()).d.cola, { buscando: 9 });

    const ultimo = await solos[4].accion('buscar');
    const p = ultimo.d.partida;
    assert.equal(p.modo, 'equipo');
    const nicks = p.equipos.map((eq) => eq.map((j) => j.nick).sort());
    assert.deepEqual(nicks[0], ['Jugador P1', 'Jugador P2', 'Jugador T1', 'Jugador T2', 'Jugador T3']);
    assert.deepEqual(nicks[1], ['Jugador S1', 'Jugador S2', 'Jugador S3', 'Jugador S4', 'Jugador S5']);
    const vistaInvitado = (await trio[2].estado()).d.partida;
    assert.equal(vistaInvitado.tuEquipo, 1);
    assert.equal(vistaInvitado.equipos[0].filter((j) => j.tu).length, 1);
    const marcador = { partida: p.id, a: 8, b: 5 };
    await trio[0].accion('resultado', marcador);
    assert.equal((await duo[1].accion('confirmar', marcador)).status, 409);
    assert.equal((await solos[0].accion('disputar', marcador)).d.partida.estado, 'disputa');
    assert.equal((await solos[1].accion('confirmar', marcador)).status, 409);
    assert.equal((await trio[1].estado()).d.partida.resultado, null);
  });

  await t.test('cancelar la búsqueda: cualquiera de la sala puede', async () => {
    const a = await jugador(e, 'Ca');
    const b = await jugador(e, 'Cb');
    await b.accion('unirse', { codigo: (await a.estado()).d.sala.codigo });
    await a.accion('sala', { modo: 'pareja', region: 'norteamerica' });
    await a.accion('buscar');
    assert.equal((await b.estado()).d.sala.estado, 'buscando');
    assert.equal((await b.accion('unirse', { codigo: 'ABCDEF' })).d.error, 'en_busqueda');
    const r = await b.accion('cancelar');
    assert.equal(r.d.sala.estado, 'formando');
    assert.equal(r.d.sala.buscandoDesde, null);
    assert.deepEqual(r.d.cola, { buscando: 0 });
  });

  await t.test('una búsqueda de más de 15 minutos se detiene y lo dice', async () => {
    const a = await jugador(e, 'Va');
    await a.accion('sala', { modo: 'pareja', region: 'latam-sur' });
    const codigo = (await a.accion('buscar')).d.sala.codigo;
    const hace = new Date(Date.now() - 16 * 60 * 1000).toISOString();
    await e.db.prepare('UPDATE arena_salas SET buscando_desde = ? WHERE codigo = ?').bind(hace, codigo).run();
    const r = await a.estado();
    assert.equal(r.d.sala.estado, 'formando');
    assert.equal(r.d.sala.aviso, 'caducada');
    const otra = await a.accion('buscar');
    assert.equal(otra.d.sala.estado, 'buscando');
    assert.equal(otra.d.sala.aviso, null);
  });
});

test('la entrada de producción deja pasar Jugar en vants.cc y arena.vants.cc, y no en workers.dev', async (t) => {
  const e = await crearEntorno({ web: true });
  t.after(() => e.dispose());
  for (const base of ['https://vants.cc', 'https://arena.vants.cc']) {
    const r = await e.mf.dispatchFetch(base + '/api/arena/jugar/buscar', { method: 'POST', body: '{}' });
    assert.equal(r.status, 401, base);
    assert.equal((await r.json()).error, 'sin_sesion');
    assert.equal((await e.mf.dispatchFetch(base + '/api/arena/jugar')).status, 401, base);
  }
  const prueba = await e.mf.dispatchFetch('https://vants-web.vants.workers.dev/api/arena/jugar');
  assert.equal(prueba.status, 404);
});

test('el emparejamiento prioriza nivel, amplía el margen y mantiene las salas enteras', async () => {
  const { formarEquipos } = await import('../src/emparejar.js');
  const sala = (id, nivel, n = 1, espera = 0) => ({ id, nivel, n, espera });
  const cola = [sala('a', 75), sala('b', 15), sala('c', 78)];
  assert.deepEqual(formarEquipos(cola, 1), [['a'], ['c']]);
  assert.equal(formarEquipos(cola.slice(0,2), 1), null);
  assert.deepEqual(formarEquipos([sala('a',75,1,180),cola[1]],1), [['a'],['b']]);
  const grupos = [3,1,2,4].map((n,i) => sala(String(i), 50, n));
  const equipos = formarEquipos(grupos,5);
  for (const eq of equipos) assert.equal(eq.reduce((s,i) => s+grupos[i].n,0),5);
});

test('solo la confirmación de un duelo de al menos cinco minutos envía el pago y reintenta sin duplicar', async t => {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  const llamadas = [];
  const original = e.int.fetch;
  e.int.fetch = async req => {
    if (req.url !== 'https://interno/premios/partida') return original(req);
    llamadas.push(await req.json());
    return Response.json({ ok: llamadas.length > 1 }, { status: llamadas.length > 1 ? 200 : 503 });
  };
  const a = await jugador(e, 'premioA'), b = await jugador(e, 'premioB');
  for (const j of [a,b]) await j.accion('sala', { modo:'duelo', region:'latam-sur' });
  await a.accion('buscar');
  const p = (await b.accion('buscar')).d.partida;
  await e.db.prepare("UPDATE arena_partidas SET creada=strftime('%Y-%m-%dT%H:%M:%fZ','now','-6 minutes') WHERE id=?").bind(p.id).run();
  const propuesta = { partida:p.id, a:13, b:6 };
  assert.equal((await a.accion('resultado', propuesta)).status, 200);
  assert.equal((await a.accion('confirmar', propuesta)).status, 409);
  assert.equal(llamadas.length, 0);
  assert.equal((await b.accion('confirmar', propuesta)).status, 200);
  assert.equal(llamadas.length, 1);
  assert.equal(llamadas[0].id, p.id);
  assert.deepEqual(llamadas[0].jugadores.map(j => j.ganada).sort(), [false,true]);
  await b.accion('lobby');
  assert.deepEqual(llamadas[1], llamadas[0]);
  assert.equal((await e.db.prepare('SELECT count(*) AS n FROM arena_premios_partida').first()).n, 0);
});
