import { Response } from 'miniflare';
import { crearEntorno } from './entorno.mjs';
import { crearIntFalso } from './int-falso.mjs';

export const contratos = {
  conexiones: [
    'https://fn.vants.cc/fn/linker/api/link/mine',
    'vinculos',
    { platform: 'twitch', handle: 'CanalPrueba' },
  ],
  pagos: [
    'https://int.vants.cc/pagos/mios',
    'pagos',
    { concepto: 'Pase de copa', importe_cents: 499, moneda: 'USD', estado: 'paid' },
  ],
  historial: [
    'https://fn.vants.cc/fn/mm/historial',
    'data',
    { game: 'CS2', played_at: '2026-12-01', mode: 'duo' },
  ],
  notificaciones: [
    'https://int.vants.cc/notificaciones',
    'notificaciones',
    { titulo: 'Tu equipo juega hoy', cuerpo: '<img src=x>', creada: '2026-12-12' },
  ],
  inscripciones: [
    'https://int.vants.cc/mis-inscripciones',
    'inscripciones',
    { torneo: 'Copa CS2 de enero', slug: 'copa-cs2-enero', name: 'Los Prueba', tag: 'LP', status: 'confirmado' },
  ],
  propuestos: [
    'https://int.vants.cc/mis-torneos',
    'torneos',
    { nombre: 'Copa de mi canal', slug: 'copa-de-mi-canal', juego: 'cs2', estado: 'pendiente' },
  ],
  equipos: [
    'https://int.vants.cc/mis-equipos',
    'equipos',
    // El código de invitación y los miembros (con sus identificadores) no salen de la Arena.
    { nombre: 'Los Prueba', slug: 'los-prueba', tag: 'LP', juego: 'cs2', region: 'LATAM', capitan: true, codigo: 'interno', miembros: [{ id: 'privado' }] },
  ],
  clips: [
    'https://int.vants.cc/clips/mios',
    'subidos',
    { titulo: 'Ronda final', juego: 'CS2', origen: 'subido', url: 'javascript:alert(1)' },
  ],
};

export async function iniciar(t) {
  const int = crearIntFalso(),
    llamadas = [];
  const servicio = (req) => {
    if (new URL(req.url).pathname.startsWith('/auth/')) return int.fetch(req);
    llamadas.push({
      url: req.url,
      auth: req.headers.get('authorization'),
      cookie: req.headers.get('cookie'),
    });
    const contrato = Object.values(contratos).find(([url]) => url === req.url);
    if (!contrato) return new Response('desconocido', { status: 404 });
    const [, clave, datos] = contrato;
    return Response.json({ ok: true, [clave]: [{ ...datos, sub: 'privado', token: 'interno' }] });
  };
  const e = await crearEntorno({ int, bindings: { VANTS_FN: servicio, VANTS_INT: servicio } });
  t.after(() => e.dispose());
  const cookie = int.crearSesion({ sub: 'google-oauth2|111', name: 'Prueba' });
  return { e, cookie, llamadas };
}
