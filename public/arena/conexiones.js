// La pestaña Conexiones de Configuración (#configuracion/conexiones): tus cuentas de otras plataformas y los canales
// de directo que vigila VANTS. Allstar va en la misma lista, pero sin página de proveedor: te reconoce por tu Steam, y
// conectarlo es dar permiso a VANTS para enseñar tus clips. Su fila dice también qué falta antes.
// Datos y acciones: /api/arena/conexiones (src/conexiones.js).
// Vincular lleva a la página del proveedor, que al terminar vuelve aquí con ?linked=<red> o ?linkerr=<motivo>. YouTube
// pasa antes por /youtube (youtube.js), que también usa VANTS PC: DESDE_AQUI le dice que hay que volver a esta pestaña.
// Con ?<red> (#configuracion/conexiones?faceit) se abre con esa cuenta a la vista.
import { buscarClips, porQueNo as porQueNoAllstar, textoConexion, textoNuevos } from './allstar.js';
import { pedirArena } from './api.js';
import { dialogoForm, entrarYVolver, esc, icono, mensajes } from './base.js';
import { logoRed, nombreRed } from './redes.js';

const RUTA = 'configuracion/conexiones';
const CUENTAS = {
  steam: 'Counter-Strike 2.',
  faceit: 'Tu rango y tus partidas de CS2.',
  discord: 'La comunidad de VANTS.',
  epic: 'Fortnite.',
  riot: 'VALORANT y League of Legends.',
  twitch: 'Tu canal de Twitch.',
  kick: 'Tu canal de Kick.',
  tiktok: 'Tu perfil de TikTok.',
  youtube: 'Para publicar en tu canal los clips que haces con VANTS PC.',
};
// Con estas también se entra en VANTS: vinculadas llevan a esta cuenta.
const DE_ENTRADA = ['steam', 'discord'];
const DESDE_AQUI = 'vants:youtube';
const DISCORD = 'https://discord.gg/7HdrQffZUj';
const mensaje = mensajes({});
// La vuelta de los proveedores es siempre a vants.cc, y la sesión de arena.vants.cc no vale allí.
const EN_VANTS = location.hostname === 'arena.vants.cc' ? `https://vants.cc/#${RUTA}` : '';

// Solo Riot está por llegar: espera su aprobación. Que otra plataforma no se pueda vincular o comprobar es un fallo, y se reintenta.
const falla = ({ red, estado }) => estado === 'desconocido' || (estado === 'no_disponible' && red !== 'riot');

function detalle({ red, estado, cuenta }) {
  if (estado === 'espera') return 'Comprobando…';
  if (estado === 'vinculada') return esc(cuenta) || CUENTAS[red];
  if (estado === 'desconocido') return 'No se ha podido comprobar.';
  if (estado === 'no_disponible') return red === 'riot' ? 'Se podrá vincular cuando Riot apruebe la aplicación de VANTS.' : 'Ahora mismo no se puede vincular.';
  return CUENTAS[red];
}

function accion({ red, estado }) {
  const con = (verbo) => `${verbo}<span class="va-rk-oculto"> ${nombreRed(red)}</span>`;
  if (estado === 'vinculada') return `<span class="va-chip">Vinculada</span><button type="button" class="va-btn" data-desconectar>${con('Desconectar')}</button>`;
  if (estado === 'libre')
    return EN_VANTS ? `<a class="va-btn" href="${EN_VANTS}?${red}">${con('Vincular')}</a>` : `<button type="button" class="va-btn" data-vincular>${con('Vincular')}</button>`;
  return estado === 'no_disponible' && red === 'riot' ? '<span class="va-chip">Próximamente</span>' : '';
}

const filaCuenta = (c) => `<div class="va-row va-cx-cuenta" data-red="${c.red}" tabindex="-1">
    <span class="va-cx-logo">${logoRed(c.red)}</span>
    <div><strong>${nombreRed(c.red)}</strong><p>${detalle(c)}</p><p class="va-aj-aviso" role="status"></p><p class="va-aj-error" role="alert"></p></div>
    ${accion(c)}
  </div>`;
// Tu conexión con Allstar: undefined mientras se comprueba, null si no se sabe.
function filaAllstar(c, dice = c === undefined ? 'Comprobando…' : textoConexion(c)) {
  const ir = (red) => `<button type="button" class="va-btn" data-ir="${red}">Ir a ${nombreRed(red)}</button>`;
  const fuera = (url, texto) => `<a class="va-btn" href="${url}" target="_blank" rel="noopener noreferrer">${texto}</a>`;
  const soltar = c?.conectada ? '<button type="button" class="va-btn" data-soltar>Desconectar<span class="va-rk-oculto"> Allstar</span></button>' : '';
  const listo = '<span class="va-chip">Conectada</span>';
  const buscar = '<button type="button" class="va-btn" data-traer>Buscar clips</button>';
  const hacer = {
    sin_steam: ir('steam'),
    otra_cuenta: ir('steam'),
    sin_discord: ir('discord'),
    fuera_servidor: fuera(DISCORD, 'Entrar en el Discord'),
    desconectado: '<button type="button" class="va-btn" data-conectar>Conectar<span class="va-rk-oculto"> Allstar</span></button>',
    pendiente: listo + buscar,
    error: listo + buscar,
    sin_clips: listo + buscar,
    conectado: listo + '<a class="va-btn" href="#cs2/clips/manage">Ver tus clips</a>',
  };
  if (c?.estado === 'sin_clips') dice += ' <a href="https://allstar.gg/connectedaccounts" target="_blank" rel="noopener noreferrer">Abrir Allstar</a>';
  return `<div class="va-row va-cx-cuenta va-cx-allstar" data-red="allstar" tabindex="-1">
    <span class="va-cx-logo">${icono('clips')}</span>
    <div><strong>Allstar</strong><p>${dice}</p><p class="va-aj-aviso" role="status"></p><p class="va-aj-error" role="alert"></p></div>
    ${hacer[c?.estado] ?? ''}${soltar}
  </div>`;
}
const todas = (estado) => Object.keys(CUENTAS).map((red) => ({ red, estado }));

export const vistaConexiones = (usuario) =>
  usuario.conSesion
    ? `<h2>Cuentas vinculadas</h2><p>Se autorizan en la página de cada plataforma. VANTS nunca ve tu contraseña.</p>
    <p class="va-aj-aviso" data-cx="hecho" role="status"></p><p class="va-aj-error" data-cx="error" role="alert"></p>
    <section data-cx="cuentas">${todas('espera').map(filaCuenta).join('')}${filaAllstar()}</section>
    <button type="button" class="va-btn va-cx-reintentar" data-cx="reintentar" hidden>Reintentar</button>
    <h2>Canales de directo</h2><p>Cuando emitas, tu directo sale en la portada de VANTS y se anuncia en el canal #directos de Discord. Sin canal, no se publica nada.</p>
    <section><form class="va-aj-form" aria-label="Canales de directo" novalidate>
      <fieldset disabled>${['twitch', 'kick']
        .map(
          (red) => `<label class="va-jg-campo"><span>Canal de ${nombreRed(red)}</span>
          <input name="${red}" maxlength="100" placeholder="Nombre o enlace del canal" autocomplete="off" autocapitalize="none" spellcheck="false"></label>`,
        )
        .join('')}</fieldset>
      <p class="va-aj-aviso" role="status"></p><p class="va-aj-error" role="alert"></p>
      <div class="va-aj-botones"><button type="submit" class="va-btn va-accent" disabled>Guardar canales</button></div>
    </form></section>`
    : `<h2>Cuentas vinculadas</h2><p>Entra en tu cuenta para vincular tus plataformas y tus canales de directo.</p>
    <a class="va-btn va-accent va-cx-entrar" href="${entrarYVolver(RUTA)}">Entrar</a>
    <section>${todas('invitado').map(filaCuenta).join('')}${filaAllstar(null, 'Tus mejores jugadas de CS2, en tu perfil y en Highlights.')}</section>`;

// Por qué no se vinculó: los motivos del vinculador (vants-functions), de Epic Games (vants-integraciones) y de YouTube
// (youtube.js).
function porQueNo(motivo) {
  if (/^(epic_)?cancelado$/.test(motivo)) return 'Has cancelado la autorización: no se ha vinculado nada.';
  if (/^(epic_state|state_invalido)$/.test(motivo)) return 'La autorización ha caducado. Vuelve a pulsar Vincular.';
  if (motivo === 'epic_ya_vinculada') return 'Esa cuenta de Epic Games ya está en otro perfil de VANTS.';
  if (motivo === 'youtube_permiso') return 'Falta el permiso para subir vídeos. Vuelve a pulsar Vincular y marca esa casilla.';
  if (motivo === 'steam_verify') return 'Steam no ha confirmado tu cuenta. Vuelve a pulsar Vincular.';
  if (/corrective_action/.test(motivo)) {
    const paso = [
      ['PRIVACY_POLICY', 'acepta su nueva política de privacidad'],
      ['DATE_OF_BIRTH', 'indica tu fecha de nacimiento'],
      ['DISPLAY_NAME', 'elige un nombre visible'],
      ['EMAIL', 'verifica tu correo'],
    ].find(([clave]) => motivo.toUpperCase().includes(clave));
    return `Epic Games te pide algo antes: entra en epicgames.com, ${paso ? paso[1] : 'completa lo que tengas pendiente'} y vuelve a pulsar Vincular.`;
  }
  return 'No se ha podido vincular la cuenta. Vuelve a intentarlo en un momento.';
}

export function activarConexiones(el, signal) {
  const lista = el.querySelector('[data-cx="cuentas"]');
  const reintentar = el.querySelector('[data-cx="reintentar"]');
  const form = el.querySelector('form.va-aj-form');
  const campos = form.querySelector('fieldset');
  const guardar = form.querySelector('[type="submit"]');
  const deRed = (red) => el.querySelector(`[data-red="${red}"]`);
  const pintarAllstar = (c) => (deRed('allstar').outerHTML = filaAllstar(c));
  let cuentas = [];
  sessionStorage.removeItem(DESDE_AQUI);

  // Con qué se ha llegado. El resultado de vincular se dice una vez: al recargar ya no sale.
  let llegada = new URLSearchParams(location.hash.split('?')[1] ?? '');
  if (llegada.has('linked') || llegada.has('linkerr')) history.replaceState(null, '', '#' + RUTA);

  function escribir(zona, texto, error = false) {
    zona.querySelector('.va-aj-aviso').textContent = error ? '' : texto;
    zona.querySelector('.va-aj-error').textContent = error ? texto : '';
  }
  // Tras repintar una fila se espera un momento para que el lector de pantalla lea el mensaje.
  const avisar = (red, texto, error) => setTimeout(() => deRed(red) && escribir(deRed(red), texto, error), 60);

  function enfocar(red) {
    const f = deRed(red);
    (f?.querySelector('[data-vincular], [data-conectar], a.va-btn') ?? f)?.focus();
  }

  function pintarCanales(canales) {
    for (const red of ['twitch', 'kick']) form.elements[red].value = canales[red] ?? '';
  }

  function recibir(q) {
    if (q.has('linkerr')) el.querySelector('[data-cx="error"]').textContent = porQueNo(q.get('linkerr'));
    const red = q.get('linked');
    const cuenta = cuentas.find((c) => c.red === red);
    if (cuenta?.estado === 'vinculada') el.querySelector('[data-cx="hecho"]').textContent = `Cuenta de ${nombreRed(red)} vinculada.`;
    else if (cuenta?.estado === 'libre') el.querySelector('[data-cx="error"]').textContent = porQueNo('');
    const pedida = [...Object.keys(CUENTAS), 'allstar'].find((r) => q.has(r));
    if (pedida) {
      deRed(pedida).scrollIntoView({ block: 'center' });
      enfocar(pedida);
    }
  }

  async function cargar() {
    reintentar.hidden = true;
    let d = null;
    try {
      d = await pedirArena('conexiones', { signal });
    } catch (e) {
      if (signal.aborted) return;
      if (e.codigo === 'sin_sesion') el.querySelector('[data-cx="error"]').textContent = mensaje('sin_sesion');
    }
    cuentas = d?.cuentas ?? todas('desconocido');
    lista.innerHTML = cuentas.map(filaCuenta).join('') + filaAllstar(d?.allstar ?? null);
    // Sin haberlos leído no se pueden guardar: se borraría el que tenías.
    campos.disabled = guardar.disabled = !d?.canales;
    if (d?.canales) pintarCanales(d.canales);
    escribir(form, d?.canales ? '' : 'No se han podido leer tus canales.', true);
    reintentar.hidden = !!d?.canales && !cuentas.some(falla);
    if (d) {
      recibir(llegada);
      llegada = new URLSearchParams();
    }
  }

  async function buscar() {
    const boton = deRed('allstar').querySelector('[data-traer]');
    escribir(deRed('allstar'), 'Buscando tus clips…');
    boton.disabled = true;
    try {
      const d = await buscarClips();
      if (signal.aborted) return;
      pintarAllstar(d.conexion);
      enfocar('allstar');
      avisar('allstar', textoNuevos(d.nuevos));
    } catch (e) {
      if (signal.aborted) return;
      boton.disabled = false;
      boton.focus();
      avisar('allstar', porQueNoAllstar(e.codigo), true);
    }
  }
  function permisoAllstar(conectar) {
    let conexion;
    const d = dialogoForm({
      id: 'va-cx-allstar',
      titulo: conectar ? 'Conectar Allstar' : 'Desconectar Allstar',
      cuerpo: conectar
        ? `<p>VANTS buscará en Allstar los clips de CS2 de tu cuenta de Steam y los enseñará en tu perfil y en Highlights, donde los verán otros jugadores.</p>
          <p>No necesitamos tu contraseña de Allstar. Puedes ocultar los clips que quieras o desconectarlo cuando quieras.</p>`
        : '<p>Tus clips de Allstar dejarán de salir en VANTS y no se buscarán más. En tu cuenta de Allstar no cambia nada.</p>',
      boton: conectar ? 'Conectar' : 'Desconectar',
      cancelar: 'Cancelar',
      peligro: !conectar,
      mensaje: (codigo) => (codigo === 'sin_sesion' ? mensaje(codigo) : codigo === 'no_cumple' ? porQueNoAllstar(codigo) : mensaje('')),
      async hacer() {
        ({ conexion } = await pedirArena('conexiones/allstar', { cuerpo: { conectar }, espera: 50000 }));
      },
    });
    d.addEventListener('close', () => {
      if (conexion === undefined || signal.aborted) return;
      pintarAllstar(conexion);
      enfocar('allstar');
      avisar('allstar', conectar ? 'Allstar conectada.' : 'Allstar desconectada.');
    });
  }
  // Al desconectar Steam o Discord cambia lo que falta para Allstar.
  async function revisarAllstar() {
    const d = await pedirArena('conexiones', { signal }).catch(() => null);
    if (d) pintarAllstar(d.allstar);
  }

  async function irAlProveedor(red, extra) {
    const { url } = await pedirArena('conexiones/vincular', { cuerpo: { red, ...extra } });
    if (red === 'youtube') sessionStorage.setItem(DESDE_AQUI, '1');
    location.assign(url);
  }

  async function vincular(red) {
    if (red === 'riot') return vincularRiot();
    const boton = deRed(red).querySelector('[data-vincular]');
    escribir(deRed(red), '');
    boton.disabled = true;
    try {
      await irAlProveedor(red);
    } catch (e) {
      if (signal.aborted) return;
      boton.disabled = false;
      boton.focus();
      avisar(red, e.codigo === 'sin_sesion' ? mensaje(e.codigo) : `No se pudo abrir ${nombreRed(red)}. Vuelve a intentarlo en un momento.`, true);
    }
  }

  function vincularRiot() {
    dialogoForm({
      id: 'va-cx-riot',
      titulo: 'Vincular Riot Games',
      cuerpo: `<p>Riot nos pide tu permiso antes de compartir tus datos.</p>
        <label class="va-jg-opcion"><input type="checkbox" name="acepto" value="si">
        <span>Acepto compartir mis datos de VALORANT con VANTS. Mis estadísticas (rango, partidas, agentes y mapas) saldrán en mi perfil de VANTS y podrán verlas otros jugadores.</span></label>`,
      boton: 'Continuar con Riot',
      cancelar: 'Cancelar',
      valido: ({ acepto }) => acepto === 'si',
      mensaje: (codigo) => (codigo === 'sin_sesion' ? mensaje(codigo) : 'No se pudo abrir Riot Games. Vuelve a intentarlo en un momento.'),
      hacer: () => irAlProveedor('riot', { acepto: true }),
    });
  }

  function desconectar(red) {
    const nombre = nombreRed(red);
    let hecho = false;
    const d = dialogoForm({
      id: 'va-cx-desconectar',
      titulo: `Desconectar ${nombre}`,
      cuerpo: `<p>VANTS dejará de usar esta cuenta. Puedes vincularla otra vez cuando quieras.</p>${
        DE_ENTRADA.includes(red) ? `<p>Si más adelante entras en VANTS con ${nombre}, puede que se abra una cuenta nueva en lugar de esta.</p>` : ''
      }${red === 'youtube' ? '<p>VANTS PC dejará de subir clips a tu canal. Los que ya publicaste siguen en YouTube.</p>' : ''}`,
      boton: 'Desconectar',
      cancelar: 'Cancelar',
      peligro: true,
      mensaje,
      async hacer() {
        await pedirArena('conexiones/desconectar', { cuerpo: { red } });
        hecho = !signal.aborted;
      },
    });
    d.addEventListener('close', () => {
      if (!hecho) return;
      const libre = { red, estado: 'libre' };
      cuentas = cuentas.map((c) => (c.red === red ? libre : c));
      deRed(red).outerHTML = filaCuenta(libre);
      enfocar(red);
      avisar(red, `Cuenta de ${nombre} desconectada.`);
      if (DE_ENTRADA.includes(red)) revisarAllstar();
    });
  }

  lista.addEventListener('click', (e) => {
    const red = e.target.closest('[data-red]')?.dataset.red;
    const ir = e.target.closest('[data-ir]')?.dataset.ir;
    if (e.target.closest('[data-vincular]')) vincular(red);
    else if (e.target.closest('[data-desconectar]')) desconectar(red);
    else if (e.target.closest('[data-conectar]')) permisoAllstar(true);
    else if (e.target.closest('[data-soltar]')) permisoAllstar(false);
    else if (ir) {
      deRed(ir).scrollIntoView({ block: 'center' });
      (deRed(ir).querySelector('.va-btn') ?? deRed(ir)).focus();
    } else if (e.target.closest('[data-traer]')) buscar();
  });
  reintentar.onclick = cargar;
  form.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cuerpo = Object.fromEntries(new FormData(form));
    escribir(form, '');
    campos.disabled = guardar.disabled = true;
    let foco = guardar;
    try {
      pintarCanales((await pedirArena('conexiones/canales', { cuerpo })).canales);
      escribir(form, 'Canales guardados.');
    } catch (error) {
      const malo = error.codigo === 'canal_invalido' && form.elements[error.datos?.canal];
      if (malo) {
        foco = malo;
        malo.setAttribute('aria-invalid', 'true');
      }
      escribir(form, malo ? `Ese canal de ${nombreRed(malo.name)} no vale: escribe su nombre o pega su enlace.` : mensaje(error.codigo), true);
    }
    campos.disabled = guardar.disabled = false;
    foco.focus();
  });
  cargar();
}
