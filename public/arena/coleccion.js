// Logros recibe la ficha privada y los logros por separado. La prueba vive solo en esta vista.
import { esc } from './base.js';
import { GRUPOS } from './logros-catalogo.js';
import { insignia } from './logros-dibujos.js';
import { HITOS, medalla, simbolo, candado, luz, tieneSimbolo } from './medallas.js';
import { RANGOS, avance, nombre, cuenta, subidas, mostrar, salirDePrueba } from './progreso.js';
import { JUEGOS } from './juegos.js';

const cargas = new WeakMap();
const grupos = GRUPOS.filter(g => tieneSimbolo(g.id));
const tipos = { rango: 'Rangos', nivel: 'Niveles', icono: 'Iconos' };
const rangos = RANGOS.map((_, i) => i + 1);
const iconos = grupos.map((_, i) => i);

export function actualizarColeccion(el, parte, signal) {
  const raiz = el.querySelector('.vp-coleccion');
  if (!raiz || signal.aborted || !raiz.hidden) return;
  const datos = Object.assign(cargas.get(raiz) ?? {}, parte);
  cargas.set(raiz, datos);
  if (!datos.logros || !avance(datos.totales)) return;
  montar(raiz, datos, signal);
}

function montar(raiz, { totales, logros }, signal) {
  const propios = iconos.filter(i => grupos[i].logros.some(l => logros[l.id]?.nivel));
  let datos, ganados, tipo, valor;
  const buscar = selector => raiz.querySelector(selector);
  raiz.innerHTML = `
    <div class="vp-cab">
      <strong>Progreso VANTS</strong>
      <select data-vp-modo aria-label="Perfil de progreso">
        <option value="real">Mi progreso</option><option value="copia">Simular desde mi progreso</option>
        <option value="cero">Desde cero</option><option value="cerca">A un ascenso</option>
        <option value="todo">Todo desbloqueado</option>
      </select>
    </div>
    <div class="vp-portada">
      <svg class="vp-marca" viewBox="0 0 162 134" aria-hidden="true"><path fill="#06070b" d="M0 0H49L89 107L81 134Z"/><path fill="#fa002a" d="M112 0H162L116 81H82ZM104 95H113L81 134L87 118Z"/></svg>
      <div class="vp-info">
        <div class="vp-rotulo"><b data-vp-estado></b> <span data-vp-categoria></span></div>
        <h2 data-vp-titulo></h2><p data-vp-texto></p>
        <div class="vp-cifras"><span data-vp-total></span><span data-vp-meta></span></div>
        <div class="vp-barra"><i></i></div>
        <div class="vp-acciones">
          <select data-vp-juego aria-label="Juego de la simulación">${Object.entries(JUEGOS).map(([k,v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('')}</select>
          <button type="button" data-vp-ganar>Simular victoria</button>
          <button type="button" data-vp-repetir aria-label="Repetir animación" title="Repetir animación">↻</button>
        </div>
        <div class="vp-pie"><span role="status"></span><button type="button" data-vp-salir>Volver a mi progreso</button></div>
      </div>
      <div class="vp-podio">
        <svg class="vp-aro" viewBox="-220 -220 440 440" fill="none" stroke="#fff" aria-hidden="true"><circle r="154" opacity=".2"/><circle r="188" opacity=".23" stroke-dasharray="1 10"/><circle r="173" opacity=".3" stroke-dasharray="55 46 5 5 2 5 2 40 46 130"/><circle r="182" opacity=".5" stroke-width="4" stroke-dasharray="1 14.88"/><path d="M145 0H169M-145 0H-169M0 145V169M0 -145V-169" opacity=".64" stroke-width="2"/></svg>
        <div class="vp-escena"></div>
      </div>
    </div>
    <div class="vp-opciones" role="group" aria-label="Colección">${Object.entries(tipos).map(([k,v]) => `<button type="button" data-vp-tab="${k}">${v} <small></small></button>`).join('')}</div>
    <div class="vp-piezas"></div>`;
  const modo = buscar('[data-vp-modo]');
  const juego = buscar('[data-vp-juego]');
  const pieza = (n, zona) => tipo === 'icono' ? simbolo(grupos[n].id, zona) : medalla(tipo, n, zona);
  const titulo = n => tipo === 'icono' ? grupos[n].nombre : nombre(tipo, n);
  const lista = buscar('.vp-piezas');
  const prueba = () => modo.value !== 'real';
  const nota = buscar('.vp-pie span');

  function destacar(n) {
    valor = n;
    const a = avance(datos);
    const disponible = n != null;
    const meta = RANGOS[a.rango]?.[1];
    const base = RANGOS[a.rango - 1]?.[1] ?? 0;
    const faltan = meta - datos.ganadas;
    const texto = tipo === 'icono' ? (disponible ? grupos[n].texto : 'Consigue un logro para revelar el icono de su grupo.')
      : tipo === 'nivel' ? 'Cada partida terminada suma un nivel a tu cuenta.'
      : disponible ? 'Un solo rango para todos los juegos. Tus victorias en VANTS se acumulan.' : 'Consigue tu primera victoria en VANTS para revelar tu rango.';
    buscar('[data-vp-estado]').textContent = prueba() ? 'Simulación' : 'VANTS';
    buscar('[data-vp-categoria]').textContent = tipo === 'icono' ? 'Icono de grupo' : (tipo === 'rango' ? 'Rango' : 'Nivel') + (n && n !== a[tipo] ? ' desbloqueado' : ' global');
    const h = buscar('[data-vp-titulo]');
    h.textContent = disponible ? titulo(n) : { rango:'Sin rango', nivel:'Sin nivel', icono:'Por descubrir' }[tipo];
    h.classList.toggle('vp-largo', h.textContent.length > 11);
    buscar('[data-vp-texto]').textContent = texto;
    buscar('[data-vp-total]').textContent = cuenta(datos.ganadas) + ' · ' + (a.nivel ? 'Nivel ' + a.nivel : 'Sin nivel');
    buscar('[data-vp-meta]').textContent = meta ? (faltan === 1 ? 'Falta ' : 'Faltan ') + cuenta(faltan) : 'Rango máximo';
    buscar('.vp-barra i').style.width = (meta ? 100 * (datos.ganadas - base) / (meta - base) : 100) + '%';
    buscar('[data-vp-repetir]').hidden = !disponible;
    buscar('[data-vp-salir]').hidden = !prueba();
    buscar('.vp-podio').style.setProperty('--luz', disponible && tipo !== 'icono' ? luz(tipo, n) : '#ff2447');
    buscar('.vp-escena').innerHTML = disponible ? pieza(n,'hero') + Array.from({ length: 18 }, (_,i) => `<i style="--g:${i*20}deg;--r:${70+i%5*15}px"></i>`).join('') : candado;
    for (const b of lista.querySelectorAll('button')) b.setAttribute('aria-pressed', String(+b.dataset.vpItem === n));
  }

  function elegir(t) {
    tipo = t;
    const a = avance(datos);
    const cantidades = { rango:[a.rango, rangos.length], nivel:[HITOS.filter(n => n <= a.nivel).length, HITOS.length], icono:[ganados.size, grupos.length] };
    for (const b of raiz.querySelectorAll('[data-vp-tab]')) {
      b.setAttribute('aria-pressed', String(b.dataset.vpTab === t));
      b.querySelector('small').textContent = cantidades[b.dataset.vpTab].join('/');
    }
    lista.dataset.tipo = t;
    lista.innerHTML = ({ rango:rangos, nivel:HITOS, icono:iconos })[t].map(n => {
      if (t === 'icono' ? !ganados.has(n) : n > a[t]) {
        const meta = t === 'rango' ? cuenta(RANGOS[n-1][1]) : t === 'nivel' ? n + (n === 1 ? ' partida' : ' partidas') : 'Bloqueado';
        return `<div>${candado}<span>${meta}</span></div>`;
      }
      return `<button type="button" data-vp-item="${n}">${pieza(n,'coleccion')}<span>${esc(titulo(n))}</span></button>`;
    }).join('');
    destacar(t === 'icono' ? [...ganados][0] : a[t] || null);
  }

  function reiniciar() {
    salirDePrueba();
    datos = { ...({ cero:{ jugadas:0, ganadas:0 }, cerca:{ jugadas:59, ganadas:54 }, todo:{ jugadas:99, ganadas:66 } }[modo.value] ?? totales) };
    ganados = new Set(({ cero:[], cerca:[0], todo:iconos })[modo.value] ?? propios);
    nota.textContent = prueba() ? 'Simulación sin efecto en tu cuenta.' : 'Simular no cambia tu cuenta.';
    elegir('rango');
  }

  function ganar() {
    if (!prueba()) modo.value = 'copia';
    const antes = avance(datos);
    datos.ganadas++;
    datos.jugadas++;
    const eventos = subidas(antes, avance(datos));
    if (datos.ganadas === 1 && (modo.value === 'cero' || !logros['primera-victoria']?.nivel)) {
      eventos.push({ tipo:'insignia', titulo:'¡Insignia desbloqueada!', nombre:'Rompehielos', detalle:'Primera victoria',
        dibujo:insignia('bandera', { rareza:'comun', nivel:1, niveles:1, clase:'conseguido' }) });
      if (!ganados.has(0)) {
        ganados.add(0);
        eventos.push({ tipo:'icono', titulo:'¡Icono desbloqueado!', nombre:grupos[0].nombre, detalle:'Primer logro del grupo', dibujo:simbolo(grupos[0].id,'aviso') });
      }
    }
    nota.textContent = JUEGOS[juego.value] + ' · Victoria simulada. Tu cuenta no cambia.';
    elegir('rango');
    mostrar(eventos.map(e => ({ ...e, simulacion:true })));
  }
  modo.onchange = reiniciar;
  buscar('[data-vp-ganar]').onclick = ganar;
  buscar('[data-vp-salir]').onclick = () => { modo.value = 'real'; reiniciar(); modo.focus({ preventScroll:true }); };
  buscar('[data-vp-repetir]').onclick = () => destacar(valor);
  lista.onclick = e => {
    const boton = e.target.closest('[data-vp-item]');
    if (!boton) return;
    destacar(+boton.dataset.vpItem);
    if (buscar('.vp-podio').getBoundingClientRect().bottom < 100) raiz.scrollIntoView({ block:'start' });
  };
  for (const b of raiz.querySelectorAll('[data-vp-tab]')) b.onclick = () => elegir(b.dataset.vpTab);
  signal.addEventListener('abort', salirDePrueba, { once:true });
  reiniciar();
  raiz.hidden = false;
}
