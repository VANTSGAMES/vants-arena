// Doble de los clips de Allstar de vants-integraciones: GET /allstar/mios y POST /allstar/pedir. Se monta sobre
// crearIntFalso(), que valida la sesión en /auth/me. También contesta /clips/mios (los clips de la cuenta).
import { Response } from 'miniflare';

export const CLIP = 'https://allstar.gg/iframe?clip=6b2b0343cbbdb485ae3f0dc5&known=false&platform=VANTSGG&useCase=POTG';
export const LISTO = { estado: 'listo', url: CLIP, titulo: 'Nuke 3K', miniatura: 'https://media2.allstar.gg/a/thumbs/b_thumb.jpg', creado: '2026-12-22T23:20:01Z' };
export const DEMO = 'http://replay191.valve.net/730/003641568773741215964_0890885418.dem.bz2';

export function montarClips(int, inicial = {}) {
  const estado = { limite: 3, usados: 0, steam: true, vuelve: null, clips: [], cuenta: [], pedidas: [], rechazo: null, caido: false, ...inicial };
  const original = int.fetch;
  int.fetch = async (request) => {
    const { pathname } = new URL(request.url);
    if (!['/allstar/mios', '/allstar/pedir', '/clips/mios'].includes(pathname)) return original(request);
    if (estado.caido) return new Response('caído', { status: 502 });
    const yo = await original(new Request(new URL('/auth/me', request.url), { headers: { authorization: request.headers.get('authorization') || '' } }));
    if (yo.status !== 200) return Response.json({ ok: false, error: 'sin_sesion' }, { status: 401 });
    if (pathname === '/clips/mios') return Response.json({ ok: true, clips: [], subidos: estado.cuenta });
    if (pathname === '/allstar/mios') return Response.json({ ok: true, limite: estado.limite, usados: estado.usados, steam: estado.steam, vuelve: estado.vuelve, clips: estado.clips });
    if (request.method !== 'POST') return Response.json({ ok: false, error: 'no_encontrado' }, { status: 404 });
    if (estado.rechazo) return Response.json({ ok: false, error: estado.rechazo[0] }, { status: estado.rechazo[1] });
    estado.pedidas.push((await request.json()).demo);
    estado.usados++;
    estado.clips.unshift({ estado: 'creando', url: null, titulo: null, miniatura: null, creado: '2026-12-23T05:00:00Z' });
    return Response.json({ ok: true });
  };
  return estado;
}
