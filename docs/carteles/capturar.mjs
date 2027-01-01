// Guarda dos PNG de cada cartel, el normal y otro con nombres largos, y avisa si algún texto se sale.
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

// Textos que pasan de los márgenes de 48 px o, si tienen caja propia, de su caja.
const salidos = () => [...document.querySelectorAll('h1, p')].filter((e) => {
  const r = document.createRange();
  r.selectNodeContents(e);
  const t = r.getBoundingClientRect();
  const lineas = e.getBoundingClientRect();
  const caja = e.closest('[data-ajusta]')?.getBoundingClientRect();
  return t.left < 48 || t.right > 1032 || (caja && (t.left < caja.left - 2 || t.right > caja.right + 2 || lineas.top < caja.top - 2 || lineas.bottom > caja.bottom + 2));
}).map((e) => e.textContent);

const navegador = await chromium.launch();
let mal = 0;
await Promise.all(readdirSync(aqui).filter((f) => f.endsWith('.html')).map(async (archivo) => {
  const pagina = await navegador.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 2 });
  await pagina.goto('file://' + join(aqui, archivo));
  await pagina.evaluate(() => document.fonts.ready);
  const fuera = await pagina.evaluate(salidos);
  const rotas = await pagina.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src')));
  await pagina.screenshot({ path: join(salida, archivo.replace('.html', '.png')) });
  // Los datos que cambia el propietario también tienen que caber cuando son largos.
  await pagina.evaluate((largo) => document.querySelectorAll('[data-ajusta] > *').forEach((e) => { e.textContent = largo; }), 'Venezuela Esports');
  const largos = await pagina.evaluate(salidos);
  await pagina.screenshot({ path: join(salida, archivo.replace('.html', '-largos.png')) });
  if (fuera.length || rotas.length || largos.length) mal++;
  console.log(archivo, fuera.length ? 'se salen: ' + fuera.join(' | ') : 'textos bien', largos.length ? 'nombres largos mal: ' + largos.length : 'nombres largos bien', rotas.length ? 'sin cargar: ' + rotas.join(' | ') : '');
}));
await navegador.close();
process.exitCode = mal ? 1 : 0;
