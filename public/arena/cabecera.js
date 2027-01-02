// La cabecera de VANTS muestra tres zonas. Las opciones de cuenta tienen sus propias pestañas.
import { esc, icono } from './base.js';

// [clave, nombre, páginas]. La zona abre su primera página. Una página con `true` al final solo sale con sesión.
export const ZONAS = [
  ['equipo', 'Equipo', [['plantilla', 'Plantilla'], ['cs2/clips', 'Highlights'], ['novedades', 'Novedades']]],
  ['jugadores', 'Jugadores', [['ranking', 'Ranking'], ['perfil', 'Mi perfil', true], ['perfil/logros', 'Logros', true]]],
  ['torneos', 'Torneos', [['torneos', 'Torneos'], ['equipos', 'Equipos']]],
];
// Páginas que cuelgan de otra.
const DENTRO = { 'cs2/clips/manage': 'cs2/clips' };

const marca = `<a class="va-marca" href="#inicio" aria-label="VANTS, ir al inicio"><img src="/ui/vants-emblema-v.png" alt="" width="34" height="34"><b>VANTS</b></a>`;

// Se pinta en cuanto carga la página, antes de saber quién eres. Devuelve `sesion(usuario)` y `marcar(ruta)`.
export function montarCabecera(root) {
  const el = root.querySelector('#va-cabecera') ?? root.insertBefore(Object.assign(document.createElement('header'), { id: 'va-cabecera' }), root.firstChild);
  el.className = 'va';
  el.innerHTML = `<div class="va-cab-fila">
      ${marca}
      <nav class="va-cab-zonas" aria-label="Zonas">${ZONAS.map(([clave, nombre, paginas]) => `<a href="#${paginas[0][0]}" data-zona="${clave}">${nombre}</a>`).join('')}</nav>
      <div class="va-cab-util tools">
        <a class="va-marca-copa" href="#marcas">Para marcas</a>
        <button type="button" class="va-cab-buscar" data-buscar aria-label="Buscar" title="Buscar (Ctrl K)">${icono('buscar')}</button>
        <a class="va-cab-creditos" href="#perfil?movimientos" hidden></a>
        <button type="button" class="profile" aria-label="Entrar"><img src="/ui/vants-emblema-v.png" alt="" width="30" height="30"><span>Entrar</span></button>
      </div>
    </div>
    <nav class="va-cab-paginas" hidden></nav>
    <div class="va-cab-comunidad"></div>`;
  // Al pulsar con el ratón o el dedo no se queda el recuadro del foco; con el teclado, sí (e.detail es 0).
  el.addEventListener('click', (e) => e.detail && e.target.closest('nav a')?.blur());
  const paginas = el.querySelector('.va-cab-paginas');
  let conSesion = false;
  let actual = '';

  function marcar(ruta) {
    actual = ruta;
    const suya = DENTRO[ruta] ?? ruta;
    const zona = ZONAS.find(([, , lista]) => lista.some(([r, , cuenta]) => r === suya && (!cuenta || conSesion)));
    for (const a of el.querySelectorAll('[data-zona]')) a.toggleAttribute('data-activa', a.dataset.zona === zona?.[0]);
    const opciones = el.querySelector('#va-rail a[href="#configuracion"]');
    if (ruta === 'configuracion' || ruta.startsWith('configuracion/')) opciones?.setAttribute('aria-current', 'location');
    else opciones?.removeAttribute('aria-current');
    paginas.hidden = !zona;
    if (!zona) return paginas.replaceChildren();
    paginas.setAttribute('aria-label', 'Páginas de ' + zona[1]);
    paginas.innerHTML = zona[2]
      .filter(([, , cuenta]) => !cuenta || conSesion)
      .map(([r, nombre]) => `<a href="#${r}"${r === suya ? ' aria-current="page"' : ''}>${nombre}</a>`)
      .join('');
    // En el móvil la fila se desliza: la página abierta queda a la vista.
    const abierta = paginas.querySelector('[aria-current]');
    if (abierta) paginas.scrollLeft = abierta.offsetLeft - 20;
  }
  function sesion(usuario) {
    conSesion = !!usuario.conSesion;
    const saldo = usuario.datos?.creditos?.saldo;
    const creditos = el.querySelector('.va-cab-creditos');
    creditos.hidden = !conSesion || saldo == null;
    if (!creditos.hidden) creditos.innerHTML = `<b>${esc(Number(saldo).toLocaleString('es-ES'))}</b> créditos`;
    marcar(actual);
  }
  return { marcar, sesion };
}
