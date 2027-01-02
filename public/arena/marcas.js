// El formulario de /marcas. La propuesta va a vants-integraciones (POST /int/marcas), que la guarda y avisa al equipo de
// VANTS. No hace falta cuenta; el servicio limita los envíos por conexión.
import { mensajes } from './base.js';

const mensaje = mensajes({
  empresa_corta: 'Escribe el nombre de la empresa o la marca.',
  contacto_corto: 'Escribe tu nombre.',
  email_invalido: 'Ese correo no parece válido. Revísalo.',
  mensaje_corto: 'Cuéntanos un poco más: hacen falta 20 letras como mínimo.',
  web_invalida: 'Esa web no parece válida. Escríbela como tumarca.com.',
  demasiado_rapido: 'Espera unos segundos y vuelve a enviarla.',
  demasiadas_propuestas: 'Ya hemos recibido varias propuestas desde tu conexión. Vuelve a intentarlo más tarde.',
});
const form = document.querySelector('form');
const boton = form.querySelector('[type="submit"]');
const error = form.querySelector('[role="alert"]');
const hecho = document.querySelector('[role="status"]');
const abierto = Date.now(); // el servicio descarta lo que se envía nada más abrir la página

// Traslado local de un solo uso. Nunca se envía una consulta por abrir la página.
try {
  const clave = 'vants:open-cup:borrador';
  const borrador = sessionStorage.getItem(clave);
  if (borrador) {
    sessionStorage.removeItem(clave);
    const { fecha, texto } = JSON.parse(borrador);
    if (location.hash === '#contacto' && !form.elements.mensaje.value &&
        Number.isFinite(fecha) && fecha <= abierto && abierto - fecha < 120000 &&
        typeof texto === 'string' && texto.startsWith('Open Cup CS2 · Paquete ') && texto.length <= 2000) {
      form.elements.tipo.value = 'Patrocinio';
      form.elements.nivel.value = 'Aún no lo sé';
      form.elements.mensaje.value = texto;
    }
  }
} catch { /* El formulario también funciona sin almacenamiento local. */ }

for (const enlace of document.querySelectorAll('[data-nivel]')) {
  enlace.addEventListener('click', () => (form.elements.nivel.value = enlace.dataset.nivel));
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (boton.disabled) return;
  boton.disabled = true;
  error.textContent = '';
  let d = null;
  try {
    const r = await fetch('/int/marcas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), abierto }),
      signal: AbortSignal.timeout(20000),
    });
    d = await r.json();
  } catch {}
  boton.disabled = false;
  if (!d?.ok) {
    error.textContent = mensaje(d?.error);
    return;
  }
  hecho.textContent = `Propuesta ${d.id} enviada. El equipo de VANTS te escribirá a ${form.elements.email.value}.`;
  form.hidden = true;
  hecho.focus();
});
