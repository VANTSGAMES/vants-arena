// Chromium (Playwright preinstalado) contra la arena local de Miniflare.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

// "localhost" y no 127.0.0.1: Chromium acepta cookies Secure en http://localhost.
export const baseNavegador = (entorno) => entorno.url.replace('127.0.0.1', 'localhost');

export async function abrir(entorno, ruta, { cookie } = {}) {
  const base = baseNavegador(entorno);
  const browser = await chromium.launch();
  const context = await browser.newContext();
  // Las pruebas nunca salen a la red: fuera del servidor local, las imágenes reciben un PNG
  // de 1×1 (para que una foto sintética "cargue") y todo lo demás se corta.
  await context.route((u) => !u.href.startsWith(base), (r) =>
    r.request().resourceType() === 'image' ? r.fulfill({ status: 200, contentType: 'image/png', body: PIXEL }) : r.abort());
  if (cookie) {
    await context.addCookies([{ name: 'vants_rt', value: cookie, url: base, httpOnly: true, sameSite: 'Lax' }]);
  }
  const page = await context.newPage();
  await page.goto(base + ruta);
  return { browser, context, page };
}
