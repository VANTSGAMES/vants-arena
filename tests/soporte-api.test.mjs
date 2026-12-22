// /api/arena/soporte: enviar una consulta al equipo de VANTS y ver en qué estado están las tuyas. La guarda y la avisa
// vants-integraciones (/soporte y /soporte/mios); aquí se comprueba qué se le pide y qué se enseña.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearConSoporte } from './helpers/soporte-falso.mjs';

const JHOAN = { sub: 'google-oauth2|111', name: 'Jhoan' };
const BUENA = { categoria: 'Torneos y equipos', asunto: 'No sale mi equipo', mensaje: 'Me apunté ayer y no aparece en la lista.' };

test('GET: tus consultas, con su estado y sin nada interno', async (t) => {
  const { estado, pedir } = await crearConSoporte(t);
  assert.deepEqual((await pedir(JHOAN, 'soporte')).d, { ok: true, consultas: [] });
  estado.consultas = [
    { id: 'VNT-123456', categoria: 'Planes y pagos', asunto: 'Cobro doble', mensaje: 'Me cobraron dos veces.', estado: 'en_revision', creado: '2026-12-20T10:00:00Z', auth0_sub: 'google-oauth2|111', discord_msg: '99' },
    { id: 'VNT-123455', categoria: 'Otro', asunto: 'Una idea', mensaje: 'Un modo nuevo.', estado: 'archivada', creado: 'ayer' },
    { categoria: 'Otro', asunto: 'Sin número' },
  ];
  const r = await pedir(JHOAN, 'soporte');
  assert.equal(r.cache, 'no-store');
  assert.deepEqual(r.d.consultas, [
    { id: 'VNT-123456', categoria: 'Planes y pagos', asunto: 'Cobro doble', mensaje: 'Me cobraron dos veces.', estado: 'en_revision', creado: '2026-12-20T10:00:00.000Z' },
    { id: 'VNT-123455', categoria: 'Otro', asunto: 'Una idea', mensaje: 'Un modo nuevo.', estado: 'abierta', creado: null },
  ]);
  assert.doesNotMatch(r.texto, /google-oauth2|discord_msg/);
});

test('enviar una consulta devuelve su número', async (t) => {
  const { estado, pedir } = await crearConSoporte(t);
  const r = await pedir(JHOAN, 'soporte/enviar', { ...BUENA, asunto: '  No sale mi equipo ', nick: 'otro', sub: 'x' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.d, { ok: true, id: 'VNT-100001' });
  assert.deepEqual(estado.enviadas, [BUENA], 'solo llega lo que se pide');
});

test('lo que le falta algo se para antes de llegar al servicio', async (t) => {
  const { estado, pedir } = await crearConSoporte(t);
  for (const [cambio, codigo] of [
    [{ categoria: 'Inventada' }, 'categoria_invalida'],
    [{ categoria: undefined }, 'categoria_invalida'],
    [{ asunto: ' abc ' }, 'asunto_corto'],
    [{ mensaje: 'corto' }, 'mensaje_corto'],
    [{ mensaje: 42 }, 'mensaje_corto'],
  ]) {
    const r = await pedir(JHOAN, 'soporte/enviar', { ...BUENA, ...cambio });
    assert.equal(r.status, 400, codigo);
    assert.deepEqual(r.d, { ok: false, error: codigo });
  }
  assert.deepEqual(estado.enviadas, []);
  // Como el formulario: nunca más largo de lo que guarda el servicio.
  await pedir(JHOAN, 'soporte/enviar', { ...BUENA, asunto: 'a'.repeat(300), mensaje: 'b'.repeat(2000) });
  assert.deepEqual([estado.enviadas[0].asunto.length, estado.enviadas[0].mensaje.length], [120, 1200]);
});

test('el límite del día, la caída del servicio y la falta de sesión se distinguen', async (t) => {
  const { estado, pedir } = await crearConSoporte(t);
  assert.equal((await pedir(null, 'soporte')).d.error, 'sin_sesion');
  assert.equal((await pedir(null, 'soporte/enviar', BUENA)).status, 401);
  assert.equal((await pedir(JHOAN, 'soporte', null, { metodo: 'DELETE' })).status, 405);
  assert.equal((await pedir(JHOAN, 'soporte/borrar', {})).status, 404);
  estado.rechazo = ['demasiadas_consultas', 429];
  const lleno = await pedir(JHOAN, 'soporte/enviar', BUENA);
  assert.deepEqual([lleno.status, lleno.d.error], [429, 'demasiadas_consultas']);
  estado.caido = true;
  assert.deepEqual([(await pedir(JHOAN, 'soporte')).status, (await pedir(JHOAN, 'soporte/enviar', BUENA)).d.error], [503, 'servicio_no_disponible']);
});
