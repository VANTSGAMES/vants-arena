// Jugadores para el chat: JHOAN y OTRO comparten equipo (los-v), AJENO no tiene, y DUENO es el de VANTS. Sobre crearIntFalso().
import { Response } from 'miniflare';

export const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan Google', email: 'privado@correo.test' };
export const OTRO = { sub: 'google-oauth2|222', name: 'Otro' };
export const AJENO = { sub: 'google-oauth2|333', name: 'Ajeno' };
export const DUENO = { sub: 'google-oauth2|999', name: 'LINCE' };
export const CUARTO = { sub: 'google-oauth2|444', name: 'Cuarto' };
export const EQUIPO = 'equipo-los-v';

// La ficha publicada del equipo (Worker `vants`): de ahí sale su bandera.
export const equipoPublicado = {
  fetch: async (request) =>
    new URL(request.url).pathname === '/api/teams/los-v'
      ? Response.json({ ok: true, data: { plantilla: [{ nombre: 'Jhoan', slug: 'jhoan', pais: null }, { nombre: 'OtroJugador', slug: 'otro', pais: 've' }] } })
      : new Response('nada', { status: 404 }),
};

export function montarChat(int) {
  const [equipo] = int.equipos.get(JHOAN.sub);
  equipo.logo_url = 'https://int.vants.cc/equipos/logo/los-v?v=1';
  // Los demás ven el equipo como jugadores: sin código ni identificadores de cuenta.
  int.equipos.set(OTRO.sub, [{ ...equipo, capitan: false, codigo: undefined, miembros: equipo.miembros.map(({ id, ...m }) => ({ ...m, yo: id === OTRO.sub })) }]);
  const original = int.fetch;
  int.fetch = async (request) => {
    if (new URL(request.url).pathname !== '/rol') return original(request);
    const yo = await (await original(new Request('https://int.vants.cc/auth/me', { headers: request.headers }))).json();
    return Response.json({ ok: true, owner: yo.user?.sub === DUENO.sub, nick: 'x' });
  };
  return int;
}

// Entra con la cuenta y devuelve con qué pedir a /api/arena/…
export async function entrar(e, user) {
  const r = await fetch(e.url + '/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + e.int.crearSesion(user) } });
  const headers = { authorization: 'Bearer ' + (await r.json()).access_token, 'content-type': 'application/json' };
  const pedir = async (ruta, cuerpo) => {
    const res = await fetch(e.url + '/api/arena/' + ruta, { method: cuerpo ? 'POST' : 'GET', headers, body: cuerpo && JSON.stringify(cuerpo) });
    const texto = await res.text();
    return { status: res.status, d: JSON.parse(texto), texto };
  };
  return {
    pedir,
    chat: (canal, extra = '') => pedir('chat' + (canal ? '?canal=' + canal + extra : '')),
    hacer: (accion, cuerpo) => pedir('chat/' + accion, cuerpo),
    enviar: (canal, texto, mas) => pedir('chat/enviar', { canal, texto, ...mas }),
  };
}
