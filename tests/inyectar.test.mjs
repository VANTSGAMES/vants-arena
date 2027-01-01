import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { crearEntorno } from './helpers/entorno.mjs';

const veces = (texto, aguja) => texto.split(aguja).length - 1;

test('inserción de arena-sesion.js en la portada', async (t) => {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  const original = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

  await t.test('GET / incluye el script una sola vez y el resto del HTML no cambia', async () => {
    const r = await fetch(e.url + '/');
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.equal(veces(html, 'arena-sesion.js'), 1);
    assert.match(html, /<script src="\/arena-sesion.js" defer><\/script><\/head>/);
    assert.ok(html.includes('<title>VANTS · Equipo y torneos de VALORANT</title>'));
    assert.equal(html.replace('<script src="/arena-sesion.js" defer></script>', ''), original);
  });

  await t.test('GET /index.html también lo incluye', async () => {
    const r = await fetch(e.url + '/index.html');
    assert.equal(r.status, 200);
    assert.equal(veces(await r.text(), 'arena-sesion.js'), 1);
  });

  await t.test('GET /ui/arena.webp no se toca', async () => {
    const r = await fetch(e.url + '/ui/arena.webp');
    const bytes = Buffer.from(await r.arrayBuffer());
    const disco = await readFile(new URL('../public/ui/arena.webp', import.meta.url));
    assert.ok(bytes.equals(disco));
  });

  await t.test('petición condicional con If-None-Match del ETag de / → 304 sin error', async () => {
    const r1 = await fetch(e.url + '/');
    await r1.arrayBuffer();
    const etag = r1.headers.get('etag');
    assert.ok(etag, 'la portada debe tener ETag');
    const r2 = await fetch(e.url + '/', { headers: { 'If-None-Match': etag } });
    assert.equal(r2.status, 304);
    assert.equal((await r2.text()).length, 0);
  });
});
