// Dobles para Difusión sobre crearIntFalso(), con la forma de las respuestas de vants-integraciones:
// GET /yo (canales y FACEIT, con sesión), GET /directos (los canales que vigila, público) y GET /faceit/jugador?id= (público).
import { Response } from 'miniflare';

const json = (d, status = 200) => Response.json(d, { status });
export const FACEIT = '11111111-2222-4333-8444-555555555555';

// Un canal de /directos. `hace`: minutos desde la última revisión del servicio.
export const canal = (plataforma, nombre, { hace = 0, ...extra } = {}) => ({
  plataforma, canal: nombre, nombre, en_vivo: false, titulo: null, juego: null, espectadores: null, miniatura: null,
  url: (plataforma === 'kick' ? 'https://kick.com/' : 'https://www.twitch.tv/') + nombre, desde: null,
  actualizado: new Date(Date.now() - hace * 60000).toISOString().slice(0, 19).replace('T', ' '), ...extra,
});
export const enVivo = (plataforma, nombre, extra) =>
  canal(plataforma, nombre, { en_vivo: true, titulo: 'Rumbo a nivel 10', juego: 'Counter-Strike 2', espectadores: 41, desde: new Date().toISOString(), ...extra });
export const partidaFaceit = (id, victoria, minutos = 0) => ({ id, mapa: 'de_mirage', victoria, marcador: '13 / 7', fecha: new Date(Date.now() + minutos * 60000).toISOString() });

export function montarDifusion(int, inicial = {}) {
  const estado = {
    canales: { twitch: null, kick: 'feisreal' },
    faceit: { elo: 1690, nivel: 8, partidas: [] }, // null: sin FACEIT vinculado
    directos: [canal('kick', 'feisreal'), canal('twitch', 'vantcall', { hace: 40000 })],
    cae: new Set(), pedidas: [],
    ...inicial,
  };
  const antes = int.fetch;
  const perfil = () => estado.faceit && {
    jugador: { id: FACEIT, nickname: 'feis', elo: estado.faceit.elo, nivel: estado.faceit.nivel }, estadisticas: null, partidas: estado.faceit.partidas, equipo: null,
  };
  int.fetch = async (request) => {
    const url = new URL(request.url);
    if (!['/yo', '/directos', '/faceit/jugador'].includes(url.pathname)) return antes(request);
    estado.pedidas.push(url.pathname);
    if (estado.cae.has(url.pathname)) return new Response('caído', { status: 502 });
    if (url.pathname === '/directos') return json({ ok: true, directos: estado.directos });
    if (url.pathname === '/faceit/jugador') {
      return url.searchParams.get('id') === FACEIT && estado.faceit ? json({ ok: true, ...perfil(), actual: { estado: 'desconectado' } }) : json({ ok: false, error: 'no_encontrado' }, 404);
    }
    const yo = await antes(new Request(new URL('/auth/me', request.url), { headers: { authorization: request.headers.get('authorization') || '' } }));
    if (yo.status !== 200) return json({ ok: false, error: 'sin_sesion' }, 401);
    return json({ ok: true, faceit: perfil(), actual: null, error_faceit: null, faceit_vinculado: !!estado.faceit, canales: estado.canales, directos: [] });
  };
  return estado;
}
