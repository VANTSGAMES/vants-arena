// Arena local en Miniflare: mismo Worker, mismos assets, D1 sembrada con datos sintéticos
// y service bindings falsos (VANTS_INT = doble de vants-integraciones).
import { Miniflare, Response } from 'miniflare';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { crearIntFalso } from './int-falso.mjs';

const raiz = (ruta) => fileURLToPath(new URL('../../' + ruta, import.meta.url));

// Debe coincidir con run_worker_first de wrangler.toml.
export const RUN_WORKER_FIRST = ['/api/arena/*', '/auth/*', '/', '/index.html'];
const OTROS_SERVICIOS = ['VANTS_WEB', 'VANTS_FN', 'VANTS_TRACK', 'VANTS_RECURSOS', 'VANTS_BUS', 'VANTS_AI', 'VANTS_GATEWAY', 'VANTS_COMMAND'];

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

export async function crearEntorno({ int = crearIntFalso(), puerto = 0, web = false, bindings = {} } = {}) {
  const config = web ? JSON.parse(await readFile(raiz('wrangler.vants-web.json'), 'utf8')) : null;
  const serviceBindings = { VANTS_INT: (request) => int.fetch(request) };
  for (const nombre of OTROS_SERVICIOS) serviceBindings[nombre] = () => new Response('ok');

  const mf = new Miniflare({
    scriptPath: raiz(config?.main ?? 'src/worker.js'),
    modules: true,
    modulesRules: [{ type: 'ESModule', include: ['**/*.js'] }],
    compatibilityDate: config?.compatibility_date ?? '2026-08-01',
    assets: {
      directory: raiz(config?.assets.directory ?? 'public'),
      binding: config?.assets.binding ?? 'ASSETS',
      routerConfig: config?.assets.run_worker_first === true
        ? { has_user_worker: true, invoke_user_worker_ahead_of_assets: true }
        : { has_user_worker: true, static_routing: { user_worker: RUN_WORKER_FIRST } },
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
