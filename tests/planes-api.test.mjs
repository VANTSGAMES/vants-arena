// /api/arena/planes: el plan de la cuenta. Lo dice vants-integraciones (/membresia); aquí se comprueba qué sale.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearConPlan } from './helpers/planes-falso.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan' };

test('GET: el plan que tienes, hasta cuándo y si se renueva solo', async (t) => {
  const { estado, pedir } = await crearConPlan(t);
  const plan = async (membresia) => {
    estado.membresia = membresia;
    const r = await pedir(JHOAN, 'planes');
    assert.equal(r.status, 200);
    assert.equal(r.cache, 'no-store');
    return r;
  };
  let r = await plan({ plan: null, planes: [], activo: false });
  assert.deepEqual(r.d, { ok: true, plan: { id: 'gratis' } });
  r = await plan({ plan: 'pro', planes: ['pro', 'pase'], nombre: null, origen: 'purchase', caduca: '2027-01-20T10:00:00.000Z', periodo: 'mo', activo: true, todos: false });
  assert.deepEqual(r.d.plan, { id: 'pro', hasta: '2027-01-20T10:00:00.000Z', renueva: true });
  r = await plan({ plan: 'pase', planes: ['pase'], origen: 'creditos', caduca: '2026-12-29 10:00:00', periodo: 'one_time', activo: true });
  assert.deepEqual(r.d.plan, { id: 'pase', hasta: '2026-12-29T10:00:00.000Z', renueva: false });
  r = await plan({ plan: 'socio', planes: ['socio'], origen: 'invite', caduca: null, periodo: null, activo: true });
  assert.deepEqual(r.d.plan, { id: 'socio', renueva: false });
  r = await plan({ plan: 'socio', planes: ['pro', 'creator', 'pase', 'socio'], nombre: 'SOCIO VANTS · Dueño', origen: 'owner', caduca: null, activo: true, todos: true });
  assert.deepEqual(r.d.plan, { id: 'socio', renueva: false, total: true });
  assert.doesNotMatch(r.texto, /owner|Dueño|google-oauth2|origen/);
  // Un plan que esta web no conoce no se enseña como si fuera otro.
  r = await plan({ plan: 'oro', planes: ['oro'], activo: true });
  assert.deepEqual(r.d.plan, { id: 'gratis' });
});

test('sin sesión no hay plan, y si el servicio no responde se dice', async (t) => {
  const { estado, pedir } = await crearConPlan(t);
  assert.equal((await pedir(null, 'planes')).status, 401);
  assert.equal((await pedir(JHOAN, 'planes', {})).status, 405);
  estado.caido = true;
  const r = await pedir(JHOAN, 'planes');
  assert.equal(r.status, 503);
  assert.deepEqual(r.d, { ok: false, error: 'servicio_no_disponible' });
});

test('comprar: pide el pago a vants-functions y solo devuelve una dirección de Stripe', async (t) => {
  const { estado, pedir } = await crearConPlan(t);
  const r = await pedir(JHOAN, 'planes/comprar', { plan: 'pro', periodo: 'anual' });
  assert.deepEqual([r.status, r.d], [200, { ok: true, url: 'https://checkout.stripe.com/c/pay/cs_prueba' }]);
  await pedir(JHOAN, 'planes/comprar', { plan: 'creator', periodo: 'mensual' });
  await pedir(JHOAN, 'planes/comprar', { plan: 'pase' });
  assert.deepEqual(estado.pedidos.map((p) => [p.plan, p.period, p.currency]), [['pro', 'yr', 'eur'], ['creator', 'mo', 'eur'], ['pase', 'mo', 'eur']]);
  // Al volver, /membresias?paid=… abre #planes?pago=… (src/antiguas.js).
  assert.ok(estado.pedidos.every((p) => p.return_to === 'https://vants.cc/membresias'));
  estado.url = 'https://otra.example/pagar';
  assert.deepEqual((await pedir(JHOAN, 'planes/comprar', { plan: 'pro', periodo: 'mensual' })).d, { ok: false, error: 'servicio_no_disponible' });
});

test('comprar: no se cobra un segundo plan, ni uno que no existe, ni a ciegas', async (t) => {
  const { estado, pedir } = await crearConPlan(t);
  const comprar = async (cuerpo, quien = JHOAN) => { const r = await pedir(quien, 'planes/comprar', cuerpo); return [r.status, r.d.error]; };
  assert.deepEqual(await comprar({ plan: 'pro', periodo: 'mensual' }, null), [401, 'sin_sesion']);
  for (const malo of [{}, { plan: 'socio', periodo: 'mensual' }, { plan: 'fee' }]) assert.deepEqual(await comprar(malo), [400, 'plan_invalido']);
  assert.deepEqual(await comprar({ plan: 'pro' }), [400, 'periodo_invalido']);
  for (const plan of ['pro', 'creator', 'socio']) {
    estado.membresia = { plan, planes: [plan], periodo: 'mo', activo: true };
    assert.deepEqual(await comprar({ plan: 'creator', periodo: 'mensual' }), [409, 'ya_tienes_plan']);
    assert.deepEqual(await comprar({ plan: 'pase' }), [409, 'ya_tienes_plan']);
  }
  estado.membresia = { plan: 'pro', planes: ['pro'], activo: true };
  estado.caido = true;
  assert.deepEqual(await comprar({ plan: 'pro', periodo: 'mensual' }), [503, 'servicio_no_disponible']);
  assert.deepEqual(estado.pedidos, []);
  // Con el pase (también el de créditos) sí se puede: se suman días o se sube de plan.
  estado.caido = false;
  estado.membresia = { plan: 'pase', planes: ['pase'], periodo: 'one_time', activo: true };
  assert.equal((await comprar({ plan: 'pase' }))[0], 200);
  assert.equal((await comprar({ plan: 'pro', periodo: 'mensual' }))[0], 200);
  estado.cobroCaido = true;
  const r = await pedir(JHOAN, 'planes/comprar', { plan: 'pro', periodo: 'mensual' });
  assert.equal(r.status, 503);
  assert.doesNotMatch(r.texto, /clave|stripe_401/);
});
