// El reproductor de Allstar (public/arena/allstar.js) en Chromium. Las pruebas no salen a internet: el iframe
// no llega a cargar, pero se comprueba lo que se le pide a Allstar y el sitio que ocupa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir } from './helpers/navegador.mjs';

const CLIP = 'https://allstar.gg/iframe?clip=65138fe1b33739000dddbf99&known=true&platform=VANTSGG&useCase=POTG';
const STEAM = '76561198000000000';

let entorno, navegador, page;
test.before(async () => {
  entorno = await crearEntorno();
  ({ browser: navegador, page } = await abrir(entorno, '/'));
  await page.waitForFunction(() => [...document.styleSheets].some((s) => s.href?.endsWith('/arena/interfaz.css')));
});
test.after(async () => {
  await navegador?.close();
  await entorno?.dispose();
});

const montar = (url, opciones) =>
  page.evaluate(
    async ([u, o]) => {
      const { reproductorAllstar } = await import('/arena/allstar.js');
      const caja = document.createElement('div');
      caja.style.width = '640px';
      document.body.append(caja);
      const marco = reproductorAllstar(u, o);
      if (!marco) return null;
      caja.append(marco);
      const { width, height } = marco.getBoundingClientRect();
      const atributos = Object.fromEntries([...marco.attributes].map((a) => [a.name, a.value]));
      caja.remove();
      return { etiqueta: marco.tagName, atributos, width, height };
    },
    [url, opciones],
  );

test('usa el clipUrl tal como llega, con los atributos que pide Allstar', async () => {
  const m = await montar(CLIP, { titulo: 'Anubis 4K' });
  assert.equal(m.etiqueta, 'IFRAME');
  assert.equal(m.atributos.src, CLIP);
  assert.equal(m.atributos.allow, 'clipboard-write');
  for (const a of ['allowfullscreen', 'mozallowfullscreen', 'webkitallowfullscreen']) assert.ok(a in m.atributos, a);
  assert.equal(m.atributos.title, 'Anubis 4K');
});

test('ocupa 16:9 del ancho que tiene', async () => {
  const m = await montar(CLIP);
  assert.equal(m.width, 640);
  assert.equal(m.height, 360);
});

test('añade UID y location detrás de lo que ya trae el enlace', async () => {
  const m = await montar(CLIP, { uid: STEAM, location: 'matchHistory' });
  assert.equal(m.atributos.src, `${CLIP}&UID=${STEAM}&location=matchHistory`);
});

test('una location que Allstar no conoce no se manda', async () => {
  assert.equal((await montar(CLIP, { location: 'portada' })).atributos.src, CLIP);
});

test('un enlace que no es de Allstar no se incrusta', async () => {
  for (const u of ['javascript:alert(1)', 'http://allstar.gg/iframe?clip=1', 'https://allstar.gg.malo.example/iframe', '', null]) {
    assert.equal(await montar(u), null, String(u));
  }
});
