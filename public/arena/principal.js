import { cuenta, leerPreferencias, menu, rutasCuenta } from './cuenta.js';
import { buscador } from './buscador.js';
import { comunidad } from './social.js';
import { tarjetas } from './tarjeta.js';
import { biblioteca } from './clips.js';
import { pie } from './invitado.js';
import { ranking } from './ranking.js';
import { torneos } from './torneos.js';
import { abrirClub, enfocarClub, seccionClub } from './club.js';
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
import { plantilla } from './plantilla.js';
import { quieto } from './estadio.js';

// Direcciones de secciones que ya no existen: van a la que hace lo mismo. Cualquier otra desconocida lleva a Inicio.
const MUDADAS = {
  // Los enlaces antiguos a partidas abren el calendario y descartan invitaciones y parámetros.
  'cs2/play': 'torneos',
  sala: 'torneos',
  '5v5': 'torneos',
  pvp: 'torneos',
  jugar: 'torneos',
  play: 'torneos',
  plataformas: 'torneos',
  premios: 'recompensas?historial',
  'premios/codigo': 'recompensas?codigo',
  'equipos/crear': 'equipos?crear',
  billetera: 'perfil?movimientos',
  'perfil/rango': 'perfil/analisis',
  reportes: 'soporte?disputa',
  pases: 'planes',
  tienda: 'planes',
  ecosistema: 'guia',
  jugadores: 'plantilla?lista',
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
    const ruta = location.hash.slice(1).split('?')[0];
    const club = seccionClub(ruta);
    // Conservar el paquete y los campos al pasar de una sección a otra de la misma página.
    if (club && club === seccionClub(page.dataset.route)) {
      page.dataset.route = ruta;
      enfocarClub(page, ruta);
      return;
    }
    if (ruta === 'equipo' && page.querySelector('#equipo[data-bloque]')) {
      page.dataset.route = ruta;
      enfocarClub(page, ruta);
      return;
    }
    anterior?.abort();
    anterior = new AbortController();
    if (Object.hasOwn(MUDADAS, ruta)) return location.replace('#' + MUDADAS[ruta]);
    const clips = ruta === 'cs2/clips/manage';
    const tabla = ruta === 'ranking';
    const copas = ruta === 'torneos';
    const portada = ruta === '' || ruta === 'inicio' || ruta === 'equipo';
    const plantillas = ruta === 'equipos';
    const muro = ruta === 'cs2/clips';
    const premios = ruta === 'recompensas';
    const tarifas = ruta === 'planes';
    const noticias = ruta === 'novedades';
    const ayuda = ruta === 'soporte';
    const manual = ruta === 'guia';
    const ciudad = ruta === 'plantilla';
    const ficha = rutaJugador(ruta);
    const propia =
      club || clips || tabla || copas || portada || plantillas || muro || premios || tarifas || noticias || ayuda || manual || ciudad || !!ficha || rutasCuenta.includes(ruta);
    if (!propia) return location.replace('#inicio');
    if (page.dataset.route !== undefined && page.dataset.route !== ruta) window.scrollTo(0, 0);
    page.replaceChildren();
    page.hidden = false;
    page.dataset.route = ruta;
    const activa = club === 'copa' ? 'torneos' : ruta === 'equipo' ? 'inicio' : ruta;
    marcarBarra(activa);
    arriba.marcar(activa);
    if (club) abrirClub(page, club, ruta);
    else if (clips) biblioteca(page, id, usuario, anterior.signal);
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
    else if (ciudad) plantilla(page, usuario, anterior.signal);
    else if (ficha) jugador(page, ficha, usuario, anterior.signal);
    else cuenta(page, ruta, usuario, id, prefs, anterior.signal);
    if (ruta === 'equipo') enfocarClub(page, ruta);
    const titulo = page.querySelector('h1');
    document.title = 'VANTS · ' + (titulo.dataset.titulo ?? titulo.textContent);
  }
  // De una sección a otra, la pantalla se corta con la inclinación de la V (identidad.css). El trabajo es el mismo, con o sin corte.
  let enCorte = false;
  // Entre pestañas de Configuración la página es la misma: se quedan el sitio y el foco, y solo entra el contenido, desde el lado de su
  // pestaña. Moverlo no tapa los botones: se pueden pulsar desde el primer momento.
  const deOpciones = (ruta) => /^configuracion(?:\/|$)/.test(ruta ?? '');
  function cambiarPestana() {
    const pestanas = () => page.querySelector(':scope > nav');
    const puesto = () => [...pestanas().querySelectorAll('a')].findIndex((a) => a.hasAttribute('aria-current'));
    const [antes, y, conFoco] = [puesto(), scrollY, pestanas().contains(document.activeElement)];
    rutaActual();
    const nav = pestanas();
    window.scrollTo(0, Math.min(y, nav.getBoundingClientRect().top + scrollY));
    if (conFoco) nav.querySelector('[aria-current]').focus({ preventScroll: true });
    if (quieto()) return;
    const lado = puesto() < antes ? -14 : 14;
    for (let el = nav.nextElementSibling; el; el = el.nextElementSibling)
      el.animate([{ transform: `translateX(${lado}px)`, opacity: 0.25 }, {}], { duration: 220, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }
  window.addEventListener('hashchange', () => {
    // El corte que está empezando lee la dirección al pintar: pintará esta. Hacerlo dos veces perdería los avisos de un solo uso.
    if (enCorte) return;
    const ruta = location.hash.slice(1).split('?')[0];
    const misma = page.dataset.route === ruta;
    if (!misma && deOpciones(page.dataset.route) && deOpciones(ruta) && rutasCuenta.includes(ruta)) return cambiarPestana();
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
