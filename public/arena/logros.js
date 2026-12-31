// La pestaña Logros del perfil (#perfil/logros): cuántos llevas, los que tienes más cerca, todos por grupos con su insignia y,
// al pulsar uno, sus niveles. Lo que llevas sale de /api/arena/logros (src/logros.js); los nombres y las metas, de
// logros-catalogo.js, y las insignias, de logros-dibujos.js. De los secretos solo llegan los que ya son tuyos.
import { pedirArena } from './api.js';
import { cerrar, dialogo, esc, mensajes } from './base.js';
import { GRUPOS, LOGROS, NOMBRES_RAREZA, SECRETOS } from './logros-catalogo.js';
import { simbolo, candado } from './medallas.js';
import { mostrar } from './progreso.js';
import { icono, insignia } from './logros-dibujos.js';

const CERCA = 3;
const FILTROS = [
  ['todos', 'Todos'],
  ['conseguido', 'Conseguidos'],
  ['pendiente', 'Por conseguir'],
  ['pronto', 'Pronto'],
];
const DE_SECRETOS = { id: 'secretos', nombre: 'Secretos', texto: 'Se descubren jugando. No hay pistas.', dibujo: 'interrogante' };
// Los retirados solo los ve quien los tiene, y no cuentan en el total.
const VIGENTES = LOGROS.filter((l) => !l.retirado);
const MEDIBLES = VIGENTES.filter((l) => l.metrica).length + SECRETOS;
const EN_CAMINO = VIGENTES.length + SECRETOS - MEDIBLES;
const seVe = (l) => !l.retirado || l.nivel > 0;

const numero = (n) => Number(n || 0).toLocaleString('es-ES', { maximumFractionDigits: 2, useGrouping: 'always' });
const fecha = (f) => new Date(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
const mensaje = mensajes({});

// Un logro con lo que llevas: su estado, el siguiente nivel y cuánto te falta.
function conProgreso(l, p) {
  const nivel = p?.nivel ?? 0;
  const siguiente = l.niveles[nivel] ?? null;
  const valor = p?.valor ?? 0;
  return {
    ...l, nivel, valor, siguiente, fechas: p?.fechas ?? [], nuevo: p?.nuevo === true,
    clase: !l.metrica ? 'pronto' : nivel ? 'conseguido' : 'pendiente',
    rareza: l.niveles[Math.max(0, nivel - 1)].rareza,
    parte: l.metrica && siguiente ? Math.min(1, valor / siguiente.meta) : 0,
  };
}
const dibujada = (l) => insignia(l.dibujo, { rareza: l.rareza, nivel: l.nivel, niveles: l.niveles.length, clase: l.clase });
const barra = (l) => `<span class="va-lg-barra"><i style="width:${Math.round(l.parte * 100)}%"></i></span><span class="va-lg-cuenta">${numero(l.valor)} / ${numero(l.siguiente.meta)}</span>`;

function tarjeta(l) {
  const pie = l.clase === 'pronto' ? '<span class="va-lg-pronto">Pronto</span>' : l.siguiente && !l.ajeno ? barra(l) : '';
  return `<li class="va-lg-tarjeta" data-logro="${l.id}" data-nivel="${l.nivel}" data-clase="${l.clase}"><button type="button">
    ${dibujada(l)}${l.nuevo ? '<span class="va-lg-nuevo">Nuevo</span>' : ''}<b>${esc(l.nombre)}</b><span class="va-lg-texto">${esc(l.texto)}</span>${pie}</button></li>`;
}
const oculto = `<li class="va-lg-tarjeta" data-clase="pendiente"><div>${insignia('interrogante', { rareza: 'comun', nivel: 0, niveles: 1, clase: 'pendiente' })}<b>Por descubrir</b></div></li>`;

function grupo(g, logros, extra = '', de = logros.length, suyos = logros.filter((l) => l.clase === 'conseguido').length) {
  const dibujo = suyos ? simbolo(g.id) : '';
  const marca = dibujo
    ? `<button type="button" class="vp-simbolo" style="--retardo:${(GRUPOS.indexOf(g) % 4) * 55}ms" aria-label="Animar icono de ${esc(g.nombre)}">${dibujo}</button>`
    : `<span class="va-pf-sim">${suyos ? icono(g.dibujo) : candado}</span>`;
  return `<section class="va-lg-grupo">
    <div class="va-pf-cabeza">${marca}<div><h2>${esc(g.nombre)}</h2><p>${esc(g.texto)}</p></div><span class="va-lg-de">${suyos} / ${de}</span></div>
    <ul class="va-lg-rejilla">${logros.map(tarjeta).join('')}${extra}</ul></section>`;
}

const lista = (nombres) => (nombres.length > 2 ? `${nombres.slice(0, 2).join(', ')} y ${nombres.length - 2} más` : nombres.join(' y '));

function pintar(d) {
  const todos = LOGROS.map((l) => conProgreso(l, d.logros[l.id])).filter(seVe);
  const secretos = d.secretos.map((s) => conProgreso({ ...s, metrica: 'secreto' }, s));
  const suyos = [...todos, ...secretos].filter((l) => l.clase === 'conseguido');
  const cuentan = suyos.filter((l) => !l.retirado).length;
  const nuevos = suyos.filter((l) => l.nuevo);
  const cerca = todos.filter((l) => l.parte > 0 && l.parte < 1).sort((a, b) => b.parte - a.parte).slice(0, CERCA);
  const cuantos = { todos: todos.length + SECRETOS, conseguido: suyos.length, pendiente: MEDIBLES - cuentan, pronto: EN_CAMINO };
  const html = `
    <div class="va-lg-cabecera">
      <div><p class="va-lg-total"><b>${cuentan}</b> de ${MEDIBLES} conseguidos</p>
        <span class="va-lg-barra"><i style="width:${Math.round((cuentan / MEDIBLES) * 100)}%"></i></span>
        <p class="va-lg-nota">Y ${EN_CAMINO} más en camino: necesitan lo que estamos preparando, como partidas en servidores de VANTS, el chat y las temporadas.</p></div>
      <div class="va-lg-filtros" role="group" aria-label="Filtrar logros">${FILTROS.map(
        ([id, nombre]) => `<button type="button" data-filtro="${id}" aria-pressed="${id === 'todos'}">${nombre}<small>${cuantos[id]}</small></button>`).join('')}</div>
    </div>
    ${nuevos.length ? `<p class="va-lg-aviso" role="status">${icono('estrella')}<span>Has conseguido ${esc(lista(nuevos.map((l) => l.nombre)))}.</span></p>` : ''}
    ${d.faceit ? '' : `<p class="va-lg-aviso">${icono('enchufe')}<span>Con tu cuenta de FACEIT contamos también lo que ya has jugado allí.</span><a class="va-btn va-accent" href="#configuracion/conexiones?faceit">Vincular FACEIT</a></p>`}
    ${d.sinRespuesta.includes('faceit') ? `<p class="va-lg-aviso" role="status">${icono('reloj')}<span>FACEIT no responde ahora mismo. Esto es lo último que vimos; lo volveremos a mirar en unos minutos.</span></p>` : ''}
    ${cerca.length ? `<section class="va-lg-cerca"><h2>A punto de caer</h2><ul>${cerca.map(
      (l) => `<li data-cerca="${l.id}"><button type="button">${dibujada(l)}<span><b>${esc(l.nombre)}</b><small>${esc(l.texto)}</small>${barra(l)}</span></button></li>`).join('')}</ul></section>` : ''}
    ${GRUPOS.map((g) => grupo(g, todos.filter((l) => l.grupo === g.id))).join('')}
    ${grupo(DE_SECRETOS, secretos, oculto.repeat(SECRETOS - secretos.length), SECRETOS)}`;
  return { html, porId: new Map([...todos, ...secretos].map((l) => [l.id, l])), nuevos: nuevos.length > 0 };
}

function detalle(l, reparto) {
  const d = dialogo('va-lg-detalle', l.nombre, 'va-lg-detalle');
  const nivel = (n, i) => {
    const hecho = i < l.nivel;
    const nota = l.ajeno
      ? hecho ? 'Conseguido' : ''
      : hecho
      ? l.fechas[i] ? `Conseguido el ${fecha(l.fechas[i])}` : 'Ya lo tenías al llegar'
      : l.metrica && i === l.nivel ? `Te faltan ${numero(Math.ceil((n.meta - l.valor) * 100) / 100)}` : '';
    return `<li class="${n.rareza}${hecho ? ' si' : ''}"><b>${numero(n.meta)}</b><span>${NOMBRES_RAREZA[n.rareza]}</span><small>${nota}</small></li>`;
  };
  const parte = reparto?.[l.id];
  d.innerHTML = `<article>${cerrar}
    ${dibujada(l)}<h2>${esc(l.nombre)}</h2><p>${esc(l.texto)}</p>
    ${l.metrica && l.metrica !== 'secreto' && !l.ajeno ? `<p class="va-lg-marca-propia">Tu marca: <b>${numero(l.valor)}</b></p>` : ''}
    <ol class="va-lg-niveles">${l.niveles.map(nivel).join('')}</ol>
    ${l.metrica ? '' : '<p class="va-lg-nota">Todavía no se puede conseguir. En cuanto se pueda, empezará a contar solo.</p>'}
    ${parte === undefined || !l.nivel ? '' : `<p class="va-lg-nota">Lo tiene el ${numero(parte)} % de los jugadores.</p>`}</article>`;
  d.showModal();
}

// Los logros de otro jugador: los niveles que tiene, sin lo que le falta. De los secretos solo se sabe cuántos lleva.
const ajenos = (niveles) => LOGROS.map((l) => ({ ...conProgreso(l, { nivel: niveles[l.id] ?? 0 }), ajeno: true })).filter(seVe);
export function logrosDe({ conseguidos, secretos, niveles }) {
  const todos = ajenos(niveles);
  const caja = `<li class="va-lg-tarjeta" data-clase="conseguido"><div>${insignia('interrogante', { rareza: 'epico', nivel: 1, niveles: 1, clase: 'conseguido' })}<b>Secreto</b></div></li>`;
  return `<div class="va-lg">
    <div class="va-lg-cabecera"><div><p class="va-lg-total"><b>${conseguidos}</b> de ${MEDIBLES} conseguidos</p>
      <span class="va-lg-barra"><i style="width:${Math.round((conseguidos / MEDIBLES) * 100)}%"></i></span></div></div>
    ${GRUPOS.map((g) => [g, todos.filter((l) => l.grupo === g.id && l.metrica)]).filter(([, suyos]) => suyos.length).map(([g, suyos]) => grupo(g, suyos)).join('')}
    ${grupo(DE_SECRETOS, [], caja.repeat(secretos) + oculto.repeat(SECRETOS - secretos), SECRETOS, secretos)}</div>`;
}
// Para el Resumen: cuántos lleva y los más raros.
const RAREZAS = ['legendario', 'epico', 'raro', 'comun'];
export function logrosMejores({ conseguidos, niveles }, propia) {
  const suyos = ajenos(niveles).filter((l) => l.nivel).sort((a, b) => RAREZAS.indexOf(a.rareza) - RAREZAS.indexOf(b.rareza) || b.nivel - a.nivel);
  const de = (rareza) => suyos.filter((l) => l.rareza === rareza).length;
  const parte = Math.round((conseguidos / MEDIBLES) * 100);
  const notas = [['legendario', 'legendario', 'legendarios'], ['epico', 'épico', 'épicos'], ['raro', 'raro', 'raros']].filter(([r]) => de(r)).map(([r, uno, varios]) => `<span><b>${de(r)}</b> ${de(r) === 1 ? uno : varios}</span>`);
  return `<div class="va-lg-resumen"><p class="va-lg-total"><span><b>${conseguidos}</b> de ${MEDIBLES} conseguidos</span><em>${parte} %</em></p>
    <span class="va-lg-barra"><i style="width:${parte}%"></i></span>
    ${suyos.length ? `<p class="va-lg-notas">${notas.join('')}<span>Más raro: <b>${esc(suyos[0].nombre)}</b></span></p>
    <ul class="va-lg-rejilla">${suyos.slice(0, 6).map((l) => `<li class="va-lg-tarjeta" data-clase="conseguido"><div>${dibujada(l)}<b>${esc(l.nombre)}</b><span class="va-lg-texto">${esc(l.texto)}</span></div></li>`).join('')}</ul>` : `<p class="va-pf-vacio">${propia ? 'Aún no tienes ninguno. Cada partida cuenta.' : 'Aún no tiene ninguno.'}</p>`}</div>`;
}
export function activarLogrosDe(el) {
  const porId = new Map(ajenos({}).map((l) => [l.id, l]));
  el.addEventListener('click', (e) => {
    const suya = e.target.closest('button')?.closest('[data-logro]');
    if (!suya) return;
    const nivel = Number(suya.dataset.nivel);
    detalle({ ...conProgreso(porId.get(suya.dataset.logro), { nivel }), ajeno: true });
  });
}

// Los eventos salen de los desbloqueos de la cuenta, nunca de abrir una tarjeta ajena.
export function avisosLogros(d) {
  const avisos = [];
  const vistos = new Set();
  const fichas = [...LOGROS, ...d.secretos.map(l => ({ ...l, metrica: 'secreto' }))];
  for (const l of fichas) {
    const estado = d.logros[l.id] ?? l;
    if (!estado.nuevo || !estado.nivel) continue;
    const dato = conProgreso(l, estado);
    avisos.push({ tipo:'insignia', antes:0, titulo:'¡Insignia desbloqueada!', nombre:l.nombre,
      detalle:NOMBRES_RAREZA[dato.rareza], dibujo:dibujada(dato) });
    const g = GRUPOS.find(grupo => grupo.id === l.grupo);
    if (!g || vistos.has(g.id) || !estado.estreno) continue;
    const anteriores = g.logros.some(logro => d.logros[logro.id]?.nivel && !d.logros[logro.id].estreno);
    const dibujo = simbolo(g.id,'aviso');
    if (!anteriores && dibujo) {
      vistos.add(g.id);
      avisos.push({ tipo:'icono', antes:0, titulo:'¡Icono desbloqueado!', nombre:g.nombre, detalle:'Primer logro del grupo', dibujo });
    }
  }
  return avisos;
}

export function revelarLogros(datos) {
  const avisos = avisosLogros(datos);
  if (!avisos.length) return;
  mostrar(avisos);
  pedirArena('logros/visto', { cuerpo: {} }).catch(() => {});
}

export const vistaLogros = '<div class="va-lg" aria-live="polite"><p class="va-pf-cargando">Contando lo que has jugado…</p><div class="va-lg-hueco"></div></div>';

export async function activarLogros(el, signal) {
  const caja = el.querySelector('.va-lg');
  if (!caja) return;
  let datos;
  try {
    // La primera vez se leen muchas cosas a la vez, y FACEIT puede tardar.
    datos = await pedirArena('logros', { signal, espera: 30000 });
  } catch (error) {
    if (signal.aborted) return;
    caja.innerHTML = `<div class="va-pf-aviso" role="alert"><p>No se pudieron cargar tus logros. ${esc(mensaje(error?.codigo))}</p><button class="va-btn" type="button">Reintentar</button></div>`;
    caja.querySelector('button').onclick = () => {
      el.querySelector('.va-lg').outerHTML = vistaLogros;
      activarLogros(el, signal);
    };
    return;
  }
  if (signal.aborted) return;
  const { html, porId, nuevos } = pintar(datos);
  caja.innerHTML = html;
  if (nuevos) revelarLogros(datos);
  caja.addEventListener('click', (e) => {
    const filtro = e.target.closest('[data-filtro]');
    if (filtro) {
      for (const b of caja.querySelectorAll('[data-filtro]')) b.setAttribute('aria-pressed', String(b === filtro));
      caja.dataset.ver = filtro.dataset.filtro;
      for (const g of caja.querySelectorAll('.va-lg-grupo')) {
        g.hidden = filtro.dataset.filtro !== 'todos' && !g.querySelector(`[data-clase="${filtro.dataset.filtro}"]`);
      }
      return;
    }
    const suya = e.target.closest('button')?.closest('[data-logro], [data-cerca]');
    if (suya) detalle(porId.get(suya.dataset.logro ?? suya.dataset.cerca), datos.reparto);
  });
}
