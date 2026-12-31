// Dobles de todo lo que se lee para contar los logros, con la forma de las respuestas de los servicios. Se monta sobre
// crearIntFalso(), que valida la sesión. `servicios` se puede cambiar por ruta; `cae`, las que no responden.
import { Response } from 'miniflare';
import { sha16 } from '../../src/huella.js';

const json = (d, status = 200) => Response.json(d, { status });
export const PID = await sha16('google-oauth2|111'); // el de Jhoan
export const enVivoFaceit = (id, extra = {}) => ({
  id, mapa: 'de_mirage', victoria: true, marcador: '7 / 13', kills: 21, muertes: 14, asistencias: 3, kd: 1.5, adr: 88.1, hs: 48,
  equipo: 'team_x', fecha: '2026-12-20T22:00:00.000Z', url: 'https://www.faceit.com/es/cs2/room/' + id, ...extra,
});

export function montarLogros(int, inicial = {}) {
  const estado = {
    servicios: {
      '/logros/estado': {
        faceit: { activo: true, vinculado: true, error: null, conseguidos: 200, total: 500, nick: 'feis', nivel: 8, elo: 1690,
          valores: { nivel: 8, elo: 1690, partidas: 412, victorias: 214, kd: 1.12, hs: 47, adr: 82.4, winrate: 52, mejor_racha: 9, racha: 2, kills: 7100, headshots: 3300, mvps: 990, asistencias: 1800, triples: 260, quadros: 48, aces: 6, dobles: 310, clutch_1v1: 41, clutch_1v2: 12, entry: 88, sniper: 210, pistola: 150, cuchillo: 2, zeus: 0, utilidad: 6100, flashes: 420, max_kills: 34, max_adr: 131, max_hs: 72, mapa_mirage_partidas: 150, mapa_mirage_victorias: 80, mapa_dust2_partidas: 60, mapa_dust2_victorias: 31, 'interno<': 5 } },
        valorant: { activo: false, valores: {} }, conseguidos: { 'f-partidas-1': '2026-01-01' }, nuevos: 0,
      },
      '/yo': { faceit: { jugador: { id: 'x', nivel: 8, elo: 1690 }, partidas: [enVivoFaceit('1-aaa'), enVivoFaceit('1-bbb', { mapa: 'de_nuke', marcador: '13 / 0', fecha: '2026-12-21T07:10:00.000Z' })] }, faceit_vinculado: true, canales: { twitch: null, kick: 'feisreal' }, directos: [] },
      '/epic/yo': { vinculada: false }, '/riot/estado': { disponible: false, conectado: false }, '/youtube/estado': { conectado: false },
      '/creditos': { saldo: 120, racha: 4, movimientos: [{ delta: 15, motivo: 'bono', creado: '2026-12-20 10:00:00' }] },
      '/recompensas': { ganadas: [{ motivo: 'victoria', creditos: 2 }, { motivo: 'clip', creditos: 5 }, { motivo: 'inscripcion', creditos: 20 }] },
      '/clips/mios': { subidos: [{ titulo: 'Ace' }, { titulo: 'Clutch' }] },
      '/mis-equipos': { equipos: [{ slug: 'los-v', nombre: 'Los V', capitan: true, miembros: Array.from({ length: 5 }, (_, i) => ({ nick: 'J' + i })) }] },
      '/perfil/foto': { pid: PID, avatar: 'https://img.test/a.png', propia: true },
      '/perfil/publico': { banner: null, redes: { twitch: 'feis', x: 'feis' } },
      ['/u/' + PID]: { perfil: { pid: PID, nick: 'feis', desde: '2024-06-01 10:00:00' } },
      '/mis-inscripciones': { inscripciones: [] },
    },
    vinculos: [{ platform: 'faceit', handle: 'feis' }, { platform: 'discord', handle: 'feis' }, { platform: 'steam', handle: 'feis' }],
    cuadros: {}, // torneo -> respuesta de /api/torneos/bracket
    cae: new Set(),
    pedidas: [],
    ...inicial,
  };
  const antes = int.fetch;
  const conSesion = async (request) =>
    (await antes(new Request(new URL('/auth/me', request.url), { headers: { authorization: request.headers.get('authorization') || '' } }))).status === 200;
  int.fetch = async (request) => {
    const { pathname: p, searchParams } = new URL(request.url);
    if (!Object.hasOwn(estado.servicios, p)) return antes(request);
    estado.pedidas.push(p);
    if (estado.cae.has(p)) return new Response('caído', { status: 502 });
    const publica = p.startsWith('/u/') || p === '/allstar/comunidad' || (p === '/epic/rangos' && searchParams.get('pid') === PID);
    if (!publica && !(await conSesion(request))) return json({ ok: false, error: 'sin_sesion' }, 401);
    return json({ ok: true, ...estado.servicios[p] });
  };
  estado.fn = async (request) => {
    const p = new URL(request.url).pathname;
    if (estado.cae.has(p)) return new Response('caído', { status: 502 });
    if (p === '/fn/linker/') return json({ ok: true, plataformas: { ...Object.fromEntries(['steam', 'faceit', 'discord', 'twitch', 'kick', 'tiktok'].map((k) => [k, 'ok'])), riot: 'falta RIOT_CLIENT_ID' } });
    return p === '/fn/linker/api/link/mine' ? json({ ok: true, vinculos: estado.vinculos }) : json({ error: 'ruta_desconocida' }, 404);
  };
  estado.vants = async (request) => {
    const url = new URL(request.url);
    estado.pedidas.push(url.pathname + url.search);
    if (url.pathname !== '/api/torneos/bracket') return new Response('antigua', { status: 404 });
    return json(estado.cuadros[url.searchParams.get('torneo')] ?? { equipos: [], bracket: [] });
  };
  return estado;
}
