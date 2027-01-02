// Lo que se mueve en la portada: el cuadro que se arma y se prueba (cuadro.js), el estadio vivo (estadio.js), el corte entre secciones
// (principal.js) y las acciones del buscador (buscador.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntorno } from './helpers/entorno.mjs';
import { abrir } from './helpers/navegador.mjs';

const jugador = { sub: 'google-oauth2|444', name: '<b>Runa</b>' };

async function preparar(t, { sesion = false, ancho = 1440 } = {}) {
  const e = await crearEntorno();
  t.after(() => e.dispose());
  const { page, browser } = await abrir(e, '/', { cookie: sesion ? e.int.crearSesion(jugador) : undefined });
  t.after(() => browser.close());
  page.setDefaultTimeout(6500);
  const errores = [];
  page.on('pageerror', (err) => errores.push(err.message));
  await page.setViewportSize({ width: ancho, height: 900 });
  const arma = page.locator('[data-bloque="arma"]');
  await arma.waitFor();
  await arma.scrollIntoViewIfNeeded();
  return { page, arma, errores };
}
const elegir = (arma, n) => arma.getByRole('radio', { name: String(n), exact: true }).check({ force: true });

test('el cuadro: quien gana pasa, y cambiar un resultado borra lo que ese jugador ganó después', async (t) => {
  const { page } = await preparar(t);
  const r = await page.evaluate(async () => {
    const { nuevo, avanza, siguiente, sitio, TAMANOS } = await import('/arena/cuadro.js');
    let c = nuevo(4);
    const vacio = JSON.stringify(c);
    const sinRival = avanza(avanza(c, 0, 1), 1, 0)[2][0];
    c = avanza(avanza(avanza(c, 0, 1), 0, 2), 1, 0);
    const campeon = c[2][0];
    const cambiado = avanza(c, 0, 0);
    const otro = avanza(c, 0, 3); // cambia el rival del campeón: el campeón se vuelve a jugar
    const jugadas = TAMANOS.map((n) => {
      let q = nuevo(n), k = 0;
      for (let s; (s = siguiente(q)); k++) q = avanza(q, ...s);
      return [k, q.at(-1)[0]];
    });
    const dentro = TAMANOS.every((n) => nuevo(n).every((ronda, i) => ronda.every((_, j) => {
      const { largo, ancho } = sitio(n, i, j);
      return largo > 0 && largo < 1 && ancho > 0 && ancho < 1;
    })));
    return { vacio, sinRival, campeon, cambiado, otro, jugadas, dentro };
  });
  assert.equal(r.vacio, '[[0,1,2,3],[null,null],[null]]');
  assert.equal(r.sinRival, null, 'no se gana una final sin rival');
  assert.equal(r.campeon, 1);
  assert.deepEqual(r.cambiado, [[0, 1, 2, 3], [0, 2], [null]]);
  assert.deepEqual(r.otro[1], [1, 3]);
  assert.deepEqual(r.jugadas, [[1, 0], [3, 0], [7, 0], [15, 0], [31, 0]], 'n - 1 partidas');
  assert.ok(r.dentro);
});

test('arma tu torneo: el cuadro cambia con los jugadores, se juega de prueba y lleva lo elegido al diálogo de crear', async (t) => {
  const { page, arma, errores } = await preparar(t, { sesion: true });
  const pedidas = [];
  page.on('request', (r) => r.method() !== 'GET' && pedidas.push(r.url()));
  const huecos = arma.locator('.va-cu-mesa button');
  assert.equal(await huecos.count(), 30);
  assert.equal(await huecos.first().textContent(), '<b>Runa</b>', 'tu nombre, como texto');
  await elegir(arma, 4);
  assert.equal(await huecos.count(), 6);
  assert.equal(await arma.locator('.va-cu-pie').textContent(), '4 jugadores, 2 rondas y 3 partidas.Gratis: un torneo al mes.');

  await arma.getByRole('button', { name: 'Semifinal: gana Jugador 2' }).click();
  await arma.getByRole('button', { name: 'Semifinal: gana Jugador 3' }).click();
  await arma.getByRole('button', { name: 'Final: gana Jugador 2', exact: true }).click();
  await arma.getByRole('status').filter({ hasText: 'Campeón de la prueba: Jugador 2' }).waitFor({ state: 'attached' });
  assert.equal(await arma.locator('button[data-oro]').count(), 2);

  await arma.getByRole('button', { name: 'Jugar otra vez' }).click();
  await arma.getByRole('button', { name: 'Parar' }).waitFor();
  await arma.locator('.va-cu-mesa[data-campeon]').waitFor();
  await arma.getByRole('button', { name: 'Jugar otra vez' }).waitFor();
  assert.deepEqual(pedidas.filter((u) => /copas|torneos/.test(u)), [], 'la prueba no se guarda');

  await elegir(arma, 8);
  await arma.getByText('Más de 4 jugadores, con PRO.').waitFor();
  await arma.getByRole('radio', { name: 'VALORANT' }).check({ force: true });
  await arma.getByLabel('Nombre').fill('Copa "ñ" & más');
  await arma.getByRole('link', { name: 'Crear este torneo' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Crear torneo' });
  await dialogo.waitFor();
  assert.equal(await dialogo.getByLabel('Nombre del torneo').inputValue(), 'Copa "ñ" & más');
  assert.equal(await dialogo.getByLabel('Juego').inputValue(), 'valorant');
  assert.equal(await dialogo.getByLabel('Jugadores').inputValue(), '4', 'lo que permite el plan');
  await dialogo.getByText('Para 8 jugadores hace falta PRO. Con tu plan, hasta 4.').waitFor();
  await dialogo.getByRole('button', { name: 'Volver' }).click();
  await page.waitForFunction(() => location.hash === '#torneos');
  assert.deepEqual(errores, []);
});

test('sin sesión, crear lleva a entrar y vuelve con lo elegido; en el móvil el cuadro cabe entero', async (t) => {
  const { page, arma, errores } = await preparar(t, { ancho: 390 });
  await elegir(arma, 32);
  await arma.getByLabel('Nombre').fill('Copa del viernes');
  const href = await arma.getByRole('link', { name: 'Crear este torneo' }).getAttribute('href');
  const volver = new URL(href, 'https://vants.cc').searchParams.get('volver');
  assert.equal(volver, '/#torneos?crear&juego=valorant&plazas=32');
  assert.match(volver, /^\/#[a-z][a-z0-9\/?=&_-]{0,150}$/i, 'lo que admite entrar.html');
  assert.equal(await arma.locator('.va-cu-mesa button').first().getAttribute('aria-label'), 'Primera ronda: gana Tú');
  assert.ok(await page.evaluate(() => {
    const caja = document.querySelector('.va-cu-mesa').getBoundingClientRect();
    return document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.va-cu-mesa button')].every((b) => {
      const r = b.getBoundingClientRect();
      return r.left >= caja.left - 1 && r.right <= caja.right + 1 && r.top >= caja.top && r.bottom <= caja.bottom;
    });
  }));
  assert.deepEqual(errores, []);
});

test('el estadio se mueve con tarjeta gráfica, y para al salir; sin ella o con «reducir movimiento» queda la imagen', async (t) => {
  const { page, errores } = await preparar(t);
  assert.equal(await page.locator('.va-in-vivo').count(), 0, 'aquí lo pintaría el procesador');
  await page.addInitScript(() => {
    const leer = WebGLRenderingContext.prototype.getParameter;
    WebGLRenderingContext.prototype.getParameter = function (k) { return k === 37446 ? 'Tarjeta' : leer.call(this, k); };
  });
  await page.setViewportSize({ width: 480, height: 420 });
  await page.reload();
  // Su imagen carga al acercarse, y el estadio se enciende con ella.
  await page.locator('.va-in-sede').scrollIntoViewIfNeeded();
  const vivo = page.locator('.va-in-vivo');
  await vivo.waitFor();
  assert.equal(await vivo.getAttribute('aria-hidden'), 'true');
  assert.ok(await page.locator('.va-in-sede .va-in-cielo').isVisible(), 'debajo sigue la imagen');
  await page.evaluate(() => { location.hash = '#guia'; });
  await page.locator('#va-page[data-route="guia"]').waitFor();
  assert.equal(await vivo.count(), 0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => { location.hash = '#inicio'; });
  await page.locator('.va-in-sede .va-in-cielo').waitFor();
  await page.waitForTimeout(400);
  assert.equal(await vivo.count(), 0);
  const cuadro = await page.evaluate(async () => {
    const { encuadre } = await import('/arena/estadio.js');
    return [encuadre({ ancho: 1200, alto: 800 }, { ancho: 2172, alto: 724 }, [1, 0.5]), encuadre({ ancho: 1200, alto: 200 }, { ancho: 2172, alto: 724 }, [1, 0.5])];
  });
  assert.deepEqual(cuadro.map((c) => c.map((n) => Math.round(n * 100) / 100)), [[0.5, 0, 0.5, 1], [0, 0.25, 1, 0.5]]);
  assert.deepEqual(errores, []);
});

test('de una sección a otra pasa el corte de la V; con «reducir movimiento» no, y cambiar deprisa no da errores', async (t) => {
  const { page, errores } = await preparar(t);
  await page.evaluate(() => {
    window.cortes = 0;
    const original = document.startViewTransition.bind(document);
    document.startViewTransition = (f) => (window.cortes++, original(f));
  });
  const ir = (h) => page.evaluate((x) => { location.hash = x; }, h);
  await ir('#ranking');
  await ir('#equipos');
  await ir('#guia');
  await page.locator('#va-page[data-route="guia"] h1').waitFor();
  const con = await page.evaluate(() => window.cortes);
  assert.ok(con > 0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ir('#ranking');
  await page.locator('#va-page[data-route="ranking"] h1').waitFor();
  assert.equal(await page.evaluate(() => window.cortes), con);
  assert.deepEqual(errores, []);
});

test('Ctrl K: además de buscar, crea un torneo o un equipo desde cualquier página', async (t) => {
  const { page, errores } = await preparar(t, { sesion: true });
  await page.keyboard.press('Control+k');
  const buscador = page.getByRole('dialog', { name: 'Buscar en VANTS' });
  assert.deepEqual(await buscador.getByRole('group', { name: 'Acciones' }).getByRole('option').allTextContents(),
    ['Crear un torneo', 'Crear un equipo', 'Descargar VANTS PC']);
  await buscador.getByRole('combobox').fill('crear un tor');
  await buscador.getByRole('option', { name: 'Crear un torneo' }).waitFor();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog', { name: 'Crear torneo' }).waitFor();
  assert.deepEqual(errores, []);
});

// Los efectos en marcha del cuadro (los de CSS no cuentan): qué se mueve y hasta cuándo.
const enMarcha = (page) => page.evaluate(() => document.getAnimations()
  .filter((a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation) && a.effect.target.closest('.va-cu-mesa'))
  .map((a) => a.effect.target.dataset.hueco ?? a.effect.target.getAttribute('class')).sort());
const pulsar = (arma, nombre) => arma.getByRole('button', { name: nombre, exact: true }).evaluate((b) => b.click());

test('ganar un cruce: la luz recorre la línea y enciende la casilla siguiente; la final pasa por la V y presenta al campeón', async (t) => {
  for (const ancho of [1440, 390]) {
    const { page, arma, errores } = await preparar(t, { ancho });
    await elegir(arma, 4);
    // En la misma tarea: el resultado ya está pintado cuando empieza el efecto.
    const alPulsar = await arma.getByRole('button', { name: 'Semifinal: gana Jugador 2', exact: true }).evaluate((b) => {
      b.click();
      const pulso = document.querySelector('.va-cu-pulso');
      return { siguiente: document.querySelector('[data-hueco="1-0"]').textContent, trazo: pulso.getAnimations()[0].effect.getKeyframes()[0].strokeDashoffset, visible: pulso.ownerSVGElement.getBoundingClientRect().width > 0 };
    });
    assert.equal(alPulsar.siguiente, 'Jugador 2');
    assert.ok(parseFloat(alPulsar.trazo) > 20, 'recorre toda la línea');
    assert.ok(alPulsar.visible);
    assert.deepEqual(await enMarcha(page), ['1-0', 'va-cu-pulso']);
    await page.waitForFunction(() => !document.querySelector('.va-cu-pulso'));
    await pulsar(arma, 'Semifinal: gana Jugador 3');
    await pulsar(arma, 'Final: gana Jugador 3');
    assert.deepEqual(await enMarcha(page), ['va-cu-brillo', 'va-cu-campeon', 'va-cu-pulso', 'va-cu-reflejo'], 'lo de la semifinal ya no sigue');
    assert.equal(await arma.locator('.va-cu-campeon span').textContent(), 'Jugador 3');
    // Corregir a mitad corta el efecto y deja el cuadro sin campeón.
    await pulsar(arma, 'Semifinal: gana Jugador 4');
    assert.deepEqual(await enMarcha(page), ['1-1', 'va-cu-pulso']);
    assert.equal(await arma.locator('.va-cu-mesa[data-campeon]').count(), 0);
    // Repetir y cambiar de plazas también.
    await elegir(arma, 8);
    assert.deepEqual(await enMarcha(page), []);
    assert.equal(await arma.locator('.va-cu-pulso').count(), 0);
    assert.deepEqual(errores, []);
  }
});

test('cambiar de juego presenta el nombre sin mover ni borrar el cuadro', async (t) => {
  const { page, arma, errores } = await preparar(t);
  await elegir(arma, 4);
  await pulsar(arma, 'Semifinal: gana Jugador 2');
  const casillas = () => arma.locator('.va-cu-mesa button').evaluateAll((bs) => bs.map((b) => { const r = b.getBoundingClientRect(); return [b.textContent, Math.round(r.x), Math.round(r.width), getComputedStyle(b).opacity]; }));
  await page.waitForFunction(() => [...document.querySelectorAll('.va-cu-mesa button')].every((b) => getComputedStyle(b).opacity === '1'));
  const antes = await casillas();
  await arma.getByRole('radio', { name: 'VALORANT' }).check({ force: true });
  assert.deepEqual(await casillas(), antes);
  assert.equal(await arma.locator('.va-cu-juego').textContent(), 'VALORANT');
  await elegir(arma, 8);
  assert.equal(await arma.locator('.va-cu-juego').textContent(), 'VALORANT', 'al cambiar de plazas se conserva');
  assert.deepEqual(errores, []);
});

test('con «reducir movimiento», bajo consumo o ahorro de datos, el cuadro sale resuelto y sin efectos', async (t) => {
  const { page, arma, errores } = await preparar(t);
  const probar = async (caso) => {
    await elegir(arma, 32);
    const r = await arma.getByRole('button', { name: /^Jugar/ }).evaluate((b) => {
      b.click();
      return { campeon: document.querySelector('.va-cu-campeon span').textContent, boton: b.textContent, pulsos: document.querySelectorAll('.va-cu-pulso').length };
    });
    assert.match(r.campeon, /^(Tú|Jugador \d+)$/, caso);
    assert.deepEqual([r.boton, r.pulsos], ['Jugar otra vez', 0], caso);
    assert.deepEqual(await enMarcha(page), [], caso);
  };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await probar('reducir movimiento');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => document.documentElement.classList.add('va-lite'));
  await probar('bajo consumo');
  await page.evaluate(() => {
    document.documentElement.classList.remove('va-lite');
    Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true });
  });
  await probar('ahorro de datos');
  assert.deepEqual(errores, []);
});

test('en el móvil se leen y se tocan todos los jugadores, de 2 a 32, y ninguna línea pasa por la casilla de otro', async (t) => {
  const { page, arma, errores } = await preparar(t, { ancho: 360 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const ancho of [360, 390]) {
    await page.setViewportSize({ width: ancho, height: 844 });
    for (const n of [2, 4, 8, 16, 32]) {
      await elegir(arma, n);
      await arma.getByRole('button', { name: /^Jugar/ }).evaluate((b) => b.click());
      const mal = await page.evaluate(() => {
        const mesa = document.querySelector('.va-cu-mesa');
        const m = mesa.getBoundingClientRect();
        const cajas = [...mesa.querySelectorAll('button')].map((b) => ({ b, id: b.dataset.hueco, c: b.getBoundingClientRect() }));
        const mal = [];
        for (const { b, id, c } of cajas) {
          if (b.scrollWidth > b.clientWidth) mal.push(`${id}: el texto mide ${b.scrollWidth} y caben ${b.clientWidth}`);
          if (c.width < 24 || c.height < 24) mal.push(`${id}: se toca en ${c.width} × ${c.height}`);
          if (c.left < m.left || c.right > m.right || c.top < m.top || c.bottom > m.bottom) mal.push(`${id}: se sale del cuadro`);
          for (const o of cajas) if (o.id > id && c.left < o.c.right && o.c.left < c.right && c.top < o.c.bottom && o.c.top < c.bottom) mal.push(`${id} pisa ${o.id}`);
        }
        const svg = mesa.querySelector('.va-cu-alto');
        const s = svg.getBoundingClientRect();
        for (const l of svg.querySelectorAll('polyline')) {
          const [r, i] = l.dataset.linea.split('-').map(Number);
          const p = [...l.points].map((q) => [s.left + (q.x * s.width) / 1000, s.top + (q.y * s.height) / 1000]);
          for (const { id, c } of cajas) {
            if (id === `${r}-${i}` || id === `${r + 1}-${i >> 1}`) continue;
            for (let k = 1; k < p.length; k++) {
              const [x, X] = [p[k - 1][0], p[k][0]].sort((a, b) => a - b);
              const [y, Y] = [p[k - 1][1], p[k][1]].sort((a, b) => a - b);
              if (X > c.left && x < c.right && Y > c.top && y < c.bottom) mal.push(`la línea ${r}-${i} cruza ${id}`);
            }
          }
        }
        return mal;
      });
      assert.deepEqual(mal, [], `${n} jugadores a ${ancho} px`);
    }
    // Con el dedo: los dieciséis pares, eligiendo siempre al segundo.
    for (let i = 1; i < 32; i += 2) await arma.locator(`[data-hueco="0-${i}"]`).click();
    assert.deepEqual(await arma.locator('[data-hueco^="1-"]').evaluateAll((bs) => bs.map((b) => b.dataset.corto)), Array.from({ length: 16 }, (_, k) => String(k * 2 + 2)));
  }
  assert.deepEqual(errores, []);
});

test('el aviso del campeón se vacía en cuanto deja de haberlo y vuelve a decirse con el nuevo', async (t) => {
  const { page, arma, errores } = await preparar(t);
  const aviso = () => arma.locator('[data-anuncio]').textContent();
  const ganar = async () => {
    await elegir(arma, 4);
    for (const x of ['Semifinal: gana Jugador 2', 'Semifinal: gana Jugador 3', 'Final: gana Jugador 2']) await pulsar(arma, x);
    assert.equal(await aviso(), 'Campeón de la prueba: Jugador 2');
  };
  await ganar();
  await pulsar(arma, 'Final: gana Jugador 3');
  assert.equal(await aviso(), 'Campeón de la prueba: Jugador 3', 'otro ganador');
  await pulsar(arma, 'Semifinal: gana Jugador 4');
  assert.equal(await aviso(), '', 'corregir una ronda anterior');
  await pulsar(arma, 'Final: gana Jugador 4');
  assert.equal(await aviso(), 'Campeón de la prueba: Jugador 4');
  for (const n of [8, 32, 2]) {
    await ganar();
    await elegir(arma, n);
    assert.equal(await aviso(), '', `al pasar a ${n}`);
    await pulsar(arma, 'Jugar la prueba');
    await pulsar(arma, 'Parar');
    assert.equal(await aviso(), '', `empezar y parar con ${n}`);
  }
  await ganar();
  await pulsar(arma, 'Jugar otra vez');
  assert.equal(await aviso(), '', 'repetir');
  await page.waitForFunction(() => /^Campeón de la prueba: /.test(document.querySelector('[data-anuncio]').textContent));
  assert.deepEqual(errores, []);
});

test('asistencia de la prueba, con nombres propios y pases libres, sin inscripciones ni nombres en el enlace', async (t) => {
  const { arma, errores } = await preparar(t, { ancho: 390 });
  await arma.locator('summary').click();
  const nombres = arma.locator('[data-nicks]');
  await nombres.fill('Leo\nleo');
  assert.ok(await arma.locator('[data-aplicar]').isDisabled());
  await nombres.fill('Leo\nSol\nMario\nJosé\nIris\nAusente');
  await arma.locator('[data-todos]').click();
  await arma.getByRole('checkbox', { name: 'Ausente' }).uncheck();
  await arma.locator('[data-aplicar]').click();
  assert.equal(await arma.locator('[aria-label="Pase libre"]').count(), 3);
  assert.doesNotMatch(await arma.locator('[data-crear]').getAttribute('href'), /Mario|Iris|Ausente/);
  for (const id of ['0-1', '1-1', '1-3', '2-0']) await arma.locator('[data-hueco="' + id + '"]').click();
  assert.match(await arma.locator('[data-proximo]').textContent(), /Campeón.*Mario/);
  await arma.locator('summary').click();
  await arma.locator('[data-borrar-lista]').click();
  assert.equal(await nombres.inputValue(), '');
  assert.equal(await arma.locator('[aria-label="Pase libre"]').count(), 0);
  assert.deepEqual(errores, []);
});
