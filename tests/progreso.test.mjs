import test from 'node:test';
import assert from 'node:assert/strict';
import { avance, subidas, panel, coleccion, RANGOS } from '../public/arena/progreso.js';
import { medalla, HITOS, simbolo } from '../public/arena/medallas.js';
import { GRUPOS } from '../public/arena/logros-catalogo.js';

test('los rangos cuentan victorias, los niveles cuentan partidas, sin tomar el ELO de FACEIT', () => {
  assert.deepEqual(avance({ jugadas: 0, ganadas: 0 }), { rango: 0, nivel: 0 });
  assert.deepEqual(avance({ jugadas: 43, ganadas: 0, elo: 2400 }), { rango: 0, nivel: 43 });
  assert.equal(avance({ jugadas: 3, ganadas: 4 }), null);
  assert.equal(avance({}), null);
  assert.equal(avance(null), null);
  assert.equal(RANGOS.length, 12);
  for (const [i, [, meta]] of RANGOS.entries()) {
    assert.equal(avance({ jugadas: meta, ganadas: meta }).rango, i + 1);
    if (i) assert.equal(avance({ jugadas: meta, ganadas: meta - 1 }).rango, i);
  }
  assert.deepEqual(avance({ jugadas: 1150, ganadas: 700 }), { rango: 12, nivel: 1150 });
});

test('sin anuncios al entrar, al repetir, al bajar o al faltar datos. Si suben ambos, primero el rango', () => {
  const a = { rango: 3, nivel: 20 }, b = { rango: 5, nivel: 44 };
  for (const par of [[null, a], [a, a], [b, a], [a, null]]) assert.deepEqual(subidas(...par), []);
  assert.deepEqual(subidas(a, b), [{ tipo: 'rango', antes: 3, valor: 5 }, { tipo: 'nivel', antes: 20, valor: 44 }]);
  assert.deepEqual(subidas(a, { ...a, nivel: 21 }), [{ tipo: 'nivel', antes: 20, valor: 21 }]);
});

test('doce rangos, once marcos con número dinámico y diecisiete símbolos para las familias de logros', () => {
  assert.deepEqual(HITOS, [1, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90]);
  assert.match(medalla('nivel', 99), />99<\/text>/);
  assert.match(medalla('nivel', 107), />107<\/text>/);
  assert.equal(panel(undefined), '');
  const html = coleccion(avance({ jugadas: 39, ganadas: 18 }));
  assert.equal((html.match(/data-muestra="rango"/g) || []).length, 6);
  assert.equal((html.match(/data-muestra="nivel"/g) || []).length, 5);
  const iconos = GRUPOS.map(g => simbolo(g.id)).filter(Boolean);
  assert.equal(new Set(iconos).size, 17);
  assert.equal(simbolo('secretos'), '');
});

test('hay un solo rango de cuenta y una meta común, sin distintivos de un juego concreto', () => {
  const html = panel({ jugadas: 58, ganadas: 44 });
  assert.match(html, /Rango VANTS/);
  assert.match(html, /Todos los juegos/);
  assert.match(html, /Carmesí I</);
  assert.match(html, /Falta 1 victoria/);
  assert.doesNotMatch(html, /CS2|Fortnite|VALORANT|FACEIT/);
  assert.match(panel({ jugadas: 87, ganadas: 66 }), /Rango máximo/);
  const inicio = panel({ jugadas: 0, ganadas: 0 });
  assert.match(inicio, /Sin rango/);
  assert.doesNotMatch(inicio, /Acero I|vp-medalla/);
  const parcial = coleccion(avance({jugadas:1,ganadas:1}));
  assert.match(parcial,/Acero I</);
  assert.doesNotMatch(parcial,/Acero II|Prisma|Cénit|Nivel 90/);
  assert.equal((parcial.match(/data-muestra/g)||[]).length,2);
});

test('el estreno de un grupo revela primero la insignia, luego su icono y no repite el icono', async () => {
  const { avisosLogros } = await import('../public/arena/logros.js');
  const [a,b] = GRUPOS[0].logros;
  const logrado = { nivel:1, nuevo:true, estreno:true };
  const avisos = logros => avisosLogros({ logros, secretos:[] });
  assert.deepEqual(avisos({}),[]);
  assert.deepEqual(avisos({[a.id]:logrado}).map(x=>x.tipo), ['insignia','icono']);
  assert.equal(avisos({[a.id]:logrado,[b.id]:logrado}).filter(x=>x.tipo==='icono').length,1);
  assert.deepEqual(avisos({[a.id]:{nivel:1},[b.id]:logrado}).map(x=>x.tipo),['insignia']);
  assert.deepEqual(avisos({[a.id]:{nivel:1}}),[]);
});
