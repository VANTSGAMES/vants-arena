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
