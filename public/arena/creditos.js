// Lo que en el Resumen de tu perfil solo ves tú: tu correo y tus conexiones, y tus créditos VANTS con sus movimientos. Los datos
// son de /api/arena/yo (`u.datos`) y de /api/arena/cuenta/conexiones.
import { esc, icono } from './base.js';
import { accion, cabeza, numero, plural, verMas } from './ficha-piezas.js';

const MOVIMIENTOS = 4;
const enumerar = (nombres) => (nombres.length < 2 ? nombres.join('') : nombres.slice(0, -1).join(', ') + ' y ' + nombres.at(-1));
function fechaCorta(s) {
  const texto = String(s || '');
  const d = new Date(texto.replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(texto) || !/\d:\d/.test(texto) ? '' : 'Z'));
  return isNaN(d) ? texto : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
}

// `conexiones`: los nombres de tus cuentas vinculadas, null si no se han podido leer o undefined mientras llegan.
export const filasDeCuenta = (u, conexiones) => `<dl class="va-pf-filas">
    <div><dt>Correo</dt><dd>${u?.datos?.jugador?.correoVerificado ? '<b data-ok>Verificado</b>' : '<b>Sin confirmar</b>'}</dd></div>
    <div><dt>Conexiones</dt><dd><b>${conexiones ? esc(enumerar(conexiones)) || 'Ninguna todavía' : conexiones === null ? 'No se pudieron cargar' : 'Cargando…'}</b><a href="#configuracion/conexiones">Vincular</a></dd></div>
  </dl>`;

function movimiento(m) {
  const delta = Number(m.delta) || 0;
  return `<li data-signo="${delta >= 0 ? 'mas' : 'menos'}"><i class="va-pf-punto"></i><span class="va-pf-ficha">${icono(delta >= 0 ? 'regalo' : 'pagos')}</span>
    <div><b>${esc(String(m.motivo || 'Movimiento').replace(/_/g, ' '))}</b><small>${esc(fechaCorta(m.creado))}</small></div>
    <span class="va-pf-delta">${delta >= 0 ? '+' : '−'}${numero(Math.abs(delta))}</span></li>`;
}
// Los créditos llegan en vivo de su servicio: null es que no respondió, no que estén a cero.
export function creditosDe(u, estado = {}) {
  const c = u?.datos?.creditos;
  const todos = c && Array.isArray(c.movimientos) ? c.movimientos : [];
  const movimientos = estado.movimientos ? todos : todos.slice(0, MOVIMIENTOS);
  const ganado = todos.reduce((s, m) => s + Math.max(0, Number(m.delta) || 0), 0);
  const gastado = todos.reduce((s, m) => s + Math.max(0, -(Number(m.delta) || 0)), 0);
  const cifra = (nombre, valor, nota) => `<div><dt>${nombre}</dt><dd>${valor}</dd><small>${nota}</small></div>`;
  return `${cabeza('pagos', 'Créditos VANTS', 'Tu saldo y lo último de tu billetera. Solo lo ves tú.', accion('#recompensas', 'Ganar créditos'))}
    <div class="va-pf-saldo">
      <div class="va-pf-emblema">${c ? `<b>${numero(c.saldo)}</b><span>créditos</span>` : '<b>—</b><span>No disponible</span>'}</div>
      <dl class="va-pf-cifras">
        ${cifra('Racha', c ? plural(Number(c.racha) || 0, 'día', 'días') : '—', 'bono diario seguido')}
        ${cifra('Ganado', !c ? '—' : ganado ? '+' + numero(ganado) : '0', 'en tus últimos movimientos')}
        ${cifra('Gastado', !c ? '—' : gastado ? '−' + numero(gastado) : '0', 'en tus últimos movimientos')}
        ${cifra('Último', todos.length ? esc(fechaCorta(todos[0].creado)) : '—', 'movimiento')}
      </dl>
    </div>
    <h3 id="va-pf-movimientos" tabindex="-1">Últimos movimientos</h3>
    ${movimientos.length ? `<ol class="va-pf-movimientos va-pf-linea-tiempo">${movimientos.map(movimiento).join('')}</ol>` : c ? '<p class="va-pf-vacio">Todavía no hay movimientos.</p>' : '<p class="va-pf-fallo" role="alert">No se pudieron cargar tus créditos. Vuelve a abrir tu perfil para intentarlo.</p>'}
    ${movimientos.length < todos.length ? verMas('movimientos', 'Ver más') : ''}`;
}
