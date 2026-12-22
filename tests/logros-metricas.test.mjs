// Lo que se cuenta para los logros: src/logros-metricas.js (cuentas puras, sin servidor), el catálogo que ven los jugadores
// (public/arena/logros-catalogo.js) y los secretos (src/logros-secretos.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GRUPOS, LOGROS, MAPAS, NOMBRES_RAREZA, SECRETOS } from '../public/arena/logros-catalogo.js';
import { dibujo, DIBUJOS } from '../public/arena/logros-dibujos.js';
import secretos from '../src/logros-secretos.js';
import { alcanzado, medir, METRICAS, resumirCopa, vitrina } from '../src/logros-metricas.js';

const hora = (texto) => new Date(texto + '-04:00').toISOString(); // hora de Venezuela
const partida = (fecha, extra) => ({ fecha: hora(fecha), mapa: 'mirage', victoria: true, propias: 13, rivales: 7, ...extra });
const seguidas = (n, extra = {}) => Array.from({ length: n }, (_, i) => partida(`2026-11-${String(i + 1).padStart(2, '0')}T20:00:00`, extra));

test('el catálogo: identificadores únicos, metas que suben y dibujos que existen', () => {
  const todos = [...LOGROS, ...secretos];
  assert.equal(new Set(todos.map((l) => l.id)).size, todos.length);
  assert.equal(new Set(GRUPOS.map((g) => g.id)).size, GRUPOS.length);
  assert.equal(secretos.length, SECRETOS);
  for (const l of todos) {
    assert.match(l.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, l.id);
    assert.ok(l.nombre && l.texto.endsWith('.'), l.id);
    assert.ok(l.niveles.length, l.id);
    l.niveles.forEach((n, i) => {
      assert.ok(n.meta > (l.niveles[i - 1]?.meta ?? 0), l.id);
      assert.ok(Object.hasOwn(NOMBRES_RAREZA, n.rareza), l.id);
    });
    assert.ok(dibujo(l.dibujo), 'sin dibujo: ' + l.dibujo);
    if (l.metrica) assert.ok(METRICAS.has(l.metrica) || /^(mapa|grupo|secreto):/.test(l.metrica), 'nadie cuenta ' + l.metrica);
  }
  for (const g of GRUPOS) assert.ok(g.nombre && g.texto && dibujo(g.dibujo), g.id);
  const usados = new Set([...GRUPOS, ...todos].map((x) => x.dibujo));
  assert.deepEqual(Object.keys(DIBUJOS).filter((d) => !usados.has(d)), [], 'dibujos que no usa nadie');
});

test('los secretos no salen en nada que se pueda abrir desde la web', async () => {
  const publico = (await Promise.all(['logros-catalogo.js', 'logros-dibujos.js', 'logros.js'].map((f) => readFile(new URL('../public/arena/' + f, import.meta.url), 'utf8')))).join('\n');
  for (const s of secretos) assert.ok(!publico.includes(s.nombre) && !publico.includes(s.texto), s.id);
});

test('sin datos no hay nada conseguido', () => {
  const m = medir({});
  for (const l of [...LOGROS, ...secretos]) if (l.metrica) assert.equal(alcanzado(l, m), 0, l.id);
});

test('FACEIT y Jugar se suman: partidas, victorias, mapas, rachas y modos', () => {
  const m = medir({
    faceit: { partidas: 40, victorias: 22, nivel: 8, elo: 1690, mejor_racha: 4, racha: 1, kills: 700, aces: 2, clutch_1v2: 3, mapa_mirage_partidas: 20, mapa_mirage_victorias: 12, mapa_dust2_partidas: 3, mapa_dust2_victorias: 0 },
    jugar: [
      ...seguidas(5, { modo: 'duelo', region: 'latam-norte', reporto: true }),
      partida('2026-11-06T20:00:00', { modo: 'equipo', region: 'latam-sur', mapa: 'dust2', victoria: false, propias: 5, rivales: 13 }),
      partida('2026-11-07T20:00:00', { modo: 'pareja', region: 'latam-sur', mapa: 'dust2' }),
    ],
  });
  assert.equal(m.partidas, 47);
  assert.equal(m.victorias, 28);
  assert.equal(m.racha, 5);
  assert.equal(m.modosGanados, 2);
  assert.equal(m.regiones, 2);
  assert.equal(m['mapa:mirage'], 17);
  assert.equal(m['mapa:dust2'], 1);
  assert.equal(m.mapasJugados, 2);
  assert.equal(m.mapasGanados, 2);
  assert.equal(m.mejorMapa, 17);
  assert.equal(m.bajas, 700);
  assert.equal(m.aces, 2);
  assert.equal(m.unoContraDos, 3);
  assert.equal(m.nivel, 8);
  assert.deepEqual([m.cerradas, m.reportes, m.parejas, m.deEquipo], [7, 5, 1, 1]);
  assert.equal(m.dias, 7);
});

test('los porcentajes esperan a tener 20 partidas en FACEIT', () => {
  const con = (partidas) => medir({ faceit: { partidas, hs: 55, kd: 1.3, adr: 84 } });
  assert.deepEqual([con(19).cabezaMedia, con(19).kd, con(19).adr], [0, 0, 0]);
  assert.deepEqual([con(20).cabezaMedia, con(20).kd, con(20).adr], [55, 1.3, 84]);
});

test('victorias a cero, ajustadas, en la prórroga y sin morir', () => {
  const m = medir({
    recientes: [
      partida('2026-11-01T20:00:00', { rivales: 0, muertes: 3, bajas: 20 }),
      partida('2026-11-02T20:00:00', { mapa: 'nuke', rivales: 0, muertes: 0, bajas: 12 }),
      partida('2026-11-03T20:00:00', { mapa: 'nuke', rivales: 11, muertes: 20, bajas: 12 }),
      partida('2026-11-04T20:00:00', { propias: 16, rivales: 14, muertes: 20, bajas: 25 }),
      partida('2026-11-05T20:00:00', { victoria: false, propias: 14, rivales: 16, muertes: 20, bajas: 25 }),
    ],
    // En Duelo no se sabe a cuántas rondas se juega: no hay prórroga que contar. En Pareja se gana con nueve.
    jugar: [
      partida('2026-11-06T20:00:00', { modo: 'duelo', propias: 20, rivales: 18 }),
      partida('2026-11-07T20:00:00', { modo: 'pareja', propias: 12, rivales: 10 }),
    ],
  });
  assert.equal(m.aCero, 2);
  assert.equal(m.mapasACero, 2);
  assert.equal(m.justas, 4);
  assert.equal(m.prorrogas, 2);
  assert.equal(m.sinMorir, 1);
  assert.equal(m.rachaPositiva, 2);
});

test('días y semanas seguidas, con la hora de Venezuela', () => {
  const m = medir({
    recientes: [
      partida('2026-11-02T23:30:00'), partida('2026-11-02T00:10:00'), // el mismo lunes
      partida('2026-11-15T10:00:00'), // domingo de la segunda semana
      partida('2026-11-16T10:00:00'), // lunes de la tercera
      partida('2026-12-07T10:00:00'),
    ],
  });
  assert.equal(m.dias, 4);
  assert.equal(m.semanas, 3);
});

test('el ELO ganado se cuenta desde la primera vez, y el nivel recuperado solo si antes bajó', () => {
  assert.equal(medir({ faceit: { elo: 1900 }, memoria: { eloBase: 1500 } }).eloGanado, 400);
  assert.equal(medir({ faceit: { elo: 1400 }, memoria: { eloBase: 1500 } }).eloGanado, 0);
  assert.equal(medir({ faceit: { nivel: 8 }, memoria: { nivelMax: 8 } }).recuperado, 0);
  assert.equal(medir({ faceit: { nivel: 7 }, memoria: { nivelMax: 8, bajo: true } }).recuperado, 0);
  assert.equal(medir({ faceit: { nivel: 8 }, memoria: { nivelMax: 8, bajo: true } }).recuperado, 1);
});

test('la cuenta: correo, foto y red, conexiones, equipos, créditos, clips, difusiones y años', () => {
  const m = medir({
    ahora: Date.parse('2026-12-22T12:00:00Z'),
    perfil: { correo: true, foto: true, redes: 2 }, cuentas: { discord: true, total: 4 }, equipos: { creados: 1, plantilla: 5 },
    creditos: { ganados: true, racha: 8 }, clips: 3, recompensas: { clips: 2 }, difusiones: { directos: 2, espectadores: 41 },
    propuestos: 1, desde: '2024-12-20 10:00:00', memoria: { alta: '2026-12-22T10:00:00.000Z' },
  });
  assert.deepEqual(
    [m.presentado, m.redes, m.discord, m.cuentas, m.equiposCreados, m.plantilla, m.creditos, m.bono, m.clips, m.clipsPremiados, m.directosMes, m.espectadores, m.organizados, m.anios, m.pionero],
    [3, 2, 1, 4, 1, 5, 1, 8, 3, 2, 2, 41, 1, 2, 1],
  );
  assert.equal(medir({ memoria: { alta: '2027-01-01T04:00:00.000Z' } }).pionero, 0);
  // La ficha está completa con foto, red, frase, país y portada.
  const ficha = (perfil) => { const { fondo, frase, fichaCompleta } = medir({ perfil }); return [fondo, frase, fichaCompleta]; };
  assert.deepEqual(ficha({ foto: true, redes: 1, frase: true, pais: true, portada: true }), [1, 1, 1]);
  assert.deepEqual(ficha({ foto: true, redes: 0, frase: true, pais: true, portada: true }), [1, 1, 0]);
  assert.deepEqual(ficha({}), [0, 0, 0]);
});

const llave = (ronda, a, b, puntosA, puntosB, ganador, estado = 'final') => ({ ronda, a, b, puntosA, puntosB, ganador, estado });
test('un torneo: por rondas, por mapas y lo que cuenta cada fase', () => {
  const campeon = resumirCopa([llave('q', 'Los V', 'B', 13, 2, 'a'), llave('s', 'C', 'Los V', 9, 13, 'b'), llave('f', 'Los V', 'D', 2, 0, 'a')], 'Los V');
  assert.deepEqual(campeon, { jugada: true, ganadas: 3, semifinal: true, podio: true, final: true, titulo: true, invicto: true, sinMapas: true });
  const conMapa = resumirCopa([llave('f', 'Los V', 'D', 2, 1, 'a')], 'Los V');
  assert.deepEqual([conMapa.titulo, conMapa.sinMapas], [true, false]);
  const repechaje = resumirCopa([llave('q', 'Los V', 'B', 1, 13, 'b'), llave('lf', 'Los V', 'C', 13, 5, 'a'), llave('f', 'D', 'Los V', 5, 13, 'b')], 'Los V');
  assert.deepEqual([repechaje.titulo, repechaje.invicto, repechaje.podio], [true, false, true]);
  const sinJugar = resumirCopa([llave('q', 'Los V', 'B', null, null, null, 'pendiente')], 'Los V');
  assert.deepEqual([sinJugar.jugada, sinJugar.semifinal], [false, false]);
});

test('los torneos se suman, y dos títulos seguidos hacen doblete', () => {
  const titulo = { jugada: true, ganadas: 2, semifinal: true, podio: true, final: true, titulo: true, invicto: true, sinMapas: false };
  const nada = { jugada: true, ganadas: 0, semifinal: false, podio: false, final: false, titulo: false, invicto: false, sinMapas: false };
  const m = (...copas) => medir({ copas: copas.map((c, i) => ({ ...c, inicio: `2026-0${i + 1}-01T00:00:00Z` })) });
  assert.deepEqual(['copas', 'eliminatorias', 'titulos', 'titulosSeguidos', 'finales'].map((k) => m(titulo, nada, titulo)[k]), [3, 4, 2, 1, 2]);
  assert.equal(m(nada, titulo, titulo).titulosSeguidos, 2);
  assert.equal(m({ ...nada, jugada: false }).copas, 0);
});

test('Jugar con otros: rivales, revanchas y salas', () => {
  const m = medir({
    rivales: [
      { ganadas: 5, revancha: 1 }, { ganadas: 1, revancha: 0 }, { ganadas: 0, revancha: 0 },
    ],
    companeros: 12, invitados: 6,
    salas: [{ partidas: 4, lider: 1 }, { partidas: 3, lider: 0 }],
  });
  assert.deepEqual([m.rivalesVencidos, m.mismoRival, m.revanchas, m.companeros, m.invitados], [2, 5, 1, 12, 6]);
  assert.deepEqual([m.enGrupo, m.anfitrion, m.deInvitado, m.repetidas], [7, 4, 3, 5]);
});

test('los secretos', () => {
  const da = (id, recientes) => medir({ recientes })['secreto:' + id];
  const dia = (n, extra) => Array.from({ length: n }, (_, i) => partida(`2026-11-04T${10 + i}:00:00`, extra));
  assert.equal(da('lechuza', [partida('2026-11-04T03:20:00')]), 1);
  assert.equal(da('lechuza', [partida('2026-11-04T05:00:00')]), 0);
  assert.equal(da('maraton', dia(8)), 1);
  assert.equal(da('maraton', dia(7)), 0);
  assert.equal(da('dia-perfecto', dia(5)), 1);
  assert.equal(da('dia-perfecto', [...dia(5), partida('2026-11-04T20:00:00', { victoria: false })]), 0);
  assert.equal(da('cinco-mapas', dia(5).map((p, i) => ({ ...p, mapa: Object.keys(MAPAS)[i] }))), 1);
  assert.equal(da('mismo-mapa', seguidas(5)), 1);
  assert.equal(da('mismo-mapa', seguidas(5).map((p, i) => (i === 2 ? { ...p, mapa: 'nuke' } : p))), 0);
  assert.equal(da('regreso', [partida('2026-10-01T10:00:00'), partida('2026-11-04T10:00:00')]), 1);
  assert.equal(da('regreso', seguidas(9)), 0);
  assert.equal(da('contra-viento', [...seguidas(5, { victoria: false }), partida('2026-11-06T10:00:00')]), 1);
  assert.equal(da('contra-viento', [...seguidas(4, { victoria: false }), partida('2026-11-06T10:00:00')]), 0);
  assert.equal(da('empate-personal', seguidas(1, { bajas: 15, muertes: 15 })), 1);
  assert.equal(da('empate-personal', seguidas(1, { bajas: 3, muertes: 3 })), 0);
  assert.equal(da('apoyo-moral', seguidas(1, { bajas: 0, muertes: 9 })), 1);
  assert.equal(da('apoyo-moral', seguidas(1)), 0); // en Jugar no se sabe
  assert.equal(da('perder-asi', seguidas(1, { victoria: false, bajas: 31, muertes: 20 })), 1);
  assert.equal(da('no-quiero-irme', dia(2, { propias: 16, rivales: 13 })), 1);
  assert.equal(da('martes-trece', [partida('2026-10-13T22:00:00')]), 1);
  assert.equal(da('martes-trece', [partida('2026-10-13T22:00:00', { victoria: false })]), 0);
  assert.equal(da('nochebuena', [partida('2026-12-24T23:50:00')]), 1);
  assert.equal(da('nochebuena', [partida('2026-12-25T00:10:00')]), 0);
  assert.equal(da('primer-dia', [partida('2027-01-01T00:30:00')]), 1);
});

test('la vitrina cuenta los demás: logros, legendarios, secretos y grupos enteros', () => {
  const primeros = GRUPOS.find((g) => g.id === 'primeros').logros;
  const niveles = new Map([...primeros.map((l) => [l.id, 1]), ['levanta-copa', 1], ['racha', 4], ['lechuza', 1], ['estanteria', 1]]);
  const m = vitrina(niveles);
  assert.equal(m.logros, primeros.length + 3);
  assert.equal(m.legendarios, 2);
  assert.equal(m.secretos, 1);
  assert.equal(m['grupo:primeros'], 1);
  assert.equal(m['grupo:trayectoria'], 0);
});
