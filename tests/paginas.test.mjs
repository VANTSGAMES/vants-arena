// Las páginas públicas de VANTS (textos legales, VANTS PC, Riot y Marcas) son de la web nueva: conservan su dirección,
// que está en Google, en las aplicaciones y en la revisión de Riot, y ninguno de sus enlaces lleva a la anterior.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'miniflare';
import { crearEntorno } from './helpers/entorno.mjs';

const PAGINAS = {
  '/terminos': ['Términos de servicio', 11],
  '/privacidad': ['Política de privacidad', 13],
  '/eula': ['Licencia de software (EULA)', 7],
  '/descargas': ['VANTS PC'],
  '/riot': ['Conecta tu cuenta de Riot'],
  '/marcas': ['Tu marca, donde se compite'],
};
const limpio = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

async function preparar(t) {
  const legado = [];
  const e = await crearEntorno({ web: true, legado: { fetch: (r) => { legado.push(new URL(r.url).pathname); return new Response('antigua'); } } });
  t.after(() => e.dispose());
  return { legado, pedir: (url, init) => e.mf.dispatchFetch(url, { redirect: 'manual', ...init }) };
}

test('cada página se sirve en los dos dominios, con su título y sin pasar por la web anterior', async (t) => {
  const { legado, pedir } = await preparar(t);
  let cabecera;
  for (const [ruta, [titulo, secciones]] of Object.entries(PAGINAS)) {
    for (const host of ['vants.cc', 'arena.vants.cc']) {
      const r = await pedir(`https://${host}${ruta}`);
      assert.equal(r.status, 200, host + ruta);
      assert.match(r.headers.get('content-type'), /text\/html/);
      const html = await r.text();
      const h1 = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => limpio(m[1]));
      assert.deepEqual(h1, [titulo], ruta);
      assert.match(html, new RegExp(`<title>${titulo.replace(/[()]/g, '\\$&')} · VANTS</title>`), ruta);
      assert.match(html, /<meta name="description" content="[^"]{50,170}">/, ruta);
      assert.match(html, new RegExp(`<link rel="canonical" href="https://vants\\.cc${ruta}">`), ruta);
      assert.match(html, /<html lang="es">/);
      cabecera ??= html.match(/<header[\s\S]*?<\/header>/)[0];
      assert.equal(html.match(/<header[\s\S]*?<\/header>/)[0], cabecera, 'todas tienen la misma cabecera: ' + ruta);
      if (!secciones) continue;
      assert.equal([...html.matchAll(/<h2 id="s\d+">/g)].length, secciones, ruta);
      assert.match(html, /Última actualización: 9 de diciembre de 2026/, ruta);
      assert.match(html, /VANTS Group Limited/, ruta);
    }
    assert.equal((await pedir('https://vants.cc' + ruta, { method: 'HEAD' })).status, 200, ruta);
  }
  assert.deepEqual(legado, []);
});

test('ningún enlace de estas páginas lleva a la web anterior ni a un ancla que no existe', async (t) => {
  const { legado, pedir } = await preparar(t);
  for (const ruta of Object.keys(PAGINAS)) {
    const html = await (await pedir('https://vants.cc' + ruta)).text();
    for (const [, href] of html.matchAll(/<a [^>]*href="([^"]+)"/g)) {
      if (/^mailto:|^https:\/\/(?!vants\.cc)/.test(href)) continue;
      if (href.startsWith('#')) {
        assert.ok(html.includes(`id="${href.slice(1)}"`), ruta + ' ' + href);
        continue;
      }
      const r = await pedir(new URL(href, 'https://vants.cc').href);
      assert.equal(r.status, 200, `${ruta} → ${href}`);
    }
    // Lo que carga la página también es de la web nueva.
    for (const [, src] of html.matchAll(/<(?:link|script|img)[^>]+(?:href|src)="(\/[^"]+)"/g)) {
      assert.equal((await pedir('https://vants.cc' + src)).status, 200, `${ruta} carga ${src}`);
    }
  }
  assert.deepEqual(legado, []);
});

test('Riot: la página pública dice qué se lee, qué no y cómo se desconecta, también en inglés', async (t) => {
  const { pedir } = await preparar(t);
  const html = await (await pedir('https://vants.cc/riot')).text();
  const texto = limpio(html);
  for (const dato of [/PUUID/, /VAL-MATCH-V1/i, /VAL-CONTENT-V1/i, /es opcional/i, /nunca ve tu contraseña/i, /borramos tus partidas/i, /No scouting/i, /unlink at any time/i,
    /VANTS isn't endorsed by Riot Games/i]) assert.match(texto, dato);
  assert.match(html, /<section[^>]+lang="en"/);
  assert.match(html, /<a [^>]*href="\/#configuracion\/conexiones\?riot"/);
});

test('VANTS PC se descarga de Microsoft Store o de los instaladores de GitHub', async (t) => {
  const { pedir } = await preparar(t);
  const html = await (await pedir('https://vants.cc/descargas')).text();
  assert.match(html, /href="https:\/\/apps\.microsoft\.com\/detail\/9n88gjgss77f"/);
  assert.match(html, /href="https:\/\/github\.com\/feispla\/Vants-Releases\/releases"/);
});
