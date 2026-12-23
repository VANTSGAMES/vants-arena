// Las piezas del perfil de un jugador, con la forma del de la web de referencia. Las usan el tuyo (perfil.js) y el que ve
// cualquiera en #u/<dirección> (jugador.js): cabecera con portada, y lo que hay en Canal, Resumen, Análisis, Historial y
// Highlights. Todo son funciones que dan HTML a partir de la respuesta de /api/arena/ficha o /api/arena/jugador/<dirección>
// (src/fichas.js). `propia` es que lo mira su dueño: cambia cómo se le habla y qué se le ofrece cuando algo está vacío.
import { reproductorAllstar } from './allstar.js';
import { pedirArena } from './api.js';
import { esc, icono, vacio } from './base.js';
import { nombreJuego } from './juegos.js';
import { MAPAS } from './logros-catalogo.js';
import { icono as dibujo } from './logros-dibujos.js';
import { bandera, nombrePais } from './paises.js';
import { logoRed, nombreRed } from './redes.js';

const VALE_MS = 60000;
const SEMANAS = 53;
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MODOS = { duelo: 'Duelo', pareja: 'Pareja', equipo: 'Escuadra' };
const PLANES = { pro: 'Plan PRO', creator: 'Plan CREATOR', socio: 'Socio VANTS' };

export const numero = (n, decimales = 0) => Number(n || 0).toLocaleString('es-ES', { maximumFractionDigits: decimales, useGrouping: 'always' });
export const plural = (n, uno, varios) => `${numero(n)} ${n === 1 ? uno : varios}`;
const porcentaje = (parte, total) => (total ? Math.round((parte / total) * 100) : 0);
const nombreMapa = (m) => MAPAS[m] ?? (m ? m.charAt(0).toUpperCase() + m.slice(1) : 'Mapa sin dato');
const dibujoMapa = (m) => (MAPAS[m] ? dibujo(m) : icono('datos'));

export function haceCuanto(fecha) {
  const d = new Date(fecha);
  if (isNaN(d)) return '';
  const horas = Math.round((d - Date.now()) / 3600000);
  if (horas > -1) return 'hace un momento';
  if (horas > -24) return `hace ${-horas} h`;
  const dias = Math.round(horas / 24);
  const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  if (dias > -30) return rtf.format(dias, 'day');
  return dias > -365 ? rtf.format(Math.round(dias / 30), 'month') : rtf.format(Math.round(dias / 365), 'year');
}

// ── Datos ── Se guardan un minuto: cambiar de pestaña no vuelve a pedirlos.
const guardadas = new Map();
export function olvidarFicha() {
  guardadas.clear();
}
// `quien` es la dirección de un jugador, o null para la tuya.
export function leerFicha(quien = null) {
  const antes = guardadas.get(quien);
  if (antes && Date.now() < antes.hasta) return antes.datos;
  const datos = quien === null ? pedirArena('ficha', { espera: 25000 }) : pedirPublica(quien);
  guardadas.set(quien, { hasta: Date.now() + VALE_MS, datos });
  datos.catch(() => guardadas.delete(quien));
  return datos;
}
async function pedirPublica(quien) {
  const r = await fetch('/api/arena/jugador/' + encodeURIComponent(quien), { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  const d = await r.json().catch(() => null);
  if (r.ok && d?.ok) return d;
  throw Object.assign(new Error('ficha'), { codigo: d?.error || 'fallo' });
}

// ── Cabecera ──
const insignia = (clase, trazo, nombre, texto) =>
  `<span class="va-fi-insignia" data-insignia="${clase}" role="img" aria-label="${nombre}" tabindex="0">${trazo}<span class="va-fi-pista" aria-hidden="true">${texto}</span></span>`;
const ROSETA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.5l2.6 2 3.3-.3 1 3.1 2.8 1.7-1 3.1 1 3.1-2.8 1.7-1 3.1-3.3-.3-2.6 2-2.6-2-3.3.3-1-3.1-2.8-1.7 1-3.1-1-3.1 2.8-1.7 1-3.1 3.3.3z"/><path fill="#fff" d="M10 8.200v6l5-3z"/></svg>';
const HEXAGONO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#14100a" stroke="currentColor" stroke-width="1.6" d="M12 1.8 21 7v10l-9 5.200L3 17V7z"/><path fill="currentColor" d="M7 7.5h3.2l1.800 6 1.800-6H17l-3.6 9.5h-2.8z"/></svg>';

export const insigniasDe = (j) =>
  [
    j.creador ? insignia('creador', ROSETA, 'Creador verificado', 'Creador verificado: ha vinculado el canal en el que emite.') : '',
    j.fundador ? insignia('fundador', HEXAGONO, 'Fundador de VANTS', 'Fundador de VANTS.') : j.plan ? insignia('plan', HEXAGONO, PLANES[j.plan], `Tiene ${PLANES[j.plan]}.`) : '',
  ].join('');
export function cabecera(j, { propia = false } = {}) {
  const aro = j.fundador || j.plan ? 'oro' : 'lima';
  const direccion = j.alias ? `vants.cc/u/${j.alias}` : '';
  const desde = j.desde ? new Date(j.desde + 'T12:00:00Z').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }) : '';
  const lineas = [
    [j.creador ? '<b>Creador verificado</b>' : '', direccion ? `<span>${esc(direccion)}</span>` : ''],
    [j.pais ? `<span>${bandera(j.pais)}${esc(nombrePais(j.pais))}</span>` : '', desde ? `<span>${icono('historia')}En VANTS desde ${desde}</span>` : ''],
    [j.frase ? `<span class="va-fi-frase">${esc(j.frase)}</span>` : ''],
  ].map((l) => l.filter(Boolean).join('')).filter(Boolean);
  return `<div class="va-pf-portada" style="--portada:url('${esc(j.portada || '/ui/venue.webp')}')">
    <div class="va-pf-id">
      <span class="va-pf-foto" data-aro="${aro}"><img alt="" src="${esc(j.foto || '/ui/vants-emblema-v.png')}"></span>
      <div class="va-pf-datos">
        <div class="va-fi-nombre"><h1>${esc(j.nick)}</h1>${insigniasDe(j)}</div>
        ${lineas.map((l) => `<p class="va-pf-linea">${l}</p>`).join('')}
      </div>
    </div>
    <div class="va-pf-acciones">
      ${propia ? `<a class="va-pf-editar" href="#configuracion">${icono('usuario')}Editar perfil</a>` : '<span class="va-pf-relacion" data-relacion></span>'}
      ${direccion ? `<button type="button" class="va-pf-icono" data-compartir="${esc(j.alias)}" aria-label="Compartir perfil" title="Compartir perfil">${icono('compartir')}</button>` : ''}
      <span class="va-pf-redes">${redes(j.redes)}</span>
    </div>
    <p class="va-fi-aviso" role="status"></p>
  </div>`;
}
export const redes = (lista = []) =>
  lista.map((r) => {
    const etiqueta = esc(`${nombreRed(r.red)}: ${r.usuario}`);
    return `<a class="va-pf-icono" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" aria-label="${etiqueta}" title="${etiqueta}">${logoRed(r.red)}</a>`;
  }).join('');

export function activarCabecera(el) {
  const boton = el.querySelector('[data-compartir]');
  if (!boton) return;
  const avisar = (texto) => (el.querySelector('.va-fi-aviso').textContent = texto);
  boton.onclick = async () => {
    const url = 'https://vants.cc/u/' + boton.dataset.compartir;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: el.querySelector('h1').textContent, url });
      await navigator.clipboard.writeText(url);
      avisar('Enlace copiado');
    } catch (e) {
      if (e?.name !== 'AbortError') avisar('No se pudo copiar el enlace');
    }
  };
}

// ── Piezas ──
export const cabeza = (icon, titulo, detalle, accion = '') =>
  `<div class="va-pf-cabeza"><span class="va-pf-sim">${icono(icon)}</span><div><h2>${titulo}</h2><p>${detalle}</p></div>${accion}</div>`;
export const accion = (href, texto) => `<a class="va-pf-accion" href="${href}">${texto}${icono('ir')}</a>`;
const bloque = (nombre, html) => `<section class="va-pf-bloque" data-bloque="${nombre}">${html}</section>`;
const nada = (texto, href, boton) => `<p class="va-pf-vacio">${texto}</p>${href ? `<p><a class="va-btn" href="${href}">${boton}</a></p>` : ''}`;
const titulo = (texto, href = '', boton = 'Ver todo') => `<div class="va-fi-titulo"><h2>${texto}</h2>${href ? `<a href="${href}">${boton}${icono('ir')}</a>` : ''}</div>`;

function filaPartida(p, completa = false) {
  const resultado = p.resultado > 0 ? 'gana' : p.resultado < 0 ? 'pierde' : 'empata';
  const modo = p.origen === 'faceit' ? 'FACEIT' : (MODOS[p.modo] ?? 'VANTS');
  const marcador = p.propias === undefined ? '' : `${p.propias} : ${p.rivales}`;
  const bajas = completa && p.bajas !== undefined ? `<span class="va-fi-kda" title="Bajas, muertes y asistencias">${p.bajas} / ${p.muertes ?? '—'} / ${p.asistencias ?? '—'}</span>` : completa ? '<span class="va-fi-kda"></span>' : '';
  const adr = completa ? `<span class="va-fi-adr">${p.adr !== undefined ? `${numero(p.adr, 1)} <small>ADR</small>` : ''}</span>` : '';
  const leido = { gana: 'Victoria', pierde: 'Derrota', empata: 'Empate' }[resultado];
  return `<li data-resultado="${resultado}"><span class="va-fi-mapa">${dibujoMapa(p.mapa)}</span>
    <div><b>${esc(nombreMapa(p.mapa))} <span class="va-pf-chip">${modo}</span></b><small>${haceCuanto(p.fecha)}</small></div>
    ${bajas}${adr}<span class="va-fi-marcador"><span class="va-rk-oculto">${leido} </span>${marcador}</span></li>`;
}
export const partidas = (lista, tope = 3) => `<ol class="va-fi-partidas">${lista.slice(0, tope).map((p) => filaPartida(p)).join('')}</ol>`;

// El mapa en el que más gana, de los que ha jugado al menos dos veces.
function mejorMapa(mapas) {
  const validos = mapas.filter((m) => m.jugadas >= 2).sort((a, b) => b.ganadas / b.jugadas - a.ganadas / a.jugadas || b.jugadas - a.jugadas);
  return validos[0] ?? mapas[0] ?? null;
}
const nivelFaceit = (n) => `<span class="va-fi-nivel" data-nivel="${n}"><svg viewBox="0 0 40 44" aria-hidden="true"><path d="M20 2 37 12v20L20 42 3 32V12z"/></svg><b>${n}</b></span>`;

function comoJuega(d, propia) {
  const f = d.faceit;
  const mejor = mejorMapa(d.mapas);
  const datos = [
    f?.victorias != null ? `${numero(f.victorias)} % de victorias` : '',
    mejor ? `mejor mapa ${esc(nombreMapa(mejor.mapa))} (${porcentaje(mejor.ganadas, mejor.jugadas)} %)` : '',
  ].filter(Boolean).join(' · ');
  if (!f && !d.partidas.length) {
    return propia
      ? nada('Vincula FACEIT o juega en el buscador y aquí saldrá cómo juegas.', '#configuracion/conexiones?faceit', 'Vincular FACEIT')
      : nada('Aún no hay partidas suyas que enseñar.');
  }
  return `${f?.nivel ? `<p class="va-fi-rango">${nivelFaceit(f.nivel)}<span><b>Nivel ${f.nivel}</b><small>${f.elo ? `${numero(f.elo)} ELO en FACEIT` : 'en FACEIT'}</small></span></p>` : ''}
    ${datos ? `<p class="va-fi-datos">${datos}</p>` : ''}
    ${d.partidas.length ? partidas(d.partidas) : ''}`;
}

// Los de Allstar se ven en su reproductor, que no se carga hasta que se pulsa.
export function clips(lista, { tope = 12 } = {}) {
  const video = (c) =>
    c.fuente === 'allstar'
      ? c.poster ? `<img src="${esc(c.poster)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''
      : `<video preload="none" playsinline${c.poster ? ` poster="${esc(c.poster)}"` : ''} src="${esc(c.video)}"></video>`;
  return `<ul class="va-fi-clips">${lista.slice(0, tope).map((c) => `<li>
    <div class="va-fi-video"${c.fuente === 'allstar' ? ` data-allstar="${esc(c.enlace)}" data-titulo="${esc(c.titulo)}"` : ''}>${video(c)}
      <button type="button" class="va-fi-play" aria-label="Ver ${esc(c.titulo)}">${icono('play')}</button><b>${esc(c.titulo)}</b></div>
    <small>${[c.juego ? esc(nombreJuego(c.juego)) : '', c.fuente === 'allstar' ? 'Allstar' : '', c.fecha ? haceCuanto(c.fecha) : ''].filter(Boolean).join(' · ')}</small></li>`).join('')}</ul>`;
}
// Se ve uno a la vez. Los controles del vídeo salen al darle a ver, para que no tapen el título.
export function activarClips(el) {
  const portadas = new Map(); // los de Allstar que se están viendo y lo que había antes
  el.addEventListener('click', (e) => {
    const boton = e.target.closest('.va-fi-play');
    if (!boton) return;
    const caja = boton.closest('.va-fi-video');
    for (const otro of el.querySelectorAll('.va-fi-viendo video')) otro.pause();
    for (const [otra, portada] of portadas) otra.replaceChildren(...portada);
    portadas.clear();
    if (caja.dataset.allstar) {
      const marco = reproductorAllstar(caja.dataset.allstar, { location: 'userProfile', titulo: caja.dataset.titulo });
      if (!marco) return;
      portadas.set(caja, [...caja.childNodes]);
      caja.replaceChildren(marco);
      return;
    }
    const video = caja.querySelector('video');
    caja.classList.add('va-fi-viendo');
    boton.remove();
    video.controls = true;
    video.play().catch(() => {});
  });
}

// ── Canal ──
function copas(lista, propia) {
  if (!lista.length) {
    return `<div class="va-fi-aviso-copa">${icono('campana')}<div><h2>${propia ? 'Todavía no has organizado copas' : 'Todavía no ha organizado copas'}</h2>
      <p>${propia ? 'Propón un torneo a VANTS: cuando esté aprobado, saldrá aquí con su cuadro y su premio.' : 'Cuando organice un torneo en VANTS lo verás aquí, con su cuadro y su premio.'}</p>
      ${propia ? '<a class="va-btn va-accent" href="#torneos?proponer">Proponer un torneo</a>' : ''}</div></div>`;
  }
  const porDia = new Map();
  for (const c of lista) {
    const dia = c.empieza ? new Date(c.empieza).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '') : 'Sin fecha';
    const titulo = dia.charAt(0).toUpperCase() + dia.slice(1);
    porDia.set(titulo, [...(porDia.get(titulo) ?? []), c]);
  }
  const ESTADO = { upcoming: 'Próximo', ongoing: 'En juego', live: 'En juego', archive: 'Terminado', finished: 'Terminado' };
  return `${titulo(propia ? 'Tus copas' : 'Sus copas')}<div class="va-fi-copas">${[...porDia].map(([dia, suyas]) => `<h3>${esc(dia)} <span>${plural(suyas.length, 'copa', 'copas')}</span></h3>
    <ul>${suyas.map((c) => `<li><a href="#torneos?${esc(c.slug)}"><span class="va-fi-logo">${c.logo ? `<img src="${esc(c.logo)}" alt="" loading="lazy" decoding="async">` : dibujo('copa')}</span>
      <div><b>${esc(c.nombre)}</b><small>${[c.nombreJuego, ESTADO[c.estado], c.plazas ? `${c.plazas} equipos` : ''].filter(Boolean).map(esc).join(' · ')}</small></div>
      ${c.premio ? `<strong>${numero(c.premio.valor)} <small>${esc(c.premio.moneda)}</small></strong>` : ''}${icono('ir')}</a></li>`).join('')}</ul>`).join('')}</div>`;
}

export function canal(d, { propia = false, base = '#perfil' }) {
  const c = d.jugador.creador;
  return `<div class="va-fi-canal">
    <div class="va-fi-ancha">
      <section>${copas(d.copas, propia)}</section>
      <section>${titulo('Clips', d.clips.length ? (propia ? '#cs2/clips/manage' : `${base}/highlights`) : '')}
        ${d.clips.length ? clips(d.clips, { tope: 3 }) : propia ? nada('Todavía no tienes clips.', '#cs2/clips', 'Ver highlights') : nada('Todavía no tiene clips.')}</section>
    </div>
    <div class="va-fi-lado">
      ${c ? `<section class="va-fi-emite"><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${logoRed(c.red)}<b>${propia ? 'Tu canal de' : 'Emite en'} ${nombreRed(c.red)}</b><span>Ver canal${icono('ir')}</span></a></section>` : ''}
      <section class="va-fi-juego">${titulo(propia ? 'Cómo juegas' : 'Cómo juega', `${base}/analisis`)}${comoJuega(d, propia)}</section>
    </div></div>`;
}

// ── Resumen ──
export function sello(d, propia) {
  const total = d.mapas.reduce((s, m) => s + m.jugadas, 0);
  if (!total) return propia ? nada('Juega en el buscador de VANTS o vincula FACEIT para descubrir tu sello.', '#cs2/play', 'Jugar') : nada('Aún no ha jugado lo bastante para tener sello.');
  const mas = (pares) => pares.sort((a, b) => b[1] - a[1])[0] ?? null;
  const modos = new Map();
  for (const p of d.partidas) {
    const m = p.origen === 'faceit' ? 'FACEIT 5v5' : (MODOS[p.modo] ?? 'VANTS');
    modos.set(m, (modos.get(m) ?? 0) + 1);
  }
  const semana = Array(7).fill(0);
  for (const [dia, n] of Object.entries(d.dias)) semana[new Date(dia + 'T12:00:00Z').getUTCDay()] += n;
  const tarjeta = (icon, nombre, par, de) => {
    if (!par?.[1] || !de) return '';
    const p = porcentaje(par[1], de);
    return `<li><span class="va-pf-anillo" style="--p:${p}"><b>${p} %</b></span><small>${icono(icon)}${nombre}</small><strong>${esc(par[0])}</strong><span>${plural(par[1], 'partida', 'partidas')}</span></li>`;
  };
  return `<ul class="va-pf-sello">${[
    tarjeta('mundo', 'Mapa', [nombreMapa(d.mapas[0].mapa), d.mapas[0].jugadas], total),
    tarjeta('grupo', 'Modo', mas([...modos]), d.partidas.length),
    tarjeta('historia', 'Día', mas(semana.map((n, i) => [DIAS[i], n])), semana.reduce((s, n) => s + n, 0)),
  ].join('')}</ul>`;
}

const claveDia = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
export const enElAnio = (dias) => {
  const desde = claveDia(new Date(Date.now() - 365 * 86400000));
  return Object.entries(dias).reduce((s, [dia, n]) => s + (dia >= desde ? n : 0), 0);
};
export function actividad(dias) {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  // La rejilla empieza el lunes de hace 52 semanas: 53 columnas de lunes a domingo.
  const inicio = new Date(hoy);
  inicio.setDate(inicio.getDate() - ((inicio.getDay() + 6) % 7) - (SEMANAS - 1) * 7);
  const maximo = Math.max(1, ...Object.values(dias));
  let celdas = '';
  let meses = '';
  let mesAnterior = -1;
  for (let s = 0; s < SEMANAS; s++) {
    const lunes = new Date(inicio);
    lunes.setDate(inicio.getDate() + s * 7);
    if (lunes.getMonth() !== mesAnterior) {
      meses += `<span style="grid-column:${s + 1}">${lunes.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}</span>`;
      mesAnterior = lunes.getMonth();
    }
    for (let i = 0; i < 7; i++) {
      const dia = new Date(lunes);
      dia.setDate(lunes.getDate() + i);
      const n = dias[claveDia(dia)] ?? 0;
      const nivel = n ? Math.min(4, Math.ceil((n / maximo) * 4)) : 0;
      const texto = `${plural(n, 'partida', 'partidas')} el ${dia.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;
      celdas += `<i class="va-pf-dia" data-n="${n}" data-nivel="${nivel}"${dia > hoy ? ' data-futuro' : ''} title="${texto}"></i>`;
    }
  }
  return `<div class="va-pf-calendario" role="img" aria-label="${plural(enElAnio(dias), 'partida', 'partidas')} en los últimos 12 meses">
      <div class="va-pf-meses">${meses}</div>
      <div class="va-pf-semana"><span>lun</span><span></span><span>mié</span><span></span><span>vie</span><span></span><span>dom</span></div>
      <div class="va-pf-dias">${celdas}</div>
    </div>
    <p class="va-pf-leyenda">Menos <i data-nivel="0"></i><i data-nivel="1"></i><i data-nivel="2"></i><i data-nivel="3"></i><i data-nivel="4"></i> Más</p>`;
}

const equipos = (lista) => (lista.length
  ? `<ul class="va-pf-equipos">${lista.map((e) => `<li><span class="va-pf-escudo">${e.logo ? `<img src="${esc(e.logo)}" alt="" loading="lazy" decoding="async">` : esc(e.nombre.charAt(0).toUpperCase())}</span>
    <div><b>${esc(e.nombre)}</b><p>${e.juego ? `<span class="va-pf-chip">${esc(nombreJuego(e.juego))}</span>` : ''}</p></div>${e.rol ? `<span class="va-pf-rol"${/capit/i.test(e.rol) ? ' data-rol="capitan"' : ''}>${esc(e.rol)}</span>` : ''}</li>`).join('')}</ul>`
  : nada('No está en ningún equipo de VANTS.'));

// El Resumen que ven los demás. El tuyo, con tus créditos y tu cuenta, está en perfil.js.
export function resumen(d, { base }) {
  return `<div class="va-pf"><div class="va-pf-cols">
    <div class="va-pf-principal">
      ${bloque('sello', cabeza('chispa', 'Su sello', 'El mapa, el modo y el día en los que más juega.') + sello(d, false))}
      ${bloque('actividad', cabeza('datos', 'Su año en VANTS', `${plural(enElAnio(d.dias), 'partida', 'partidas')} en los últimos 12 meses`) + actividad(d.dias))}
      ${bloque('jugadas', cabeza('clips', 'Sus mejores jugadas', 'Sus últimos clips en VANTS.', d.clips.length ? accion(`${base}/highlights`, 'Ver todas') : '') + (d.clips.length ? clips(d.clips, { tope: 3 }) : nada('Todavía no ha subido jugadas.')))}
    </div>
    <div class="va-pf-lateral">
      ${bloque('juego', cabeza('datos', 'Cómo juega', 'Su nivel y sus últimas partidas.', accion(`${base}/historial`, 'Historial')) + comoJuega(d, false))}
      ${bloque('equipos', cabeza('grupo', 'Sus equipos', 'Los equipos de VANTS en los que juega.') + equipos(d.equipos))}
    </div></div></div>`;
}

// ── Análisis ──
export function analisis(d, { propia = false }) {
  const f = d.faceit;
  const t = d.totales;
  const jugadas = d.mapas.reduce((s, m) => s + m.jugadas, 0);
  if (!f && !Object.keys(t).length && !jugadas) {
    return `<div class="va-fi-analisis">${vacio('datos', 'Sin partidas que analizar', propia ? 'Vincula FACEIT o juega en el buscador de VANTS.' : 'Aún no hay partidas suyas en VANTS ni en FACEIT.')}
      ${propia ? '<p class="va-pf-entrar"><a class="va-btn va-accent" href="#configuracion/conexiones?faceit">Vincular FACEIT</a></p>' : ''}</div>`;
  }
  const con = d.partidas.filter((p) => p.bajas !== undefined).slice(0, 20);
  const media = (clave) => (con.length ? con.reduce((s, p) => s + (p[clave] ?? 0), 0) / con.length : null);
  const cifra = (nombre, valor, nota = '') => (valor === null || valor === undefined || valor === '' ? '' : `<div><dt>${nombre}</dt><dd>${valor}</dd>${nota ? `<small>${nota}</small>` : ''}</div>`);
  const forma = d.partidas.slice(0, 20);
  const ganadas = forma.filter((p) => p.resultado > 0).length;
  const kd = f?.kd ?? t.kd;
  return `<div class="va-fi-analisis">
    <section class="va-pf-bloque">${cabeza('datos', 'Rendimiento', `Lo que ${propia ? 'llevas' : 'lleva'} jugado ${f ? 'en FACEIT y ' : ''}en VANTS.`, f ? `<a class="va-pf-accion" href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">Ver en FACEIT${icono('ir')}</a>` : '')}
      <div class="va-fi-rendimiento">${f?.nivel ? `<div class="va-fi-grande">${nivelFaceit(f.nivel)}<b>${numero(f.elo)}</b><small>ELO</small></div>` : ''}
      <dl class="va-fi-cifras">
        ${cifra('Partidas', numero(f?.partidas ?? t.partidas ?? jugadas))}
        ${cifra('Victorias', f?.victorias != null ? `${numero(f.victorias)} %` : t.partidas ? `${porcentaje(t.victorias ?? 0, t.partidas)} %` : null)}
        ${cifra('K/D', kd ? numero(kd, 2) : null)}
        ${cifra('ADR', t.adr ? numero(t.adr, 1) : null, 'daño por ronda')}
        ${cifra('A la cabeza', t.cabezaMedia ? `${numero(t.cabezaMedia)} %` : null, 'de las bajas')}
        ${cifra('Mejor racha', t.racha ? plural(t.racha, 'victoria', 'victorias') : null)}
      </dl></div></section>
    ${forma.length ? `<section class="va-pf-bloque">${cabeza('historia', propia ? 'Tu forma' : 'Su forma', `${plural(ganadas, 'victoria', 'victorias')} en las últimas ${numero(forma.length)}${con.length ? ` · ${numero(media('bajas'), 1)} bajas de media · ${numero(media('adr'), 1)} ADR` : ''}`)}
      <ol class="va-fi-forma">${[...forma].reverse().map((p) => `<li data-resultado="${p.resultado > 0 ? 'gana' : p.resultado < 0 ? 'pierde' : 'empata'}" title="${esc(nombreMapa(p.mapa))} ${p.propias ?? ''}${p.propias === undefined ? '' : ' : '}${p.rivales ?? ''}"></li>`).join('')}</ol></section>` : ''}
    ${d.mapas.length ? `<section class="va-pf-bloque">${cabeza('mundo', 'Mapas', 'Las partidas que VANTS ha visto en cada uno.')}
      <ul class="va-fi-mapas">${d.mapas.map((m) => `<li><span class="va-fi-mapa">${dibujoMapa(m.mapa)}</span><b>${esc(nombreMapa(m.mapa))}</b><small>${plural(m.jugadas, 'partida', 'partidas')}</small>
        <span class="va-lg-barra"><i style="width:${porcentaje(m.ganadas, m.jugadas)}%"></i></span><strong>${porcentaje(m.ganadas, m.jugadas)} %</strong></li>`).join('')}</ul></section>` : ''}
    ${t.bajas ? `<section class="va-pf-bloque">${cabeza('chispa', 'Jugadas', propia ? 'Los totales de tu carrera en FACEIT.' : 'Los totales de su carrera en FACEIT.')}
      <dl class="va-fi-cifras">${[['Bajas', t.bajas], ['A la cabeza', t.cabezas], ['Asistencias', t.asistencias], ['MVP', t.mvps], ['Dobles', t.dobles], ['Triples', t.triples], ['Cuádruples', t.cuatros], ['Aces', t.aces], ['1 contra 1', t.unoContraUno], ['1 contra 2', t.unoContraDos], ['Primeras bajas', t.entradas], ['Récord de bajas', t.maxBajas]]
        .map(([n, v]) => (v ? cifra(n, numero(v)) : '')).join('')}</dl></section>` : ''}
  </div>`;
}

// ── Historial y Highlights ──
export function historial(d, { propia = false }) {
  if (!d.partidas.length) {
    return `<div>${vacio('historia', 'Sin partidas', propia ? 'Aquí saldrán las que juegues en el buscador de VANTS y en FACEIT.' : 'Aún no hay partidas suyas en VANTS ni en FACEIT.')}</div>`;
  }
  return `<section class="va-pf-bloque va-fi-historial">${cabeza('historia', propia ? 'Tus últimas partidas' : 'Sus últimas partidas', 'Las del buscador de VANTS y las de FACEIT, de la más nueva a la más vieja.')}
    <ol class="va-fi-partidas">${d.partidas.map((p) => filaPartida(p, true)).join('')}</ol></section>`;
}
export const highlights = (d) =>
  d.clips.length ? clips(d.clips) : `<div>${vacio('clips', 'Sin jugadas', 'Todavía no ha subido ninguna a VANTS.')}</div>`;
