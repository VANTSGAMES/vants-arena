// Peticiones a la API de Arena con la sesión del jugador. El acceso dura una hora: si ya no vale, antes de pedir
// lo renueva vants-sesion.js (el único que puede), así una pestaña abierta mucho rato sigue funcionando.
const PAUSA_MS = 30000;
let pausa = 0; // tras una renovación que no responde, hasta cuándo no se prueba otra

const conCodigo = (codigo) => Object.assign(new Error(codigo), { codigo });

async function acceso() {
  const sesion = window.VantsSesion;
  const vigente = sesion?.token();
  if (vigente) return vigente;
  if (!sesion) throw conCodigo('sin_sesion');
  if (Date.now() < pausa) throw conCodigo('fallo');
  const nueva = await sesion.restaurar();
  if (nueva) return nueva.token;
  if (sesion.motivo() === 'sin_sesion') throw conCodigo('sin_sesion');
  pausa = Date.now() + PAUSA_MS;
  throw conCodigo('fallo');
}

// GET /api/arena/<ruta>, o POST si hay `cuerpo`. Devuelve el JSON; si no sale bien lanza un error con `codigo`
// (el del servidor, 'sin_sesion' o 'fallo') y `datos`, la respuesta entera.
export async function pedirArena(ruta, { cuerpo, signal, espera = cuerpo ? 20000 : 12000 } = {}) {
  const token = await acceso();
  const plazo = AbortSignal.timeout(espera);
  const r = await fetch('/api/arena/' + ruta, {
    method: cuerpo ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/json',
      ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    cache: 'no-store',
    signal: signal && AbortSignal.any ? AbortSignal.any([signal, plazo]) : (signal ?? plazo),
  });
  const d = await r.json().catch(() => null);
  if (r.ok && d?.ok) return d;
  throw Object.assign(conCodigo(d?.error || (r.status === 401 ? 'sin_sesion' : 'fallo')), { datos: d });
}
