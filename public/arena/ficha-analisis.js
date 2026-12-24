// La pestaña Análisis del perfil de un jugador: su perfil de combate, su forma en las últimas partidas, sus mapas por modo y sus
// números en cada uno. Todo sale de lo que VANTS ha visto y de su carrera en FACEIT; lo que no se sabe no sale.
import { esc, icono, vacio } from './base.js';
import { carreraDe, resultadoDe } from './ficha.js';
import { barra, bloque, cabeza, escena, hueco, media, MODOS, modoDe, nada, nombreMapa, numero, plural, poner, porcentaje, suma } from './ficha-piezas.js';

const RECIENTES = 10;
const DETALLE = {
  faceit: ['mundo', 'Partidas de 5 contra 5 en FACEIT.'],
  duelo: ['usuario', 'Uno contra uno en el buscador de VANTS.'],
  pareja: ['grupo', 'Dos contra dos en el buscador de VANTS.'],
  equipo: ['escudo', 'Escuadras completas en el buscador de VANTS.'],
};
const ORDEN = Object.keys(DETALLE);
const tono = (valor, malo, bueno) => (valor < malo ? 'mal' : valor >= bueno ? 'bien' : 'medio');

// ── Perfil de combate ── Cinco puntas; cada una va de 0 a su tope.
function radar(puntas) {
  const R = 100;
  const punto = (i, r) => {
    const a = (Math.PI * 2 * i) / puntas.length - Math.PI / 2;
    return [180 + Math.cos(a) * r, 150 + Math.sin(a) * r];
  };
  const forma = (r) => puntas.map((p, i) => punto(i, typeof r === 'function' ? r(p) : r).map((v) => v.toFixed(1)).join(',')).join(' ');
  const parte = (p) => (p.valor === null ? 0 : Math.max(0.04, Math.min(1, p.valor / p.tope))) * R;
  return `<svg class="va-an-radar" viewBox="0 0 360 290" role="img" aria-label="${esc(puntas.map((p) => `${p.nombre}: ${p.texto}`).join(', '))}">
    ${[1, 0.66, 0.33].map((k) => `<polygon class="va-an-red" points="${forma(R * k)}"/>`).join('')}
    ${puntas.map((_, i) => `<line class="va-an-red" x1="180" y1="150" x2="${punto(i, R)[0].toFixed(1)}" y2="${punto(i, R)[1].toFixed(1)}"/>`).join('')}
    <polygon class="va-an-forma" points="${forma(parte)}"/>
    ${puntas.map((p, i) => {
      const [x, y] = punto(i, R + 22);
      const [px, py] = punto(i, parte(p));
      const lado = Math.abs(x - 180) < 20 ? 'middle' : x < 180 ? 'end' : 'start';
      return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3.5"/><text x="${x.toFixed(1)}" y="${(y - 2).toFixed(1)}" text-anchor="${lado}">${p.nombre}<tspan x="${x.toFixed(1)}" dy="17">${p.texto}</tspan></text>`;
    }).join('')}</svg>`;
}

// Las rachas de la lista, de la más nueva a la más vieja: la de ahora y las más largas.
export function rachas(partidas) {
  const r = { ahora: 0, gana: 0, pierde: 0, empata: 0, de: partidas.length ? resultadoDe(partidas[0]) : null };
  let seguidas = 0;
  let antes = null;
  let abierta = true;
  for (const p of partidas) {
    const como = resultadoDe(p);
    seguidas = como === antes ? seguidas + 1 : 1;
    if (antes !== null && como !== antes) abierta = false;
    if (abierta) r.ahora = seguidas;
    r[como] = Math.max(r[como], seguidas);
    antes = como;
  }
  return r;
}

function formaReciente(d) {
  const f = d.faceit;
  const t = d.totales;
  const con = d.partidas.filter((p) => p.bajas !== undefined).slice(0, RECIENTES);
  const muertes = suma(con, 'muertes');
  const r = rachas(d.partidas);
  const tarjeta = (nombre, valor, de, decimales, extra = '') => {
    if (valor === null) return '';
    const sube = de == null ? null : valor >= de;
    return `<div><dt>${nombre}</dt><dd>${numero(valor, decimales)}${extra}</dd>${de == null ? '' : `<small data-va="${sube ? 'sube' : 'baja'}">${icono(sube ? 'sube' : 'baja')}<span>de media ${numero(de, decimales)}${extra}</span></small>`}</div>`;
  };
  const RACHA = { gana: ['victoria seguida', 'victorias seguidas'], pierde: ['derrota seguida', 'derrotas seguidas'], empata: ['empate seguido', 'empates seguidos'] };
  const ultimas = d.partidas.slice(0, 20);
  return `<dl class="va-an-tarjetas">
      ${tarjeta('K/D', con.length ? suma(con, 'bajas') / Math.max(1, muertes) : null, f?.kd ?? t.kd, 2)}
      ${tarjeta('HS %', media(con.filter((p) => p.hs !== undefined).map((p) => p.hs)), t.cabezaMedia, 0, ' %')}
      ${tarjeta('ADR', media(con.filter((p) => p.adr !== undefined).map((p) => p.adr)), t.adr, 0)}
      <div data-racha="${r.de}"><dt>Racha</dt><dd>${icono('fuego')}${r.ahora}</dd><small>${RACHA[r.de][r.ahora === 1 ? 0 : 1]}</small></div>
    </dl>
    <div class="va-an-letras"><ol>${ultimas.map((p) => {
      const como = resultadoDe(p);
      const letra = { gana: ['V', 'Victoria'], pierde: ['D', 'Derrota'], empata: ['E', 'Empate'] }[como];
      return `<li data-resultado="${como}" title="${letra[1]} en ${esc(nombreMapa(p.mapa))}${p.propias === undefined ? '' : ` ${p.propias} : ${p.rivales}`}"><span aria-hidden="true">${letra[0]}</span><span class="va-rk-oculto">${letra[1]}</span></li>`;
    }).join('')}</ol><p><span>Mejor racha de victorias: <b>${Math.max(r.gana, t.racha ?? 0)}</b></span><span>Peor racha de derrotas: <b>${r.pierde}</b></span></p></div>`;
}

const tarjetaMapa = (m) => {
  const gana = porcentaje(m.ganadas, m.jugadas);
  return `<li><div class="va-an-escena" style="background-image:url('${escena(m.mapa)}')"><b>${esc(nombreMapa(m.mapa))}</b></div>
    <div class="va-an-datos"><p><strong data-tono="${tono(gana, 45, 50)}">${gana} %</strong><small>Tasa de victoria</small></p>
      <p>${m.kd === undefined ? '' : `<span class="va-an-kd" data-tono="${tono(m.kd, 0.85, 1)}">K/D ${numero(m.kd, 2)}</span>`}<small>${plural(m.jugadas, 'partida', 'partidas')}</small></p></div></li>`;
};
function mapas(d) {
  const porModo = Map.groupBy(d.mapas, (m) => m.modo);
  return ORDEN.filter((modo) => porModo.has(modo)).map((modo) => `<div class="va-an-modo"><h3>${icono(DETALLE[modo][0])}${MODOS[modo]}</h3><p>${DETALLE[modo][1]}</p>
    <ul class="va-an-mapas">${porModo.get(modo).map(tarjetaMapa).join('')}</ul></div>`).join('');
}

const fila = (icon, nombre, valor, texto, tope, [malo, bueno] = []) =>
  valor === null || valor === undefined ? '' : `<li><span>${icono(icon)}${nombre}</span><b${malo === undefined ? '' : ` data-tono="${tono(valor, malo, bueno)}"`}>${texto}</b>${barra((valor / tope) * 100, malo === undefined ? '' : tono(valor, malo, bueno))}</li>`;
function porFormato(d, modo) {
  const suyos = d.mapas.filter((m) => m.modo === modo);
  const vistas = d.partidas.filter((p) => modoDe(p) === modo);
  const conMarcador = vistas.filter((p) => p.propias !== undefined);
  const margen = media(conMarcador.map((p) => p.propias - p.rivales));
  const cerradas = conMarcador.length ? porcentaje(conMarcador.filter((p) => Math.abs(p.propias - p.rivales) <= 3).length, conMarcador.length) : null;
  const t = d.totales;
  const c = modo === 'faceit' ? carreraDe(d) : { jugadas: suma(suyos, 'jugadas'), porciento: porcentaje(suma(suyos, 'ganadas'), suma(suyos, 'jugadas')) };
  const deCarrera = modo === 'faceit' ? [
    fila('diana', 'K/D', d.faceit?.kd ?? t.kd, numero(d.faceit?.kd ?? t.kd, 2), 2, [0.85, 1]),
    fila('chispa', 'HS %', t.cabezaMedia, `${numero(t.cabezaMedia)} %`, 100, [35, 45]),
    fila('datos', 'ADR', t.adr, numero(t.adr, 1), 130, [65, 78]),
    fila('fuego', 'Mejor racha', t.racha, numero(t.racha), 15),
  ].join('') : '';
  return `<ul class="va-an-filas">${fila('trofeo', 'Tasa de victoria', c.porciento, `${numero(c.porciento)} %`, 100, [45, 50])}${deCarrera}
    ${margen === null ? '' : fila('sube', 'Margen medio', margen + 13, `${margen > 0 ? '+' : ''}${numero(margen, 1)}`, 26, [12, 13.5])}
    ${fila('espadas', 'Partidas cerradas', cerradas, `${cerradas} %`, 100)}</ul><p class="va-an-nota">${plural(c.jugadas, 'partida', 'partidas')}</p>`;
}
const JUGADAS = [['Dobles', 'dobles'], ['Triples', 'triples'], ['Cuádruples', 'cuatros'], ['Aces', 'aces'], ['1 contra 1 ganados', 'unoContraUno'], ['1 contra 2 ganados', 'unoContraDos'], ['Primeras bajas', 'entradas'], ['MVP', 'mvps']];
function jugadas(t, partidas) {
  const suyas = JUGADAS.filter(([, clave]) => t[clave]);
  const tope = Math.max(...suyas.map(([, clave]) => t[clave]));
  const cada = (n) => (partidas ? `${numero(n / partidas, n / partidas < 1 ? 2 : 1)} por partida` : '');
  return `<ul class="va-an-filas va-an-jugadas">${suyas.map(([nombre, clave]) => `<li><span>${nombre}<small>${cada(t[clave])}</small></span><b>${numero(t[clave])}</b>${barra((t[clave] / tope) * 100)}</li>`).join('')}</ul>
    <p class="va-an-nota">${[t.bajas ? `${numero(t.bajas)} bajas` : '', t.cabezas ? `${numero(t.cabezas)} a la cabeza` : '', t.asistencias ? `${numero(t.asistencias)} asistencias` : '', t.maxBajas ? `récord de ${numero(t.maxBajas)} bajas en una partida` : ''].filter(Boolean).join(' · ')}</p>`;
}

export function analisis(d, { propia = false, estado = {} } = {}) {
  if (!d) return `<div class="va-fi-analisis"><div class="va-an-arriba">${bloque('combate', hueco(260))}${bloque('forma', hueco(60) + hueco(180))}</div></div>`;
  const f = d.faceit;
  const t = d.totales;
  const c = carreraDe(d);
  if (!f && !c.jugadas) {
    return `<div class="va-fi-analisis">${vacio('datos', 'Sin partidas que analizar', d.sinRespuesta ? 'No se ha podido leer ahora mismo. Vuelve a abrir el perfil en un momento.' : propia ? 'Vincula FACEIT o juega en el buscador de VANTS.' : 'Aún no hay partidas suyas en VANTS ni en FACEIT.')}
      ${propia ? '<p class="va-pf-entrar"><a class="va-btn va-accent" href="#configuracion/conexiones?faceit">Vincular FACEIT</a></p>' : ''}</div>`;
  }
  const kd = f?.kd ?? t.kd ?? null;
  const recientes = d.partidas.slice(0, RECIENTES);
  const enForma = recientes.length ? porcentaje(recientes.filter((p) => p.resultado > 0).length, recientes.length) : null;
  const punta = (nombre, valor, tope, texto) => ({ nombre, valor, tope, texto: valor === null ? '—' : texto });
  const modos = ORDEN.filter((m) => d.mapas.some((x) => x.modo === m) || (m === 'faceit' && f));
  const modo = modos.includes(estado.modo) ? estado.modo : modos[0];
  const hayJugadas = JUGADAS.some(([, clave]) => t[clave]);
  return `<div class="va-fi-analisis">
    <div class="va-an-arriba">
      ${bloque('combate', `<h2 class="va-an-combate">${icono('diana')}Perfil de combate</h2>${radar([
        punta('K/D', kd, 2, numero(kd, 2)), punta('ADR', t.adr ?? null, 130, numero(t.adr)), punta('HS %', t.cabezaMedia ?? null, 100, `${numero(t.cabezaMedia)} %`),
        punta('Victorias', c.jugadas ? c.porciento : null, 100, `${numero(c.porciento)} %`), punta('Forma', enForma, 100, `${enForma} %`),
      ])}`)}
      ${bloque('forma', cabeza('sube', 'Forma reciente', `Las últimas ${RECIENTES} partidas, comparadas con ${propia ? 'tu' : 'su'} media.`) + (d.partidas.length ? formaReciente(d) : nada(propia ? 'Aún no hay partidas tuyas que comparar.' : 'Aún no hay partidas suyas que comparar.')))}
    </div>
    ${d.mapas.length ? bloque('mapas', cabeza('mapa', 'Mapas jugados', 'Tasa de victoria, K/D y partidas en cada mapa, separados por modo.') + mapas(d)) : ''}
    <div class="va-an-abajo">
      ${modo ? bloque('formato', cabeza('espadas', 'Por formato', 'Cómo le va en cada modo, con las partidas que VANTS ha visto y su carrera en FACEIT.')
        + `<div class="va-an-modos" role="group" aria-label="Modo">${modos.map((m) => poner('modo', m, `${icono(DETALLE[m][0])}${MODOS[m]}`, `aria-pressed="${m === modo}"`)).join('')}</div>${porFormato(d, modo)}`) : ''}
      ${hayJugadas ? bloque('jugadasclave', cabeza('fuego', 'Jugadas clave', `Los totales de ${propia ? 'tu' : 'su'} carrera en FACEIT.`) + jugadas(t, c.jugadas)) : ''}
    </div></div>`;
}
