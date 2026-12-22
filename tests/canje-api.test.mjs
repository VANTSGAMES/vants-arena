// /api/arena/canje: cambiar créditos por días de PASE S4 y canjear un código VANTS. Lo hace vants-integraciones
// (/recompensas/pase y /codigos/canjear); aquí se comprueba qué se le pide, qué se enseña y qué no sale.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearConCanje } from './helpers/canje-falso.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan' };
const llamadas = (estado, ruta) => estado.pedidas.filter(([, p]) => p === ruta);

test('GET: tu saldo y si puedes cambiarlo por días de PASE S4', async (t) => {
  const { estado, pedir } = await crearConCanje(t);
  const pase = async (cuenta) => {
    estado.cuenta = { ...estado.cuenta, ...cuenta };
    const r = await pedir(JHOAN, 'canje');
    assert.equal(r.status, 200);
    assert.equal(r.cache, 'no-store');
    return r;
  };
  const gratis = { id: 'gratis', nombre: 'Gratis', activo: false, owner: false, origen: null, caduca: null };
  let r = await pase({ saldo: 620, plan: gratis });
  assert.deepEqual(r.d, { ok: true, saldo: 620, pase: { coste: 500, dias: 7, estado: 'disponible' } });
  r = await pase({ saldo: 499 });
  assert.equal(r.d.pase.estado, 'faltan_creditos');
  // Si los días ya salieron de créditos, se suman a los que quedan.
  r = await pase({ saldo: 620, plan: { id: 'pase', activo: true, owner: false, origen: 'creditos', caduca: '2027-01-03 10:00:00' } });
  assert.deepEqual(r.d.pase, { coste: 500, dias: 7, estado: 'disponible', hasta: '2027-01-03T10:00:00.000Z' });
  r = await pase({ plan: { id: 'pase', activo: true, owner: false, origen: 'stripe', caduca: '2027-05-03 10:00:00' } });
  assert.equal(r.d.pase.estado, 'pase_comprado');
  r = await pase({ plan: { id: 'pro', activo: true, owner: false, origen: 'stripe', caduca: null } });
  assert.equal(r.d.pase.estado, 'plan_superior');
  r = await pase({ saldo: 0, ilimitado: true, plan: { id: 'socio', nombre: 'SOCIO VANTS · Dueño', activo: true, owner: true, origen: 'owner', caduca: null } });
  assert.deepEqual(r.d, { ok: true, saldo: 0, pase: { coste: 500, dias: 7, estado: 'acceso_total' } });
  assert.doesNotMatch(r.texto, /SOCIO|owner|google-oauth2|movimientos|interno/);
  // El precio es el del servicio en ese momento: es lo que se va a cobrar.
  estado.pase = { coste: 600, dias: 10 };
  r = await pase({ saldo: 620, ilimitado: false, plan: gratis });
  assert.deepEqual(r.d.pase, { coste: 600, dias: 10, estado: 'disponible' });
  r = await pase({ saldo: 599 });
  assert.equal(r.d.pase.estado, 'faltan_creditos');
});

test('canjear el pase gasta los créditos y devuelve hasta cuándo dura y el saldo que queda', async (t) => {
  const { estado, pedir } = await crearConCanje(t);
  estado.cuenta.saldo = 620;
  const r = await pedir(JHOAN, 'canje/pase', {});
  assert.equal(r.status, 200);
  assert.deepEqual(r.d, { ok: true, dias: 7, hasta: '2026-12-29T10:00:00.000Z', saldo: 120 });
  assert.deepEqual(llamadas(estado, '/recompensas/pase').map(([m, , cuerpo]) => [m, cuerpo]), [['POST', {}]]);

  const falta = await pedir(JHOAN, 'canje/pase', {});
  assert.equal(falta.status, 402);
  assert.deepEqual(falta.d, { ok: false, error: 'creditos_insuficientes' });
  assert.equal(estado.cuenta.saldo, 120, 'no se ha cobrado nada más');
  for (const codigo of ['owner_sin_coste', 'plan_superior', 'pase_comprado']) {
    estado.rechazo = codigo;
    const no = await pedir(JHOAN, 'canje/pase', {});
    assert.equal(no.status, 409);
    assert.equal(no.d.error, codigo);
  }
});

test('un código VANTS suma sus créditos y dice cuántos', async (t) => {
  const { estado, pedir } = await crearConCanje(t);
  estado.codigos.set('VANTS-AB12-CD34', { tipo: 'creditos', valor: 250 });
  // Se escribe como salga: minúsculas, espacios y sin guiones.
  const r = await pedir(JHOAN, 'canje/codigo', { codigo: '  vants ab12 cd34 ' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.d, { ok: true, creditos: 250 });
  assert.deepEqual(llamadas(estado, '/codigos/canjear').map(([, , cuerpo]) => cuerpo), [{ codigo: 'VANTS-AB12-CD34' }]);
  const otra = await pedir(JHOAN, 'canje/codigo', { codigo: 'VANTS-AB12-CD34' });
  assert.equal(otra.status, 409);
  assert.equal(otra.d.error, 'ya_canjeado');

  // Una insignia es de la web anterior: se dice que no son créditos, sin nombrarla.
  estado.codigos.set('VANTS-INSI-GNIA', { tipo: 'insignia', valor: 'CHAMPION' });
  const insignia = await pedir(JHOAN, 'canje/codigo', { codigo: 'VANTS-INSI-GNIA' });
  assert.deepEqual(insignia.d, { ok: true, creditos: null });
  assert.doesNotMatch(insignia.texto, /CHAMPION|insignia/i);
});

test('cada motivo por el que un código no vale llega con su nombre', async (t) => {
  const { estado, pedir } = await crearConCanje(t);
  estado.codigos.set('CADUCADO-1', { error: 'codigo_caducado', status: 410 });
  estado.codigos.set('AGOTADO-1', { error: 'codigo_agotado', status: 410 });
  estado.codigos.set('SINPERFIL-1', { error: 'sin_perfil', status: 409 });
  for (const [codigo, status, error] of [
    ['NOEXISTE-1', 404, 'codigo_no_existe'], ['CADUCADO-1', 410, 'codigo_caducado'], ['AGOTADO-1', 410, 'codigo_agotado'],
    ['SINPERFIL-1', 409, 'sin_perfil'],
  ]) {
    const r = await pedir(JHOAN, 'canje/codigo', { codigo });
    assert.equal(r.status, status, codigo);
    assert.deepEqual(r.d, { ok: false, error });
  }
  estado.limite = true;
  const r = await pedir(JHOAN, 'canje/codigo', { codigo: 'OTRO-MAS' });
  assert.equal(r.status, 429);
  assert.equal(r.d.error, 'demasiados_intentos');
});

test('lo que no puede ser un código no llega al servicio: allí cada fallo gasta un intento', async (t) => {
  const { estado, pedir } = await crearConCanje(t);
  for (const codigo of ['', '   ', 'ABC', '---', 'x'.repeat(41), null, 12, { a: 1 }]) {
    const r = await pedir(JHOAN, 'canje/codigo', { codigo });
    assert.equal(r.status, 400, JSON.stringify(codigo));
    assert.equal(r.d.error, 'codigo_invalido');
  }
  assert.deepEqual(llamadas(estado, '/codigos/canjear'), []);
});

test('hace falta sesión, y si el servicio falla no se da nada por hecho', async (t) => {
  const { estado, pedir } = await crearConCanje(t);
  for (const [ruta, cuerpo] of [['canje'], ['canje/pase', {}], ['canje/codigo', { codigo: 'VANTS-AB12-CD34' }]]) {
    const r = await pedir(null, ruta, cuerpo);
    assert.equal(r.status, 401, ruta);
    assert.equal(r.d.error, 'sin_sesion');
  }
  assert.deepEqual(estado.pedidas, []);
  estado.caido = true;
  for (const [ruta, cuerpo] of [['canje'], ['canje/pase', {}], ['canje/codigo', { codigo: 'VANTS-AB12-CD34' }]]) {
    const r = await pedir(JHOAN, ruta, cuerpo);
    assert.equal(r.status, 503, ruta);
    assert.equal(r.d.error, 'servicio_no_disponible');
  }
  assert.equal((await pedir(JHOAN, 'canje/otra', {})).status, 404);
  assert.equal((await pedir(JHOAN, 'canje/pase', undefined, { metodo: 'GET' })).status, 405);
  assert.equal((await pedir(JHOAN, 'canje', {}, { metodo: 'POST' })).status, 405);
});
