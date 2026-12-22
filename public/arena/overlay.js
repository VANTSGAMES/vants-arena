// La página /overlay#<clave>, que se pone en OBS como fuente de navegador. No usa la sesión: la clave dice de quién es.
// Mientras no hay una difusión abierta no enseña nada. Si una consulta falla, se queda lo último que había.
import { pintarOverlay } from './overlay-piezas.js';

const CADA_MS = 20000;
const caja = document.getElementById('overlay');
// En OBS la fuente mide lo que el overlay; en una ventana normal hay sitio para explicar qué es esto.
const enVentana = () => !window.obsstudio && innerHeight > 600;
let puesto = null;

function poner(html) {
  if (html === puesto) return;
  puesto = html;
  caja.innerHTML = html;
  document.documentElement.classList.toggle('vo-ayuda', html.startsWith('<p'));
}
const aviso = (texto) => poner(enVentana() ? `<p role="status">${texto}</p>` : '');

async function cargar() {
  try {
    const r = await fetch('/api/arena/overlay/' + encodeURIComponent(location.hash.slice(1) || '-'), {
      cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(10000),
    });
    const d = await r.json();
    if (r.status === 404) aviso('Este enlace no es de ningún overlay. Cópialo otra vez desde Difusión, en vants.cc.');
    else if (d.ok) {
      const html = pintarOverlay(d);
      if (html) poner(html);
      else aviso(d.activa ? 'Tu overlay está listo. Se verá cuando tu equipo esté en un torneo.' : 'Tu overlay está listo. Se verá aquí y en OBS cuando abras una difusión en vants.cc.');
    }
  } catch {
    // Sin conexión un momento: se vuelve a probar en la siguiente.
  }
  setTimeout(cargar, CADA_MS);
}
cargar();
