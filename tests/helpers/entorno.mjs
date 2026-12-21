// Arena local en Miniflare: mismo Worker, mismos assets, D1 sembrada con datos sintéticos
// y service bindings falsos (VANTS_INT = doble de vants-integraciones).
import { Miniflare, Response } from 'miniflare';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { crearIntFalso } from './int-falso.mjs';

const raiz = (ruta) => fileURLToPath(new URL('../../' + ruta, import.meta.url));

// Se lee de wrangler.toml para que las pruebas enruten igual que producción: `true` (el Worker
// atiende todo y pide los assets él mismo) o una lista de rutas.
const RUN_WORKER_FIRST = JSON.parse(
  (await readFile(raiz('wrangler.toml'), 'utf8')).match(/^run_worker_first\s*=\s*(.+)$/m)[1],
);
const ROUTER = RUN_WORKER_FIRST === true
  ? { has_user_worker: true, invoke_user_worker_ahead_of_assets: true }
  : { has_user_worker: true, static_routing: { user_worker: RUN_WORKER_FIRST } };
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

 codex/paso-8-vants-web-8d05c6c
export async function crearEntorno({ int = crearIntFalso(), puerto = 0, web = false, bindings = {} } = {}) {
  const config = web ? JSON.parse(await readFile(raiz('wrangler.vants-web.json'), 'utf8')) : null;
  const serviceBindings = { VANTS_INT: (request) => int.fetch(request) };

// legado: doble del Worker `vants` antiguo (binding VANTS_WEB), al que pasa todo lo que la
// web nueva no atiende.
export async function crearEntorno({ int = crearIntFalso(), legado = null, bindings = {}, puerto = 0 } = {}) {
  const serviceBindings = {
    VANTS_INT: (request) => int.fetch(request),
    VANTS_WEB: legado ? (request) => legado.fetch(request) : () => new Response('ok'),
  };
 main
  for (const nombre of OTROS_SERVICIOS) serviceBindings[nombre] = () => new Response('ok');

  const mf = new Miniflare({
    scriptPath: raiz(config?.main ?? 'src/worker.js'),
    modules: true,
    modulesRules: [{ type: 'ESModule', include: ['**/*.js'] }],
    compatibilityDate: config?.compatibility_date ?? '2026-08-01',
    assets: {
 codex/paso-8-vants-web-8d05c6c
      directory: raiz(config?.assets.directory ?? 'public'),
      binding: config?.assets.binding ?? 'ASSETS',
      routerConfig: config?.assets.run_worker_first === true
        ? { has_user_worker: true, invoke_user_worker_ahead_of_assets: true }
        : { has_user_worker: true, static_routing: { user_worker: RUN_WORKER_FIRST } },

      directory: raiz('public'),
      binding: 'ASSETS',
      routerConfig: ROUTER,
 main
    },
    d1Databases: ['DB'],
    serviceBindings: { ...serviceBindings, ...bindings },
    host: '127.0.0.1',
    port: puerto,
  });
  const url = (await mf.ready).toString().replace(/\/$/, '');
  const db = await sembrar(mf);
  return { mf, url, int, db, dispose: () => mf.dispose() };
}
