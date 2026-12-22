// El overlay de Difusión: lo pintan igual la vista previa del panel (difusion.js) y la página que se pone en OBS (overlay.js).
// Los datos llegan de /api/arena/overlay/<clave>; los estilos, en overlay.css.
import { esc } from './base.js';

// Ancho y alto de cada diseño: los mismos que se ponen en la fuente de OBS.
export const MEDIDAS = {
  barra: [900, 90],
  compacto: [360, 70],
  ficha: [264, 300],
  recorrido: [900, 90],
  cuadro: [600, 560],
};

const TEXTOS = {
  es: {
    vivo: 'En vivo', elo: 'ELO', nivel: 'Nivel', vd: 'V – D', racha: 'Racha', mejor: 'Mejor racha', faltan: 'Para subir', maximo: 'Máximo',
    empieza: 'Empieza en', ya: 'A punto de empezar', sinCuadro: 'El cuadro sale cuando la organización lo publique', rival: 'Rival por decidir', contra: 'contra',
    rondas: { q: 'Cuartos', s: 'Semifinal', f: 'Final', l1: 'Repechaje 1', l2: 'Repechaje 2', lf: 'Final rep.' },
  },
  en: {
    vivo: 'Live', elo: 'ELO', nivel: 'Level', vd: 'W – L', racha: 'Streak', mejor: 'Best streak', faltan: 'To level up', maximo: 'Max',
    empieza: 'Starts in', ya: 'About to start', sinCuadro: 'The bracket shows up once the organizers publish it', rival: 'Opponent to be decided', contra: 'vs',
    rondas: { q: 'Quarters', s: 'Semifinal', f: 'Final', l1: 'Lower 1', l2: 'Lower 2', lf: 'Lower final' },
  },
  pt: {
    vivo: 'Ao vivo', elo: 'ELO', nivel: 'Nível', vd: 'V – D', racha: 'Sequência', mejor: 'Melhor sequência', faltan: 'Para subir', maximo: 'Máximo',
    empieza: 'Começa em', ya: 'Prestes a começar', sinCuadro: 'A chave aparece quando a organização publicar', rival: 'Adversário a definir', contra: 'contra',
    rondas: { q: 'Quartas', s: 'Semifinal', f: 'Final', l1: 'Repescagem 1', l2: 'Repescagem 2', lf: 'Final rep.' },
  },
};

const marca = (t) => `<div class="vo-marca"><img src="/ui/vants-emblema-v.png" alt=""><b>VANTS</b><span class="vo-vivo">${t.vivo}</span></div>`;
const nivel = ({ nivel: n }) => `<span class="vo-nivel" data-nivel="${n ?? 0}">${n ?? '?'}</span>`;
const avance = (m) => `<span class="vo-avance"><i style="width:${Math.round((m.avance ?? 0) * 100)}%"></i></span>`;
const subir = (m, t) => (m.faltan != null ? '+' + m.faltan : m.nivel === 10 ? t.maximo : '—');
const dato = (nombre, valor, extra = '') => `<div class="vo-dato"><small>${nombre}</small><b>${valor}</b>${extra}</div>`;

const DISENOS = {
  barra: ({ marcador: m }, t) => `${marca(t)}<div class="vo-datos">
      ${dato(t.elo, m.elo ?? '—')}
      ${dato(t.nivel, nivel(m))}
      ${dato(t.vd, `${m.victorias} – ${m.derrotas}`)}
      ${dato(t.racha, m.racha)}
      ${dato(t.faltan, subir(m, t), avance(m))}
    </div>`,

  compacto: ({ marcador: m }, t) => `<img src="/ui/vants-emblema-v.png" alt="">${nivel(m)}
    ${dato(t.elo, m.elo ?? '—')}${dato(t.vd, `${m.victorias} – ${m.derrotas}`)}<span class="vo-vivo">${t.vivo}</span>`,

  ficha: ({ marcador: m, nick }, t) => `${marca(t)}
    <p class="vo-nick">${esc(nick)}</p>
    <div class="vo-elo">${nivel(m)}<div><small>${t.elo}</small><b>${m.elo ?? '—'}</b></div></div>
    <div class="vo-subir"><small>${t.faltan}</small><b>${subir(m, t)}</b>${avance(m)}</div>
    <div class="vo-datos">${dato(t.vd, `${m.victorias} – ${m.derrotas}`)}${dato(t.racha, m.racha)}${dato(t.mejor, m.mejorRacha)}</div>`,

  recorrido: ({ torneo }, t) => {
    const pasos = torneo.recorrido.slice(-4);
    return `${marca(t)}<div class="vo-copa"><b>${esc(torneo.nombre)}</b><small>${esc(torneo.equipo)}</small></div>
      <div class="vo-pasos">${pasos.length
        ? pasos.map((p) => `<div class="vo-paso" data-resultado="${p.resultado ?? ''}"><small>${t.rondas[p.ronda]}</small>
            <b>${p.puntos != null && p.contra != null ? `${p.puntos} – ${p.contra}` : t.contra}</b><span>${p.rival ? esc(p.rival) : t.rival}</span></div>`).join('')
        : `<p>${espera(torneo, t)}</p>`}</div>`;
  },

  cuadro: ({ torneo }, t) => {
    const soy = (nombre) => !!nombre && nombre.toLowerCase() === String(torneo.equipo ?? '').toLowerCase();
    const lado = (l, k) => {
      const puntos = k === 'a' ? l.puntosA : l.puntosB;
      return `<div${soy(l[k]) ? ' data-mio' : ''}${l.ganador === k ? ' data-gana' : ''}><span>${l[k] ? esc(l[k]) : '—'}</span><b>${puntos ?? ''}</b></div>`;
    };
    const rondas = ['q', 's', 'f'].filter((r) => torneo.cuadro.some((l) => l.ronda === r));
    return `${marca(t)}<div class="vo-copa"><b>${esc(torneo.nombre)}</b><small>${esc(torneo.equipo)}</small></div>
      ${rondas.length
        ? `<div class="vo-rondas">${rondas.map((r) => `<div><small>${t.rondas[r]}</small><div>${torneo.cuadro.filter((l) => l.ronda === r)
            .map((l) => `<div class="vo-llave">${lado(l, 'a')}${lado(l, 'b')}</div>`).join('')}</div></div>`).join('')}</div>`
        : `<p class="vo-sin">${espera(torneo, t)}</p>`}`;
  },
};

// Antes de empezar, cuánto falta; ya empezado y sin cuadro, que todavía no está.
function espera({ estado, empieza }, t) {
  if (estado !== 'upcoming' || !empieza) return t.sinCuadro;
  const min = Math.round((Date.parse(empieza) - Date.now()) / 60000);
  if (min < 1) return t.ya;
  const dias = Math.floor(min / 1440);
  const horas = Math.floor((min % 1440) / 60);
  return `${t.empieza} ${dias ? `${dias} d ${horas} h` : horas ? `${horas} h ${min % 60} min` : `${min} min`}`;
}

// HTML del overlay, o '' si ahora no toca enseñar nada (sin difusión, o en «Torneo» sin ningún torneo).
export function pintarOverlay(vista) {
  if (!vista?.activa || (vista.muestra === 'torneo' && !vista.torneo)) return '';
  const { diseno, idioma } = vista;
  const [ancho, alto] = MEDIDAS[diseno];
  return `<div class="vo vo-${diseno}" lang="${idioma}" style="width:${ancho}px;height:${alto}px">${DISENOS[diseno](vista, TEXTOS[idioma] ?? TEXTOS.es)}</div>`;
}
