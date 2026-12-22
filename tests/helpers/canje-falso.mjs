// Doble del canje de vants-integraciones, con sus rutas, errores y reglas: GET /creditos, GET /recompensas (con lo que
// cuesta el pase), POST /recompensas/pase y POST /codigos/canjear. Se monta sobre crearIntFalso(), que valida la sesión en /auth/me.
import { Response } from 'miniflare';
import { crearEntorno } from './entorno.mjs';
import { crearIntFalso } from './int-falso.mjs';

const error = (codigo, status = 400, mas = {}) => Response.json({ ok: false, error: codigo, ...mas }, { status });

export function montarCanje(int, inicial = {}) {
  const estado = {
    cuenta: {
      saldo: 120, tope: 250, racha: 4, bono_hoy: false, bono_base: 15, ilimitado: false,
      plan: { id: 'gratis', nombre: 'Gratis', activo: false, owner: false, origen: null, caduca: null },
      movimientos: [{ delta: 5, motivo: 'interno', ref: 'interno', creado: '2026-12-10 10:00:00' }],
    },
    pase: { coste: 500, dias: 7 },
    codigos: new Map(), // CÓDIGO -> { tipo, valor } o { error, status }
    canjeados: new Set(),
    pedidas: [], // [método, ruta, cuerpo]
    rechazo: null, // error con el que se rechaza el pase
    limite: false, // demasiados intentos fallidos con códigos
    caido: false,
    ...inicial,
  };
  const original = int.fetch;
  const rutas = {
    'GET /creditos': () => Response.json({ ok: true, ...estado.cuenta }),
    'GET /recompensas': () => Response.json({ ok: true, premios: [], clips_dia: 3, pase: estado.pase, ganadas: [], total_reciente: 0 }),
    'POST /recompensas/pase': () => {
      if (estado.rechazo) return error(estado.rechazo, 409);
      const { coste, dias } = estado.pase;
      if (estado.cuenta.saldo < coste) return error('creditos_insuficientes', 402, { coste });
      estado.cuenta.saldo -= coste;
      return Response.json({ ok: true, dias, hasta: '2026-12-29 10:00:00', saldo: estado.cuenta.saldo });
    },
    'POST /codigos/canjear': ({ codigo }) => {
      if (estado.limite) return error('demasiados_intentos', 429);
      const c = estado.codigos.get(codigo);
      if (!c) return error('codigo_no_existe', 404);
      if (c.error) return error(c.error, c.status);
      if (estado.canjeados.has(codigo)) return error('ya_canjeado', 409);
      estado.canjeados.add(codigo);
      if (c.tipo === 'creditos') estado.cuenta.saldo += c.valor;
      return Response.json({ ok: true, codigo, tipo: c.tipo, valor: c.valor, recompensa: c.tipo === 'creditos' ? `${c.valor} créditos VANTS` : `Insignia ${c.valor}` });
    },
  };
  int.fetch = async (request) => {
    const metodo = request.method.toUpperCase();
    const { pathname } = new URL(request.url);
    const atender = Object.hasOwn(rutas, `${metodo} ${pathname}`) && rutas[`${metodo} ${pathname}`];
    if (!atender) return original(request);
    const cuerpo = metodo === 'POST' ? await request.clone().json().catch(() => ({})) : null;
    estado.pedidas.push([metodo, pathname, cuerpo]);
    if (estado.caido) return new Response('caído', { status: 502 });
    const yo = await original(new Request(new URL('/auth/me', request.url), { headers: { authorization: request.headers.get('authorization') || '' } }));
    return yo.status === 200 ? atender(cuerpo) : error('sin_sesion', 401);
  };
  return estado;
}

// Arena con el doble, y `pedir(jugador, ruta, cuerpo)` contra /api/arena/<ruta> con su sesión.
export async function crearConCanje(t, inicial) {
  const int = crearIntFalso();
  const estado = montarCanje(int, inicial);
  const e = await crearEntorno({ int, web: true });
  t.after(() => e.dispose());
  let token;
  async function pedir(jugador, ruta, cuerpo, { metodo } = {}) {
    if (jugador && !token) {
      const r = await e.mf.dispatchFetch('https://vants.cc/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + int.crearSesion(jugador), origin: 'https://vants.cc' } });
      token = (await r.json()).access_token;
    }
    const r = await e.mf.dispatchFetch('https://vants.cc/api/arena/' + ruta, {
      method: metodo ?? (cuerpo ? 'POST' : 'GET'),
      headers: { ...(jugador ? { authorization: 'Bearer ' + token } : {}), ...(cuerpo ? { 'content-type': 'application/json' } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
    const texto = await r.text();
    return { status: r.status, texto, d: JSON.parse(texto), cache: r.headers.get('cache-control') };
  }
  return { e, int, estado, pedir };
}
