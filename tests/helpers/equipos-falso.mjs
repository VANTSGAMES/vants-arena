// Doble de los equipos de vants-integraciones (integraciones/src/comunidad.js y extras.js): mismas rutas,
// mismos errores y mismas reglas (un equipo por juego, 10 jugadores, el capitán pasa al más antiguo y el
// equipo se borra al salir el último). Se monta sobre crearIntFalso(), que valida la sesión en /auth/me.
import { Response } from 'miniflare';

const JUEGOS = ['valorant', 'cs2', 'fortnite', 'fc27', 'smash', 'warzone', 'freefire', 'lol', 'wildrift', 'mlbb', 'clashroyale'];
const json = (d, status = 200) => Response.json(d, { status });
const slugify = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// equipos: [{ slug, nombre, tag, juego, region, logo_url, codigo, miembros: [{ sub, nick, rol, unido }] }]
// ficha: { [nick]: { nivel, elo, avatar } } para GET /equipos/<slug>.
export function montarEquipos(int, { equipos = [], ficha = {} } = {}) {
  const estado = { equipos, ficha, falla: null, pedidas: [], avisos: [], logos: new Map() };
  const original = int.fetch;
  let serie = 0;
  const codigoNuevo = () => 'NUEVO' + String(++serie).padStart(3, '0');
  const capitan = (e) => e.miembros.find((m) => m.rol === 'capitan')?.sub;

  async function usuario(request) {
    const url = new URL('/auth/me', request.url);
    const r = await original(new Request(url, { headers: { authorization: request.headers.get('authorization') || '' } }));
    return r.status === 200 ? (await r.json()).user : null;
  }

  const acciones = {
    '/equipos': (yo, b) => {
      const nombre = String(b.nombre || '').trim().slice(0, 32);
      const tag = String(b.tag || '').trim().toUpperCase();
      if (nombre.length < 2) return json({ ok: false, error: 'nombre_invalido' }, 400);
      if (!/^[A-Z0-9]{2,4}$/.test(tag)) return json({ ok: false, error: 'tag_invalido' }, 400);
      if (!JUEGOS.includes(b.juego)) return json({ ok: false, error: 'juego_invalido' }, 400);
      if (estado.equipos.some((e) => e.juego === b.juego && e.miembros.some((m) => m.sub === yo.sub))) {
        return json({ ok: false, error: 'ya_tienes_equipo' }, 409);
      }
      if (estado.equipos.some((e) => e.nombre.toLowerCase() === nombre.toLowerCase())) return json({ ok: false, error: 'nombre_en_uso' }, 409);
      const e = { slug: slugify(nombre), nombre, tag, juego: b.juego, region: b.region || null, logo_url: null, codigo: codigoNuevo(),
        miembros: [{ sub: yo.sub, nick: yo.name, rol: 'capitan', unido: '2026-12-22 10:00:00' }] };
      estado.equipos.push(e);
      return json({ ok: true, slug: e.slug, codigo: e.codigo });
    },
    '/equipos/unirse': (yo, b) => {
      const codigo = String(b.codigo || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{8}$/.test(codigo)) return json({ ok: false, error: 'codigo_invalido' }, 400);
      const e = estado.equipos.find((x) => x.codigo === codigo);
      if (!e) return json({ ok: false, error: 'codigo_no_existe' }, 404);
      if (e.miembros.some((m) => m.sub === yo.sub)) return json({ ok: false, error: 'ya_eres_miembro' }, 409);
      if (estado.equipos.some((x) => x.juego === e.juego && x.miembros.some((m) => m.sub === yo.sub))) return json({ ok: false, error: 'ya_tienes_equipo' }, 409);
      if (e.miembros.length >= 10) return json({ ok: false, error: 'equipo_lleno' }, 409);
      e.miembros.push({ sub: yo.sub, nick: yo.name, rol: 'jugador', unido: '2026-12-22 11:00:00' });
      return json({ ok: true, slug: e.slug });
    },
    '/equipos/salir': (yo, b) => {
      const e = estado.equipos.find((x) => x.slug === b.slug);
      if (!e) return json({ ok: false, error: 'equipo_no_existe' }, 404);
      const soy = e.miembros.find((m) => m.sub === yo.sub);
      if (!soy) return json({ ok: false, error: 'no_eres_miembro' }, 403);
      e.miembros = e.miembros.filter((m) => m !== soy);
      if (!e.miembros.length) {
        estado.equipos = estado.equipos.filter((x) => x !== e);
        return json({ ok: true, disuelto: true });
      }
      if (soy.rol === 'capitan') e.miembros[0].rol = 'capitan';
      return json({ ok: true });
    },
    '/equipos/expulsar': (yo, b) => {
      const e = estado.equipos.find((x) => x.slug === b.slug);
      if (!e || capitan(e) !== yo.sub) return json({ ok: false, error: 'solo_capitan' }, 403);
      if (!b.id || b.id === yo.sub) return json({ ok: false, error: 'datos_invalidos' }, 400);
      e.miembros = e.miembros.filter((m) => m.sub !== b.id);
      estado.avisos.push(b.id);
      return json({ ok: true });
    },
    '/equipos/codigo': (yo, b) => {
      const e = estado.equipos.find((x) => x.slug === b.slug);
      if (!e || capitan(e) !== yo.sub) return json({ ok: false, error: 'solo_capitan' }, 403);
      e.codigo = codigoNuevo();
      return json({ ok: true, codigo: e.codigo });
    },
    '/equipos/logo': (yo, b) => {
      const e = estado.equipos.find((x) => x.slug === b.slug);
      if (!e || capitan(e) !== yo.sub) return json({ ok: false, error: 'solo_capitan' }, 403);
      if (b.quitar) {
        e.logo_url = null;
        estado.logos.delete(e.slug);
        return json({ ok: true, logo_url: null });
      }
      const m = String(b.imagen || '').match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
      if (!m) return json({ ok: false, error: 'imagen_invalida' }, 400);
      if (m[2].length > 700_000) return json({ ok: false, error: 'imagen_grande' }, 413);
      estado.logos.set(e.slug, m[1]);
      e.logo_url = `https://int.vants.cc/equipos/logo/${e.slug}?v=${++serie}`;
      return json({ ok: true, logo_url: e.logo_url });
    },
  };

  int.fetch = async (request) => {
    const p = new URL(request.url).pathname;
    const m = request.method.toUpperCase();
    const publica = m === 'GET' && p.match(/^\/equipos\/([a-z0-9-]+)$/);
    if (publica) {
      const e = estado.equipos.find((x) => x.slug === publica[1]);
      return json({ ok: true, vants: !!e, miembros: (e?.miembros ?? []).map((x) => ({ nick: x.nick, rol: x.rol, nivel: null, elo: null, avatar: null, pid: 'pid-interno', ...estado.ficha[x.nick] })) });
    }
    if (!(m === 'GET' && p === '/mis-equipos') && !(m === 'POST' && acciones[p])) return original(request);
    const cuerpo = m === 'POST' ? await request.clone().json().catch(() => ({})) : null;
    estado.pedidas.push([m, p, cuerpo]);
    if (estado.falla?.(p)) return new Response('caído', { status: 502 });
    const yo = await usuario(request);
    if (!yo) return json({ ok: false, error: 'sin_sesion' }, 401);
    if (m === 'POST') return acciones[p](yo, cuerpo);
    return json({
      ok: true,
      equipos: estado.equipos.filter((e) => e.miembros.some((x) => x.sub === yo.sub)).map((e) => {
        const manda = capitan(e) === yo.sub;
        return { slug: e.slug, nombre: e.nombre, tag: e.tag, juego: e.juego, region: e.region, logo_url: e.logo_url, capitan: manda, codigo: manda ? e.codigo : null,
          miembros: e.miembros.map((x) => ({ id: manda ? x.sub : undefined, nick: x.nick, rol: x.rol, unido: x.unido, yo: x.sub === yo.sub })) };
      }),
    });
  };
  return estado;
}
