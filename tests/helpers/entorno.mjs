// Arena local en Miniflare: mismo Worker, mismos assets, D1 sembrada con datos sintéticos
// y service bindings falsos (VANTS_INT = doble de vants-integraciones).
import { Miniflare, Response } from 'miniflare';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { crearIntFalso } from './int-falso.mjs';

const raiz = (ruta) => fileURLToPath(new URL('../../' + ruta, import.meta.url));

// Se lee de wrangler.toml para que las pruebas enruten igual que producción: las rutas que atiende el Worker y, con «!»
// delante, los archivos que se sirven sin él.
const RUTAS = JSON.parse(
  (await readFile(raiz('wrangler.toml'), 'utf8')).match(/^run_worker_first\s*=\s*(.+)$/m)[1],
);
const ROUTER = {
  has_user_worker: true,
  static_routing: { user_worker: RUTAS.filter((r) => !r.startsWith('!')), asset_worker: RUTAS.filter((r) => r.startsWith('!')).map((r) => r.slice(1)) },
};
const OTROS_SERVICIOS = ['VANTS_FN', 'VANTS_TRACK', 'VANTS_RECURSOS', 'VANTS_BUS', 'VANTS_AI', 'VANTS_GATEWAY', 'VANTS_COMMAND'];

async function sembrar(mf) {
  const db = await mf.getD1Database('DB');
  const sql = (await readFile(raiz('tests/fixtures/datos.sql'), 'utf8'))
    .split('\n')
    .filter((l) => !l.trim().startsWith('--'))
    .join('\n');
  const sentencias = sql.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);
  await db.batch(sentencias.map((s) => db.prepare(s)));
  return db;
}

// legado: doble del Worker `vants` antiguo (binding VANTS_WEB), al que pasa todo lo que la
// web nueva no atiende. web: arranca la entrada de producción (src/vants-web.js) en vez de
// src/worker.js, que es la Arena que esa entrada envuelve. entrada: otro módulo que la envuelva para una prueba.
// salas: false, sin las salas del chat en directo. dueno: el pid de la cuenta del dueño de VANTS.
export async function crearEntorno({ int = crearIntFalso(), legado = null, bindings = {}, puerto = 0, web = false, salas = true, dueno = '', entrada = web ? 'src/vants-web.js' : 'src/worker.js' } = {}) {
  const serviceBindings = {
    VANTS_INT: (request) => int.fetch(request),
    VANTS_WEB: legado ? (request) => legado.fetch(request) : () => new Response('ok'),
  };
  for (const nombre of OTROS_SERVICIOS) serviceBindings[nombre] = () => new Response('ok');

  const mf = new Miniflare({
    scriptPath: raiz(entrada),
    modulesRoot: raiz('.'),
    modules: true,
    modulesRules: [{ type: 'ESModule', include: ['**/*.js'] }],
    compatibilityDate: '2026-08-01',
    assets: {
      directory: raiz('public'),
      binding: 'ASSETS',
      routerConfig: ROUTER,
    },
    bindings: { DUENO: dueno },
    d1Databases: ['DB'],
    durableObjects: { REVISOR: { className: 'RevisorDifusiones', useSQLite: true }, ...(salas && { SALAS: { className: 'SalaChat', useSQLite: true } }) },
    serviceBindings: { ...serviceBindings, ...bindings },
    host: '127.0.0.1',
    port: puerto,
  });
  const url = (await mf.ready).toString().replace(/\/$/, '');
  const db = await sembrar(mf);
  return { mf, url, int, db, dispose: () => mf.dispose() };
}
