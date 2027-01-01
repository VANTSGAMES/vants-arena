// VANTS ya no busca partidas (decisión del propietario, 31/12/2026): la cola y la carrera semanal se han quitado. Las direcciones
// que se repartieron llevan a Torneos, lo que se debía se sigue pagando y las partidas guardadas no se tocan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { GRUPOS, LOGROS } from '../public/arena/logros-catalogo.js';
import { vitrina } from '../src/logros-metricas.js';
import { crearEntorno } from './helpers/entorno.mjs';
import { entrar, JHOAN } from './helpers/chat-falso.mjs';

test('la cola no responde, y sus direcciones llevan a Torneos', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  const jhoan = await entrar(e, JHOAN);
  for (const accion of ['jugar', 'jugar/buscar', 'jugar/sala']) {
    assert.equal((await jhoan.pedir(accion)).status, 404, accion);
    assert.ok((await jhoan.pedir(accion, {})).status >= 400, accion);
  }
  for (const ruta of ['/jugar', '/play', '/es/cs2/play', '/sala', '/5v5', '/pvp', '/plataformas', '/donde-jugar']) {
    const r = await fetch(e.url + ruta, { redirect: 'manual' });
    assert.deepEqual([r.status, new URL(r.headers.get('location'), e.url).hash], [302, '#torneos'], ruta);
  }
  assert.equal((await (await fetch(e.url + '/api/arena/ranking')).json()).carrera, undefined);
  assert.equal((await (await fetch(e.url + '/api/arena/recompensas')).json()).carrera, undefined);
});

test('ninguna página ofrece buscar partida en VANTS ni la hora doble', async () => {
  const raiz = new URL('../public/', import.meta.url);
  const archivos = [...(await readdir(raiz)).filter((f) => f.endsWith('.html')), ...(await readdir(new URL('arena/', raiz))).filter((f) => f.endsWith('.js')).map((f) => 'arena/' + f)];
  for (const f of archivos) {
    const codigo = await readFile(new URL(f, raiz), 'utf8');
    assert.doesNotMatch(codigo, /#cs2\/play|buscador de VANTS|hora doble|carrera de la semana/i, f);
  }
});

test('el sitio ofrece torneos, sin enlaces a salas, duelos externos ni el código del 5v5', async () => {
  const raiz = new URL('../public/', import.meta.url);
  const cliente = await readdir(new URL('arena/', raiz));
  for (const f of ['sala.js', 'sala-logica.js', 'cartel.js', 'plataformas.js']) assert.ok(!cliente.includes(f), f);
  for (const f of ['index.html', ...cliente.filter(f => f.endsWith('.js')).map(f => 'arena/' + f)]) {
    const fuente = await readFile(new URL(f, raiz), 'utf8');
    assert.doesNotMatch(fuente, /#(?:sala|pvp|5v5|plataformas)\b|\bsala 5v5\b|overskill\.gg|cartel-sala\.webp/i, f);
  }
});

test('los logros que dependían de la cola se retiran sin quitárselos a nadie ni cerrar su grupo', () => {
  const retirados = LOGROS.filter((l) => l.retirado).map((l) => l.id);
  assert.deepEqual(retirados.sort(), ['buen-ping', 'cinco-de-cinco', 'cuenta-saldada', 'duo-estable', 'en-mi-casa', 'firma-acta', 'hasta-el-final',
    'lista-nombres', 'me-apunto', 'mejor-en-grupo', 'modos', 'muchos-companeros', 'otra-mas', 'pasate', 'siempre-el-mismo']);
  // Un grupo se completa con los que se pueden conseguir.
  for (const g of GRUPOS.filter((x) => x.logros.some((l) => l.retirado))) {
    const niveles = new Map(g.logros.filter((l) => !l.retirado).map((l) => [l.id, 1]));
    assert.equal(vitrina(niveles)['grupo:' + g.id], 1, g.id);
  }
});
