import { esc } from './base.js';
import { gestos, plazaReservada } from './gestos.js';

const errores = {
  sin_sesion: 'Entra de nuevo para continuar.',
  limite_mensual: 'Alcanzaste tu límite de torneos de este mes.',
  plazas_plan: 'Elige menos plazas o cambia a PRO.',
  datos_invalidos: 'Revisa el nombre, el juego y las plazas.',
  sin_plazas: 'La lista de inscritos ha cambiado. Revisa las plazas disponibles.',
  faltan_jugadores: 'Espera a que se complete la lista de jugadores.',
  solo_rival: 'Solo el rival puede confirmar ese resultado.',
};
const estados = { abierta: 'Inscripción abierta', en_curso: 'En juego', finalizada: 'Finalizada', cancelada: 'Cancelada' };
const boton = (accion, texto, i = '', ganador = '') => `<button type="button" class="va-rk-secundario" data-copa="${accion}" data-cruce="${i}" data-ganador="${ganador}">${texto}</button>`;

function tarjeta(c, yo) {
  const nick = pid => esc(c.jugadores.find(j => j.pid === pid)?.nick || 'Jugador');
  const inscrito = c.jugadores.some(j => j.pid === yo);
  const completa = c.jugadores.length === c.plazas;
  let acciones = '';
  if (c.estado === 'abierta') {
    if (inscrito) acciones = boton('salir', 'Salir del torneo');
    else if (!completa) acciones = yo ? boton('unirse', 'Inscribirme') : '<a href="/entrar">Entrar para jugar</a>';
    if (yo === c.autor) {
      if (completa) acciones += boton('iniciar', 'Empezar torneo');
      acciones += boton('cancelar', 'Cancelar torneo');
    }
  }
  const cruce = (p,i) => {
    const juega = [p.a,p.b].includes(yo);
    const r = p.propuesta;
    let resultado = p.ganador ? `Ganó ${nick(p.ganador)}` : 'En juego';
    if (r) {
      resultado = `Por confirmar · ${nick(r.ganador)}`;
      if (juega && r.por !== yo) resultado += boton('confirmar', 'Confirmar', i, r.ganador) + boton('rechazar', 'Rechazar', i, r.ganador);
    } else if (juega && !p.ganador) {
      resultado = boton('resultado', 'Gané', i, yo) + boton('resultado', 'Perdí', i, yo === p.a ? p.b : p.a);
    }
    return `<li><span>Ronda ${p.ronda} · ${nick(p.a)} vs. ${nick(p.b)}</span><div>${resultado}</div></li>`;
  };
  return `<article data-id="${c.id}">
    <small>${c.juego.toUpperCase()} · Individual · ${estados[c.estado]}</small>
    <h3>${esc(c.nombre)}</h3>
    <p>${c.jugadores.length} de ${c.plazas} plazas ocupadas${c.autor === yo ? ' · Organizas tú' : ''}</p>
    <div>${acciones}</div>
    ${c.campeon ? `<strong>Campeón · ${nick(c.campeon)}</strong>` : ''}
    ${c.cruces.length ? `<ul>${c.cruces.map(cruce).join('')}</ul>` : `<p>${c.jugadores.map(j => `<a href="#u/${j.pid}" data-jugador="${j.pid}">${esc(j.nick)}</a>`).join(' · ')}</p>`}
  </article>`;
}

export function montarCopas(page, usuario, signal, alCrear, elegido = new URLSearchParams()) {
  const lista = page.querySelector('[data-copas]');
  const dialogo = page.querySelector('.va-copa-dialogo');
  const aviso = page.querySelector('[data-aviso-copas]');
  const gesto = gestos(signal);
  let datos, pestaña, juego, ocupado = false;
  const pedir = async (accion = '', cuerpo) => {
    const token = usuario.conSesion && window.VantsSesion?.token();
    const r = await fetch('/api/arena/copas' + (accion ? '/' + accion : ''), {
      method: accion ? 'POST' : 'GET', signal, cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
    const d = await r.json();
    if (!r.ok || !d.ok) throw new Error(d.error);
    return d;
  };
  function pintar(tab = pestaña, filtro = juego) {
    pestaña = tab;
    juego = filtro;
    if (!datos) return;
    const { yo, copas } = datos;
    const visibles = copas.filter(c => {
      if (tab === 'mios') return yo && (c.autor === yo || c.jugadores.some(j => j.pid === yo));
      return (!filtro || c.juego === filtro) && (tab === 'finalizados' ? c.estado === 'finalizada' : ['abierta','en_curso'].includes(c.estado));
    });
    lista.innerHTML = visibles.length ? `<header><h2>Torneos de la comunidad</h2>${boton('actualizar','Actualizar')}</header>
      <p>Eliminación directa. El rival debe confirmar el resultado. Desde 5 minutos de juego, cada cruce cuenta como partida para los créditos.</p>
      ${visibles.map(c => tarjeta(c, yo)).join('')}` : '';
    const vacio = page.querySelector('#va-tn-panel .va-rk-vacio:not([role="alert"])');
    if (vacio && tab !== 'mios') vacio.hidden = visibles.length > 0;
  }
  async function actualizar() {
    datos = await pedir();
    pintar();
  }
  async function actuar(accion, cuerpo) {
    if (ocupado) return;
    ocupado = true;
    const mensaje = dialogo.open ? dialogo.querySelector('[role="alert"]') : aviso;
    mensaje.textContent = '';
    try {
      if (accion !== 'actualizar') await pedir(accion, cuerpo);
      if (accion === 'crear') {
        dialogo.close();
        alCrear();
        aviso.textContent = 'Torneo publicado. Puedes inscribirte también como jugador.';
      }
      await actualizar();
      const copa = accion === 'unirse' && lista.querySelector(`[data-id="${CSS.escape(cuerpo.id)}"]`);
      if (copa) {
        aviso.textContent = `Estás dentro de «${copa.querySelector('h3').textContent}».`;
        gesto(plazaReservada(copa, copa.querySelector('h3'), copa.querySelector(`[data-jugador="${CSS.escape(datos.yo)}"]`)));
      }
    } catch (e) {
      if (signal.aborted) return;
      (dialogo.open ? mensaje : aviso).textContent = errores[e.message] || 'Revisa la lista actualizada y vuelve a intentarlo.';
      await actualizar().catch(() => {});
    } finally { ocupado = false; }
  }
  lista.addEventListener('click', e => {
    const b = e.target.closest('[data-copa]');
    if (!b) return;
    const { copa, cruce, ganador } = b.dataset;
    if (copa === 'cancelar' && !window.confirm('¿Cancelar el torneo? Seguirá contando para el límite del mes.')) return;
    actuar(copa, { id: b.closest('article')?.dataset.id, cruce: Number(cruce), ganador });
  });
  page.querySelector('button[data-crear-copa]')?.addEventListener('click', async () => {
    try { await actualizar(); } catch { aviso.textContent = 'No se pudo consultar tu plan. Inténtalo de nuevo.'; return; }
    const { limite, usados } = datos;
    const lleno = usados >= limite.maximo;
    const pedidas = Number(elegido.get('plazas'));
    const plazas = [2,4,8,16,32].includes(pedidas) ? Math.min(pedidas, limite.plazas) : 4;
    dialogo.innerHTML = `<form>
      <small>COMUNIDAD · Individual</small>
      <h2 id="titulo-copa">Crear torneo</h2>
      <p>Eliminación directa. Al completar las plazas, podrás iniciar el cuadro desde Mis torneos.</p>
      <label>Nombre del torneo<input required minlength="3" maxlength="60" name="nombre" placeholder="Copa del viernes" value="${esc((elegido.get('nombre') ?? '').slice(0, 60))}"></label>
      <label>Juego<select name="juego"><option value="cs2">CS2</option><option value="valorant" ${(elegido.get('juego') ?? juego) === 'valorant' ? 'selected' : ''}>VALORANT</option></select></label>
      <label>Jugadores<select name="plazas">${[2,4,8,16,32].map(n => `<option value="${n}" ${n === plazas ? 'selected' : ''} ${n > limite.plazas ? 'disabled' : ''}>${n}${n > limite.plazas ? ' · PRO' : ''}</option>`).join('')}</select></label>
      <p>Has creado ${usados} de ${limite.maximo} este mes. Máximo de ${limite.plazas} jugadores por torneo. Cancelar no devuelve el cupo.</p>
      ${pedidas > limite.plazas ? `<b>Para ${pedidas} jugadores hace falta PRO. Con tu plan, hasta ${limite.plazas}.</b>` : ''}
      ${lleno ? '<b>Alcanzaste el límite mensual.</b>' : ''}
      ${limite.maximo === 1 ? '<a href="#planes">Con PRO puedes crear 8 al mes de hasta 32 jugadores</a>' : ''}
      <div role="alert"></div>
      <footer><button type="button" class="va-rk-secundario">Volver</button><button type="submit" class="va-rk-cta" ${lleno ? 'disabled' : ''}>Publicar torneo</button></footer>
    </form>`;
    dialogo.querySelector('button[type=button]').onclick = () => dialogo.close();
    dialogo.querySelector('form').onsubmit = e => {
      e.preventDefault();
      const b = Object.fromEntries(new FormData(e.target));
      actuar('crear', { ...b, plazas: Number(b.plazas) });
    };
    dialogo.showModal();
  });
  actualizar().catch(() => { if (!signal.aborted) aviso.textContent = 'No se pudieron cargar los torneos de la comunidad.'; });
  return pintar;
}
