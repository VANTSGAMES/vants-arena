// Recompensas de Arena con datos reales y la forma de la web de referencia: cabecera, pestañas y
// tarjetas tipo boleto. Textos, imágenes y diseño propios.
// - Descubrir: los sorteos que publica VANTS y la tabla de créditos (GET /api/arena/recompensas), con
//   el canje de códigos (canje.js).
// - En juego (con sesión): saldo, racha y bono diario (lectura de cuenta «creditos»; el bono se
//   reclama en /int/creditos/bono) y los torneos en los que juegas (lectura «inscripciones»).
// - Historial: lo que VANTS te ha abonado (lectura «recompensas») y los sorteos finalizados.
// #recompensas?enjuego y ?historial abren esa pestaña; ?codigo[=CÓDIGO], el diálogo de canjear.
// Nada de logros ni insignias antiguos. Comparte con Torneos va-tn-tabs, va-tn-filas y va-tn-mia, y con
// Ranking va-rk-vacio, va-rk-cta y va-rk-esqueleto (interfaz.css).
import { activarTickets, boletoGratis } from './tickets.js';
import { pedirArena } from './api.js';
import { entrarYVolver, esc } from './base.js';
import { canje } from './canje.js';
import { ENTRAR_CON_STEAM, STEAM_ICONO } from './invitado.js';
import { leerCuenta } from './torneos.js';

const trazo = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;

const ICONOS = {
  boleto: 'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 6v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-6z M14 5v2m0 4v2m0 4v2',
  descubrir: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M15.5 8.5l-2 5-5 2 2-5z',
  enjuego: 'M7 6h10a5 5 0 0 1 4.7 6.8l-1.3 3.4a2.5 2.5 0 0 1-4.3.6L15 15H9l-1.1 1.8a2.5 2.5 0 0 1-4.3-.6l-1.3-3.4A5 5 0 0 1 7 6z M7 10v3m-1.5-1.5h3 M15.5 10.5h.01M17.5 12.5h.01',
  historial: 'M3 10a9 9 0 1 1 1 7M2 4v6h6M12 7v5l3 2',
  reloj: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
  moneda: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M15 9.5Q14 8 12 8t-3 2q0 1.5 3 2t3 2q0 2-3 2t-3-1.5 M12 6.5V8m0 8v1.5',
  tienda: 'M5 8h14l-1 12H6z M9 8V6a3 3 0 0 1 6 0v2',
  trofeo: 'M8 4h8v5a4 4 0 0 1-8 0z M8 6H5a3 3 0 0 0 3 4 M16 6h3a3 3 0 0 1-3 4 M12 13v4 M8 21h8 M9 17h6v4H9z',
  ir: 'M4 12h16m-6-6 6 6-6 6',
  aviso: 'M12 3 2 20h20z M12 10v4m0 3v.1',
};

const PESTANAS = [
  ['descubrir', 'Descubrir'],
  ['enjuego', 'En juego'],
  ['historial', 'Historial'],
];

// Cómo se gana cada premio de la tabla de créditos (los números llegan de la API).
const GANAR = {
  inscripcion: ['Torneos', 'Inscribe a tu equipo', 'Equipo confirmado', 'Para quien lo inscribe', 'team'],
  partido: ['Torneos', 'Gana un partido', 'Partido ganado', 'En cualquier ronda', 'vs'],
  finalista: ['Torneos', 'Llega a la final', 'Al jugar la final', 'Aunque no la ganes', 'masters'],
  campeon: ['Torneos', 'Gana el torneo', 'Al ganar la final', 'Una vez por torneo', 'crown'],
  clip: ['Clips', 'Publica un clip desde VANTS PC', 'Clip público', '', 'live'],
};
const COBRADA = {
  inscripcion: ['Inscripción en torneo', 'Torneos'],
  partido: ['Partido de torneo ganado', 'Torneos'],
  finalista: ['Finalista de torneo', 'Torneos'],
  campeon: ['Campeón de torneo', 'Torneos'],
  clip: ['Clip publicado', 'Clips'],
  carrera: ['Carrera de la semana', 'Jugar'],
};
const JUEGO = { cs2: 'CS2', valorant: 'VALORANT', lol: 'League of Legends', freefire: 'Free Fire', fortnite: 'Fortnite' };
const INSCRIPCION = { pendiente: 'Pendiente de revisión', confirmado: 'Confirmada' };
const SLUG = /^[a-z0-9][a-z0-9-]{0,139}$/;

const entero = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString('es-ES') : '—');
const fechaDe = (v) => {
  if (typeof v !== 'string') return NaN;
  const iso = v.includes('T') ? v : v.replace(' ', 'T');
  return Date.parse(/(?:[zZ]|[+-]\d\d:?\d\d)$/.test(iso) ? iso : iso + 'Z');
};
const formato = (opciones) => new Intl.DateTimeFormat('es-ES', opciones);
const DIA = formato({ day: 'numeric' });
const MES = formato({ month: 'short' });
const HORA = formato({ hour: '2-digit', minute: '2-digit' });
const LARGA = formato({ day: 'numeric', month: 'short', year: 'numeric' });
const mes = (ms) => MES.format(ms).replace('.', '');
const RELATIVO = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
function cuanto(ms) {
  const dif = ms - Date.now();
  const abs = Math.abs(dif);
  const [unidad, tam] =
    abs < 3_600_000 ? ['minute', 60_000]
    : abs < 86_400_000 ? ['hour', 3_600_000]
    : abs < 30 * 86_400_000 ? ['day', 86_400_000]
    : abs < 365 * 86_400_000 ? ['month', 30 * 86_400_000]
    : ['year', 365 * 86_400_000];
  return RELATIVO.format(Math.round(dif / tam), unidad);
}

const titulo = (icono, texto, detalle) =>
  `<div class="va-rc-titulo"><span class="va-rc-circulo">${trazo(ICONOS[icono])}</span>
    <div><h2>${texto}</h2><p>${detalle}</p></div></div>`;

const vacio = (icono, texto, detalle, extra = '', rol = '') =>
  `<div class="va-rk-vacio"${rol ? ` role="${rol}"` : ''}>
    <div class="va-rk-fondo" aria-hidden="true"><span></span><span></span></div>
    <span class="va-rk-icono">${trazo(ICONOS[icono])}</span>
    <h2>${texto}</h2><i class="va-rk-raya" aria-hidden="true"></i>
    <p>${detalle}</p>${extra}
  </div>`;

const entrar = `<a class="va-rk-cta" href="${ENTRAR_CON_STEAM}">${STEAM_ICONO}<span>Conecta con Steam</span></a>
  <p class="va-rk-otros">¿Tienes cuenta con Google, Discord o email? <a href="/entrar">Entra aquí</a>.</p>`;

const enlace = (href, texto, externo = false) =>
  `<a class="va-rc-accion" href="${esc(href)}"${externo ? ' target="_blank" rel="noopener noreferrer"' : ''}>${trazo(ICONOS.ir)}<span>${texto}</span></a>`;
const boton = (atributos, texto) =>
  `<button type="button" class="va-rc-accion" ${atributos}>${trazo(ICONOS.ir)}<span>${texto}</span></button>`;

// Tarjeta tipo boleto: arte con cinta, tipo, título, línea, corte y bloque de cifra. Todo llega escapado.
function boleto({ arte, cinta, tono = 'lima', tipo, nombre, linea, cifra, unidad, etiqueta, valor, nota = '', texto = '', accion = '' }) {
  return `<li><article class="va-rc-tarjeta">
    <div class="va-rc-arte"><img src="/ui/${arte}.webp" alt="" loading="lazy" decoding="async">
      <span class="va-rc-cinta" data-tono="${tono}">${cinta}</span></div>
    <div class="va-rc-cuerpo"><p class="va-rc-tipo">${tipo}</p><h3>${nombre}</h3>
      <p class="va-rc-linea" data-tono="${tono}">${linea}</p></div>
    <div class="va-rc-corte" aria-hidden="true"></div>
    <div class="va-rc-dato"><p class="va-rc-cifra"><strong>${cifra}</strong><span>${unidad}</span></p>
      <p class="va-rc-cuando"><small>${etiqueta}</small><b>${valor}</b>${nota ? `<small>${nota}</small>` : ''}</p></div>
    ${texto ? `<p class="va-rc-texto">${texto}</p>` : ''}${accion}
  </article></li>`;
}

function tarjetaSorteo(s, usuario, mios) {
  const inicio = Date.parse(s.empieza);
  const fin = s.termina ? Date.parse(s.termina) : inicio;
  const ahora = Date.now();
  const [cinta, tono] = fin < ahora ? ['Finalizado', 'gris'] : inicio <= ahora ? ['En curso', 'lima'] : ['Próximo', 'ambar'];
  return boleto({
    arte: 'arena',
    cinta: `${trazo(ICONOS.reloj)}${cinta}`,
    tono,
    tipo: JUEGO[s.juego] ?? 'VANTS',
    nombre: esc(s.titulo),
    linea: s.lugar ? esc(s.lugar) : 'Online',
    cifra: DIA.format(inicio),
    unidad: mes(inicio),
    etiqueta: s.tickets ? 'Apertura' : 'Se sortea',
    valor: HORA.format(inicio),
    nota: cuanto(inicio),
    texto: s.descripcion ? esc(s.descripcion) : '',
    accion: boletoGratis(s, usuario.conSesion, mios) + (s.enlace ? enlace(s.enlace, 'Cómo participar', true) : ''),
  });
}

export function recompensas(page, usuario, signal) {
  // Con qué se ha llegado. Se hace una vez: al recargar no se vuelve a abrir, y el mismo enlace sirve otra vez.
  const llegada = new URLSearchParams(location.hash.split('?')[1] ?? '');
  if (llegada.size) history.replaceState(null, '', '#recompensas');
  let actual = PESTANAS.find(([id]) => llegada.has(id))?.[0] ?? 'descubrir';
  let estado = 'cargando';
  let datos = null;
  // Lecturas de cuenta: una vez por visita; si fallan, otra al volver a la pestaña.
  const cuenta = {};
  const mios = new Map();
  const tarjeta = s => tarjetaSorteo(s, usuario, mios);
  const fallidas = new Set();
  let creditos = null; // resumen de créditos ya leído (se actualiza al reclamar el bono)

  page.innerHTML = `<section class="va-rc">
    <div class="va-tn-cabeza va-rc-cabeza"><span class="va-tn-insignia">${trazo(ICONOS.boleto)}</span>
      <div><p>Recompensas</p><h1>Premios VANTS</h1></div></div>
    <div class="va-rc-barra">
      <div class="va-tn-tabs" role="tablist" aria-label="Recompensas">${PESTANAS.map(
        ([id, texto]) =>
          `<button type="button" role="tab" id="va-rc-tab-${id}" aria-controls="va-rc-panel" aria-selected="${id === actual}" tabindex="${id === actual ? 0 : -1}">${trazo(ICONOS[id])}<span>${texto}</span></button>`,
      ).join('')}</div>
      <span class="va-rc-saldo" role="img" hidden>${trazo(ICONOS.moneda)}<strong></strong></span>
    </div>
    <div class="va-rc-panel" id="va-rc-panel" role="tabpanel" aria-labelledby="va-rc-tab-${actual}"></div>
  </section>`;
  const panel = page.querySelector('#va-rc-panel');
  const botones = [...page.querySelectorAll('[role="tab"]')];
  const saldo = page.querySelector('.va-rc-saldo');

  function leer(recurso) {
    if (fallidas.has(recurso)) {
      fallidas.delete(recurso);
      delete cuenta[recurso];
    }
    cuenta[recurso] ??= leerCuenta(recurso).catch((e) => {
      fallidas.add(recurso);
      throw e;
    });
    return cuenta[recurso];
  }

  function mostrarSaldo() {
    if (!creditos || !Number.isFinite(creditos.saldo)) return;
    saldo.querySelector('strong').textContent = entero(creditos.saldo);
    saldo.setAttribute('aria-label', `${entero(creditos.saldo)} créditos`);
    saldo.hidden = false;
  }

  // Los créditos han cambiado. El menú y el perfil los leen de `usuario.datos`, que se carga una vez por visita.
  async function creditosCambiados(saldoNuevo) {
    if (Number.isFinite(saldoNuevo) && creditos) {
      creditos.saldo = saldoNuevo;
      mostrarSaldo();
    }
    const { creditos: c } = await pedirArena('yo').catch(() => ({}));
    if (!c) return;
    if (usuario.datos) usuario.datos.creditos = c;
    if (!creditos) return;
    Object.assign(creditos, { saldo: c.saldo, racha: c.racha });
    mostrarSaldo();
    if (!signal.aborted) pintarResumen();
  }

  const canjear = canje({
    alCambiar: creditosCambiados,
    avisar(texto) {
      const aviso = panel.querySelector('[data-aviso="canje"]');
      if (aviso) aviso.textContent = texto;
    },
  });

  function pedirCreditos() {
    return leer('creditos').then((items) => {
      const c = items[0];
      if (!c || !Number.isFinite(c.saldo)) throw new Error('creditos');
      creditos ??= { ...c };
      mostrarSaldo();
      return creditos;
    });
  }

  function descubrir() {
    if (estado === 'cargando') {
      return `<div class="va-rk-esqueleto va-rc-esqueleto" aria-hidden="true">${'<span></span>'.repeat(4)}</div><p class="va-rk-oculto" role="status">Cargando las recompensas…</p>`;
    }
    if (estado === 'error') {
      return vacio('aviso', 'No se pudieron cargar las recompensas', 'Vuelve a intentarlo en un momento.',
        '<button type="button" class="va-rk-secundario" data-reintentar>Reintentar</button>', 'alert');
    }
    const { sorteos, premios, clipsDia, carrera, bono } = datos;
    let listaSorteos;
    if (!sorteos) {
      listaSorteos = `<div class="va-rc-nota" role="alert">${trazo(ICONOS.aviso)}<p>No se pudieron cargar los sorteos.</p>
        <button type="button" class="va-rk-secundario" data-reintentar>Reintentar</button></div>`;
    } else if (!sorteos.proximos.length) {
      listaSorteos = `<p class="va-rc-nota">${trazo(ICONOS.reloj)}<span>No hay sorteos abiertos ahora. Cuando VANTS publique uno lo verás aquí, con su fecha y cómo participar.</span></p>`;
    } else listaSorteos = `<ul class="va-rc-lista">${sorteos.proximos.map(tarjeta).join('')}</ul>`;

    const conSesion = usuario.conSesion;
    const ganar = premios
      .filter((p) => GANAR[p.motivo] && Number.isFinite(p.creditos))
      .map((p) => {
        const [tipo, nombre, cuando, detalle, arte] = GANAR[p.motivo];
        const accion =
          p.motivo === 'clip' ? enlace('/descargas', 'Ver VANTS PC') : enlace('#torneos', 'Ver torneos');
        return boleto({
          arte, cinta: `+${entero(p.creditos)} créditos`, tipo, nombre, linea: 'Se abona solo',
          cifra: `+${entero(p.creditos)}`, unidad: 'créditos', etiqueta: 'Cuándo', valor: cuando,
          nota: p.motivo === 'clip' ? `Hasta ${entero(clipsDia)} al día` : detalle, accion,
        });
      });
    const [primero, ...otros] = carrera.creditos;
    ganar.push(boleto({
      arte: 'duo', cinta: `+${entero(primero)} créditos`, tipo: 'Cada semana', nombre: 'Carrera de la semana', linea: 'Se abona solo cada lunes',
      cifra: `+${entero(primero)}`, unidad: 'al primero', etiqueta: 'Segundo y tercero', valor: otros.map((n) => `+${entero(n)}`).join(' y '),
      nota: `Con ${carrera.rivales} rivales distintos`, accion: enlace('#ranking?semana', 'Ver la carrera'),
    }));
    ganar.push(boleto({
      arte: 'player', cinta: 'Cada día', tono: 'ambar', tipo: 'Cada día', nombre: 'Bono diario', linea: 'Al reclamarlo cada día',
      cifra: `+${entero(bono.minimo)}`, unidad: `a ${entero(bono.maximo)} créditos`, etiqueta: 'Según tu plan',
      valor: `+${entero(bono.racha)} por día de racha`, nota: `hasta +${entero(bono.rachaMaxima)}`,
      accion: conSesion ? boton('data-ir="enjuego"', 'Reclamar bono') : enlace('/entrar', 'Entra para reclamar'),
    }));
    const canjes = [
      boleto({
        arte: 'core', cinta: 'Código', tono: 'violeta', tipo: 'Canje', nombre: 'Código VANTS', linea: 'Créditos de regalo',
        cifra: 'VANTS', unidad: 'XXXX-XXXX', etiqueta: 'Uso', valor: 'Una vez por cuenta',
        accion: conSesion ? boton('data-canje="codigo"', 'Canjear código') : enlace(entrarYVolver('recompensas?codigo'), 'Entra para canjear'),
      }),
    ];
    return `<div class="va-rc-seccion">${titulo('reloj', 'Sorteos', 'Los sorteos que publica VANTS, con su fecha, dónde se hacen y cómo participar.')}${listaSorteos}</div>
      <div class="va-rc-seccion">${titulo('moneda', 'Gana créditos', 'VANTS los abona solo en tu cuenta unos minutos después de cada partido, torneo o clip.')}
        <ul class="va-rc-lista">${ganar.join('')}</ul></div>
      <div class="va-rc-seccion" data-seccion="canje">${titulo('tienda', 'Canjea un código', 'Los códigos VANTS se dan en sorteos, eventos y avisos, y suman créditos a tu cuenta.')}
        <ul class="va-rc-lista">${canjes.join('')}</ul>
        <p class="va-rc-aviso" data-aviso="canje" role="status" aria-live="polite"></p></div>`;
  }

  function enJuego() {
    if (!usuario.conSesion) {
      return vacio('enjuego', 'Entra para ver tus créditos', 'Tu saldo, tu racha, el bono diario y los torneos en los que juegas aparecen aquí.', entrar);
    }
    return `<div class="va-rc-seccion">${titulo('moneda', 'Tus créditos', 'Tu saldo y tu racha cambian solos cuando ganas o gastas créditos.')}
        <div class="va-rc-resumen" aria-busy="true"><p class="va-tn-nota">Cargando…</p></div>
        <p class="va-rc-aviso" role="status" aria-live="polite"></p></div>
      <div class="va-rc-seccion">${titulo('trofeo', 'Torneos en juego', 'Mientras sigas en el torneo sumas créditos por cada partido ganado, por llegar a la final y por ganarla.')}
        <ul class="va-tn-filas" data-lista="torneos" aria-busy="true"><li class="va-tn-nota">Cargando…</li></ul></div>`;
  }

  function historial() {
    const finalizados = datos?.sorteos?.finalizados ?? [];
    const pasados = finalizados.length
      ? `<div class="va-rc-seccion">${titulo('reloj', 'Sorteos finalizados', 'Los últimos sorteos que ha hecho VANTS.')}
          <ul class="va-rc-lista">${finalizados.map(tarjeta).join('')}</ul></div>`
      : '';
    if (!usuario.conSesion) {
      return vacio('historial', 'Entra para ver tu historial', 'Las recompensas que cobres por torneos y clips quedan aquí.', entrar) + pasados;
    }
    return `<div class="va-rc-seccion">${titulo('historial', 'Tus recompensas', 'Los créditos que VANTS te ha abonado por torneos y clips.')}
        <ul class="va-rc-cobradas" data-lista="cobradas" aria-busy="true"><li class="va-tn-nota">Cargando…</li></ul></div>${pasados}`;
  }

  function lista(nombre, html) {
    const ul = panel.querySelector(`[data-lista="${nombre}"]`);
    if (!ul || signal.aborted) return;
    ul.innerHTML = html;
    ul.setAttribute('aria-busy', 'false');
  }
  const fallo = (texto) => `<li class="va-tn-nota" role="alert">${texto} Vuelve a abrir la pestaña para intentarlo.</li>`;

  function pintarResumen() {
    const caja = panel.querySelector('.va-rc-resumen');
    if (!caja || !creditos) return;
    const racha = Number.isFinite(creditos.racha) ? creditos.racha : 0;
    const reclamado = creditos.bono_hoy === true;
    caja.innerHTML = `<div class="va-rc-caja"><small>Saldo</small><strong>${entero(creditos.saldo)}</strong>
        <span>${Number.isFinite(creditos.tope) ? `de ${entero(creditos.tope)} créditos` : 'créditos'}</span></div>
      <div class="va-rc-caja"><small>Racha</small><strong>${entero(racha)}</strong><span>${racha === 1 ? 'día seguido' : 'días seguidos'}</span></div>
      <div class="va-rc-caja va-rc-bono" data-reclamado="${reclamado}"><small>Bono de hoy</small><strong>${reclamado ? 'Reclamado' : 'Disponible'}</strong>
        <span>${Number.isFinite(creditos.bono_base) ? `Base +${entero(creditos.bono_base)} · más por tu racha` : 'Más por tu racha'}</span>
        ${reclamado ? '' : '<button type="button" class="va-rk-secundario" data-bono>Reclamar bono</button>'}</div>`;
    caja.setAttribute('aria-busy', 'false');
    caja.querySelector('[data-bono]')?.addEventListener('click', (e) => reclamar(e.currentTarget));
  }

  async function reclamar(b) {
    const aviso = panel.querySelector('.va-rc-aviso');
    b.disabled = true;
    aviso.textContent = 'Reclamando el bono…';
    try {
      const token = window.VantsSesion?.token();
      if (!token) throw new Error('sin_sesion');
      const r = await fetch('/int/creditos/bono', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
        signal: AbortSignal.timeout(12000),
        cache: 'no-store',
      });
      const d = r.ok ? await r.json() : null;
      if (!d?.ok) throw new Error('bono');
      if (Number.isFinite(d.saldo)) creditos.saldo = d.saldo;
      if (Number.isFinite(d.racha)) creditos.racha = d.racha;
      creditos.bono_hoy = true;
      mostrarSaldo();
      creditosCambiados();
      if (signal.aborted || !aviso.isConnected) return;
      pintarResumen();
      aviso.textContent = !d.concedido ? 'Ya habías reclamado el bono de hoy.'
        : d.abonado > 0 ? `Bono reclamado: +${entero(d.abonado)} créditos.`
        : 'Bono reclamado. Tu saldo ya está en el tope de tu plan.';
    } catch {
      if (signal.aborted || !aviso.isConnected) return;
      b.disabled = false;
      aviso.textContent = 'No se pudo reclamar el bono. Inténtalo de nuevo.';
    }
  }

  function rellenarEnJuego() {
    pedirCreditos().then(pintarResumen, () => {
      const caja = panel.querySelector('.va-rc-resumen');
      if (!caja || signal.aborted) return;
      caja.innerHTML = '<p class="va-tn-nota" role="alert">No se pudieron cargar tus créditos. Vuelve a abrir la pestaña para intentarlo.</p>';
      caja.setAttribute('aria-busy', 'false');
    });
    leer('inscripciones').then(
      (items) => {
        const activas = items.filter((i) => i.status !== 'rechazado' && !['archive', 'finished'].includes(i.estado));
        lista('torneos', activas.length
          ? activas.map((i) => {
              const equipo = [i.name ? esc(i.name) : '', i.tag ? `[${esc(i.tag)}]` : ''].filter(Boolean).join(' ');
              const cuando = Number.isFinite(Date.parse(i.starts_at)) ? LARGA.format(Date.parse(i.starts_at)) : '';
              const detalle = [equipo ? 'Equipo ' + equipo : '', cuando].filter(Boolean).join(' · ');
              const contenido = `<span><strong>${esc(i.torneo || i.slug || 'Torneo')}</strong>${detalle ? `<small>${detalle}</small>` : ''}</span>
                ${INSCRIPCION[i.status] ? `<span class="va-tn-chip" data-estado="${esc(i.status)}">${INSCRIPCION[i.status]}</span>` : ''}`;
              return `<li>${SLUG.test(i.slug ?? '') ? `<a class="va-tn-mia" href="#torneos?${i.slug}">${contenido}</a>` : `<div class="va-tn-mia">${contenido}</div>`}</li>`;
            }).join('')
          : '<li class="va-tn-nota">No juegas ningún torneo ahora mismo. <a href="#torneos">Ver torneos</a></li>');
      },
      () => lista('torneos', fallo('No se pudo cargar esta lista.')),
    );
  }

  function rellenarHistorial() {
    leer('recompensas').then(
      (items) => {
        lista('cobradas', items.length
          ? items.map((i) => {
              const [porDefecto, tipo] = COBRADA[i.motivo] ?? ['Recompensa', 'VANTS'];
              const ms = fechaDe(i.creado);
              const dia = Number.isFinite(ms) ? `<span class="va-rc-dia"><b>${DIA.format(ms)}</b><small>${mes(ms)}</small></span>` : '<span class="va-rc-dia"></span>';
              return `<li>${dia}<span class="va-rc-que"><strong>${esc(i.texto || porDefecto)}</strong><small>${tipo}</small></span>
                <span class="va-rc-mas">${Number.isFinite(i.creditos) ? `+${entero(i.creditos)}` : ''}</span></li>`;
            }).join('')
          : '<li class="va-tn-nota">Aún no has cobrado recompensas. Inscribe a tu equipo en un torneo o publica un clip desde VANTS PC para empezar.</li>');
      },
      () => lista('cobradas', fallo('No se pudo cargar tu historial.')),
    );
  }

  function pintar() {
    panel.innerHTML = actual === 'enjuego' ? enJuego() : actual === 'historial' ? historial() : descubrir();
    for (const b of panel.querySelectorAll('[data-reintentar]')) b.addEventListener('click', cargar);
    panel.querySelector('[data-ir]')?.addEventListener('click', (e) => elegir(e.currentTarget.dataset.ir, true));
    for (const b of panel.querySelectorAll('[data-canje]')) b.addEventListener('click', () => canjear[b.dataset.canje]());
    if (!usuario.conSesion) return;
    activarTickets(panel, mios, signal, (id,numero) => {
      const s = datos.sorteos.proximos.find(x => x.id === id);
      if (s && !s.ocupados.includes(numero)) s.ocupados.push(numero);
      pintar();
      const ticket = panel.querySelector(`[data-sorteo="${id}"] b`);
      if (ticket) { ticket.tabIndex = -1; ticket.focus(); }
    });
    if (actual === 'enjuego') rellenarEnJuego();
    if (actual === 'historial') rellenarHistorial();
  }

  function elegir(id, foco = false) {
    actual = id;
    for (const b of botones) {
      const si = b.id === 'va-rc-tab-' + id;
      b.setAttribute('aria-selected', String(si));
      b.tabIndex = si ? 0 : -1;
      if (si && foco) b.focus();
    }
    panel.setAttribute('aria-labelledby', 'va-rc-tab-' + id);
    pintar();
  }

  botones.forEach((b, i) => {
    b.addEventListener('click', () => elegir(PESTANAS[i][0]));
    b.addEventListener('keydown', (e) => {
      const destino = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: PESTANAS.length - 1 }[e.key];
      if (destino === undefined) return;
      e.preventDefault();
      elegir(PESTANAS[(destino + PESTANAS.length) % PESTANAS.length][0], true);
    });
  });

  async function cargar() {
    estado = 'cargando';
    if (actual === 'descubrir') pintar();
    try {
      const r = await fetch('/api/arena/recompensas', { headers: { Accept: 'application/json' }, signal });
      const j = r.ok ? await r.json() : null;
      if (!j?.ok || !Array.isArray(j.premios) || !j.bono) throw new Error('recompensas');
      if (usuario.conSesion && j.sorteos && [...j.sorteos.proximos, ...j.sorteos.finalizados].some(s => s.tickets)) {
        const r = await pedirArena('tickets', {signal});
        for (const t of r.tickets) mios.set(t.id, t.numero);
      }
      datos = j;
      estado = 'listo';
    } catch {
      if (signal.aborted) return;
      estado = 'error';
    }
    if (actual !== 'enjuego') pintar();
    if (estado === 'listo') recibir();
  }

  // ?codigo: el diálogo si hay sesión; si no, la tarjeta, que dice cómo entrar.
  function recibir() {
    if (!llegada.has('codigo')) return;
    const escrito = llegada.get('codigo') ?? '';
    llegada.delete('codigo');
    panel.querySelector('[data-seccion="canje"]')?.scrollIntoView({ block: 'center' });
    if (!usuario.conSesion) return;
    canjear.codigo(escrito);
  }

  pintar();
  cargar();
  if (usuario.conSesion) pedirCreditos().catch(() => {});
}
