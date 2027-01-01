// El buscador de la barra lateral (y Ctrl K): secciones, jugadores, equipos y torneos. Los jugadores salen de
// /api/arena/buscar; los equipos, los torneos y el ranking, de sus propias rutas, que se leen una vez al abrirlo.
import { cerrar, dialogo, esc, icono } from './base.js';

const SECCIONES = [
  ['Inicio', 'inicio', 'mundo'],
  ['Plantilla de VALORANT', 'plantilla', 'grupo'],
  ['Sala 5v5: equipos parejos y mapas', 'sala', 'diana'],
  ['Torneos', 'torneos', 'medalla'],
  ['Ranking de VALORANT', 'ranking?valorant', 'datos'],
  ['Equipos', 'equipos', 'seguridad'],
  ['Highlights', 'cs2/clips', 'clips'],
  ['Recompensas', 'recompensas', 'regalo'],
  ['Novedades', 'novedades', 'campana'],
  ['Dónde jugar CS2', 'plataformas', 'play'],
  ['Ranking de CS2', 'ranking?cs2', 'datos'],
  ['Mis equipos', 'equipos?mios', 'seguridad'],
  ['Canjear un código', 'recompensas?codigo', 'regalo'],
  ['Planes', 'planes', 'medalla'],
  ['Mi perfil', 'perfil', 'usuario'],
  ['Mis logros', 'perfil/logros', 'medalla'],
  ['Configuración', 'configuracion', 'ajustes'],
  ['Conexiones: FACEIT, Steam, Discord, YouTube, Allstar, Twitch y Kick', 'configuracion/conexiones', 'link'],
  ['Guía: VANTS PC, Clipper y Difusión', 'guia', 'mapa'],
  ['Soporte', 'soporte', 'ayuda'],
];
// Lo que se puede hacer desde cualquier sitio, sin buscar la página.
const ACCIONES = [
  ['Crear un torneo', '#torneos?crear', 'medalla'],
  ['Crear un equipo', '#equipos?crear', 'seguridad'],
  ['Descargar VANTS PC', '/descargas', 'clips'],
];
const EMBLEMA = '/ui/vants-emblema-v.png';
const POR_GRUPO = 5;
const PAUSA_MS = 250;
const llano = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const leer = (ruta, signal) => fetch('/api/arena/' + ruta, { signal }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

let indice = null; // lo que no cambia mientras escribes
async function cargarIndice() {
  const [equipos, torneos, ranking] = await Promise.all(['equipos', 'torneos', 'ranking'].map((r) => leer(r)));
  const copas = Array.isArray(torneos?.torneos) ? torneos.torneos : Object.values(torneos ?? {}).filter(Array.isArray).flat();
  return {
    equipos: (equipos?.equipos ?? []).map((e) => ({ texto: e.nombre, detalle: e.tag, href: '#equipos', foto: e.logo })),
    torneos: copas.filter((c) => c?.slug).map((c) => ({ texto: c.nombre, detalle: 'Torneo', href: '#torneos?' + c.slug, foto: c.logo })),
    jugadores: (ranking?.cs2?.jugadores ?? []).filter((j) => j.pid).map((j) => ({ pid: j.pid, texto: j.nombre, detalle: j.nivel ? `Nivel ${j.nivel} de FACEIT` : '', href: '#u/' + j.pid, foto: j.avatar })),
  };
}

export function abrirBuscador() {
  if (document.getElementById('va-buscador')) return;
  const d = dialogo('va-buscador', 'Buscar en VANTS');
  d.innerHTML = `<div class="va-bu-campo">${icono('buscar')}<input type="text" role="combobox" aria-expanded="true" aria-controls="va-bu-lista" aria-autocomplete="list" aria-label="Buscar en VANTS"
      autocomplete="off" spellcheck="false" maxlength="40" placeholder="Jugadores, equipos, torneos o secciones">${cerrar}</div>
    <div id="va-bu-lista" role="listbox" aria-label="Resultados"></div>`;
  const campo = d.querySelector('input');
  const caja = d.querySelector('#va-bu-lista');
  let jugadores = [];
  let buscando = false;
  let elegido = 0;
  let reloj;
  let corte = null;

  const deTexto = (lista, q) => {
    const casan = lista.filter((x) => llano(x.texto + ' ' + (x.detalle ?? '')).includes(q));
    return casan.sort((a, b) => llano(b.texto).startsWith(q) - llano(a.texto).startsWith(q)).slice(0, POR_GRUPO);
  };
  function pintar() {
    const q = llano(campo.value.trim());
    const secciones = SECCIONES.map(([texto, ruta, icon]) => ({ texto, href: '#' + ruta, icon }));
    const acciones = ACCIONES.map(([texto, href, icon]) => ({ texto, href, icon }));
    const conocidos = new Set(jugadores.map((j) => j.pid));
    const grupos = q
      ? [
          ['Jugadores', [...jugadores, ...deTexto(indice?.jugadores ?? [], q).filter((j) => !conocidos.has(j.pid))].slice(0, 8)],
          ['Equipos', deTexto(indice?.equipos ?? [], q)],
          ['Torneos', deTexto(indice?.torneos ?? [], q)],
          ['Acciones', deTexto(acciones, q)],
          ['Secciones', deTexto(secciones, q)],
        ].filter(([, lista]) => lista.length)
      : [['Acciones', acciones], ['Secciones', secciones.slice(0, 9)]];
    const total = grupos.reduce((n, [, lista]) => n + lista.length, 0);
    elegido = Math.min(elegido, Math.max(0, total - 1));
    let n = 0;
    caja.innerHTML = total
      ? grupos.map(([titulo, lista]) => `<div role="group" aria-label="${titulo}"><h3 aria-hidden="true">${titulo}</h3>${lista
          .map((x) => `<a role="option" id="va-bu-${n}" tabindex="-1" href="${esc(x.href)}" aria-selected="${n++ === elegido}">${x.icon ? `<i>${icono(x.icon)}</i>` : `<img src="${esc(x.foto || EMBLEMA)}" alt="" loading="lazy" referrerpolicy="no-referrer">`}<span>${esc(x.texto)}</span>${x.detalle ? `<small>${esc(x.detalle)}</small>` : ''}</a>`)
          .join('')}</div>`).join('')
      : `<p role="status">${buscando || !indice ? 'Buscando…' : `No hay nada con «${esc(campo.value.trim())}»`}</p>`;
    marcar();
  }
  function marcar() {
    const opciones = caja.querySelectorAll('[role="option"]');
    opciones.forEach((o, i) => o.setAttribute('aria-selected', String(i === elegido)));
    campo.setAttribute('aria-activedescendant', opciones.length ? 'va-bu-' + elegido : '');
    opciones[elegido]?.scrollIntoView({ block: 'nearest' });
  }
  async function buscar(q) {
    corte = new AbortController();
    const { signal } = corte;
    const r = await leer('buscar?q=' + encodeURIComponent(q), signal);
    if (signal.aborted) return;
    buscando = false;
    jugadores = (r?.jugadores ?? []).map((j) => ({ pid: j.pid, texto: j.nick, detalle: 'vants.cc/u/' + j.alias, href: '#u/' + j.alias, foto: j.foto }));
    pintar();
  }
  campo.addEventListener('input', () => {
    clearTimeout(reloj);
    corte?.abort();
    const q = campo.value.trim();
    elegido = 0;
    // Mientras llegan los nuevos se quedan los que aún casan.
    jugadores = jugadores.filter((j) => llano(j.texto + ' ' + j.detalle).includes(llano(q)));
    buscando = [...q].length > 1;
    if (buscando) reloj = setTimeout(buscar, PAUSA_MS, q);
    pintar();
  });
  campo.addEventListener('keydown', (e) => {
    const opciones = caja.querySelectorAll('[role="option"]');
    if (e.key === 'Enter') {
      e.preventDefault();
      opciones[elegido]?.click();
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && opciones.length) {
      e.preventDefault();
      elegido = (elegido + (e.key === 'ArrowDown' ? 1 : -1) + opciones.length) % opciones.length;
      marcar();
    }
  });
  caja.addEventListener('pointermove', (e) => {
    const i = [...caja.querySelectorAll('[role="option"]')].indexOf(e.target.closest('[role="option"]'));
    if (i < 0 || i === elegido) return;
    elegido = i;
    marcar();
  });
  d.addEventListener('close', () => {
    clearTimeout(reloj);
    corte?.abort();
  });
  pintar();
  d.showModal();
  campo.focus();
  if (!indice) cargarIndice().then((i) => {
    indice = i;
    setTimeout(() => (indice = null), 300000);
    if (d.open) pintar();
  });
}

// El botón «Buscar» de la barra y Ctrl K.
export function buscador() {
  document.addEventListener('click', (e) => {
    if (!e.target.closest?.('[data-buscar], button.lookup')) return;
    e.preventDefault();
    e.stopPropagation();
    document.getElementById('va-menu')?.close();
    abrirBuscador();
  }, true);
  window.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!document.querySelector('dialog[open]')) abrirBuscador();
  }, true);
}
