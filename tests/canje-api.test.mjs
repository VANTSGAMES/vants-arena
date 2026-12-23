// /api/arena/canje: canjear un código VANTS. Lo hace vants-integraciones (/codigos/canjear); aquí se comprueba qué se le
// pide, qué se enseña y qué no sale.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearConCanje } from './helpers/canje-falso.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan' };
const llamadas = (estado, ruta) => estado.pedidas.filter(([, p]) => p === ruta);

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
  for (const [ruta, cuerpo] of [['canje/codigo', { codigo: 'VANTS-AB12-CD34' }]]) {
    const r = await pedir(null, ruta, cuerpo);
    assert.equal(r.status, 401, ruta);
    assert.equal(r.d.error, 'sin_sesion');
  }
  assert.deepEqual(estado.pedidas, []);
  estado.caido = true;
  for (const [ruta, cuerpo] of [['canje/codigo', { codigo: 'VANTS-AB12-CD34' }]]) {
    const r = await pedir(JHOAN, ruta, cuerpo);
    assert.equal(r.status, 503, ruta);
    assert.equal(r.d.error, 'servicio_no_disponible');
  }
  assert.equal((await pedir(JHOAN, 'canje/otra', {})).status, 404);
  assert.equal((await pedir(JHOAN, 'canje/pase', {})).status, 404, 'el pase ya no existe');
  assert.equal((await pedir(JHOAN, 'canje/codigo', undefined, { metodo: 'GET' })).status, 405);
});
