// Dobles de lo que se lee para la ficha pública de un jugador: lo de los logros (logros-falso.mjs) y, además, su perfil de
// vants-integraciones (/u/<pid>), su rol, su plan y los torneos publicados. El perfil trae a propósito cosas que no deben salir.
import { Response } from 'miniflare';
import { montarLogros, PID } from './logros-falso.mjs';

export const PERFIL = {
  pid: PID, nick: 'feis', avatar: 'https://img.test/a.png', fundador: false, xp: 9000, desde: '2024-06-01 10:00:00', banner: null,
  sello: { nombre: 'antiguo' }, insignias: ['MEMBER'], logros: { faceit: 3, valorant: 0, total: 3 },
  redes: { twitch: 'javascript:alert(1)', youtube: 'https://www.youtube.com/@feis', x: '@feis', tiktok: '', instagram: 'https://malo.test/feis' },
  faceit: { nick: 'feis', nivel: 8, elo: 1690, partidas: 412, winrate: 52, kd: 1.12, pais: 've', avatar: null, url: 'https://www.faceit.com/es/players/feis' },
  cuentas: [
    { plataforma: 'steam', handle: 'feis', id: '76561190000000000', url: 'https://steamcommunity.com/profiles/76561190000000000' },
    { plataforma: 'discord', handle: 'feis#1', id: '111222333444555666', url: 'https://discord.com/users/111222333444555666' },
    { plataforma: 'twitch', handle: 'feistv', id: '55', url: 'https://www.twitch.tv/feistv' },
    { plataforma: 'faceit', handle: 'feis', id: 'interno-faceit', url: 'https://www.faceit.com/es/players/feis' },
    { plataforma: 'kick', handle: 'feis', id: '1', url: 'https://malo.test/feis' },
  ],
  equipos: [{ slug: 'los-v', nombre: 'Los V', tag: 'LV', juego: 'cs2', logo_url: 'https://int.vants.cc/equipos/logo/los-v?v=1', rol: 'Capitán', oficial: false }, { slug: 'x', nombre: '' }],
  clips: [
    { id: 'c1', origen: 'vants', titulo: 'Ace en Nuke #cs2', juego: 'cs2', video: 'https://int.vants.cc/clips/archivo/' + 'a'.repeat(32), miniatura: 'https://int.vants.cc/clips/mini/' + 'a'.repeat(32), creado: '2026-12-10T10:00:00Z', autor: 'feis' },
    { id: 'c2', titulo: 'Fuera', url: 'https://malo.test/v.mp4' },
  ],
};

// Los clips que ese jugador tiene en Allstar (/allstar/comunidad?pid=).
export const DE_ALLSTAR = { url: 'https://allstar.gg/iframe?clip=6b2b0343cbbdb485ae3f0dc5&known=true&platform=VANTSGG&useCase=POTG', titulo: 'Nuke 3K', miniatura: 'https://media2.allstar.gg/a/thumbs/b_thumb.jpg', juego: 'cs2', creado: '2026-12-22T23:20:01Z', autor: 'feis', pid: PID };

// Su Fortnite, si ha vinculado Epic Games: las estadísticas vienen en su perfil y el rango, aparte (/epic/rangos?pid=).
export const FORTNITE = { nombre: 'JhoanEpic', stats: { victorias: 462, partidas: 8673, kills: 21351, kd: 2.6002, winrate: 5.3268, top10: 175, nivel_pase: null, minutos: 87638 }, error_stats: null };
export const RANGOS = [
  { modo: 'Batalla campal', rango: 'Élite I', mejor: null, progreso: 72, puesto: null, actualizado: '2026-12-20T05:55:54.238Z' },
  { modo: 'Recarga', rango: 'Platino II', mejor: 'Platino III', progreso: 85, puesto: null, actualizado: null },
  { modo: 'Cero construcción', rango: 'Irreal', mejor: null, progreso: null, puesto: 1234, actualizado: null },
];

export function montarFichas(int, { inicial, perfil = PERFIL, membresia = { plan: null, activo: false } } = {}) {
  const estado = montarLogros(int, inicial);
  Object.assign(estado.servicios, { ['/u/' + PID]: { perfil }, '/membresia': membresia, '/allstar/comunidad': { clips: [DE_ALLSTAR] }, '/epic/rangos': { vinculada: true, rangos: RANGOS, error_rangos: null } });
  estado.torneos = []; // los finalizados que publica `vants`
  const cuadros = estado.vants;
  estado.vants = async (request) => {
    const url = new URL(request.url);
    if (url.pathname !== '/api/tournaments') return cuadros(request);
    estado.pedidas.push(url.pathname + url.search);
    return Response.json({ ok: true, data: { items: url.searchParams.get('estado') === 'archive' ? estado.torneos : [] } });
  };
  return estado;
}
