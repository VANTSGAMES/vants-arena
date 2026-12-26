import test from 'node:test';
import assert from 'node:assert/strict';
import { avance, subidas, panel, coleccion, RANGOS } from '../public/arena/progreso.js';
import { medalla, HITOS, simbolo } from '../public/arena/medallas.js';
import { GRUPOS } from '../public/arena/logros-catalogo.js';
import { detectar, escalas, divisionFN, datosJuego, novedades } from '../public/arena/escalas.js';
import { emblema, motivos } from '../public/arena/insignias.js';

test('los rangos cuentan victorias, los niveles cuentan partidas, sin tomar el ELO de FACEIT', () => {
  assert.deepEqual(avance({ jugadas: 0, ganadas: 0 }), { rango: 1, nivel: 1 });
  assert.deepEqual(avance({ jugadas: 43, ganadas: 0, elo: 2400 }), { rango: 1, nivel: 44 });
  assert.equal(avance({ jugadas: 3, ganadas: 4 }), null);
  assert.equal(avance({}), null);
  assert.equal(avance(null), null);
  assert.equal(RANGOS.length, 12);
  for (const [i, [, meta]] of RANGOS.entries()) {
    assert.equal(avance({ jugadas: meta, ganadas: meta }).rango, i + 1);
    if (i) assert.equal(avance({ jugadas: meta, ganadas: meta - 1 }).rango, i);
  }
  assert.deepEqual(avance({ jugadas: 1150, ganadas: 700 }), { rango: 12, nivel: 1151 });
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
  assert.equal((html.match(/data-muestra="rango"/g) || []).length, 12);
  assert.equal((html.match(/data-muestra="nivel"/g) || []).length, 11);
  const iconos = GRUPOS.map(g => simbolo(g.id)).filter(Boolean);
  assert.equal(new Set(iconos).size, 17);
  assert.equal(simbolo('secretos'), '');
});


test('Fortnite reconoce las divisiones y separa el pase de los rangos de cada modo', () => {
  assert.equal(escalas.fortnite.length, 18);
  for (const [texto, n] of [['Bronze I',1], ['plata 3',6], ['Platino II',11], ['Diamond III',15], ['Élite I',16], ['As',17], ['Champion',17], ['Irreal',18], ['Unreal',18], ['Radiante',null], ['Oro IX',null], ['Sin rango',null]]) {
    assert.equal(divisionFN(texto), n, texto);
  }
  const ficha = { fortnite: { rangos: [{ modo:'Recarga', rango:'Oro II' }, { modo:'Batalla campal', rango:'Plata III' }] }, nivelPase:50 };
  const a = datosJuego(ficha, 'fortnite');
  assert.equal(a.length, 3);
  ficha.fortnite.rangos.reverse();
  assert.deepEqual(novedades(a, datosJuego(ficha,'fortnite')), []);
  ficha.fortnite.rangos[1].rango = 'Oro III';
  ficha.nivelPase++;
  assert.deepEqual(novedades(a,datosJuego(ficha,'fortnite')).map(e=>[e.tipo,e.modo,e.valor]), [['rango','Recarga',9],['nivel','Pase',51]]);
  ficha.fortnite.oculto = true;
  assert.deepEqual(datosJuego(ficha,'fortnite'), []);
});

test('VALORANT no inventa un nivel ni toma valores del pase, ELO o sitio en el ranking', () => {
  assert.equal(escalas.valorant.length, 25);
  assert.deepEqual(datosJuego({nivelPase:50, progresoCS2:{jugadas:18,ganadas:9},valorant:{tier:28}},'valorant'), []);
  const leer = tier => datosJuego({valorant:{tier}},'valorant');
  assert.deepEqual(novedades([],leer(14)), []);
  assert.deepEqual(novedades(leer(17),leer(15)), []);
  assert.equal(novedades(leer(26),leer(27))[0].valor,25);
  assert.equal(escalas.valorant[24],'Radiante');
  assert.deepEqual(novedades(leer(18),[{juego:'fortnite',tipo:'rango',modo:'Competitivo',valor:17}]),[]);
});

test('las dos colecciones tienen trazos, números y símbolos propios, sin referencias rotas', () => {
  for (const juego of ['fortnite','valorant']) {
    assert.equal(motivos[juego].length, 17);
    for (const [tipo,ns] of [['rango',escalas[juego].map((_,i)=>i+1)],['nivel',[...HITOS,137]],['icono',motivos[juego].map((_,i)=>i+1)]]) {
      for (const n of ns) {
        const svg = emblema(juego,tipo,n,'vista');
        assert.match(svg,new RegExp('vx-'+juego));
        assert.doesNotMatch(svg,/NaN|undefined|<image/);
        if(tipo==='nivel') assert.ok(svg.includes('>'+n+'</text>'));
        for(const [,id] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(svg.includes('id="'+id+'"'));
      }
    }
  }
});


test('las lecturas antiguas, públicas, sin conexión o de otro jugador no reactivan una celebración', () => {
  const leer = (hora, tier, pid='uno', extra={}) => detectar({ lecturaProgreso:hora, ficha:{}, jugador:{pid}, valorant:{tier}, ...extra });
  assert.deepEqual(leer(1,3),[]);
  assert.equal(leer(3,9)[0].valor,7);
  assert.deepEqual(leer(2,3),[]);
  assert.deepEqual(leer(4,9),[]);
  assert.deepEqual(leer(5,27,'dos'),[]);
  assert.deepEqual(leer(6,27,'uno',{ficha:null}),[]);
  assert.deepEqual(leer(7,27,'uno',{sinRespuesta:true}),[]);
  assert.deepEqual(leer(8,9,'uno',{valorant:{tier:9,grupo:true}}),[]);
  assert.deepEqual(leer(9,11),[]);
  assert.equal(leer(10,12)[0].valor,10);
});
