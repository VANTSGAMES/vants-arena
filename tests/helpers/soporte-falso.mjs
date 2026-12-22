// Doble del soporte de vants-integraciones: POST /soporte y GET /soporte/mios, con sus reglas y errores (soporte.js).
// Se monta sobre crearIntFalso(), que valida la sesión en /auth/me.
import { Response } from 'miniflare';
import { crearEntorno } from './entorno.mjs';
import { crearIntFalso } from './int-falso.mjs';

const CATEGORIAS = ['Cuenta y acceso', 'Cuentas vinculadas', 'Torneos y equipos', 'Planes y pagos', 'Reportar jugador', 'Otro'];
const ESTADOS = { abierta: 'Recibida', en_revision: 'En revisión', resuelta: 'Resuelta' };
const error = (codigo, status = 400) => Response.json({ ok: false, error: codigo }, { status });

export function montarSoporte(int, inicial = {}) {
  const estado = { consultas: [], enviadas: [], rechazo: null, caido: false, ...inicial };
  const original = int.fetch;
  const rutas = {
    'GET /soporte/mios': () =>
      Response.json({ ok: true, consultas: estado.consultas.map((c) => ({ ...c, estado_txt: ESTADOS[c.estado] || c.estado })) }),
    'POST /soporte': (c) => {
      estado.enviadas.push(c);
      if (estado.rechazo) return error(...estado.rechazo);
      if (!CATEGORIAS.includes(c.categoria)) return error('categoria_invalida');
      const id = 'VNT-' + (100000 + estado.enviadas.length);
      estado.consultas.unshift({ id, categoria: c.categoria, asunto: c.asunto, mensaje: c.mensaje, estado: 'abierta', creado: '2026-12-22T09:00:00Z' });
      return Response.json({ ok: true, id, avisado: true });
    },
  };
  int.fetch = async (request) => {
    const metodo = request.method.toUpperCase();
    const { pathname } = new URL(request.url);
    const atender = Object.hasOwn(rutas, `${metodo} ${pathname}`) && rutas[`${metodo} ${pathname}`];
    if (!atender) return original(request);
    if (estado.caido) return new Response('caído', { status: 502 });
    const cuerpo = metodo === 'POST' ? await request.clone().json().catch(() => ({})) : null;
    const yo = await original(new Request(new URL('/auth/me', request.url), { headers: { authorization: request.headers.get('authorization') || '' } }));
    return yo.status === 200 ? atender(cuerpo) : error('sin_sesion', 401);
  };
  return estado;
}

// Arena con el doble, y `pedir(jugador, ruta, cuerpo)` contra /api/arena/<ruta> con su sesión.
export async function crearConSoporte(t, inicial) {
  const int = crearIntFalso();
  const estado = montarSoporte(int, inicial);
  const e = await crearEntorno({ int, web: true });
  t.after(() => e.dispose());
  let token;
  async function pedir(jugador, ruta, cuerpo, { metodo, host = 'vants.cc' } = {}) {
    if (jugador && !token) {
      const r = await e.mf.dispatchFetch('https://vants.cc/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + int.crearSesion(jugador), origin: 'https://vants.cc' } });
      token = (await r.json()).access_token;
    }
    const r = await e.mf.dispatchFetch(`https://${host}/api/arena/${ruta}`, {
      method: metodo ?? (cuerpo ? 'POST' : 'GET'),
      headers: { ...(jugador ? { authorization: 'Bearer ' + token } : {}), ...(cuerpo ? { 'content-type': 'application/json' } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
    const texto = await r.text();
    return { status: r.status, texto, d: JSON.parse(texto), cache: r.headers.get('cache-control') };
  }
  return { e, int, estado, pedir };
}
