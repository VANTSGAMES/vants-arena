// GET /api/arena/logros (revisa los datos del jugador y devuelve lo que lleva) y POST /api/arena/logros/visto.
// Las cuentas están en tests/logros-metricas.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOGROS } from '../public/arena/logros-catalogo.js';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { enVivoFaceit, montarLogros } from './helpers/logros-falso.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google', email_verified: true };

async function preparar(t, inicial) {
  const int = crearIntFalso();
  const estado = montarLogros(int, inicial);
  const e = await crearEntorno({ int, plataforma: { fetch: estado.vants }, bindings: { VANTS_FN: estado.fn } });
  t.after(() => e.dispose());
  async function jugador(user = JHOAN) {
    const r = await fetch(e.url + '/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + int.crearSesion(user) } });
    const authorization = 'Bearer ' + (await r.json()).access_token;
    const pedir = async (ruta, metodo = 'GET', cuerpo) => {
      const res = await fetch(e.url + '/api/arena/' + ruta, { method: metodo, headers: { authorization, 'content-type': 'application/json' }, body: cuerpo && JSON.stringify(cuerpo) });
      const texto = await res.text();
      return { status: res.status, d: JSON.parse(texto), texto };
    };
    return { ver: () => pedir('logros'), visto: () => pedir('logros/visto', 'POST', {}), pedir };
  }
  const sql = (s, ...v) => e.db.prepare(s).bind(...v).run();
  // Hace que la próxima consulta vuelva a mirar los datos.
  const otroDia = () => sql("UPDATE arena_logros_datos SET revisada = '2020-01-01T00:00:00.000Z'");
  return { e, int, estado, jugador, sql, otroDia };
}

test('sin sesión no hay logros', async (t) => {
  const { e } = await preparar(t);
  assert.equal((await fetch(e.url + '/api/arena/logros')).status, 401);
  assert.equal((await fetch(e.url + '/api/arena/logros', { method: 'POST', body: '{}' })).status, 405);
  assert.equal((await fetch(e.url + '/api/arena/logros/dar', { method: 'POST', body: '{}' })).status, 404);
  assert.equal((await fetch(e.url + '/api/arena/logros/visto', { method: 'POST', body: '{}' })).status, 401);
});

test('la primera vez cuenta lo que ya has jugado: FACEIT, tu cuenta y tus conexiones', async (t) => {
  const { jugador, e } = await preparar(t);
  const { status, d, texto } = await (await jugador()).ver();
  assert.equal(status, 200);
  assert.equal(d.primera, true);
  assert.equal(d.faceit, true);
  assert.deepEqual(d.sinRespuesta, []);
  // 412 en FACEIT: tres de cuatro niveles. Lo que ya tenía al llegar va sin fecha.
  assert.deepEqual(d.logros.partidas, { valor: 412, nivel: 3, fechas: [null, null, null] });
  assert.deepEqual(d.logros['con-nivel'], { valor: 8, nivel: 1, fechas: [null] });
  assert.deepEqual(d.logros.escalera, { valor: 8, nivel: 3, fechas: [null, null, null] });
  assert.equal(d.logros['mapa-mirage'].valor, 80);
  assert.equal(d.logros.presentado.nivel, 1);
  assert.equal(d.logros.discord.nivel, 1);
  assert.equal(d.logros['todo-conectado'].valor, 3);
  assert.equal(d.logros.cumple.valor, 2);
  assert.equal(d.logros.plantilla.nivel, 1);
  assert.equal(d.logros['en-el-archivo'].valor, 2);
  assert.equal(d.logros['con-premio'].valor, 1, 'cuenta la victoria y excluye los abonos históricos por clips e inscripciones');
  assert.equal(d.logros['a-cero'].valor, 1); // 13-0 en Nuke
  assert.equal(d.logros.estreno.nivel, 1);
  assert.equal(d.logros['todo-primeros'].nivel, 1);
  assert.equal(d.logros.estanteria.valor, Object.entries(d.logros).filter(([id, l]) => l.nivel && !LOGROS.some((x) => x.id === id && x.grupo === 'vitrina')).length + d.secretos.length);
  // Lo que no se ha empezado no sale, y lo que todavía no se mide, nunca.
  assert.equal(d.logros['levanta-copa'], undefined);
  assert.ok(Object.keys(d.logros).every((id) => LOGROS.find((l) => l.id === id)?.metrica));
  // Sin identificadores ni nada de los logros antiguos.
  assert.ok(!/google-oauth2|f-partidas|conseguidos|interno/.test(texto));
  const { results } = await e.db.prepare('SELECT DISTINCT sub FROM arena_logros').all();
  assert.deepEqual(results, [{ sub: JHOAN.sub }]);
});

test('los secretos solo salen cuando ya son tuyos', async (t) => {
  const { jugador, estado, otroDia } = await preparar(t);
  const yo = await jugador();
  // La de Nuke acabó a las 3:10 en Venezuela.
  const { d } = await yo.ver();
  assert.deepEqual(d.secretos.map((s) => [s.id, s.nombre, s.nivel, s.dibujo]), [['lechuza', 'Lechuza', 1, 'luna']]);
  estado.servicios['/yo'].faceit.partidas = [enVivoFaceit('1-ccc', { kills: 0, muertes: 15 })];
  await otroDia();
  const luego = (await yo.ver()).d;
  assert.deepEqual(luego.secretos.map((s) => [s.id, s.nuevo ?? false]), [['lechuza', false], ['apoyo-moral', true]]);
});

test('lo nuevo lleva fecha y se marca hasta que se ha visto', async (t) => {
  const { jugador, estado, otroDia } = await preparar(t);
  const yo = await jugador();
  await yo.ver();
  estado.servicios['/logros/estado'].faceit.valores.partidas = 1003;
  assert.equal((await yo.ver()).d.logros.partidas.valor, 412, 'no se vuelve a mirar a cada consulta');
  await otroDia();
  const { d } = await yo.ver();
  assert.equal(d.primera, false);
  assert.equal(d.logros.partidas.nivel, 4);
  assert.deepEqual(d.logros.partidas.fechas.slice(0, 3), [null, null, null]);
  assert.ok(Math.abs(Date.now() - Date.parse(d.logros.partidas.fechas[3])) < 60000);
  assert.equal(d.logros.partidas.nuevo, true);
  assert.equal(d.logros.victorias.nuevo, undefined);
  assert.equal((await yo.visto()).status, 200);
  assert.equal((await yo.ver()).d.logros.partidas.nuevo, undefined);
});

test('si un servicio no responde, no se pierde nada y se vuelve a intentar pronto', async (t) => {
  const { jugador, estado, otroDia, e } = await preparar(t);
  const yo = await jugador();
  await yo.ver();
  for (const p of ['/logros/estado', '/yo', '/creditos', '/fn/linker/api/link/mine', '/perfil/foto', '/mis-equipos']) estado.cae.add(p);
  await otroDia();
  const { status, d } = await yo.ver();
  assert.equal(status, 200);
  assert.deepEqual(d.sinRespuesta, ['faceit']);
  assert.equal(d.logros.partidas.valor, 412);
  assert.equal(d.logros.discord.nivel, 1);
  const { revisada } = await e.db.prepare('SELECT revisada FROM arena_logros_datos').first();
  const quedan = 10 - (Date.now() - Date.parse(revisada)) / 60000;
  assert.ok(quedan > 1 && quedan < 3, 'vuelve a mirar en ' + quedan);
});

test('sin FACEIT ni partidas: lo que se puede tener igual, y se dice que falta vincularlo', async (t) => {
  const { jugador, estado } = await preparar(t);
  estado.servicios['/logros/estado'].faceit = { activo: false, vinculado: false, valores: {} };
  estado.servicios['/yo'] = { faceit: null, faceit_vinculado: false, canales: { twitch: null, kick: null } };
  estado.vinculos = [];
  const { d } = await (await jugador({ sub: 'vants|nuevo', name: 'Nuevo' })).ver();
  assert.equal(d.faceit, false);
  assert.equal(d.logros.partidas, undefined);
  assert.equal(d.logros.presentado.valor, 2);
  assert.equal(d.logros['estaba-alli']?.nivel ?? 0, Date.now() < Date.parse('2027-01-01T04:00:00Z') ? 1 : 0);
  assert.deepEqual(d.secretos, []);
});

test('las partidas de FACEIT se guardan: las siguientes diez no borran las anteriores', async (t) => {
  const { jugador, estado, otroDia, e } = await preparar(t);
  const yo = await jugador();
  await yo.ver();
  estado.servicios['/yo'].faceit.partidas = [enVivoFaceit('1-aaa'), enVivoFaceit('1-ddd', { fecha: '2026-12-22T22:00:00.000Z' }), { id: 'mala', fecha: 'nunca' }, null];
  await otroDia();
  const { d } = await yo.ver();
  assert.equal(d.logros['dia-tras-dia'].valor, 3);
  const { results } = await e.db.prepare('SELECT partida, mapa, victoria, propias, rivales, bajas FROM arena_partidas_faceit ORDER BY fecha').all();
  assert.deepEqual(results.map((p) => p.partida), ['1-aaa', '1-bbb', '1-ddd']);
  assert.deepEqual(results[0], { partida: '1-aaa', mapa: 'mirage', victoria: 1, propias: 13, rivales: 7, bajas: 21 });
});

test('las partidas de Jugar: victorias, rivales, revanchas y salas', async (t) => {
  const { jugador, estado, sql, otroDia } = await preparar(t);
  estado.servicios['/logros/estado'].faceit = { activo: false, vinculado: false, valores: {} };
  estado.servicios['/yo'].faceit = null;
  const yo = await jugador();
  await yo.ver(); // crea las tablas
  const juego = async (id, dia, modo, a, b, mios, suyos, lider = JHOAN.sub) => {
    await sql("INSERT INTO arena_partidas (id, modo, region, mapa, estado, puntos_a, puntos_b, reportada_por, creada, terminada) VALUES (?, ?, 'latam-norte', 'Dust II', 'terminada', ?, ?, ?, ?, ?)", id, modo, a, b, JHOAN.sub, dia, dia);
    for (const [equipo, subs] of [[1, mios], [2, suyos]]) {
      for (const s of subs) {
        await sql("INSERT INTO arena_partida_jugadores (partida, sub, equipo, nick) VALUES (?, ?, ?, 'x')", id, s, equipo);
        await sql('INSERT INTO arena_partida_grupos (partida, sub, sala, lider) VALUES (?, ?, ?, ?)', id, s, 'sala-' + equipo, s === lider ? 1 : 0);
      }
    }
  };
  await juego('p1', '2026-12-10T20:00:00.000Z', 'duelo', 5, 13, [JHOAN.sub], ['vants|a']);
  await juego('p2', '2026-12-11T20:00:00.000Z', 'duelo', 13, 11, [JHOAN.sub], ['vants|a']);
  await juego('p3', '2026-12-12T20:00:00.000Z', 'pareja', 9, 0, [JHOAN.sub, 'vants|b'], ['vants|c', 'vants|d']);
  await juego('p4', '2026-12-13T20:00:00.000Z', 'pareja', 9, 4, [JHOAN.sub, 'vants|b'], ['vants|c', 'vants|d']);
  await otroDia();
  const { d } = await yo.ver();
  assert.equal(d.logros.partidas.valor, 4);
  assert.equal(d.logros.victorias.valor, 3);
  assert.equal(d.logros['mapa-dust2'].valor, 3);
  assert.equal(d.logros['lista-nombres'].valor, 3);
  assert.equal(d.logros['cuenta-saldada'].valor, 1);
  assert.equal(d.logros['firma-acta'].valor, 4);
  assert.equal(d.logros['mejor-en-grupo'].valor, 2);
  assert.equal(d.logros['en-mi-casa'].valor, 2);
  assert.equal(d.logros['otra-mas'].valor, 1);
  assert.equal(d.logros.pasate.valor, 1);
  assert.equal(d.logros['muchos-companeros'].valor, 1);
});

test('una partida formada por la cola guarda de qué sala venía cada uno', async (t) => {
  const { jugador, e } = await preparar(t);
  const uno = await jugador();
  const dos = await jugador({ sub: 'vants|dos', name: 'Dos' });
  for (const j of [uno, dos]) {
    await j.pedir('jugar/sala', 'POST', { modo: 'duelo' });
    await j.pedir('jugar/buscar', 'POST', {});
  }
  const { results } = await e.db.prepare('SELECT sub, lider, sala FROM arena_partida_grupos ORDER BY sub').all();
  assert.deepEqual(results.map((r) => [r.sub, r.lider]), [[JHOAN.sub, 1], ['vants|dos', 1]]);
  assert.notEqual(results[0].sala, results[1].sala);
});

test('los torneos salen de su cuadro; uno terminado no se vuelve a pedir', async (t) => {
  const { jugador, estado, otroDia } = await preparar(t);
  const llave = (ronda, a, b, x, y, ganador) => ({ ronda, slot: 0, team_a: a, team_b: b, score_a: x, score_b: y, estado: 'final', ganador });
  estado.cuadros['copa-1'] = { equipos: [], bracket: [llave('s', 'Los V', 'B', 13, 4, 'Los V'), llave('f', 'Los V', 'C', 13, 9, 'Los V')] };
  estado.cuadros['copa-2'] = { equipos: [], bracket: [llave('q', 'Los V', 'B', 4, 13, 'B')] };
  estado.servicios['/mis-inscripciones'].inscripciones = [
    { slug: 'copa-1', name: 'Los V', status: 'confirmado', estado: 'finished', starts_at: '2026-12-01T20:00:00Z' },
    { slug: 'copa-2', name: 'Los V', status: 'confirmado', estado: 'live', starts_at: '2026-12-08T20:00:00Z' },
    { slug: 'copa-3', name: 'Los V', status: 'pendiente', estado: 'live' }, { slug: '../x', name: 'Los V', status: 'confirmado', estado: 'live' },
  ];
  const yo = await jugador();
  const { d } = await yo.ver();
  assert.equal(d.logros['cita-fija'].valor, 2);
  assert.equal(d.logros['partido-a-partido'].valor, 2);
  assert.equal(d.logros['levanta-copa'].nivel, 1);
  assert.equal(d.logros['campeon-invicto'].nivel, 1);
  const cuadros = () => estado.pedidas.filter((p) => p.startsWith('/api/torneos/bracket')).map((p) => p.split('=')[1]);
  assert.deepEqual(cuadros().sort(), ['copa-1', 'copa-2']);
  await otroDia();
  assert.equal((await yo.ver()).d.logros['levanta-copa'].nivel, 1);
  assert.deepEqual(cuadros().sort(), ['copa-1', 'copa-2', 'copa-2']);
});

test('el porcentaje de jugadores que lo tiene espera a que haya diez', async (t) => {
  const { jugador, sql } = await preparar(t);
  const yo = await jugador();
  assert.equal((await yo.ver()).d.reparto, null);
  for (let i = 0; i < 9; i++) await sql("INSERT INTO arena_logros_datos (sub, datos, creada, revisada) VALUES (?, '{}', '2026-12-22', '2026-12-22')", 'vants|' + i);
  const { d } = await yo.ver();
  assert.equal(d.reparto.partidas, 10);
  assert.equal(d.reparto.lechuza, 10);
});
