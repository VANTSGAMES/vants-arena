import { json } from './http.js';
import { usuarioDeSesion } from './yo.js';

// No se propagan los parámetros del cliente, cookies, cabeceras de respuesta ni campos internos.
const recursos = new Map([
  [
    'conexiones',
    ['VANTS_FN', 'https://fn.vants.cc/fn/linker/api/link/mine', 'vinculos', ['platform', 'handle']],
  ],
  ['historial', ['VANTS_FN', 'https://fn.vants.cc/fn/mm/historial', 'data', ['game', 'mode', 'played_at']]],
  [
    'notificaciones',
    [
      'VANTS_INT',
      'https://int.vants.cc/notificaciones',
      'notificaciones',
      ['titulo', 'cuerpo', 'creada', 'leida'],
    ],
  ],
  [
    'pagos',
    [
      'VANTS_INT',
      'https://int.vants.cc/pagos/mios',
      'pagos',
      ['concepto', 'importe_cents', 'moneda', 'estado', 'fecha'],
    ],
  ],
  [
    'inscripciones',
    [
      'VANTS_INT',
      'https://int.vants.cc/mis-inscripciones',
      'inscripciones',
      ['slug', 'torneo', 'name', 'tag', 'status', 'starts_at', 'estado', 'game_slug'],
    ],
  ],
  [
    'propuestos',
    ['VANTS_INT', 'https://int.vants.cc/mis-torneos', 'torneos', ['slug', 'nombre', 'juego', 'estado', 'creado']],
  ],
  [
    // Sin el código de invitación ni los miembros: la gestión sigue en /mi-equipo.
    'equipos',
    ['VANTS_INT', 'https://int.vants.cc/mis-equipos', 'equipos', ['slug', 'nombre', 'tag', 'juego', 'region', 'capitan']],
  ],
  [
    'clips',
    [
      'VANTS_INT',
      'https://int.vants.cc/clips/mios',
      'subidos',
      ['titulo', 'juego', 'origen', 'creado', 'url'],
    ],
  ],
  [
    // Recompensas: lo que VANTS ha abonado a la cuenta (torneos y clips). Sin la referencia interna.
    'recompensas',
    ['VANTS_INT', 'https://int.vants.cc/recompensas', 'ganadas', ['motivo', 'texto', 'creditos', 'creado']],
  ],
  [
    // Resumen de créditos (sin clave de lista): sale como un único elemento, sin plan, costes ni movimientos.
    'creditos',
    ['VANTS_INT', 'https://int.vants.cc/creditos', null, ['saldo', 'tope', 'racha', 'bono_hoy', 'bono_base']],
  ],
]);

function seleccionar(item, campos) {
  const salida = {};
  for (const campo of campos) {
    const valor = item[campo];
    if (campo === 'url') {
      // Solo reproducir archivos propios de VANTS. Nunca aceptar un iframe del servicio.
      if (
        typeof valor === 'string' &&
        /^https:\/\/vants\.cc\/(?:int\/clips|clipper\/v1)\/archivo\/[a-f0-9]{32}$/.test(valor)
      ) {
        salida.url = valor;
      }
    } else if (typeof valor === 'string') salida[campo] = valor.slice(0, 500);
    else if (typeof valor === 'boolean' || Number.isFinite(valor)) salida[campo] = valor;
  }
  return salida;
}

export async function leerCuenta(request, env, recurso) {
  const contrato = recursos.get(recurso);
  if (!contrato) return json({ ok: false, error: 'no_encontrado' }, 404);
  const [servicio, url, clave, campos] = contrato;
  try {
    const usuario = await usuarioDeSesion(request, env);
    if (!usuario) return json({ ok: false, error: 'sin_sesion' }, 401);
    const r = await env[servicio].fetch(
      new Request(url, {
        headers: { Authorization: request.headers.get('Authorization'), Accept: 'application/json' },
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      }),
    );
    if (!r.ok) return json({ ok: false, error: 'servicio_no_disponible' }, 503);
    const datos = await r.json();
    const lista = clave ? datos?.[clave] : [datos];
    if (!datos?.ok || !Array.isArray(lista)) return json({ ok: false, error: 'respuesta_inesperada' }, 502);
    const items = lista
      .filter((item) => item && typeof item === 'object')
      .slice(0, 100)
      .map((item) => seleccionar(item, campos));
    return json({ ok: true, items });
  } catch {
    return json({ ok: false, error: 'servicio_no_disponible' }, 503);
  }
}
