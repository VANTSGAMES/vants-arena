// Cloudflare (Workers Builds) despliega vants-web solo si pasa `npm run test:worker`.
// Allí no hay Chromium: test:worker lleva todas las pruebas que no abren el navegador, y ninguna que lo abra.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const raiz = new URL('../', import.meta.url);

test('test:worker corre todas las pruebas que no abren el navegador', async () => {
  const pkg = JSON.parse(await readFile(new URL('package.json', raiz), 'utf8'));
  const script = (pkg.scripts && pkg.scripts['test:worker']) || '';
  const archivos = (await readdir(new URL('tests/', raiz))).filter((f) => f.endsWith('.test.mjs')).sort();
  assert.ok(archivos.length > 0);
  for (const f of archivos) {
    const codigo = await readFile(new URL('tests/' + f, raiz), 'utf8');
    if (/^import .* from '\.\/helpers\/navegador\.mjs';$/m.test(codigo)) {
      assert.ok(!script.includes('tests/' + f), `${f} abre Chromium: no puede ir en test:worker`);
    } else {
      assert.ok(script.includes('tests/' + f), `${f} no está en test:worker`);
    }
  }
});
