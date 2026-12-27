// Jugar con sesión (#cs2/play): la cola de VANTS (/api/arena/jugar, src/jugar.js) con la forma de la
// pantalla de la web de referencia. Textos, marca y código propios.
// Tu sala (tú en el centro, invitados y huecos que se completan solos), modo, región, Buscar y, al
// emparejar, la partida con mapa, equipos y el resultado. La vista se actualiza sola cada pocos segundos.
import { olvidarFicha, seguirMia } from './ficha-datos.js';
import { registrar } from './progreso.js';
import { invitarAmigos } from './amigos.js';
import { pedirArena } from './api.js';
import { cerrar, dialogo, esc, icono } from './base.js';

const MODOS = { duelo: ['1V1', 'Duelo'], pareja: ['2V2', 'Pareja'], equipo: ['5V5', 'Escuadra'] };
const REGIONES = { 'latam-norte': 'LATAM Norte', 'latam-sur': 'LATAM Sur', norteamerica: 'Norteamérica' };
const MAPAS = 'Mirage, Dust II, Nuke, Inferno y Anubis';
const DISCORD = 'https://discord.gg/7HdrQffZUj';
// Dónde va cada jugador de la sala: tú en el centro y los demás a tu alrededor.
const ORDEN = { 1: [0], 2: [0, 1], 5: [2, 1, 3, 0, 4] };
const CADA_MS = 3000;
const ERRORES = {
  sala_no_encontrada: 'No hay ninguna sala con ese código.',
  codigo_invalido: 'El código tiene 6 letras o números.',
  sala_llena: 'Esa sala ya está completa.',
  sala_ocupada: 'Esa sala está buscando partida o jugando. Prueba en un rato.',
  en_busqueda: 'Cancela la búsqueda antes.',
  en_partida: 'Termina o deja tu partida antes.',
  solo_lider: 'Solo el líder de la sala puede hacerlo.',
  sala_grande: 'Sois demasiados para ese modo.',
  resultado_invalido: 'Revisa el resultado: rondas de 0 a 99 y no 0–0.',
  propuesta_invalida: 'El marcador ha cambiado o tu equipo ya lo propuso. Revisa la partida.',
  ya_reportada: 'Otro jugador ya apuntó el resultado.',
  sin_partida: 'Esa partida ya no está abierta.',
  sin_sesion: 'Tu sesión ha caducado. Vuelve a entrar.',
};
const mensaje = (codigo) => ERRORES[codigo] || 'No se pudo completar. Inténtalo de nuevo.';

const trazo = (d) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const GALONES = trazo('M5 13l7-6 7 6M5 19l7-6 7 6');
const CORONA = trazo('M3 18h18M4 16 3 7l5 4 4-6 4 6 5-4-1 9z');
const PLAY = trazo('M7 5v14l11-7z');

const dosCifras = (n) => String(n).padStart(2, '0');
function transcurrido(desde) {
  const s = Math.max(0, Math.floor((Date.now() - Date.parse(desde)) / 1000));
  return dosCifras(Math.floor(s / 60)) + ':' + dosCifras(s % 60);
}
const foto = (url) => esc(url || '/ui/vants-emblema-v.png');

export function jugar(page, usuario, signal) {
  page.innerHTML = `<section class="va-jg" aria-labelledby="va-jg-titulo">
  <div class="va-jg-cabeza"><span class="va-jg-galones">${GALONES}</span><h1 id="va-jg-titulo">Jugar</h1></div>
  <p class="va-jg-cargando" role="status">Cargando tu sala…</p>
</section>`;
  const raiz = page.querySelector('.va-jg');
  let datos = null;
  let firma = '';
  let ocupado = false;

  const pedir = (accion, cuerpo) =>
    pedirArena('jugar' + (accion ? '/' + accion : ''), { cuerpo: accion ? cuerpo || {} : undefined, signal });

  function avisar(texto) {
    const caja = raiz.querySelector('.va-jg-error');
    if (!caja) return;
    caja.textContent = texto;
    caja.hidden = !texto;
  }

  // Acción de la sala o de la partida; pinta lo que devuelve el servidor.
  async function hacer(accion, cuerpo, { caja } = {}) {
    if (ocupado) return null;
    ocupado = true;
    try {
      const d = await pedir(accion, cuerpo);
      pintar(d);
      return d;
    } catch (e) {
      if (signal.aborted) return null;
      if (caja) {
        caja.textContent = mensaje(e.codigo);
        caja.hidden = false;
      } else avisar(mensaje(e.codigo));
      return null;
    } finally {
      ocupado = false;
    }
  }

  function huecos(sala) {
    const puedeInvitar = sala.estado === 'formando';
    const yo = sala.miembros.filter((m) => m.tu);
    const otros = sala.miembros.filter((m) => !m.tu);
    const sitios = Array(sala.plazas).fill(null);
    [...yo, ...otros].forEach((m, i) => (sitios[ORDEN[sala.plazas][i]] = m));
    const pastilla = sala.estado === 'buscando' ? 'Buscando' : 'En la sala';
    return sitios
      .map((m) =>
        m
          ? `<li class="va-jg-hueco va-jg-ocupado${m.tu ? ' va-jg-tu' : ''}">
  ${m.lider ? `<span class="va-jg-corona" role="img" aria-label="Líder de la sala">${CORONA}</span>` : ''}
  <span class="va-jg-foto"><img alt="" src="${foto(m.foto)}"></span>
  <span class="va-jg-nombre"><b>${esc(m.nick)}</b>${m.tu ? '<small>Tú</small>' : ''}<span class="va-jg-pastilla">${pastilla}</span></span>
</li>`
          : `<li class="va-jg-hueco va-jg-libre">
  <button type="button" data-invitar${puedeInvitar ? '' : ' disabled'}><span class="va-jg-mas">${icono('mas')}</span>Invitar</button>
  <small title="Si no invitas a nadie, este hueco lo ocupa otro jugador de la cola.">Se completa solo</small>
</li>`,
      )
      .join('');
  }

  function estadoBusqueda(d) {
    const { sala, cola } = d;
    if (sala.estado !== 'buscando') return '';
    const n = cola.buscando;
    const pocos = n < sala.plazas * 2
      ? '<p>Aún no hay jugadores suficientes para formar los dos equipos. Invita a un amigo o sigue esperando.</p>'
      : '';
    return `<p class="va-jg-buscando"><span class="va-jg-giro" aria-hidden="true"></span><strong>Buscando partida</strong> <span data-reloj>${transcurrido(sala.buscandoDesde)}</span></p>
<p>${n} ${n === 1 ? 'jugador buscando' : 'jugadores buscando'} ${MODOS[sala.modo][0]} en ${REGIONES[sala.region]}</p>${pocos}<p class="va-jg-nota">Buscamos un nivel parecido. El margen aumenta durante los primeros tres minutos.</p>`;
  }

  function cabeza(sala) {
    const cambia = sala.lider && sala.estado === 'formando';
    const opciones = Object.entries(MODOS)
      .map(([v, [corto, nombre]]) => `<option value="${v}"${v === sala.modo ? ' selected' : ''}>${corto} · ${nombre}</option>`)
      .join('');
    return `<div class="va-jg-cabeza">
  <span class="va-jg-galones">${GALONES}</span>
  <h1 id="va-jg-titulo">${MODOS[sala.modo][1]}</h1>
  <label class="va-jg-modo"><span>Modo</span><select data-modo${cambia ? '' : ' disabled'}>${opciones}</select></label>
</div>`;
  }

  function vistaSala(d) {
    const { sala } = d;
    const boton = sala.estado === 'buscando'
      ? '<button type="button" class="va-jg-buscar va-jg-cancelar" data-accion="cancelar">Cancelar búsqueda</button>'
      : sala.lider
        ? '<button type="button" class="va-jg-buscar" data-accion="buscar">Buscar</button>'
        : '<button type="button" class="va-jg-buscar" disabled>Esperando al líder</button>';
    const salir = sala.estado === 'formando' && sala.miembros.length > 1
      ? '<button type="button" class="va-jg-enlace" data-accion="salir">Salir de la sala</button>'
      : '';
    const unirse = sala.estado === 'formando'
      ? '<button type="button" class="va-jg-enlace" data-codigo>Unirme con un código</button>'
      : '';
    const caducada = sala.aviso === 'caducada' && sala.estado === 'formando'
      ? '<p class="va-jg-nota">Tu búsqueda se detuvo tras 15 minutos sin rival. Vuelve a buscar cuando quieras.</p>'
      : '';
    return `${cabeza(sala)}${caducada}
<ol class="va-jg-huecos" style="--n:${sala.plazas}" aria-label="Tu sala: ${sala.miembros.length} de ${sala.plazas}">${huecos(sala)}</ol>
<div class="va-jg-accion">${boton}<button type="button" class="va-jg-ajustes" data-region aria-label="Región y mapa" title="Región y mapa">${icono('ajustes')}</button></div>
<p class="va-jg-linea">${PLAY}${REGIONES[sala.region]} · mapa al azar</p>
<div class="va-jg-estado" role="status" aria-live="polite">${estadoBusqueda(d)}</div>
<p class="va-jg-error" role="alert" hidden></p>
<p class="va-jg-pie">${salir}${unirse}</p>`;
  }

  function vistaPartida(d) {
    const p = d.partida;
    const titulo = { en_juego: 'Partida encontrada', pendiente: 'Pendiente de confirmación', disputa: 'Resultado en disputa', terminada: 'Partida terminada' }[p.estado] || 'Partida sin resultado';
    const equipo = (n, jugadores) => `<div class="va-jg-equipo" data-equipo="${n}"${p.tuEquipo === n ? ' data-tuyo' : ''}>
  <h3>Equipo ${n === 1 ? 'A' : 'B'}</h3>
  <ul>${jugadores.map((j) => `<li><span class="va-jg-mini"><img alt="" src="${foto(j.foto)}"></span><b>${esc(j.nick)}</b>${j.tu ? '<small>Tú</small>' : ''}</li>`).join('')}</ul>
</div>`;
    let cierre;
    if (p.estado === 'en_juego') {
      cierre = `<ol class="va-jg-pasos">
  <li>Quedad en el <a href="${DISCORD}" target="_blank" rel="noopener noreferrer">Discord de VANTS</a> para jugar juntos.</li>
  <li>El primer jugador del equipo A crea una partida privada de CS2 en ${esc(p.mapa)} e invita a los demás.</li>
  <li>Al acabar, un jugador propone el marcador y el equipo contrario lo confirma.</li>
</ol>
<form class="va-jg-resultado">
  <label><span>Rondas del equipo A</span><input type="number" name="a" min="0" max="99" step="1" inputmode="numeric" required></label>
  <span class="va-jg-guion" aria-hidden="true">–</span>
  <label><span>Rondas del equipo B</span><input type="number" name="b" min="0" max="99" step="1" inputmode="numeric" required></label>
  <button type="submit" class="va-btn va-accent">Guardar resultado</button>
</form>
<p class="va-jg-error" role="alert" hidden></p>
<button type="button" class="va-jg-enlace" data-accion="lobby">Salir de la partida</button>`;
    } else if (p.estado === 'pendiente' || p.estado === 'disputa') {
      cierre = `<div class="va-jg-acuerdo" role="status">
        ${p.estado === 'disputa' ? `<p>El marcador se impugnó. Esta partida no puntúa. Si necesitas ayuda, copia la referencia y envíala a Soporte.</p>
          <code>${esc(p.id)}</code><a class="va-btn" href="#soporte?disputa">Abrir soporte</a>` :
          `<p class="va-jg-final">Equipo A · ${p.resultado.a}–${p.resultado.b} · Equipo B</p>
          ${p.puedeConfirmar ? `<p>El otro equipo propone este marcador. Si lo impugnas, la partida quedará sin puntos.</p>
            <button type="button" class="va-btn va-accent" data-accion="confirmar">Confirmar resultado</button>
            <button type="button" class="va-btn" data-accion="disputar">Impugnar resultado</button>` :
            '<p>Tu equipo envió el marcador. Falta que lo confirme un rival.</p>'}
          <p>El plazo vence cuatro horas después de formar la partida.</p>`}
        </div>
        <p class="va-jg-error" role="alert" hidden></p>
        <button type="button" class="va-jg-enlace" data-accion="lobby">Volver a la sala</button>`;
    } else {
      const r = p.resultado;
      const final = r
        ? `${r.a > r.b ? 'Ganó el equipo A' : r.b > r.a ? 'Ganó el equipo B' : 'Empate'} · ${r.a}–${r.b}`
        : 'El resultado no se confirmó en 4 horas.';
      cierre = `<p class="va-jg-final">${final}</p>
<p class="va-jg-error" role="alert" hidden></p>
<button type="button" class="va-btn va-accent" data-accion="lobby">Volver a la sala</button>`;
    }
    return `${cabeza(d.sala)}
<section class="va-jg-partida" aria-labelledby="va-jg-partida-titulo">
  <h2 id="va-jg-partida-titulo">${titulo}</h2>
  <p class="va-jg-ficha">${esc(p.mapa)} · ${REGIONES[p.region] || esc(p.region)} · ${MODOS[p.modo]?.[0] || ''}</p>
  <div class="va-jg-equipos">${equipo(1, p.equipos[0])}<span class="va-jg-vs">VS</span>${equipo(2, p.equipos[1])}</div>
  ${cierre}
</section>`;
  }

  function pintar(d) {
    const anterior = datos?.partida;
    datos = d;
    const nueva = JSON.stringify(d);
    if (nueva === firma) return;
    firma = nueva;
    const p = d.partida;
    if (p?.estado === 'terminada' && ['en_juego', 'pendiente'].includes(anterior?.estado) && anterior.id === p.id) {
      // Una sola lectura al cerrar la partida, también si el resultado lo apuntó otro jugador.
      olvidarFicha();
      seguirMia(null, ficha => registrar(ficha, p), signal).catch(() => {}); // se recupera al abrir el perfil
    }
    const activo = document.activeElement;
    const enfoque = raiz.contains(activo) ? activo.dataset.accion || (activo.matches('[data-modo]') ? 'modo' : '') : '';
    raiz.innerHTML = d.partida ? vistaPartida(d) : vistaSala(d);
    if (enfoque) raiz.querySelector(enfoque === 'modo' ? '[data-modo]' : '.va-jg-buscar, [data-accion="lobby"]')?.focus();
  }

  function fallo(e) {
    if (signal.aborted) return;
    const sesion = e.codigo === 'sin_sesion';
    raiz.innerHTML = `<div class="va-jg-cabeza"><span class="va-jg-galones">${GALONES}</span><h1 id="va-jg-titulo">Jugar</h1></div>
<div class="va-jg-fallo" role="alert"><p>${sesion ? mensaje('sin_sesion') : 'No se pudo cargar tu sala.'}</p>${
      sesion ? '<a class="va-btn va-accent" href="/entrar">Entrar</a>' : '<button type="button" class="va-btn" data-reintentar>Reintentar</button>'
    }</div>`;
  }

  async function cargar() {
    try {
      const previa = datos;
      const actual = await pedir();
      if (!signal.aborted && !ocupado && previa === datos) pintar(actual);
    } catch (e) {
      if (!datos) fallo(e);
    }
  }

  function invitar() {
    const sala = datos.sala;
    const enlace = location.origin + location.pathname + '#cs2/play?sala=' + sala.codigo;
    const d = dialogo('va-jg-invitar', 'Invita a tu sala', 'va-jg-dialogo');
    d.innerHTML = `<div class="va-jg-dialogo-cabeza"><h2>Invita a tu sala</h2>${cerrar}</div>
<p>Comparte el enlace o el código con un amigo con cuenta VANTS. Al abrirlo entra en tu sala.</p>
<div data-amigos></div>
<label class="va-jg-campo"><span>Enlace de invitación</span><input readonly value="${esc(enlace)}"></label>
<button type="button" class="va-btn" data-copiar="${esc(enlace)}">Copiar enlace</button>
<p class="va-jg-codigo-titulo">Código de la sala</p>
<strong class="va-jg-codigo-grande">${esc(sala.codigo)}</strong>
<button type="button" class="va-btn" data-copiar="${esc(sala.codigo)}">Copiar código</button>
<p class="va-jg-copiado" role="status"></p>`;
    d.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-copiar]');
      if (!b) return;
      try {
        await navigator.clipboard.writeText(b.dataset.copiar);
        d.querySelector('.va-jg-copiado').textContent = 'Copiado.';
      } catch {
        d.querySelector('input').select();
        d.querySelector('.va-jg-copiado').textContent = 'Selecciona y copia el enlace.';
      }
    });
    invitarAmigos(d.querySelector('[data-amigos]'), '¿Entras en mi sala? ' + enlace);
    d.showModal();
  }

  function unirseConCodigo() {
    const d = dialogo('va-jg-codigo', 'Unirme con un código', 'va-jg-dialogo');
    d.innerHTML = `<form class="va-jg-form">
  <div class="va-jg-dialogo-cabeza"><h2>Unirme con un código</h2>${cerrar}</div>
  <p>Escribe el código de 6 letras o números que te pasó tu amigo.</p>
  <label class="va-jg-campo"><span>Código de la sala</span><input name="codigo" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label>
  <p class="va-jg-error" role="alert" hidden></p>
  <button type="submit" class="va-btn va-accent">Unirme</button>
</form>`;
    d.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const caja = d.querySelector('.va-jg-error');
      caja.hidden = true;
      const hecho = await hacer('unirse', { codigo: e.target.codigo.value }, { caja });
      if (hecho) d.close();
    });
    d.showModal();
    d.querySelector('input').focus();
  }

  function region() {
    const sala = datos.sala;
    const cambia = sala.lider && sala.estado === 'formando';
    const d = dialogo('va-jg-region', 'Región y mapa', 'va-jg-dialogo');
    const opciones = Object.entries(REGIONES)
      .map(([v, nombre]) => `<label class="va-jg-opcion"><input type="radio" name="region" value="${v}"${v === sala.region ? ' checked' : ''}${cambia ? '' : ' disabled'}> ${nombre}</label>`)
      .join('');
    d.innerHTML = `<form class="va-jg-form">
  <div class="va-jg-dialogo-cabeza"><h2>Región y mapa</h2>${cerrar}</div>
  <fieldset><legend>Región</legend>${opciones}</fieldset>
  <p>El mapa sale al azar entre ${MAPAS} cuando se forma la partida.</p>
  ${cambia ? '' : '<p class="va-jg-nota">Solo el líder de la sala cambia la región, y no mientras busca.</p>'}
  <p class="va-jg-error" role="alert" hidden></p>
  ${cambia ? '<button type="submit" class="va-btn va-accent">Guardar</button>' : ''}
</form>`;
    d.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const caja = d.querySelector('.va-jg-error');
      const hecho = await hacer('sala', { region: e.target.region.value }, { caja });
      if (hecho) d.close();
    });
    d.showModal();
  }

  raiz.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (['confirmar','disputar'].includes(b.dataset.accion)) {
      hacer(b.dataset.accion, { partida: datos.partida.id, ...datos.partida.resultado });
    } else if (b.dataset.accion) hacer(b.dataset.accion);
    else if (b.hasAttribute('data-invitar')) invitar();
    else if (b.hasAttribute('data-codigo')) unirseConCodigo();
    else if (b.hasAttribute('data-region')) region();
    else if (b.hasAttribute('data-reintentar')) {
      raiz.querySelector('.va-jg-fallo').innerHTML = '<p role="status">Cargando tu sala…</p>';
      cargar();
    }
  });
  raiz.addEventListener('change', (e) => {
    if (e.target.matches('[data-modo]')) hacer('sala', { modo: e.target.value });
  });
  raiz.addEventListener('submit', (e) => {
    if (!e.target.matches('.va-jg-resultado')) return;
    e.preventDefault();
    const a = Number(e.target.a.value);
    const b = Number(e.target.b.value);
    hacer('resultado', { a, b, partida: datos.partida.id });
  });

  // La vista se mantiene al día: invitados que entran, la cola y la partida.
  const ciclo = setInterval(() => {
    if (!ocupado && !document.hidden && datos) cargar();
  }, CADA_MS);
  const reloj = setInterval(() => {
    const r = raiz.querySelector('[data-reloj]');
    if (r && datos?.sala.buscandoDesde) r.textContent = transcurrido(datos.sala.buscandoDesde);
  }, 1000);
  signal.addEventListener('abort', () => {
    clearInterval(ciclo);
    clearInterval(reloj);
  });

  // Enlace de invitación: #cs2/play?sala=CODIGO mete al jugador en esa sala.
  const invitacion = new URLSearchParams(location.hash.split('?')[1] || '').get('sala');
  if (invitacion) {
    history.replaceState(null, '', location.pathname + location.search + '#cs2/play');
    pedir('unirse', { codigo: invitacion })
      .then(pintar)
      .catch(async (e) => {
        if (signal.aborted) return;
        await cargar();
        avisar(mensaje(e.codigo));
      });
  } else {
    const modo = new URLSearchParams(location.hash.split('?')[1]).get('modo');
    if (Object.hasOwn(MODOS, modo)) {
      history.replaceState(null, '', location.pathname + location.search + '#cs2/play');
      pedir('sala', { modo }).then(pintar).catch(async e => {
        if (signal.aborted) return;
        await cargar();
        avisar(mensaje(e.codigo));
      });
    } else cargar();
  }
}
