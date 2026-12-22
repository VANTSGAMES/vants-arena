// Dobles para la ficha de un torneo, la inscripción y las propuestas, con las reglas y los errores de los servicios:
// - Worker `vants`: /api/tournaments/<slug>, /api/torneos/bracket, /api/matches y /api/torneos/inscribir.
// - vants-integraciones: /mis-inscripciones, /mis-equipos, /membresia, /torneos/crear y /email/inscripcion (sobre crearIntFalso()).
import { Response } from 'miniflare';
import { montarSoporte } from './soporte-falso.mjs';

const json = (d, status = 200) => Response.json(d, { status });

export const torneo = (extra) => ({
  slug: 'copa-cs2-enero', nombre: 'Copa <b>CS2</b> de enero', descripcion: 'Cuatro días.\nMapas a veto.', game: { slug: 'cs2', nombre: 'Counter-Strike 2' },
  estado: 'upcoming', major: false, region: 'LATAM', location_type: 'online', prize: { value: 500, currency: 'USD' }, fee: 0, max_teams: 8,
  starts_at: '2027-01-16T20:00:00Z', ends_at: null, logo_url: null, formato: 'Eliminación simple', source: 'vants', is_demo: false, ...extra,
});
export const equipo = (n, extra) => ({
  id: `0000000${n}-0000-4000-8000-000000000000`, tournament_id: 'copa-cs2-enero', game: 'cs2', name: 'Equipo ' + n, tag: 'E' + n,
  captain: 'Capitán ' + n, region: 'LATAM', status: 'confirmado', created_at: '2026-12-20 10:00:00', ...extra,
});
const llave = (ronda, slot, a, b, extra) => ({ tournament_id: 'copa-cs2-enero', game: 'cs2', ronda, slot, team_a: a, team_b: b, score_a: null, score_b: null,
  estado: 'pendiente', ganador: null, updated_at: '2026-12-20 10:00:00', ...extra });
export const cuadro = () => [
  llave('s', 0, 'Equipo 1', 'Equipo 4', { score_a: 13, score_b: 9, estado: 'final', ganador: 'Equipo 1' }),
  llave('q', 1, equipo(3).id, equipo(4).id, { score_a: 5, score_b: 13, estado: 'final', ganador: equipo(4).id }),
  llave('q', 0, 'Equipo 1', 'Equipo 2', { score_a: 13, score_b: 2, estado: 'final', ganador: 'Equipo 1' }),
  llave('f', 0, 'Equipo 1', null, { estado: 'en_curso' }),
];

export function montarTorneos(int, inicial = {}) {
  const estado = {
    torneos: [torneo(), torneo({ slug: 'de-ejemplo', is_demo: true }), torneo({ slug: 'sin-aprobar', estado: 'pendiente' })],
    equipos: [equipo(1), equipo(2), equipo(3, { status: 'pendiente' })],
    cuadro: [], partidos: [],
    inscripciones: [], misEquipos: [], plan: true,
    // La tabla de producción (pt_torneos) no admite source 'comunidad' ni estado 'pendiente': el servicio responde datos_invalidos.
    admitePropuestas: false,
    baneado: false, cae: new Set(), pedidas: [], correos: [], propuestas: [],
    ...inicial,
  };
  estado.soporte = montarSoporte(int);
  const conSoporte = int.fetch;
  const usuario = async (request) => {
    const r = await conSoporte(new Request(new URL('/auth/me', request.url), { headers: { authorization: request.headers.get('authorization') || '' } }));
    return r.status === 200 ? (await r.json()).user : null;
  };
  const propias = {
    'GET /mis-inscripciones': () => json({ ok: true, inscripciones: estado.inscripciones }),
    'GET /mis-equipos': () => json({ ok: true, equipos: estado.misEquipos }),
    'GET /membresia': () => json({ ok: true, plan: estado.plan ? 'pro' : null, planes: estado.plan ? ['pro'] : [], activo: estado.plan }),
    'GET /mis-torneos': () => json({ ok: true, torneos: estado.propuestas }),
    'POST /email/inscripcion': (c) => { estado.correos.push(c); return json({ ok: true }); },
    'POST /torneos/crear': (c) => {
      if (!estado.plan) return json({ ok: false, error: 'sin_plan' }, 403);
      if (!estado.admitePropuestas) return json({ ok: false, error: 'datos_invalidos' }, 400);
      estado.propuestas.push({ slug: 'copa-nueva', nombre: c.nombre, juego: c.juego, estado: 'pendiente', creado: '2026-12-22 10:00:00' });
      return json({ ok: true, slug: 'copa-nueva' });
    },
  };
  int.fetch = async (request) => {
    const { pathname } = new URL(request.url);
    const clave = `${request.method} ${pathname}`;
    if (!Object.hasOwn(propias, clave)) return conSoporte(request);
    const cuerpo = request.method === 'POST' ? await request.clone().json() : null;
    estado.pedidas.push([clave, cuerpo]);
    if (estado.cae.has(pathname)) return new Response('caído', { status: 502 });
    return (await usuario(request)) ? propias[clave](cuerpo) : json({ ok: false, error: 'sin_sesion' }, 401);
  };

  async function vants(request) {
    const url = new URL(request.url);
    const clave = `${request.method} ${url.pathname}`;
    const cuerpo = request.method === 'POST' ? await request.clone().json() : null;
    estado.pedidas.push([clave, cuerpo, Object.fromEntries(request.headers)]);
    if (estado.cae.has(url.pathname)) return new Response('caído', { status: 502 });
    if (clave === 'GET /api/tournaments') return json({ ok: true, data: { pag: 1, total: 0, items: estado.torneos.filter((t) => t.estado === url.searchParams.get('estado')) } });
    if (clave.startsWith('GET /api/tournaments/')) {
      const t = estado.torneos.find((x) => x.slug === url.pathname.split('/').pop());
      if (!t) return json({ ok: false, error: { message: 'Torneo no encontrado' } }, 404);
      const participantes = estado.equipos.filter((e) => e.status === 'confirmado').map(({ name, tag, captain, region, game }) => ({ name, tag, captain, region, game }));
      return json({ ok: true, data: { ...t, participantes } });
    }
    if (clave === 'GET /api/torneos/bracket') {
      return estado.equipos.length + estado.cuadro.length
        ? json({ ok: true, torneo: url.searchParams.get('torneo'), equipos: estado.equipos, bracket: estado.cuadro })
        : json({ ok: false, motivo: 'sin_datos', equipos: [], bracket: [] });
    }
    if (clave === 'GET /api/matches') return json({ ok: true, data: { pag: 1, porPagina: 50, total: 0, items: estado.partidos.filter((p) => p.estado === url.searchParams.get('estado')) } });
    if (clave === 'POST /api/torneos/inscribir') {
      if (request.headers.get('origin') !== 'https://vants.cc') return json({ ok: false, error: 'Origen no permitido' }, 403);
      const yo = await usuario(request);
      if (!yo) return json({ ok: false, error: 'token_invalido' }, 401);
      if (estado.baneado) return json({ ok: false, error: 'cuenta_bloqueada_anticheat', motivo: 'interno' }, 403);
      if (estado.equipos.some((e) => e.name.toLowerCase() === cuerpo.equipo.toLowerCase())) return json({ ok: false, error: 'equipo_ya_inscrito', detalle: 'UNIQUE constraint failed' }, 409);
      const fila = equipo(9, { name: cuerpo.equipo, tag: cuerpo.tag, captain: cuerpo.capitan, region: cuerpo.region, status: 'pendiente', auth0_sub: yo.sub });
      estado.equipos.push(fila);
      const t = estado.torneos.find((x) => x.slug === cuerpo.torneo);
      estado.inscripciones.unshift({ id: fila.id, slug: cuerpo.torneo, name: fila.name, tag: fila.tag, status: 'pendiente', created_at: fila.created_at, torneo: t?.nombre, starts_at: t?.starts_at, estado: t?.estado, game_slug: 'cs2' });
      return json({ ok: true, equipo: fila });
    }
    return new Response('antigua');
  }
  return { estado, vants };
}
