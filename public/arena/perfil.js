// Mi perfil (#perfil) con la forma del perfil de la web de referencia: la misma cabecera, las mismas pestañas y las mismas vistas
// que ven los demás (ficha.js) y, en el Resumen, además lo que solo ves tú: tu correo, tus conexiones y tus créditos. Los datos son
// de /api/arena/yo (créditos y movimientos), /api/arena/ficha (todo lo demás) y /api/arena/cuenta/conexiones. Los logros tienen
// su pestaña (logros.js).
import { pedirArena } from './api.js';
import { vacio } from './base.js';
import { activarCabecera, activarClips, cabecera, canal, resumen } from './ficha.js';
import { analisis } from './ficha-analisis.js';
import { olvidarFicha, seguirMia } from './ficha-datos.js';
import { highlights, historial } from './ficha-historial.js';
import { activarEstado, pintarEn } from './ficha-piezas.js';
import { revelarLogros } from './logros.js';
import { actualizarColeccion } from './coleccion.js';
import { registrar } from './progreso.js';
import { consultar } from './lecturas.js';
import { nombreRed } from './redes.js';

const VISTAS = { 'perfil/canal': canal, 'perfil/resumen': resumen, 'perfil/analisis': analisis, 'perfil/historial': historial, 'perfil/highlights': highlights };

// Sale con lo que ya trae /api/arena/yo; las redes llegan con la ficha.
const portadaDe = (u, redes = []) => cabecera({ nick: u.nick, foto: u.foto, ...u.datos?.ficha, redes }, { propia: true });
export const portada = (u) => portadaDe(u);

export const sinPerfil = (u) =>
  u.conSesion
    ? `<div class="va-pf"><div class="va-pf-aviso" role="alert"><p>No se pudieron cargar los datos de tu cuenta.</p>
      <button class="va-btn" type="button" data-reintentar>Reintentar</button></div></div>`
    : `<div class="va-pf">${vacio('usuario', 'Entra para ver tu perfil', 'Tus créditos, tu racha y tus equipos están en tu cuenta VANTS.')}
      <p class="va-pf-entrar"><a class="va-btn va-accent" href="/entrar">Entrar</a></p></div>`;
export const huecoFicha = '<div data-pf="vista"></div>';

const bienvenida = (u) => {
  const { creditos: c, equipos, nuevo } = u.datos ?? {};
  return nuevo || (c && !c.saldo && !c.movimientos?.length && Array.isArray(equipos) && !equipos.length);
};

let revisado = false; // los logros se ponen al día una vez por visita: de ahí salen las partidas de FACEIT
// Pinta la vista con lo que haya y otra vez con cada cosa que llega. `repintar` vuelve a montar el perfil entero.
export async function cargarPerfil(el, ruta, u, signal, repintar) {
  if (!el.querySelector('.va-pf-portada')) return;
  activarCabecera(el);
  const caja = el.querySelector('[data-pf="vista"]');
  const estado = { movimientos: location.hash.split('?')[1] === 'movimientos' ? 'todo' : undefined };
  let d = null;
  let conexiones;
  let fallo = false;
  let redes = '[]';
  // «Ver movimientos» (#perfil?movimientos) deja la lista a la vista, y ahí sigue mientras llega lo de encima si no te has movido.
  let seguir = estado.movimientos;
  if (seguir) for (const gesto of ['wheel', 'touchstart', 'pointerdown', 'keydown']) window.addEventListener(gesto, () => (seguir = null), { signal, once: true, passive: true });
  function pintarVista() {
    if (!caja || signal.aborted) return;
    pintarEn(caja, VISTAS[ruta](d, { propia: true, estado, u, conexiones, fallo }));
    const lista = seguir && caja.querySelector('#va-pf-movimientos');
    if (!lista) return;
    lista.scrollIntoView({ block: 'center' });
    lista.focus({ preventScroll: true });
  }
  function pintar(nueva) {
    d = nueva;
    registrar(d);
    if (ruta === 'perfil/logros' && d.ficha) actualizarColeccion(el, { totales: d.progresoVants }, signal);
    // La cabecera y las pestañas se pintaron con lo último que se sabía: si ha cambiado algo, se ponen al día.
    const { alias, frase, pais, portada: imagen, desde, creador, fundador, plan } = d.jugador;
    const ahora = { alias, frase, pais, portada: imagen, desde, creador: !!creador, fundador, plan };
    const antes = u.datos?.ficha;
    const distinta = u.datos && Object.keys(ahora).some((k) => ahora[k] !== antes?.[k]);
    if (distinta) {
      u.datos.ficha = ahora;
      if (ahora.creador !== (antes?.creador === true)) return repintar(); // aparece o desaparece su Canal
    }
    const suyas = JSON.stringify(d.jugador.redes ?? []);
    if (distinta || suyas !== redes) {
      redes = suyas;
      el.querySelector('.va-pf-portada').outerHTML = portadaDe(u, d.jugador.redes);
      activarCabecera(el);
    }
    pintarVista();
  }
  if (caja) {
    pintarVista();
    if (ruta === 'perfil/resumen' && bienvenida(u)) {
      const hola = Object.assign(document.createElement('p'), { className: 'va-pf-bienvenida', textContent: `¡Te damos la bienvenida a VANTS, ${u.nick}! Tu cuenta está lista: juega y únete a un equipo para llenar tu perfil.` });
      caja.before(hola);
    }
    activarClips(caja);
    activarEstado(caja, estado, pintarVista);
  }
  if (ruta === 'perfil/resumen') {
    const llegan = (nombres) => {
      conexiones = nombres;
      pintarVista();
    };
    consultar(el, 'conexiones', (items) => llegan([...new Set(items.map((i) => nombreRed(i.platform)))]), () => llegan(null));
  }
  const alias = u.datos?.ficha?.alias;
  try {
    await seguirMia(alias, pintar, signal);
  } catch {
    if (signal.aborted) return;
    if (ruta === 'perfil/resumen') {
      fallo = true;
      pintarVista();
    } else if (caja) {
      caja.innerHTML = '<div class="va-pf-aviso" role="alert"><p>No se pudo cargar esta parte de tu perfil.</p><button class="va-btn" type="button">Reintentar</button></div>';
      caja.querySelector('button').onclick = repintar;
    }
    return;
  }
  if (signal.aborted || !d?.revisar || revisado || ruta === 'perfil/logros') return;
  revisado = true;
  try {
    const logros = await pedirArena('logros', { espera: 30000 });
    if (!signal.aborted) revelarLogros(logros);
    olvidarFicha();
    await seguirMia(null, pintar, signal);
  } catch {
    // Se queda lo que ya se ve; en la próxima visita se vuelve a intentar.
  }
}
