// /api/arena/difusion (abrir, cerrar, overlay e historial), /api/arena/overlay/<clave> (lo que pinta OBS) y la revisión de cada
// dos minutos (src/revisor.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { crearIntFalso } from './helpers/int-falso.mjs';
import { canal, enVivo, montarDifusion, partidaFaceit } from './helpers/difusion-falso.mjs';
import { cuadro, equipo, montarTorneos, torneo } from './helpers/torneo-falso.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google' };
const minutos = (n) => new Date(Date.now() + n * 60000).toISOString();

async function preparar(t, { difusion, torneos, bindings } = {}) {
  const int = crearIntFalso();
  const copa = montarTorneos(int, torneos);
  const estado = montarDifusion(int, difusion);
  const e = await crearEntorno({ int, plataforma: { fetch: copa.vants }, bindings, entrada: 'tests/helpers/revisor-prueba.js' });
  t.after(() => e.dispose());
  async function jugador(user = JHOAN, cabeceras = {}) {
    const r = await fetch(e.url + '/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + int.crearSesion(user) } });
    const cab = { authorization: 'Bearer ' + (await r.json()).access_token, ...cabeceras };
    const pedir = async (accion, cuerpo) => {
      const res = await fetch(e.url + '/api/arena/difusion' + (accion ? '/' + accion : ''), {
        method: cuerpo ? 'POST' : 'GET', headers: { ...cab, 'content-type': 'application/json' }, body: cuerpo && JSON.stringify(cuerpo),
      });
      const texto = await res.text();
      return { status: res.status, d: JSON.parse(texto), texto };
    };
    return { ver: () => pedir(''), hacer: (accion, cuerpo = {}) => pedir(accion, cuerpo) };
  }
  const overlay = async (clave) => {
    const r = await fetch(e.url + '/api/arena/overlay/' + clave);
    return { status: r.status, d: await r.json(), cache: r.headers.get('cache-control') };
  };
  const sql = (s, ...v) => e.db.prepare(s).bind(...v).run();
  // Pasa el tiempo: mueve las fechas de la difusión hacia atrás y deja que se vuelva a revisar.
  const pasan = (min) => sql(
    `UPDATE arena_difusiones SET revisada = '2020-01-01T00:00:00.000Z', creada = strftime('%Y-%m-%dT%H:%M:%fZ', creada, ?1),
      vivo_desde = strftime('%Y-%m-%dT%H:%M:%fZ', vivo_desde, ?1), ultima_senal = strftime('%Y-%m-%dT%H:%M:%fZ', ultima_senal, ?1) WHERE estado <> 'terminada'`,
    `-${min} minutes`);
  // Milisegundos hasta la próxima revisión, o null si no hay ninguna puesta: la que toca ahora y la que queda tras hacerla.
  const proxima = async () => (await fetch(e.url + '/__revisor/proxima')).json();
  const programada = async () => (await fetch(e.url + '/__revisor/hora')).json();
  return { e, int, estado, copa: copa.estado, jugador, overlay, sql, pasan, proxima, programada };
}
const abrir = { plataforma: 'kick', retraso: true };

test('sin sesión no hay difusión, y las acciones son POST', async (t) => {
  const { e } = await preparar(t);
  assert.equal((await fetch(e.url + '/api/arena/difusion')).status, 401);
  assert.equal((await fetch(e.url + '/api/arena/difusion/abrir', { method: 'POST', body: '{}' })).status, 401);
  assert.equal((await fetch(e.url + '/api/arena/difusion/abrir')).status, 405);
  assert.equal((await fetch(e.url + '/api/arena/difusion/otra', { method: 'POST' })).status, 404);
});

test('antes de abrirla: tus canales, tu overlay y ninguna difusión', async (t) => {
  const { jugador } = await preparar(t);
  const yo = await jugador();
  const { status, d, texto } = await yo.ver();
  assert.equal(status, 200);
  assert.equal(d.difusion, null);
  assert.deepEqual(d.canales, { twitch: null, kick: 'feisreal' });
  assert.match(d.overlay.clave, /^[0-9a-f]{32}$/);
  assert.deepEqual({ ...d.overlay, clave: '' }, { clave: '', modo: 'partidas', partidas: 'barra', torneo: 'recorrido', idioma: 'es' });
  assert.deepEqual(d.historial, []);
  assert.doesNotMatch(texto, /google-oauth2|11111111-2222/, 'sin identificadores');
  assert.equal((await yo.ver()).d.overlay.clave, d.overlay.clave, 'el enlace no cambia: se pone una vez en OBS');
  const otra = await (await jugador({ sub: 'vants|otra', name: 'Otra' })).ver();
  assert.notEqual(otra.d.overlay.clave, d.overlay.clave);
});

test('si los canales no se pueden leer, se dice', async (t) => {
  const { jugador, estado } = await preparar(t);
  estado.cae.add('/yo');
  const yo = await jugador();
  assert.equal((await yo.ver()).d.canales, null);
  assert.deepEqual((await yo.hacer('abrir', abrir)).d, { ok: false, error: 'servicio_no_disponible' });
});

test('abrir: pide el retraso y un canal tuyo, y solo hay una a la vez', async (t) => {
  const { jugador } = await preparar(t);
  const yo = await jugador();
  assert.deepEqual((await yo.hacer('abrir', { plataforma: 'youtube', retraso: true })).d, { ok: false, error: 'datos_invalidos' });
  assert.deepEqual((await yo.hacer('abrir', { plataforma: 'kick' })).d, { ok: false, error: 'falta_retraso' });
  assert.deepEqual((await yo.hacer('abrir', { plataforma: 'kick', retraso: 'true' })).d, { ok: false, error: 'falta_retraso' });
  const sin = await yo.hacer('abrir', { plataforma: 'twitch', retraso: true });
  assert.deepEqual([sin.status, sin.d.error], [409, 'canal_no_vinculado']);
  const { status, d } = await yo.hacer('abrir', abrir);
  assert.equal(status, 200);
  assert.equal(d.difusion.estado, 'esperando');
  assert.deepEqual([d.difusion.plataforma, d.difusion.canal, d.difusion.url], ['kick', 'feisreal', 'https://kick.com/feisreal']);
  const falta = Date.parse(d.difusion.cierra) - Date.now();
  assert.ok(falta > 29 * 60000 && falta <= 30 * 60000, 'media hora para empezar a emitir');
  assert.deepEqual(d.vista.marcador, { elo: 1690, nivel: 8, faltan: 61, avance: 0.72, victorias: 0, derrotas: 0, racha: 0, mejorRacha: 0 });
  const dos = await yo.hacer('abrir', abrir);
  assert.deepEqual([dos.status, dos.d.error], [409, 'ya_abierta']);
  // Dos pestañas a la vez: solo entra una.
  const otra = await jugador({ sub: 'vants|dos', name: 'Dos' });
  const r = await Promise.all([otra.hacer('abrir', abrir), otra.hacer('abrir', abrir)]);
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409]);
});

test('la señal: pasa a en vivo, cuenta espectadores, aguanta un corte y se cierra sola al terminar', async (t) => {
  const { jugador, estado, pasan, programada } = await preparar(t);
  const yo = await jugador();
  await yo.hacer('abrir', abrir);
  await pasan(5);
  estado.directos = [enVivo('kick', 'feisreal', { espectadores: 41 })];
  let { difusion } = (await yo.ver()).d;
  assert.equal(difusion.estado, 'en_vivo');
  assert.deepEqual([difusion.senal, difusion.espectadores], [true, 41]);
  assert.ok(Date.parse(difusion.desde) <= Date.now());
  estado.directos = [enVivo('kick', 'feisreal', { espectadores: 12 })];
  await pasan(20);
  await programada();
  estado.directos = [canal('kick', 'feisreal')];
  await pasan(4);
  ({ difusion } = (await yo.ver()).d);
  assert.deepEqual([difusion.estado, difusion.senal], ['en_vivo', false], 'un corte corto no la cierra');
  await pasan(8);
  await programada();
  const { d } = await yo.ver();
  assert.equal(d.difusion, null);
  assert.equal(d.historial.length, 1);
  const [h] = d.historial;
  assert.deepEqual([h.plataforma, h.canal, h.espectadores, h.victorias, h.derrotas], ['kick', 'feisreal', 41, 0, 0]);
  assert.ok(h.minutos >= 19 && h.minutos <= 21, 'dura hasta la última señal, no hasta que se cierra: ' + h.minutos);
});

test('sin señal en media hora se cierra y no ensucia el historial', async (t) => {
  const { jugador, pasan, programada, overlay } = await preparar(t);
  const yo = await jugador();
  const { d } = await yo.hacer('abrir', abrir);
  await pasan(29);
  await programada();
  assert.equal((await yo.ver()).d.difusion.estado, 'esperando');
  await pasan(2);
  await programada();
  const despues = (await yo.ver()).d;
  assert.equal(despues.difusion, null);
  assert.deepEqual(despues.historial, []);
  assert.deepEqual((await overlay(d.overlay.clave)).d, { ok: true, activa: false });
  // Queda el aviso hasta que lo lee, o hasta que abre otra.
  assert.equal(despues.sinSenal, true);
  assert.equal((await yo.hacer('entendido')).d.sinSenal, false);
  assert.equal((await yo.hacer('abrir', abrir)).status, 200, 'y se puede abrir otra');
  await pasan(31);
  await programada();
  assert.equal((await yo.hacer('abrir', abrir)).d.sinSenal, false);
  // Si la cierra él antes de emitir, no hay nada que avisar.
  assert.equal((await yo.hacer('cerrar')).d.sinSenal, false);
});

test('si no se sabe si emite (servicio caído o canal sin revisar), espera más antes de cerrarla', async (t) => {
  const { jugador, estado, pasan, programada } = await preparar(t);
  const yo = await jugador();
  await yo.hacer('abrir', abrir);
  estado.directos = [enVivo('kick', 'feisreal')];
  await pasan(1);
  await programada();
  estado.directos = [enVivo('kick', 'feisreal', { hace: 90 })];
  await pasan(15);
  await programada();
  assert.equal((await yo.ver()).d.difusion.estado, 'en_vivo');
  estado.cae.add('/directos');
  await pasan(5);
  await programada();
  assert.equal((await yo.ver()).d.difusion.estado, 'en_vivo');
  await pasan(15);
  await programada();
  assert.equal((await yo.ver()).d.difusion, null);
});

test('las partidas de la difusión: las de FACEIT y las de Jugar, solo desde que se abrió', async (t) => {
  const { jugador, estado, sql, pasan, overlay } = await preparar(t);
  estado.faceit.partidas = [partidaFaceit('1-antes', true, -90)];
  const yo = await jugador();
  await yo.ver();
  const { d: abierta } = await yo.hacer('abrir', abrir);
  assert.equal(abierta.vista.marcador.victorias, 0);
  estado.directos = [enVivo('kick', 'feisreal')];
  await pasan(1);
  await yo.ver();
  await pasan(60);
  const jugada = async (id, hace, miEquipo, a, b, estadoPartida = 'terminada') => {
    await sql(`INSERT INTO arena_partidas (id, modo, region, mapa, estado, puntos_a, puntos_b, creada, terminada) VALUES (?, 'duelo', 'latam-norte', 'Mirage', ?, ?, ?, ?, ?)`,
      id, estadoPartida, a, b, minutos(-hace - 30), minutos(-hace));
    await sql(`INSERT INTO arena_partida_jugadores (partida, sub, equipo, nick) VALUES (?, ?, ?, 'Jhoan')`, id, JHOAN.sub, miEquipo);
  };
  await jugada('vieja', 80, 1, 13, 2);
  await jugada('a', 50, 1, 13, 2);
  await jugada('b', 40, 2, 13, 5);
  await jugada('empate', 35, 1, 12, 12);
  await jugada('c', 30, 2, 4, 13);
  await jugada('sin', 25, 1, null, null, 'sin_resultado');
  estado.faceit = { elo: 1760, nivel: 9, partidas: [partidaFaceit('1-dos', true, -10), partidaFaceit('1-uno', true, -20), partidaFaceit('1-antes', true, -90)] };
  const { d } = await yo.ver();
  assert.deepEqual(d.vista.marcador, { elo: 1760, nivel: 9, faltan: 241, avance: 0.04, victorias: 4, derrotas: 1, racha: 3, mejorRacha: 3 });
  // FACEIT solo da las diez últimas: lo ya contado no se pierde.
  estado.faceit = { elo: 1735, nivel: 8, partidas: [partidaFaceit('1-tres', false, -2)] };
  await pasan(0);
  assert.deepEqual((({ victorias, derrotas, racha, mejorRacha }) => [victorias, derrotas, racha, mejorRacha])((await yo.ver()).d.vista.marcador), [4, 2, 0, 3]);
  assert.deepEqual((await overlay(d.overlay.clave)).d.marcador.victorias, 4);
});

test('nivel 10 y sin FACEIT', async (t) => {
  const { jugador, estado, pasan } = await preparar(t);
  estado.faceit = { elo: 2840, nivel: 10, partidas: [] };
  const yo = await jugador();
  const { d } = await yo.hacer('abrir', abrir);
  assert.deepEqual([d.vista.marcador.nivel, d.vista.marcador.faltan, d.vista.marcador.avance], [10, null, 1]);
  await yo.hacer('cerrar');
  estado.faceit = null;
  const sin = (await yo.hacer('abrir', abrir)).d;
  assert.deepEqual([sin.vista.marcador.elo, sin.vista.marcador.nivel, sin.vista.marcador.faltan], [null, null, null]);
  estado.faceit = { elo: 900, nivel: 3, partidas: [] };
  await pasan(1);
  assert.equal((await yo.ver()).d.vista.marcador.elo, 900, 'si vincula FACEIT con la difusión abierta, aparece');
});

test('cerrar: a mano, cuando quieras', async (t) => {
  const { jugador, estado, pasan } = await preparar(t);
  const yo = await jugador();
  assert.deepEqual((await yo.hacer('cerrar')).d, { ok: false, error: 'sin_difusion' });
  await yo.hacer('abrir', abrir);
  estado.directos = [enVivo('kick', 'feisreal')];
  await pasan(1);
  await yo.ver();
  await pasan(12);
  const { status, d } = await yo.hacer('cerrar');
  assert.equal(status, 200);
  assert.equal(d.difusion, null);
  assert.equal(d.historial.length, 1);
  assert.ok(d.historial[0].minutos >= 12 && d.historial[0].minutos <= 13);
});

test('el overlay: se elige el diseño y OBS lo lee con la clave, sin sesión ni datos de la cuenta', async (t) => {
  const { jugador, overlay } = await preparar(t);
  const yo = await jugador();
  assert.deepEqual((await yo.hacer('overlay', { modo: 'otro' })).d, { ok: false, error: 'datos_invalidos' });
  assert.deepEqual((await yo.hacer('overlay', { idioma: 'xx' })).d, { ok: false, error: 'datos_invalidos' });
  const { d } = await yo.hacer('overlay', { partidas: 'ficha', idioma: 'pt' });
  assert.deepEqual([d.overlay.modo, d.overlay.partidas, d.overlay.torneo, d.overlay.idioma], ['partidas', 'ficha', 'recorrido', 'pt']);
  await yo.hacer('abrir', abrir);
  const r = await overlay(d.overlay.clave);
  assert.equal(r.status, 200);
  assert.equal(r.cache, 'no-store');
  assert.deepEqual(r.d, {
    ok: true, activa: true, muestra: 'partidas', diseno: 'ficha', idioma: 'pt', nick: 'Jhoan',
    marcador: { elo: 1690, nivel: 8, faltan: 61, avance: 0.72, victorias: 0, derrotas: 0, racha: 0, mejorRacha: 0 },
  });
  for (const mala of ['0'.repeat(32), 'x', d.overlay.clave + '/..', "' OR 1=1"]) assert.equal((await overlay(encodeURIComponent(mala))).status, 404, mala);
});

test('en un torneo: el recorrido de tu equipo y el cuadro; en automático sale desde media hora antes', async (t) => {
  const mia = (slug, estadoIns = 'confirmado', name = 'Equipo 1') => ({ id: 'x', slug, name, tag: 'E1', status: estadoIns });
  const copa = torneo({ estado: 'upcoming', starts_at: minutos(120) });
  const { jugador, copa: datos, overlay } = await preparar(t, {
    torneos: { torneos: [copa, torneo({ slug: 'acabado', estado: 'finished' }), torneo({ slug: 'rechazado' })], cuadro: cuadro(), equipos: [1, 2, 3, 4].map((n) => equipo(n)),
      inscripciones: [mia('acabado'), mia('rechazado', 'rechazado'), mia('copa-cs2-enero')] },
  });
  const yo = await jugador();
  await yo.hacer('overlay', { modo: 'auto' });
  let { d } = await yo.hacer('abrir', abrir);
  assert.equal(d.vista.muestra, 'partidas', 'faltan dos horas');
  copa.starts_at = minutos(20);
  assert.equal((await yo.ver()).d.vista.muestra, 'torneo');
  copa.estado = 'ongoing';
  d = (await overlay(d.overlay.clave)).d;
  assert.deepEqual([d.muestra, d.diseno], ['torneo', 'recorrido']);
  assert.equal(d.torneo.nombre, 'Copa <b>CS2</b> de enero');
  assert.deepEqual([d.torneo.estado, d.torneo.equipo], ['ongoing', 'Equipo 1']);
  assert.deepEqual(d.torneo.recorrido, [
    { ronda: 'q', rival: 'Equipo 2', puntos: 13, contra: 2, resultado: 'gana' },
    { ronda: 's', rival: 'Equipo 4', puntos: 13, contra: 9, resultado: 'gana' },
    { ronda: 'f', rival: null, puntos: null, contra: null, resultado: null },
  ]);
  assert.equal(d.torneo.cuadro.length, 4);
  // En «Torneo» solo sale el torneo.
  const { d: solo } = await yo.hacer('overlay', { modo: 'torneo', torneo: 'cuadro' });
  assert.deepEqual([solo.vista.muestra, solo.vista.diseno], ['torneo', 'cuadro']);
  copa.estado = 'finished';
  assert.equal((await yo.ver()).d.vista.torneo, null);
  await yo.hacer('overlay', { modo: 'auto' });
  assert.equal((await yo.ver()).d.vista.muestra, 'partidas');
  // Si el servicio de torneos no responde, en automático quedan las partidas.
  datos.cae.add('/api/tournaments/copa-cs2-enero');
  copa.estado = 'ongoing';
  assert.equal((await yo.ver()).d.vista.muestra, 'partidas');
});

test('la ficha del torneo enseña los directos de quien juega', async (t) => {
  const { e, jugador, estado, pasan } = await preparar(t, {
    torneos: { torneos: [torneo({ estado: 'ongoing' })], inscripciones: [{ id: 'x', slug: 'copa-cs2-enero', name: 'Equipo 1', tag: 'E1', status: 'confirmado' }] },
  });
  const ficha = async () => (await fetch(e.url + '/api/arena/torneos/copa-cs2-enero')).json();
  assert.deepEqual((await ficha()).directos, []);
  const yo = await jugador();
  await yo.hacer('abrir', abrir);
  assert.deepEqual((await ficha()).directos, [], 'hasta que no emite, no sale');
  estado.directos = [enVivo('kick', 'feisreal')];
  await pasan(1);
  await yo.ver();
  assert.deepEqual((await ficha()).directos, [{ plataforma: 'kick', canal: 'feisreal', url: 'https://kick.com/feisreal', equipo: 'Equipo 1', espectadores: 41 }]);
  await yo.hacer('cerrar');
  assert.deepEqual((await ficha()).directos, []);
});

test('un equipo sin confirmar no pone su directo en la ficha', async (t) => {
  const { e, jugador, estado, pasan } = await preparar(t, {
    torneos: { torneos: [torneo({ estado: 'ongoing' })], inscripciones: [{ id: 'x', slug: 'copa-cs2-enero', name: 'Equipo 9', tag: 'E9', status: 'pendiente' }] },
  });
  const yo = await jugador();
  await yo.hacer('abrir', abrir);
  estado.directos = [enVivo('kick', 'feisreal')];
  await pasan(1);
  assert.equal((await yo.ver()).d.difusion.estado, 'en_vivo');
  assert.deepEqual((await (await fetch(e.url + '/api/arena/torneos/copa-cs2-enero')).json()).directos, []);
});

test('la revisión se pone al abrir y se repite cada dos minutos mientras haya alguna abierta', async (t) => {
  const { jugador, estado, pasan, proxima, programada } = await preparar(t);
  const yo = await jugador();
  await yo.ver();
  assert.equal(await proxima(), null, 'sin difusiones no hay nada que revisar');
  const cerca = (ms, esperado, texto) => assert.ok(ms > esperado - 5000 && ms <= esperado, `${texto}: ${ms}`);
  await yo.hacer('abrir', abrir);
  cerca(await proxima(), 2 * 60000, 'dos minutos después de abrir');
  await (await jugador({ sub: 'vants|dos', name: 'Dos' })).hacer('abrir', abrir);
  cerca(await proxima(), 2 * 60000, 'otra que se abre no la retrasa ni la repite');
  estado.directos = [enVivo('kick', 'feisreal')];
  await pasan(3);
  cerca(await programada(), 2 * 60000, 'y se vuelve a poner');
  // Sin emitir más, se cierran solas y ya solo queda borrarlas cuando toque: se mira una vez al día.
  estado.directos = [canal('kick', 'feisreal')];
  await pasan(15);
  cerca(await programada(), 86400000, 'terminadas');
});

test('si la revisión falla se vuelve a intentar, y si se había parado se reanuda al abrir el panel', async (t) => {
  const { jugador, sql, proxima, programada } = await preparar(t);
  const yo = await jugador();
  await yo.hacer('abrir', abrir);
  await sql('ALTER TABLE arena_difusiones RENAME TO apartada');
  assert.ok((await programada()) > 0, 'un fallo no la para');
  await sql('ALTER TABLE apartada RENAME TO arena_difusiones');
  await sql('DELETE FROM arena_difusiones');
  assert.equal(await programada(), null, 'sin nada guardado, se para');
  await sql(`INSERT INTO arena_difusiones (id, sub, plataforma, canal, creada, revisada) VALUES ('sin-revisor', ?, 'kick', 'feisreal', ?, ?)`, JHOAN.sub, minutos(-9), minutos(-9));
  await yo.ver();
  assert.ok((await proxima()) > 0);
});

test('en cada revisión caben quince: las demás van enseguida', async (t) => {
  const { programada, sql, e, jugador } = await preparar(t);
  await (await jugador()).ver();
  const poner = (n) => sql(`INSERT INTO arena_difusiones (id, sub, plataforma, canal, creada, revisada) VALUES (?1, ?1, 'kick', 'feisreal', ?2, ?3)`, 'd' + n, minutos(-3), minutos(-3 - n / 100));
  for (let n = 1; n <= 17; n++) await poner(n);
  const sinMirar = async () => (await e.db.prepare('SELECT id FROM arena_difusiones WHERE revisada < ? ORDER BY id').bind(minutos(-2)).all()).results.map((d) => d.id);
  const falta = await programada();
  assert.deepEqual(await sinMirar(), ['d1', 'd2'], 'primero las que llevan más sin mirarse');
  assert.ok(falta > 0 && falta <= 20000, 'enseguida: ' + falta);
  assert.ok((await programada()) <= 20000);
  assert.deepEqual(await sinMirar(), []);
});

test('si el revisor no responde, la difusión se abre igual', async (t) => {
  const { jugador } = await preparar(t);
  const yo = await jugador(JHOAN, { 'x-sin-revisor': '1' });
  const { status, d } = await yo.hacer('abrir', abrir);
  assert.deepEqual([status, d.difusion.estado], [200, 'esperando']);
});

test('la revisión no llama a nadie si no hay difusiones, y borra las de hace más de 30 días', async (t) => {
  const { jugador, estado, programada, sql, e } = await preparar(t);
  await programada();
  assert.deepEqual(estado.pedidas, []);
  const yo = await jugador();
  await yo.ver();
  const vieja = (id, dias) => sql(
    `INSERT INTO arena_difusiones (id, sub, plataforma, canal, estado, creada, vivo_desde, ultima_senal, terminada, revisada) VALUES (?1, ?2, 'kick', 'feisreal', 'terminada', ?3, ?3, ?3, ?3, ?3)`,
    id, JHOAN.sub, minutos(-dias * 1440));
  await vieja('de-ayer', 1);
  await vieja('de-hace-mucho', 31);
  await sql(`INSERT INTO arena_difusion_partidas (difusion, partida, victoria, fecha) VALUES ('de-hace-mucho', 'p', 1, ?), ('de-ayer', 'p', 1, ?)`, minutos(-31 * 1440), minutos(-1440));
  estado.pedidas = [];
  await programada();
  assert.deepEqual((await yo.ver()).d.historial.map((h) => h.victorias), [1]);
  const { results } = await e.db.prepare('SELECT difusion FROM arena_difusion_partidas').all();
  assert.deepEqual(results, [{ difusion: 'de-ayer' }]);
});
