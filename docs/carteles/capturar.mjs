// Guarda un PNG de cada cartel y avisa si algún texto se sale de los márgenes.
// Uso: node docs/carteles/capturar.mjs <carpeta de salida>
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const aqui = fileURLToPath(new URL('.', import.meta.url));
const salida = process.argv[2];
if (!salida) throw new Error('Falta la carpeta de salida');
mkdirSync(salida, { recursive: true });

const navegador = await chromium.launch();
let mal = 0;
await Promise.all(readdirSync(aqui).filter((f) => f.endsWith('.html')).map(async (archivo) => {
  const pagina = await navegador.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 2 });
  await pagina.goto('file://' + join(aqui, archivo));
  await pagina.evaluate(() => document.fonts.ready);
  const fuera = await pagina.evaluate(() => [...document.querySelectorAll('h1, p')].filter((e) => {
    const r = document.createRange();
    r.selectNodeContents(e);
    const c = r.getBoundingClientRect();
    return c.left < 48 || c.right > 1032;
  }).map((e) => e.textContent));
  const rotas = await pagina.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src')));
  await pagina.screenshot({ path: join(salida, archivo.replace('.html', '.png')) });
  if (fuera.length || rotas.length) mal++;
  console.log(archivo, fuera.length ? 'se salen: ' + fuera.join(' | ') : 'textos bien', rotas.length ? 'sin cargar: ' + rotas.join(' | ') : '');
}));
await navegador.close();
process.exitCode = mal ? 1 : 0;
