import { cuenta, leerPreferencias, menu, rutasCuenta } from './cuenta.js';
import { buscador } from './buscador.js';
import { comunidad } from './social.js';
import { tarjetas } from './tarjeta.js';
import { biblioteca } from './clips.js';
import { pie } from './invitado.js';
import { ranking } from './ranking.js';
import { torneos } from './torneos.js';
import { inicio } from './inicio.js';
import { equipos } from './equipos.js';
import { highlights } from './highlights.js';
import { planes } from './planes.js';
import { recompensas } from './recompensas.js';
import { novedades } from './novedades.js';
import { jugador, rutaJugador } from './jugador.js';
import { soporte } from './soporte.js';
import { guia } from './guia.js';
import { activarProgreso } from './progreso.js';
import { barraMovil } from './movil.js';
import { montarCabecera } from './cabecera.js';
import { ecosistema } from './ecosistema.js';
import { plataformas } from './plataformas.js';
import { quieto } from './estadio.js';

// Direcciones de secciones que ya no existen: van a la que hace lo mismo. Cualquier otra desconocida lleva a Inicio.
const MUDADAS = {
  'cs2/play': 'plataformas', // la cola de partidas se retiró
  premios: 'recompensas?historial',
  'premios/codigo': 'recompensas?codigo',
  'equipos/crear': 'equipos?crear',
  billetera: 'perfil?movimientos',
  'perfil/rango': 'perfil/analisis',
  reportes: 'soporte?disputa',
  pases: 'planes',
  tienda: 'planes',
};

const root = document.getElementById('root');
const arriba = montarCabecera(root);
activarProgreso();

let usuario;
export function abrirCuenta() {
  if (usuario?.conSesion && !document.querySelector('dialog[open]')) menu(usuario);
}

export function iniciar(datos) {
  if (usuario) return;
  usuario = { nick: 'Invitado', ...datos };
  // Sin sesión no hay comunidad ni créditos en la cabecera (identidad.css).
  document.documentElement.dataset.vaSesion = usuario.conSesion ? 'si' : 'no';
  const id = usuario.sub || 'invitado';
  const prefs = leerPreferencias(id);
  document.documentElement.classList.toggle('va-lite', !!prefs.ahorro);
  const page = document.createElement('main');
  page.id = 'va-page';
  page.className = 'va wrap';
  page.hidden = true;
  document.getElementById('va-espera').replaceWith(page);
  root.append(pie());
  arriba.sesion(usuario);
  comunidad(usuario, prefs);
  tarjetas(usuario);
  buscador();
  const marcarBarra = barraMovil(usuario);

  let anterior;
  function rutaActual() {
    anterior?.abort();
    anterior = new AbortController();
    const ruta = location.hash.slice(1).split('?')[0];
    if (Object.hasOwn(MUDADAS, ruta)) return location.replace('#' + MUDADAS[ruta]);
    const clips = ruta === 'cs2/clips/manage';
    const tabla = ruta === 'ranking';
    const copas = ruta === 'torneos';
    const portada = ruta === '' || ruta === 'inicio';
    const plantillas = ruta === 'equipos';
    const muro = ruta === 'cs2/clips';
    const premios = ruta === 'recompensas';
    const tarifas = ruta === 'planes';
    const noticias = ruta === 'novedades';
    const ayuda = ruta === 'soporte';
    const manual = ruta === 'guia';
    const herramientas = ruta === 'ecosistema';
    const otras = ruta === 'plataformas';
    const ficha = rutaJugador(ruta);
    const propia =
      clips || tabla || copas || portada || plantillas || muro || premios || tarifas || noticias || ayuda || manual || herramientas || otras || !!ficha || rutasCuenta.includes(ruta);
    if (!propia) return location.replace('#inicio');
    if (page.dataset.route !== undefined && page.dataset.route !== ruta) window.scrollTo(0, 0);
    page.replaceChildren();
    page.hidden = false;
    page.dataset.route = ruta;
    marcarBarra(ruta);
    arriba.marcar(ruta);
    if (clips) biblioteca(page, id, usuario, anterior.signal);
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
    else if (herramientas) ecosistema(page, usuario);
    else if (otras) plataformas(page);
    else if (ficha) jugador(page, ficha, usuario, anterior.signal);
    else cuenta(page, ruta, usuario, id, prefs, anterior.signal);
    const titulo = page.querySelector('h1');
    document.title = 'VANTS · ' + (titulo.dataset.titulo ?? titulo.textContent);
  }
  // De una sección a otra, la pantalla se corta con la inclinación de la V (identidad.css). El trabajo es el mismo, con o sin corte.
  let enCorte = false;
  window.addEventListener('hashchange', () => {
    // El corte que está empezando lee la dirección al pintar: pintará esta. Hacerlo dos veces perdería los avisos de un solo uso.
    if (enCorte) return;
    const misma = page.dataset.route === location.hash.slice(1).split('?')[0];
    if (misma || quieto() || document.hidden || !document.startViewTransition || document.querySelector('dialog[open]')) return rutaActual();
    enCorte = true;
    const corte = document.startViewTransition(() => {
      enCorte = false;
      rutaActual();
    });
    // Otra sección pedida a mitad de camino lo interrumpe: no es un error.
    corte.ready.catch(() => {});
    corte.finished.catch(() => {});
  });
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
