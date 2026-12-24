// El perfil de un jugador, con la forma del de la web de referencia: la cabecera con su portada, el Canal, el Resumen y los
// clips. Análisis está en ficha-analisis.js, e Historial y Highlights, en ficha-historial.js. Lo usan el tuyo (perfil.js) y el
// que ve cualquiera en #u/<dirección> (jugador.js). Todo son funciones que dan HTML a partir de la respuesta de
// /api/arena/ficha o /api/arena/jugador/<dirección> (src/fichas.js). `propia` es que lo mira su dueño: cambia cómo se le habla,
// qué se le ofrece cuando algo está vacío y, en el Resumen, añade lo que solo ve él.
import { reproductorAllstar } from './allstar.js';
import { esc, icono } from './base.js';
import { creditosDe, filasDeCuenta } from './creditos.js';
import {
  accion, anillo, barra, bloque, cabeza, cara, haceCuanto, hueco, imagenMapa, mapasJuntos, mesYAnio, MODOS, modoDe, nada, nivel, nombreMapa, numero,
  plural, porcentaje, suma, titulo, verMas,
} from './ficha-piezas.js';
import { nombreJuego } from './juegos.js';
import { logrosMejores } from './logros.js';
import { bandera, nombrePais } from './paises.js';
import { logoRed, nombreRed } from './redes.js';

const SEMANAS = 53;
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const PLANES = { pro: 'Plan PRO', creator: 'Plan CREATOR', socio: 'Socio VANTS' };
const COPAS = 10; // las que salen antes de «Ver más»
const AMIGOS = 6;
const REDES_MOVIL = 2; // en el móvil caben estas y «compartir»; las demás salen con +N

// ── Cabecera ──
const insignia = (clase, trazo, nombre, texto) =>
  `<span class="va-fi-insignia" data-insignia="${clase}" role="img" aria-label="${nombre}" tabindex="0">${trazo}<span class="va-fi-pista" aria-hidden="true">${texto}</span></span>`;
const ROSETA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.5l2.6 2 3.3-.3 1 3.1 2.8 1.7-1 3.1 1 3.1-2.8 1.7-1 3.1-3.3-.3-2.6 2-2.6-2-3.3.3-1-3.1-2.8-1.7 1-3.1-1-3.1 2.8-1.7 1-3.1 3.3.3z"/><path fill="#fff" d="M10 8.2v6l5-3z"/></svg>';
const HEXAGONO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#14100a" stroke="currentColor" stroke-width="1.6" d="M12 1.8 21 7v10l-9 5.2L3 17V7z"/><path fill="currentColor" d="M7 7.5h3.2l1.8 6 1.8-6H17l-3.6 9.5h-2.8z"/></svg>';

export const insigniasDe = (j) =>
  [
    j.creador ? insignia('creador', ROSETA, 'Creador verificado', 'Creador verificado: ha vinculado el canal en el que emite.') : '',
    j.fundador ? insignia('fundador', HEXAGONO, 'Fundador de VANTS', 'Fundador de VANTS.') : j.plan ? insignia('plan', HEXAGONO, PLANES[j.plan], `Tiene ${PLANES[j.plan]}.`) : '',
  ].join('');
const red = (r) => {
  const etiqueta = esc(`${nombreRed(r.red)}: ${r.usuario}`);
  return `<a class="va-pf-icono" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" aria-label="${etiqueta}" title="${etiqueta}">${logoRed(r.red, { plano: true })}</a>`;
};
export function cabecera(j, { propia = false } = {}) {
  const direccion = j.alias ? `vants.cc/u/${j.alias}` : '';
  const desde = j.desde ? mesYAnio(j.desde) : '';
  const redes = j.redes ?? [];
  const lineas = [
    ['va-pf-direccion', j.creador ? '<b>Creador verificado</b>' : '', direccion ? `<span>${esc(direccion)}</span>` : ''],
    ['va-pf-lugar', j.pais ? `<span>${bandera(j.pais)}${esc(nombrePais(j.pais))}</span>` : '', desde ? `<span>${icono('reloj')}Miembro desde ${desde}</span>` : '', '<span class="va-fi-seguidores" hidden></span>'],
    ['va-pf-frase', j.frase ? `<span class="va-fi-frase">${esc(j.frase)}</span>` : ''],
  ].map(([clase, ...l]) => [clase, l.join('')]).filter(([, l]) => l);
  return `<div class="va-pf-portada" style="--portada:url('${esc(j.portada || '/ui/venue.webp')}')">
    <span class="va-pf-foto" data-aro="${j.fundador || j.plan ? 'oro' : 'lima'}"><img alt="" src="${esc(j.foto || '/ui/vants-emblema-v.png')}"></span>
    <div class="va-pf-datos">
      <div class="va-fi-nombre"><h1>${esc(j.nick)}</h1>${insigniasDe(j)}</div>
      ${lineas.map(([clase, l]) => `<p class="va-pf-linea ${clase}">${l}</p>`).join('')}
    </div>
    <div class="va-pf-acciones">
      ${propia ? `<a class="va-pf-editar" href="#configuracion">${icono('usuario')}Editar perfil</a>` : '<span class="va-pf-relacion" data-relacion></span>'}
      <span class="va-pf-redes">${redes.slice(0, 1).map(red).join('')}${
        direccion ? `<button type="button" class="va-pf-icono" data-compartir="${esc(j.alias)}" aria-label="Compartir perfil" title="Compartir perfil">${icono('compartir')}</button>` : ''
      }${redes.slice(1).map(red).join('')}${redes.length > REDES_MOVIL ? `<button type="button" class="va-pf-icono va-pf-mas-redes" aria-label="Ver sus demás redes">+${redes.length - REDES_MOVIL}</button>` : ''}</span>
    </div>
    <p class="va-fi-aviso" role="status"></p>
  </div>`;
}
export const cabeceraHueco = `<div class="va-pf-portada va-pf-esperando"><span class="va-pf-foto"><i class="va-fi-hueco"></i></span>
  <div class="va-pf-datos"><h1 class="va-rk-oculto">Perfil</h1>${hueco(30)}${hueco(14)}${hueco(14)}</div><p class="va-rk-oculto" role="status">Cargando el perfil…</p></div>`;

export function activarCabecera(el) {
  const portada = el.querySelector('.va-pf-portada');
  const mas = portada.querySelector('.va-pf-mas-redes');
  if (mas) mas.onclick = () => portada.classList.add('va-pf-todas');
  const boton = portada.querySelector('[data-compartir]');
  if (!boton) return;
  const avisar = (texto) => (portada.querySelector('.va-fi-aviso').textContent = texto);
  boton.onclick = async () => {
    const url = 'https://vants.cc/u/' + boton.dataset.compartir;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: portada.querySelector('h1').textContent, url });
      await navigator.clipboard.writeText(url);
      avisar('Enlace copiado');
    } catch (e) {
      if (e?.name !== 'AbortError') avisar('No se pudo copiar el enlace');
    }
  };
}

// ── Partidas ── Con una raya al lado (`barra`) o en una línea de tiempo (`linea`).
export const resultadoDe = (p) => (p.resultado > 0 ? 'gana' : p.resultado < 0 ? 'pierde' : 'empata');
const LEIDO = { gana: 'Victoria', pierde: 'Derrota', empata: 'Empate' };
const filaPartida = (p) => `<li data-resultado="${resultadoDe(p)}"><span class="va-fi-mini">${imagenMapa(p.mapa)}</span>
    <div><b>${esc(nombreMapa(p.mapa))} <span class="va-pf-chip">${MODOS[modoDe(p)] ?? 'VANTS'}</span></b><small>${haceCuanto(p.fecha)}${p.propias === undefined ? '' : ` · ${p.propias} : ${p.rivales}`}</small></div>
    <span class="va-rk-oculto">${LEIDO[resultadoDe(p)]}</span></li>`;
const partidas = (lista, tope) => `<ol class="va-fi-partidas" data-forma="barra">${lista.slice(0, tope).map(filaPartida).join('')}</ol>`;
function lineaDePartidas(lista, tope) {
  let antes = '';
  const filas = lista.slice(0, tope).map((p) => {
    const horas = (Date.now() - Date.parse(p.fecha)) / 3600000;
    const tramo = horas < 24 ? 'Hoy' : horas < 24 * 7 ? 'Esta semana' : 'Anteriores';
    const raya = tramo === antes ? '' : `<li class="va-fi-tramo"><span>${tramo}</span></li>`;
    antes = tramo;
    return raya + filaPartida(p);
  });
  return `<ol class="va-fi-partidas" data-forma="linea">${filas.join('')}</ol>`;
}

// El mapa en el que más gana, de los que ha jugado al menos dos veces.
function mejorMapa(d) {
  const mapas = mapasJuntos(d.mapas);
  return mapas.filter((m) => m.jugadas >= 2).sort((a, b) => b.ganadas / b.jugadas - a.ganadas / a.jugadas || b.jugadas - a.jugadas)[0] ?? mapas[0] ?? null;
}
// Lo que lleva jugado: lo de FACEIT si está vinculado; si no, lo que VANTS ha visto.
export function carreraDe(d) {
  const f = d.faceit;
  const t = d.totales;
  const jugadas = f?.partidas ?? t.partidas ?? suma(d.mapas, 'jugadas');
  const ganadas = t.victorias ?? (f?.victorias != null ? Math.round((jugadas * f.victorias) / 100) : suma(d.mapas, 'ganadas'));
  return { jugadas, ganadas: Math.min(ganadas, jugadas), porciento: f?.victorias ?? porcentaje(ganadas, jugadas) };
}

// ── Clips ── En fila (`mini`), de pie (`vertical`) o grandes (`ancha`). Los de Allstar se ven en su reproductor, que no se
// carga hasta que se pulsa.
const deAntes = (c) => (c.fecha ? haceCuanto(c.fecha) : '');
export function clips(lista, { forma = 'mini', tope = 12, jugador, faceit } = {}) {
  const video = (c) =>
    c.fuente === 'allstar'
      ? c.poster ? `<img src="${esc(c.poster)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''
      : `<video preload="none" playsinline${c.poster ? ` poster="${esc(c.poster)}"` : ''} src="${esc(c.video)}"></video>`;
  const autor = (n = '') => `<span class="va-fi-autor">${cara(jugador.foto, jugador.nick)}${n}<span>${esc(jugador.nick)}</span></span>`;
  const donde = (c) => [c.juego ? esc(nombreJuego(c.juego)) : '', c.fuente === 'allstar' ? 'Allstar' : '', deAntes(c)].filter(Boolean).join(' · ');
  return `<ul class="va-fi-clips" data-forma="${forma}">${lista.slice(0, tope).map((c) => `<li>
    <div class="va-fi-video"${c.fuente === 'allstar' ? ` data-allstar="${esc(c.enlace)}" data-titulo="${esc(c.titulo)}"` : ''}>${video(c)}
      ${forma === 'mini' ? '' : `<span class="va-fi-marca">${icono('clips')}<span>Highlight</span></span>${c.fecha ? `<time>${deAntes(c)}</time>` : ''}`}
      ${forma === 'vertical' ? '<span class="va-fi-sello" aria-hidden="true">VANTS</span>' : ''}
      <button type="button" class="va-fi-play" aria-label="Ver ${esc(c.titulo)}">${icono('play')}</button>
      <div class="va-fi-pie"><strong>${esc(c.titulo)}</strong>${forma === 'mini' ? '' : autor(faceit?.nivel ? nivel(faceit.nivel) : '')}</div></div>
    ${forma === 'mini' ? `<div class="va-fi-debajo">${cara(jugador.foto, jugador.nick)}<div><span>${esc(jugador.nick)}</span><small>${donde(c)}</small></div></div>` : forma === 'ancha' ? `<small>${donde(c)}</small>` : ''}</li>`).join('')}</ul>`;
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

// Lo que se dice cuando una lista está vacía. Si es que un servicio no ha contestado nunca, no se dice que no haya nada.
const vacia = (d, html) => (d.sinRespuesta ? nada('No se ha podido leer ahora mismo. Vuelve a abrir el perfil en un momento.') : html);

// ── Canal ──
const ESTADO = { upcoming: 'Próxima', ongoing: 'En juego', live: 'En juego' };
function copas(d, { propia, estado }) {
  const lista = d.copas;
  if (!lista.length) {
    return titulo(propia ? 'Tus copas' : 'Sus copas') + vacia(d, `<div class="va-fi-aviso-copa">${icono('trofeo')}<div><h3>${propia ? 'Todavía no has organizado copas' : 'Todavía no ha organizado copas'}</h3>
      <p>${propia ? 'Propón un torneo a VANTS: cuando esté aprobado, saldrá aquí con su campeón y su premio.' : 'Cuando organice un torneo en VANTS lo verás aquí, con su campeón y su premio.'}</p>
      ${propia ? '<a class="va-btn va-accent" href="#torneos?proponer">Proponer un torneo</a>' : ''}</div></div>`);
  }
  const visibles = estado.copas ? lista : lista.slice(0, COPAS);
  const porDia = Map.groupBy(visibles, (c) => (c.empieza ? new Date(c.empieza).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' }).replace(/[.,]/g, '') : 'Sin fecha'));
  return `${titulo(propia ? 'Tus copas' : 'Sus copas')}<div class="va-fi-copas">${[...porDia].map(([dia, suyas]) => `<h3>${esc(dia)} <span>${plural(suyas.length, 'copa', 'copas')}</span></h3>
    <ul>${suyas.map((c) => `<li><a href="#torneos?${esc(c.slug)}"><span class="va-fi-logo">${c.logo ? `<img src="${esc(c.logo)}" alt="" loading="lazy" decoding="async">` : icono('trofeo')}</span>
      <div><b>${esc(c.nombre)}</b><small>${icono('grupo')}${[c.nombreJuego, c.plazas ? `${c.plazas} equipos` : '', ESTADO[c.estado]].filter(Boolean).map(esc).join(' · ')}</small></div>
      <span class="va-fi-campeon">${c.campeon ? `${icono('trofeo')}${cara(null, c.campeon)}<span><span class="va-rk-oculto">Campeón: </span>${esc(c.campeon)}</span>` : ''}</span>
      ${c.premio ? `<strong>${numero(c.premio.valor, 2)} <small>${esc(c.premio.moneda)}</small></strong>` : ''}${icono('punta')}</a></li>`).join('')}</ul>`).join('')}</div>
    ${visibles.length < lista.length ? verMas('copas', 'Ver más') : ''}`;
}
function elCreador(o, copasSuyas) {
  const primera = copasSuyas.at(-1)?.empieza;
  const cifra = (valor, nombre, nota) => `<div><dt>${nombre}</dt><dd>${valor}</dd>${nota ? `<small>${nota}</small>` : ''}</div>`;
  return `<h2 class="va-fi-menor">El creador${primera ? ` · Desde ${mesYAnio(primera, 'short')}` : ''}</h2><dl class="va-fi-creador">
    ${cifra(numero(o.copas), o.copas === 1 ? 'Copa' : 'Copas', o.ultima ? `Última ${haceCuanto(o.ultima)}` : '')}
    ${o.equipos ? cifra(numero(o.equipos), 'Equipos', o.repiten ? `${o.repiten} % repite` : '') : ''}
    ${(o.repartido ?? []).map((r) => cifra(numero(r.valor, 2), `${esc(r.moneda)} repartidos`, `a ${plural(o.ganadores, 'ganador', 'ganadores')}`)).join('')}</dl>`;
}
const salon = (lista) => `${titulo('Salón de la fama')}<ol class="va-fi-salon">${lista.map((c, i) => `<li><span>${i + 1}.º</span>${cara(null, c.nombre)}<div><b>${esc(c.nombre)}</b><small>${plural(c.copas, 'copa', 'copas')}</small></div></li>`).join('')}</ol>`;
function comoJuega(d, propia) {
  const f = d.faceit;
  if (!f && !d.partidas.length) {
    return vacia(d, propia
      ? nada('Vincula FACEIT o juega en el buscador y aquí saldrá cómo juegas.', '#configuracion/conexiones?faceit', 'Vincular FACEIT')
      : nada('Aún no hay partidas suyas que enseñar.'));
  }
  const mejor = mejorMapa(d);
  const c = carreraDe(d);
  return `${f?.nivel ? `<p class="va-fi-rango">${nivel(f.nivel)}<span>Nivel ${f.nivel}${f.elo ? ` · ${numero(f.elo)} ELO` : ' · FACEIT'}</span></p>` : ''}
    ${c.jugadas ? `<p class="va-fi-datos">${numero(c.porciento)} % de victorias${mejor ? ` · mejor mapa ${esc(nombreMapa(mejor.mapa))} (${porcentaje(mejor.ganadas, mejor.jugadas)} %)` : ''}</p>` : ''}
    ${d.partidas.length ? partidas(d.partidas, 3) : ''}`;
}

export function canal(d, { propia = false, base = '#perfil', estado = {} }) {
  if (!d) return `<div class="va-fi-canal"><div class="va-fi-ancha">${bloque('copas', hueco(24) + hueco(62).repeat(3))}</div><div class="va-fi-lado">${bloque('juego', hueco(24) + hueco(48).repeat(3))}</div></div>`;
  const c = d.jugador.creador;
  const o = d.organizador;
  return `<div class="va-fi-canal">
    <div class="va-fi-lado">
      ${o ? bloque('creador', elCreador(o, d.copas)) : ''}
      ${c ? bloque('emite', `<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${logoRed(c.red, { plano: true })}<b>${propia ? 'Transmites' : 'Transmite'} en ${nombreRed(c.red)}</b><span>Abrir ${icono('fuera')}</span></a>`, 'va-fi-emite') : ''}
      ${o?.salon?.length ? bloque('salon', salon(o.salon)) : ''}
      ${bloque('juego', titulo(propia ? 'Tu juego' : 'Su juego', `${base}/analisis`) + comoJuega(d, propia), 'va-fi-juego')}
    </div>
    <div class="va-fi-ancha">
      ${bloque('copas', copas(d, { propia, estado }))}
      ${bloque('clips', titulo('Clips', d.clips.length ? `${base}/highlights` : '') + (d.clips.length ? clips(d.clips, { tope: 3, jugador: d.jugador }) : vacia(d, propia ? nada('Todavía no tienes clips.', '#cs2/clips', 'Ver highlights') : nada('Todavía no tiene clips.'))))}
    </div></div>`;
}

// ── Resumen ──
function sello(d, propia) {
  const total = suma(d.mapas, 'jugadas');
  if (!total) return vacia(d, propia ? nada('Juega en el buscador de VANTS o vincula FACEIT para descubrir tu sello.', '#cs2/play', 'Jugar') : nada('Aún no ha jugado lo bastante para tener sello.'));
  // Lo más jugado de cada cosa, con lo que gana: { nombre → [jugadas, ganadas] }.
  const mas = (pares) => {
    const cuenta = new Map();
    for (const [nombre, jugadas, ganadas] of pares) {
      const [j, g] = cuenta.get(nombre) ?? [0, 0];
      cuenta.set(nombre, [j + jugadas, g + ganadas]);
    }
    return [...cuenta].sort((a, b) => b[1][0] - a[1][0])[0] ?? null;
  };
  const tarjeta = (icon, nombre, par) =>
    par ? `<li>${anillo(porcentaje(par[1][1], par[1][0]))}<small>${icono(icon)}${nombre}</small><strong>${esc(par[0])}</strong><span>${plural(par[1][0], 'partida', 'partidas')}</span></li>` : '';
  // El día, en hora de Venezuela, como la actividad.
  const dia = (p) => DIAS[new Date(Date.parse(p.fecha) - 4 * 3600000).getUTCDay()];
  const cabezas = d.totales.cabezaMedia;
  return `<ul class="va-pf-sello">
    ${tarjeta('mapa', 'Mapa', mas(d.mapas.map((m) => [nombreMapa(m.mapa), m.jugadas, m.ganadas])))}
    ${tarjeta('espadas', 'Modo', mas(d.mapas.map((m) => [m.modo === 'faceit' ? 'FACEIT 5v5' : (MODOS[m.modo] ?? 'VANTS'), m.jugadas, m.ganadas])))}
    ${tarjeta('calendario', 'Día', mas(d.partidas.map((p) => [dia(p), 1, p.resultado > 0 ? 1 : 0])))}
    ${cabezas ? `<li>${anillo(Math.round(cabezas))}<small>${icono('diana')}Puntería</small><strong>A la cabeza</strong><span>de sus bajas</span></li>` : ''}</ul>`;
}

const claveDia = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
const enElAnio = (dias) => {
  const desde = claveDia(new Date(Date.now() - 365 * 86400000));
  return Object.entries(dias).reduce((s, [dia, n]) => s + (dia >= desde ? n : 0), 0);
};
function actividad(dias) {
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
      const tono = n ? Math.min(4, Math.ceil((n / maximo) * 4)) : 0;
      const texto = `${plural(n, 'partida', 'partidas')} el ${dia.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;
      celdas += `<i class="va-pf-dia" data-n="${n}" data-nivel="${tono}"${dia > hoy ? ' data-futuro' : ''} title="${texto}"></i>`;
    }
  }
  return `<div class="va-pf-calendario" role="img" aria-label="${plural(enElAnio(dias), 'partida', 'partidas')} en los últimos 12 meses"><div>
      <div class="va-pf-meses">${meses}</div>
      <div class="va-pf-dias">${celdas}</div></div>
    </div>
    <p class="va-pf-leyenda">Menos <i data-nivel="0"></i><i data-nivel="1"></i><i data-nivel="2"></i><i data-nivel="3"></i><i data-nivel="4"></i> Más</p>`;
}

const equipos = (lista) => `<ul class="va-pf-equipos">${lista.map((e) => {
  const capitan = /capit|fundador|owner|ceo|dueñ/i.test(e.rol ?? '');
  return `<li><span class="va-pf-escudo">${e.logo ? `<img src="${esc(e.logo)}" alt="" loading="lazy" decoding="async">` : esc(e.nombre.charAt(0).toUpperCase())}</span>
    <div><b>${esc(e.nombre)}</b><p>${e.tag ? `<span class="va-pf-tag"><span>${esc(e.tag)}</span></span>` : ''}${(e.paises ?? []).slice(0, 4).map((p) => bandera(p)).join('')}${
      e.miembros ? `<small>${icono('grupo')}${e.miembros} / 10</small>` : ''}${e.juego ? `<small>${esc(nombreJuego(e.juego))}</small>` : ''}</p></div>
    ${e.rol ? `<span class="va-pf-rol"${capitan ? ' data-rol="capitan"' : ''}>${capitan ? icono('corona') : ''}${esc(e.rol)}</span>` : ''}</li>`;
}).join('')}</ul>`;
const amigos = ({ lista }, estado) => `<ul class="va-pf-amigos">${lista.slice(0, estado.amigos ? lista.length : AMIGOS).map((a) => `<li><a href="#u/${esc(a.alias ?? a.pid)}">${cara(a.foto, a.nick)}${nivel(a.nivel)}<b>${esc(a.nick)}</b>${icono('punta')}</a></li>`).join('')}</ul>
  ${!estado.amigos && lista.length > AMIGOS ? verMas('amigos', 'Ver más') : ''}`;

function rango(d, propia) {
  const f = d.faceit;
  const c = carreraDe(d);
  if (!f && !c.jugadas) {
    return vacia(d, propia ? nada('Vincula FACEIT y aquí saldrá tu nivel.', '#configuracion/conexiones?faceit', 'Vincular FACEIT') : nada('Aún no tiene rango.'));
  }
  const mejor = Math.max(d.totales.elo ?? 0, f?.elo ?? 0);
  const cifra = (icon, nombre, valor, nota = '') => `<div><dt>${icono(icon)}${nombre}</dt><dd>${valor}</dd>${nota}</div>`;
  return `<div class="va-fi-mirango"><div>${nivel(f?.nivel)}<b>${f?.nivel ? `Nivel ${f.nivel}` : 'Sin nivel'}</b></div><dl>
    ${cifra('espadas', 'Partidas', numero(c.jugadas))}
    ${cifra('trofeo', 'Victorias', numero(c.ganadas), `<small>${plural(c.jugadas - c.ganadas, 'derrota', 'derrotas')}</small>`)}
    ${cifra('ciento', '% victorias', `${numero(c.porciento)} %`, barra(c.porciento))}
    ${mejor ? cifra('sube', 'Mejor ELO', numero(mejor), `<small>Ahora ${numero(f?.elo ?? mejor)}</small>`) : cifra('sube', 'Mejor racha', numero(d.totales.racha ?? 0), '<small>victorias seguidas</small>')}</dl></div>`;
}
// Su Fortnite: el rango de la temporada en cada modo, con lo que lleva hacia la siguiente división, y sus cifras de siempre.
function fortnite(f, propia) {
  if (!f) return nada('Vincula Epic Games y aquí saldrán tu rango y tus estadísticas.', '#configuracion/conexiones?epic', 'Vincular Epic Games');
  if (f.oculto) {
    return nada(propia ? 'Fortnite no deja ver tus estadísticas. Actívalas en el juego, en Ajustes › Cuenta y privacidad › Mostrar estadísticas del juego.' : 'No tiene estadísticas de Fortnite a la vista.');
  }
  if (!f.rangos && !f.cifras) return nada('No se ha podido leer ahora mismo. Vuelve a abrir el perfil en un momento.');
  const modo = (r) => {
    const notas = [r.progreso === undefined ? '' : `${r.progreso} % hacia la siguiente división`, r.mejor ? `Mejor: ${esc(r.mejor)}` : ''].filter(Boolean);
    return `<li><span>${esc(r.modo)}</span><b>${esc(r.rango)}${r.puesto === undefined ? '' : ` <small>${numero(r.puesto)}.º</small>`}</b>${r.progreso === undefined ? '' : barra(r.progreso)}${notas.length ? `<p>${notas.map((n) => `<span>${n}</span>`).join('')}</p>` : ''}</li>`;
  };
  const c = f.cifras;
  const cifra = (nombre, valor) => (valor === undefined ? '' : `<div><dt>${nombre}</dt><dd>${valor}</dd></div>`);
  const con = (v, decimales, detras = '') => (v === undefined ? undefined : numero(v, decimales) + detras);
  return `${f.rangos?.length ? `<ul class="va-fi-modos">${f.rangos.map(modo).join('')}</ul>` : f.rangos ? nada('Sin rango esta temporada: todavía no hay partidas clasificatorias.') : ''}
    ${c ? `<dl class="va-fi-dos va-fi-tres">${cifra('Partidas', con(c.partidas))}${cifra('Victorias', con(c.victorias))}${cifra('% victorias', con(c.porciento, 1, ' %'))}${cifra('K/D', con(c.kd, 2))}${cifra('Bajas', con(c.bajas))}${cifra('Top 10', con(c.top10))}</dl>` : ''}`;
}
// Lo que hace de fiar a la cuenta: solo lo que VANTS ha comprobado.
function cuenta(d) {
  const j = d.jugador;
  const redes = j.redes ?? [];
  const steam = redes.find((r) => r.red === 'steam');
  const fila = (nombre, dibujo, texto) => `<li><span>${nombre}</span>${dibujo}<p>${texto}</p></li>`;
  const no = (texto) => `<i>${d.sinRespuesta ? 'No se ha podido comprobar ahora mismo' : texto}</i>`;
  const meses = j.desde ? Math.max(0, Math.round((Date.now() - Date.parse(j.desde)) / (30.4 * 86400000))) : null;
  const canales = redes.filter((r) => r.red !== 'steam' && r.red !== 'faceit');
  return `<ul class="va-fi-cuenta">
    ${fila('Steam', anillo(steam ? 100 : 0, steam ? icono('check') : '–', steam ? 'va-fi-bien' : ''), steam ? '<b>Vinculada</b>Cuenta de Steam comprobada' : no('Sin vincular'))}
    ${fila('FACEIT', d.faceit?.nivel ? anillo(d.faceit.nivel * 10, d.faceit.nivel, 'va-fi-ambar') : anillo(0, '–'), d.faceit ? `Nivel de FACEIT${d.faceit.elo ? ` · ${numero(d.faceit.elo)} ELO` : ''}` : no('Sin vincular'))}
    ${fila('Canal', anillo(j.creador ? 100 : 0, j.creador ? icono('check') : '–', j.creador ? 'va-fi-bien' : ''), j.creador ? `Canal de ${nombreRed(j.creador.red)} comprobado` : no('Sin canal vinculado'))}
    </ul><dl class="va-fi-dos"><div><dt>En VANTS</dt><dd>${meses === null ? '—' : meses < 1 ? 'Menos de un mes' : meses < 24 ? plural(meses, 'mes', 'meses') : plural(Math.floor(meses / 12), 'año', 'años')}</dd></div>
      <div><dt>Días jugados</dt><dd>${numero(Object.keys(d.dias).length)}</dd></div></dl>
    ${canales.length ? `<p class="va-fi-conex"><span>Redes</span>${canales.map((r) => `<span class="va-pf-chip">${logoRed(r.red, { plano: true })}${nombreRed(r.red)}</span>`).join('')}</p>` : ''}`;
}

// El Resumen. `u` son los datos de tu sesión: con ellos salen, además, tu correo, tus conexiones y tus créditos. Sin `d` se ven
// los huecos de lo que va a llegar o, si no ha llegado (`fallo`), que no se ha podido leer.
export function resumen(d, { propia = false, base = '#perfil', estado = {}, u, conexiones, fallo } = {}) {
  const de = (alto, html) => (d ? html() : fallo ? `<p class="va-pf-fallo" role="alert">No se pudo cargar. Vuelve a abrir el perfil para intentarlo.</p>` : hueco(alto));
  const su = (uno, tuyo) => (propia ? tuyo : uno);
  const total = d ? plural(enElAnio(d.dias), 'partida', 'partidas') + ' en los últimos 12 meses' : 'Las partidas de los últimos 12 meses';
  return `<div class="va-pf"><div class="va-pf-cols">
    <div class="va-pf-principal">
      ${bloque('jugadas', cabeza('clips', 'Highlights destacados', su('Las jugadas más recientes de este perfil.', 'Tus jugadas más recientes.'), d?.clips.length ? accion(`${base}/highlights`, 'Ver todos los highlights') : '')
        + de(288, () => (d.clips.length ? clips(d.clips, { forma: 'vertical', tope: 8, jugador: d.jugador, faceit: d.faceit }) : vacia(d, su(nada('Todavía no tiene clips.'), nada('Todavía no tienes clips.', '#cs2/clips', 'Ver highlights'))))))}
      ${bloque('logros', cabeza('medalla', 'Logros', su('Los más raros de este perfil.', 'Los más raros que tienes.'), accion(`${base}/logros`, 'Ver todos los logros')) + de(420, () => logrosMejores(d.logros, propia)))}
      ${bloque('sello', cabeza('chispa', su('Su sello', 'Tu sello'), su('El mapa, el modo y el día en los que más juega, y lo que gana en cada uno.', 'El mapa, el modo y el día en los que más juegas, y lo que ganas en cada uno.')) + de(180, () => sello(d, propia)))}
      ${bloque('actividad', cabeza('calendario', 'Actividad', total) + de(150, () => actividad(d.dias)))}
    </div>
    <div class="va-pf-lateral">
      ${bloque('cuenta', `<h2 class="va-fi-menor va-fi-claro">${su('Su cuenta', 'Tu cuenta')}</h2>` + de(260, () => cuenta(d)) + (propia ? filasDeCuenta(u, conexiones) : ''))}
      ${propia ? bloque('creditos', creditosDe(u, estado)) : ''}
      ${bloque('rango', cabeza('seguridad', 'Rango', 'Rango competitivo · FACEIT') + de(170, () => rango(d, propia)))}
      ${d && (d.fortnite || propia) ? bloque('fortnite', cabeza('corona', 'Fortnite', d.fortnite?.nick ? esc(d.fortnite.nick) : 'Rango de la temporada y estadísticas') + fortnite(d.fortnite, propia)) : ''}
      ${bloque('partidas', `<div class="va-fi-titulo va-fi-fino"><h2>Últimas partidas</h2>${d?.partidas.length ? `<a href="${base}/historial">Ver historial${icono('ir')}</a>` : ''}</div>`
        + de(300, () => (d.partidas.length ? lineaDePartidas(d.partidas, 5) : vacia(d, su(nada('Aún no ha jugado partidas en VANTS.'), nada('Aún no has jugado partidas en VANTS.', '#cs2/play', 'Jugar'))))))}
      ${bloque('equipos', cabeza('escudo', 'Equipos', su('Los equipos de los que es parte.', 'Los equipos de los que eres parte.'), propia ? accion('#equipos?mios', 'Gestionar') : d?.equipos.length ? `<span class="va-pf-cuantos">${d.equipos.length}</span>` : '')
        + de(84, () => (d.equipos.length ? equipos(d.equipos) : vacia(d, su(nada('No está en ningún equipo de VANTS.'), nada('Aún no estás en ningún equipo.', '#equipos?mios', 'Crear o unirme a un equipo'))))))}
      ${d && !d.amigos ? '' : bloque('amigos', cabeza('grupo', 'Amigos', su('Amigos visibles en este perfil.', 'Los amigos que se ven en tu perfil.'), d?.amigos?.total ? `<span class="va-pf-cuantos">${numero(d.amigos.total)}</span>` : '')
        + de(160, () => (d.amigos.total ? amigos(d.amigos, estado) : su(nada('Todavía no tiene amigos en VANTS.'), nada('Todavía no tienes amigos en VANTS. Búscalos y agrégalos.')))))}
    </div></div></div>`;
}
