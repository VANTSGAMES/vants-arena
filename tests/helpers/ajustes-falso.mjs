// Doble de lo que se edita en Configuración, con las mismas rutas, errores y reglas que los servicios reales:
// - Plataforma de vants-integraciones: POST /api/account/perfil (nombre). Solo admite el origen https://vants.cc.
// - vants-integraciones: /perfil/foto, /perfil/publico (redes y banner), /canales, /yo (canales), /epic/*, /riot/* y /youtube/*.
// - vants-functions: el vinculador, /fn/linker/.
// Se monta sobre crearIntFalso(), que valida la sesión en /auth/me.
import { Response } from 'miniflare';
import { crearEntorno } from './entorno.mjs';
import { crearIntFalso } from './int-falso.mjs';

const json = (d, status = 200) => Response.json(d, { status });
const error = (codigo, status = 400) => json({ ok: false, error: codigo }, status);
const REDES = ['twitch', 'youtube', 'x', 'tiktok', 'instagram'];
const AUTORIZAR = {
  discord: 'https://discord.com/oauth2/authorize',
  twitch: 'https://id.twitch.tv/oauth2/authorize',
  kick: 'https://id.kick.com/oauth/authorize',
  tiktok: 'https://www.tiktok.com/v2/auth/authorize/',
  faceit: 'https://accounts.faceit.com',
  steam: 'https://steamcommunity.com/openid/login',
};
const EPIC = 'https://www.epicgames.com/id/authorize';
const RIOT = 'https://auth.riotgames.com/authorize';
const YOUTUBE = 'https://accounts.google.com/o/oauth2/v2/auth';

export function montarAjustes(int, inicial = {}) {
  const estado = {
    nombres: new Map(), // sub -> nombre guardado en `vants`
    ocupados: new Set(), // nombres de otros jugadores, en minúsculas
    fotos: int.fotos, // sub -> { avatar, propia }
    sinPerfil: new Set(), // cuentas sin perfil público todavía
    publico: new Map(), // sub -> { banner, redes }
    canales: new Map(), // sub -> { twitch, kick }
    vinculos: new Map(), // sub -> [{ platform, handle, connected_at }]
    epic: new Map(), // sub -> nombre en Epic Games
    riot: new Map(), // sub -> Riot ID
    youtube: new Map(), // sub -> nombre del canal, o '' si aún no ha publicado
    allstar: new Map(), // sub -> cómo está su conexión con Allstar (/allstar/mios → conexion)
    allstarNuevos: 0, // los que encuentra /allstar/revisar
    riotListo: false, // la app de Riot está aprobada
    autorizar: { ...AUTORIZAR, epic: EPIC, riot: RIOT, youtube: YOUTUBE }, // dirección a la que manda cada proveedor
    pedidas: [], // [servicio, método, ruta, cuerpo, cabeceras]
    falla: null, // (ruta) => true si ese servicio está caído
    ...inicial,
  };
  const original = int.fetch;
  let serie = 0;

  async function sesion(request) {
    const url = new URL('/auth/me', request.url);
    const r = await original(new Request(url, { headers: { authorization: request.headers.get('authorization') || '' } }));
    return r.status === 200 ? (await r.json()).user : null;
  }
  async function anotar(servicio, request) {
    const m = request.method.toUpperCase();
    const p = new URL(request.url).pathname;
    const cuerpo = m === 'POST' ? await request.clone().json().catch(() => null) : null;
    estado.pedidas.push([servicio, m, p, cuerpo, Object.fromEntries(request.headers)]);
    return { m, p, cuerpo };
  }

  const enInt = {
    'GET /perfil/foto': (yo) => {
      const f = estado.sinPerfil.has(yo.sub) ? null : estado.fotos.get(yo.sub);
      return json({ ok: true, pid: 'pid-interno', avatar: f?.avatar ?? null, propia: !!f?.propia });
    },
    'POST /perfil/foto': (yo, b) => {
      if (estado.sinPerfil.has(yo.sub)) return error('sin_perfil', 409);
      if (b.quitar) estado.fotos.set(yo.sub, { avatar: null, propia: false });
      else {
        const m = String(b.imagen || '').match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
        if (!m) return error('imagen_invalida');
        if (m[2].length > 400_000) return error('imagen_grande', 413);
        estado.fotos.set(yo.sub, { avatar: `https://vants.cc/int/foto/0123456789abcdef?v=${++serie}`, propia: true });
      }
      return json({ ok: true, avatar: estado.fotos.get(yo.sub).avatar });
    },
    'GET /perfil/publico': (yo) => json({ ok: true, banner: null, redes: null, ...estado.publico.get(yo.sub) }),
    'POST /perfil/publico': (yo, b) => {
      if (b.banner && !/^https:\/\/[^\s"'<>]{4,600}$/.test(b.banner)) return error('banner_invalido');
      const redes = Object.fromEntries(REDES.map((k) => [k, String(b.redes?.[k] || '').trim().slice(0, 120)]).filter(([, v]) => v));
      estado.publico.set(yo.sub, { banner: b.banner || null, redes });
      if (estado.nombres.has(yo.sub)) estado.sinPerfil.delete(yo.sub);
      return json({ ok: true, ...estado.publico.get(yo.sub) });
    },
    'POST /canales': (yo, b) => {
      const limpio = (v) => {
        const s = String(v || '').trim().toLowerCase();
        return /^[a-z0-9_]{2,25}$/.test(s) ? s : null;
      };
      const c = { twitch: limpio(b.twitch), kick: limpio(b.kick) };
      if ((b.twitch && !c.twitch) || (b.kick && !c.kick)) return error('canal_invalido');
      estado.canales.set(yo.sub, c);
      return json({ ok: true, ...c });
    },
    'GET /yo': (yo) => json({ ok: true, faceit: null, canales: { twitch: null, kick: null, ...estado.canales.get(yo.sub) }, directos: [] }),
    'GET /epic/yo': (yo) => json(estado.epic.has(yo.sub) ? { ok: true, vinculada: true, account_id: 'epic-interno', nombre: estado.epic.get(yo.sub) } : { ok: true, vinculada: false }),
    'POST /epic/inicio': () => json({ ok: true, url: estado.autorizar.epic + '?state=estado-epic' }),
    'POST /epic/desvincular': (yo) => json({ ok: estado.epic.delete(yo.sub) || true }),
    'GET /riot/estado': (yo) => json({ ok: true, disponible: estado.riotListo, conectado: estado.riot.has(yo.sub), riot: estado.riot.get(yo.sub) ?? null }),
    'POST /riot/conectar': () => (estado.riotListo ? json({ ok: true, url: estado.autorizar.riot + '?state=estado-riot' }) : error('riot_no_configurado', 503)),
    'GET /allstar/mios': (yo) => json({ ok: true, limite: 0, usados: 0, steam: false, vuelve: null, clips: [], propios: [], conexion: estado.allstar.get(yo.sub) ?? { estado: 'sin_steam', visible: true, clips: 0, revisado: null } }),
    'POST /allstar/conectar': (yo) => {
      if (estado.allstar.get(yo.sub)?.estado !== 'desconectado') return error('no_cumple', 409);
      const clips = estado.allstarNuevos;
      estado.allstar.set(yo.sub, { estado: clips ? 'conectado' : 'sin_clips', conectada: true, visible: true, clips, revisado: new Date().toISOString() });
      return json({ ok: true, conexion: estado.allstar.get(yo.sub) });
    },
    'POST /allstar/desconectar': (yo) => {
      estado.allstar.set(yo.sub, { estado: 'desconectado', conectada: false, visible: true, clips: 0, revisado: null });
      return json({ ok: true, conexion: estado.allstar.get(yo.sub) });
    },
    'POST /allstar/revisar': (yo) => {
      const clips = estado.allstarNuevos;
      estado.allstar.set(yo.sub, { estado: clips ? 'conectado' : 'sin_clips', conectada: true, visible: true, clips, revisado: new Date().toISOString() });
      return json({ ok: true, nuevos: clips, conexion: estado.allstar.get(yo.sub) });
    },
    'GET /youtube/estado': (yo) => {
      const titulo = estado.youtube.get(yo.sub);
      return json({ ok: true, conectado: titulo !== undefined, canal: titulo === undefined ? null : { id: 'UC-interno', titulo, desde: '2026-12-24 22:52:27' }, subidas_hoy: 0, limite_dia: 3, publicados: [], vidiq: true });
    },
    'POST /youtube/conectar': () => json({ ok: true, url: estado.autorizar.youtube + '?state=estado-youtube' }),
    'POST /youtube/desconectar': (yo) => json({ ok: estado.youtube.delete(yo.sub) || true }),
    'POST /riot/desconectar': (yo) => json({ ok: estado.riot.delete(yo.sub) || true }),
  };
  int.fetch = async (request) => {
    const clave = request.method.toUpperCase() + ' ' + new URL(request.url).pathname;
    if (!Object.hasOwn(enInt, clave)) return original(request);
    const { p, cuerpo } = await anotar('int', request);
    if (estado.falla?.(p)) return new Response('caído', { status: 502 });
    const yo = await sesion(request);
    return yo ? enInt[clave](yo, cuerpo ?? {}) : error('sin_sesion', 401);
  };

  // El vinculador responde distinto: sin `ok` en los errores ni al iniciar.
  estado.fn = async (request) => {
    const { m, p, cuerpo } = await anotar('fn', request);
    if (estado.falla?.(p)) return new Response('caído', { status: 502 });
    if (m === 'GET' && p === '/fn/linker/') {
      const plataformas = { ...Object.fromEntries(Object.keys(AUTORIZAR).map((k) => [k, 'ok'])), riot: 'falta RIOT_CLIENT_ID', x: 'falta X_CLIENT_ID', _tabla: 'vants_links' };
      return json({ ok: true, function: 'linker', plataformas: { ...plataformas, ...estado.plataformas } });
    }
    const yo = await sesion(request);
    if (!yo) return json({ error: 'sin_sesion' }, 401);
    const lista = estado.vinculos.get(yo.sub) ?? [];
    if (m === 'GET' && p === '/fn/linker/api/link/mine') return json({ ok: true, vinculos: lista });
    if (m === 'POST' && p === '/fn/linker/api/link/unlink') {
      estado.vinculos.set(yo.sub, lista.filter((v) => v.platform !== cuerpo.platform));
      return json({ ok: true, plataforma: cuerpo.platform, borrados: 1 });
    }
    if (m === 'POST' && p === '/fn/linker/api/link/start') return json({ url: estado.autorizar[cuerpo.platform] + '?state=estado-' + cuerpo.platform });
    return json({ error: 'ruta_desconocida' }, 404);
  };

  estado.web = async (request) => {
    const { m, p, cuerpo } = await anotar('web', request);
    if (m !== 'POST' || p !== '/api/account/perfil') return new Response('<!doctype html>antigua', { headers: { 'content-type': 'text/html' } });
    if (estado.falla?.(p)) return new Response('caído', { status: 502 });
    if (request.headers.get('origin') !== 'https://vants.cc') return error('Origen no permitido', 403);
    if (estado.limite) return error('Demasiadas peticiones', 429);
    const yo = await sesion(request);
    if (!yo) return error('sin_sesion', 401);
    const nombre = String(cuerpo?.nickname ?? '');
    if (!/^[a-zA-Z0-9_.-]{3,20}$/.test(nombre)) return error('nick_invalido');
    if (estado.ocupados.has(nombre.toLowerCase())) return error('nick_ocupado', 409);
    estado.nombres.set(yo.sub, nombre);
    return json({ ok: true, nickname: nombre });
  };
  return estado;
}

// Arena con todos los dobles, y `pedir(jugador, ruta, cuerpo)` contra /api/arena/<ruta> con su sesión.
// `web`: la entrada de producción, que solo atiende los dominios de VANTS (el navegador usa localhost).
export async function crearConAjustes(t, inicial, { web = true } = {}) {
  const int = crearIntFalso();
  const estado = montarAjustes(int, inicial);
  const e = await crearEntorno({ int, web, plataforma: { fetch: estado.web }, bindings: { VANTS_FN: estado.fn } });
  t.after(() => e.dispose());
  const tokens = new Map();
  async function token(jugador) {
    if (!tokens.has(jugador.sub)) {
      const r = await e.mf.dispatchFetch('https://vants.cc/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + int.crearSesion(jugador), origin: 'https://vants.cc' } });
      tokens.set(jugador.sub, (await r.json()).access_token);
    }
    return tokens.get(jugador.sub);
  }
  async function pedir(jugador, ruta, cuerpo, { metodo, cabeceras = {}, base = 'https://vants.cc' } = {}) {
    const r = await e.mf.dispatchFetch(`${base}/api/arena/${ruta}`, {
      method: metodo ?? (cuerpo ? 'POST' : 'GET'),
      headers: { ...(jugador ? { authorization: 'Bearer ' + (await token(jugador)) } : {}), ...(cuerpo ? { 'content-type': 'application/json' } : {}), ...cabeceras },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
    const texto = await r.text();
    return { status: r.status, texto, d: JSON.parse(texto), cache: r.headers.get('cache-control') };
  }
  return { e, int, estado, pedir };
}
