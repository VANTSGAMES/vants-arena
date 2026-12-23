// Doble de la membresía y los cobros de vants-integraciones (GET /membresia y GET /pagos/mios), que se montan sobre
// crearIntFalso(), que valida la sesión en /auth/me.
import { Response } from 'miniflare';
import { crearEntorno } from './entorno.mjs';
import { crearIntFalso } from './int-falso.mjs';

export function montarPlan(int, inicial = {}) {
  const estado = { membresia: { plan: null, planes: [], activo: false }, pagos: [], caido: false, ...inicial };
  const original = int.fetch;
  int.fetch = async (request) => {
    const { pathname } = new URL(request.url);
    if (pathname !== '/membresia' && pathname !== '/pagos/mios') return original(request);
    if (estado.caido) return new Response('caído', { status: 502 });
    const yo = await original(new Request(new URL('/auth/me', request.url), { headers: { authorization: request.headers.get('authorization') || '' } }));
    if (yo.status !== 200) return Response.json({ ok: false, error: 'sin_sesion' }, { status: 401 });
    return Response.json({ ok: true, ...(pathname === '/membresia' ? estado.membresia : { pagos: estado.pagos }) });
  };
  return estado;
}

// Doble del pago de vants-functions (binding VANTS_FN). `estado.pedidos` guarda lo que se le pide.
export function montarCobro(estado) {
  Object.assign(estado, { pedidos: [], url: 'https://checkout.stripe.com/c/pay/cs_prueba', cobroCaido: false });
  return {
    VANTS_FN: async (request) => {
      const { pathname } = new URL(request.url);
      if (pathname !== '/fn/stripe-checkout/api/checkout/start') return new Response('ok');
      if (estado.cobroCaido) return Response.json({ error: 'checkout_fallo', detalle: 'stripe_401: clave' }, { status: 500 });
      estado.pedidos.push(await request.json());
      return Response.json({ ok: true, url: estado.url });
    },
  };
}

// Arena con el doble, y `pedir(jugador, ruta, cuerpo)` contra /api/arena/<ruta> con su sesión.
export async function crearConPlan(t, inicial) {
  const int = crearIntFalso();
  const estado = montarPlan(int, inicial);
  const e = await crearEntorno({ int, web: true, bindings: montarCobro(estado) });
  t.after(() => e.dispose());
  let token;
  async function pedir(jugador, ruta, cuerpo) {
    if (jugador && !token) {
      const r = await e.mf.dispatchFetch('https://vants.cc/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + int.crearSesion(jugador), origin: 'https://vants.cc' } });
      token = (await r.json()).access_token;
    }
    const r = await e.mf.dispatchFetch('https://vants.cc/api/arena/' + ruta, {
      method: cuerpo ? 'POST' : 'GET',
      headers: { ...(jugador ? { authorization: 'Bearer ' + token } : {}), ...(cuerpo ? { 'content-type': 'application/json' } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
    const texto = await r.text();
    return { status: r.status, texto, d: JSON.parse(texto), cache: r.headers.get('cache-control') };
  }
  return { e, estado, pedir };
}
