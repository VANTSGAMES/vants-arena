import { cabeceraCircuito } from './circuito.js';
import { connect } from './connect.js';
import { cuenta, leerPreferencias, menu, rutasCuenta } from './cuenta.js';
import { buscador } from './buscador.js';
import { comunidad } from './social.js';
import { tarjetas } from './tarjeta.js';
import { biblioteca } from './clips.js';
import { jugarSinSesion, pie } from './invitado.js';
import { ranking } from './ranking.js';
import { torneos } from './torneos.js';
import { inicio } from './inicio.js';
import { equipos } from './equipos.js';
import { highlights } from './highlights.js';
import { planes } from './planes.js';
import { recompensas } from './recompensas.js';
import { novedades } from './novedades.js';
import { jugador, rutaJugador } from './jugador.js';
import { jugar } from './jugar.js';
import { soporte } from './soporte.js';
import { guia } from './guia.js';
import { activarProgreso } from './progreso.js';
import { barraMovil } from './movil.js';

// Secciones de ejemplo de la demo compilada: van a la de verdad o, si no la hay, a Inicio, como cualquier dirección que no exista.
const MUDADAS = {
  premios: 'recompensas?historial',
  'premios/codigo': 'recompensas?codigo',
  'equipos/crear': 'equipos?crear',
  billetera: 'perfil?movimientos',
  'perfil/rango': 'perfil/analisis',
  reportes: 'soporte?disputa',
  pases: 'planes',
  tienda: 'planes',
};

const estilos = document.createElement('link');
estilos.rel = 'stylesheet';
estilos.href = '/arena/interfaz.css';
document.head.append(estilos);
const progreso = document.createElement('link');
progreso.rel = 'stylesheet';
progreso.href = '/arena/progreso.css';
document.head.append(progreso);
const circuito = document.createElement('link');
circuito.rel = 'stylesheet';
circuito.href = '/arena/circuito.css';
document.head.append(circuito);
activarProgreso();

let usuario;
export function abrirCuenta() {
  if (usuario?.conSesion && !document.querySelector('dialog[open]')) menu(usuario);
}

export function iniciar(datos) {
  if (usuario) return;
  usuario = { nick: 'Invitado', ...datos };
  // Vista pública: sin columna de comunidad ni billetera.
  document.documentElement.dataset.vaSesion = usuario.conSesion ? 'si' : 'no';
  const id = usuario.sub || 'invitado';
  const prefs = leerPreferencias(id);
  document.documentElement.classList.toggle('va-lite', !!prefs.ahorro);
  const root = document.getElementById('root');
  const page = document.createElement('main');
  page.id = 'va-page';
  page.className = 'va wrap';
  page.hidden = true;
  root.querySelector('main').after(page);
  const piePropio = pie();
  const pieDemo = root.querySelector(':scope > footer');
  if (pieDemo) pieDemo.after(piePropio);
  else root.append(piePropio);
  comunidad(usuario, prefs);
  tarjetas(usuario);
  buscador();
  const marcarBarra = barraMovil(usuario);
  const marcarCircuito = cabeceraCircuito();

  let anterior;
  function rutaActual() {
    anterior?.abort();
    anterior = new AbortController();
    const ruta = location.hash.slice(1).split('?')[0];
    if (Object.hasOwn(MUDADAS, ruta)) return location.replace('#' + MUDADAS[ruta]);
    const clips = ruta === 'cs2/clips/manage';
    const conectar = ruta === 'cs2/play' && !usuario.conSesion;
    const cola = ruta === 'cs2/play' && usuario.conSesion;
    const tabla = ruta === 'ranking';
    const copas = ruta === 'torneos';
    const portada = ruta === '' || ruta === 'inicio';
    const plantillas = ruta === 'equipos';
    const muro = ruta === 'cs2/clips';
    const premios = ruta === 'recompensas';
    const tarifas = ruta === 'planes';
    const noticias = ruta === 'novedades';
    const ayuda = ruta === 'soporte';
    const directorio = ruta === 'connect';
    const manual = ruta === 'guia';
    const ficha = rutaJugador(ruta);
    const propia =
      directorio || clips || conectar || cola || tabla || copas || portada || plantillas || muro || premios || tarifas || noticias || ayuda || manual || !!ficha || rutasCuenta.includes(ruta);
    if (!propia) return location.replace('#inicio');
    page.replaceChildren();
    page.hidden = false;
    root.classList.add('va-open');
    page.dataset.route = ruta;
    marcarBarra(ruta);
    marcarCircuito(ruta);
    if (directorio) connect(page, anterior.signal);
    else if (clips) biblioteca(page, id, usuario, anterior.signal);
    else if (conectar) jugarSinSesion(page);
    else if (cola) jugar(page, usuario, anterior.signal);
    else if (tabla) ranking(page, usuario, anterior.signal);
    else if (copas) torneos(page, usuario, anterior.signal);
    else if (portada) inicio(page, usuario, anterior.signal);
    else if (plantillas) equipos(page, usuario, anterior.signal);
    else if (muro) highlights(page, usuario, anterior.signal);
    else if (premios) recompensas(page, usuario, anterior.signal);
    else if (tarifas) planes(page, usuario, anterior.signal);
    else if (noticias) novedades(page, usuario, anterior.signal);
    else if (ayuda) soporte(page, usuario, anterior.signal);
    else if (manual) guia(page, usuario, anterior.signal);
    else if (ficha) jugador(page, ficha, usuario, anterior.signal);
    else cuenta(page, ruta, usuario, id, prefs, anterior.signal);
    document.title = 'VANTS · ' + page.querySelector('h1').textContent;
    if (document.scrollingElement.scrollTop) window.scrollTo({ top: 0, behavior: 'instant' });
  }
  window.addEventListener('hashchange', rutaActual);
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && usuario.conSesion) location.reload();
  });
  if (usuario.conSesion && window.BroadcastChannel) {
    const canal = new BroadcastChannel('vants-sesion');
    canal.onmessage = (e) => {
      if (e.data?.tipo === 'cerrada' && !document.body.hasAttribute('data-va-logout'))
        location.replace('/entrar');
    };
  }
  rutaActual();
}
