// Doble de los clips de Allstar de vants-integraciones: GET /allstar/mios y POST /allstar/pedir. Se monta sobre
// crearIntFalso(), que valida la sesión en /auth/me. También contesta /clips/mios (los clips de la cuenta).
import { Response } from 'miniflare';

export const CLIP = 'https://allstar.gg/iframe?clip=6b2b0343cbbdb485ae3f0dc5&known=false&platform=VANTSGG&useCase=POTG';
export const LISTO = { estado: 'listo', url: CLIP, titulo: 'Nuke 3K', miniatura: 'https://media2.allstar.gg/a/thumbs/b_thumb.jpg', creado: '2026-12-22T23:20:01Z' };
export const DEMO = 'http://replay191.valve.net/730/003641568773741215964_0890885418.dem.bz2';

// Lo que el jugador ya tiene en Allstar: GET /allstar/mios → propios y conexion; POST /allstar/revisar y /allstar/visible.
export const PROPIO = { id: '7c2b0343cbbdb485ae3f0dc5', url: CLIP.replace('6b2b', '7c2b'), titulo: 'Mirage 4K', miniatura: 'https://media2.allstar.gg/a/thumbs/c_thumb.jpg', juego: 'cs2', creado: '2026-12-22T20:00:00Z', visible: true };
export const CONEXION = { estado: 'conectado', conectada: true, visible: true, clips: 1, revisado: '2026-12-23T08:00:00Z' };

export function montarClips(int, inicial = {}) {
  const estado = { limite: 3, usados: 0, steam: true, vuelve: null, clips: [], cuenta: [], pedidas: [], rechazo: null, caido: false, propios: [], conexion: { estado: 'pendiente', conectada: true, visible: true, clips: 0, revisado: null }, nuevos: [], cambios: [], ...inicial };
  const original = int.fetch;
  int.fetch = async (request) => {
    const { pathname } = new URL(request.url);
    if (!['/allstar/mios', '/allstar/pedir', '/allstar/revisar', '/allstar/visible', '/clips/mios'].includes(pathname)) return original(request);
    if (estado.caido) return new Response('caído', { status: 502 });
    const yo = await original(new Request(new URL('/auth/me', request.url), { headers: { authorization: request.headers.get('authorization') || '' } }));
    if (yo.status !== 200) return Response.json({ ok: false, error: 'sin_sesion' }, { status: 401 });
    if (pathname === '/clips/mios') return Response.json({ ok: true, clips: [], subidos: estado.cuenta });
    if (pathname === '/allstar/mios') return Response.json({ ok: true, limite: estado.limite, usados: estado.usados, steam: estado.steam, vuelve: estado.vuelve, clips: estado.clips, propios: estado.propios, conexion: estado.conexion });
    if (request.method !== 'POST') return Response.json({ ok: false, error: 'no_encontrado' }, { status: 404 });
    if (estado.rechazo) return Response.json({ ok: false, error: estado.rechazo[0] }, { status: estado.rechazo[1] });
    if (pathname === '/allstar/revisar') {
      const nuevos = estado.nuevos.splice(0);
      estado.propios = [...nuevos, ...estado.propios];
      estado.conexion = { ...estado.conexion, estado: estado.propios.length ? 'conectado' : 'sin_clips', clips: estado.propios.length, revisado: '2026-12-23T09:00:00Z' };
      return Response.json({ ok: true, nuevos: nuevos.length, conexion: estado.conexion });
    }
    if (pathname === '/allstar/visible') {
      const { clip, visible } = await request.json();
      estado.cambios.push([clip ?? 'todos', visible]);
      if (clip) estado.propios = estado.propios.map((c) => (c.id === clip ? { ...c, visible } : c));
      else estado.conexion = { ...estado.conexion, visible };
      return Response.json({ ok: true });
    }
    estado.pedidas.push((await request.json()).demo);
    estado.usados++;
    estado.clips.unshift({ estado: 'creando', url: null, titulo: null, miniatura: null, creado: '2026-12-23T05:00:00Z' });
    return Response.json({ ok: true });
  };
  return estado;
}
