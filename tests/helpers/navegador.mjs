// Chromium (Playwright preinstalado) contra la arena local de Miniflare.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

// "localhost" y no 127.0.0.1: Chromium acepta cookies Secure en http://localhost.
export const baseNavegador = (entorno) => entorno.url.replace('127.0.0.1', 'localhost');

export async function abrir(entorno, ruta, { cookie } = {}) {
  const base = baseNavegador(entorno);
  const browser = await chromium.launch();
  const context = await browser.newContext();
  if (cookie) {
    await context.addCookies([{ name: 'vants_rt', value: cookie, url: base, httpOnly: true, sameSite: 'Lax' }]);
  }
  const page = await context.newPage();
  await page.goto(base + ruta);
  return { browser, context, page };
}
