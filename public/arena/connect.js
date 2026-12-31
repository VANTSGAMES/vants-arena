// Directorio editorial. Las páginas externas solo se ofrecen tras elegir un destino.
// No se consultan sus servidores ni se incorporan datos de la sesión o de la dirección actual.
import { dialogo, icono } from './base.js';

const DESTINOS = new Map([
  ['torneos', ['https://app.overskill.gg/es/cs2/tournaments', 'Consultarás el calendario de CS2. Revisa las condiciones y el precio de cada competición antes de inscribirte.']],
  ['registro', ['https://overskill.gg/', 'En la portada de Overskill puedes elegir «Conectar Steam». El registro se completa allí y es opcional.']],
  ['reglas', ['https://overskill.gg/terms/', 'Consulta los requisitos de edad, ubicación y cuenta de Steam vigentes en Overskill.']],
]);

function confirmar(clave) {
  if (!DESTINOS.has(clave) || document.querySelector('dialog[open]')) return;
  const [url, detalle] = DESTINOS.get(clave);
  const d = dialogo('vc-salida', 'Salir de VANTS');
  d.innerHTML = `<div>
    <small>${icono('mundo')} ${new URL(url).hostname}</small>
    <h2>Salir de VANTS</h2><p>${detalle}</p>
    <p>VANTS no enviará tu perfil ni tu sesión. Al abrir el sitio, tu navegador se conectará con Overskill y se aplicarán sus reglas de privacidad.</p>
    <div class="vc-botones"><button type="button" class="vc-boton" data-close autofocus>Quedarme aquí</button>
      <a class="vc-boton vc-rojo" href="${url}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Ir a Overskill</a>
    </div>
  </div>`;
  d.showModal();
}

export function connect(page, signal) {
  page.innerHTML = `<section class="vc-connect">
    <div class="vc-portada"><small class="vc-kicker">${icono('mundo')} Directorio de plataformas</small>
      <h1>VANTS <em>Connect</em></h1><p>Descubre otras competiciones. Tú decides si quieres salir de VANTS y dónde registrarte.</p>
    </div>
    <div class="vc-externa">
      <div><small class="vc-kicker">CS2 · Plataforma externa</small>
        <h2>Overskill.gg</h2><p>Torneos de Counter-Strike 2 en formatos individual, por parejas y por equipos.</p>
        <p class="vc-estado">${icono('link')} Sitio independiente · Sin alianza confirmada</p>
      </div>
      <div><h3>Antes de participar</h3>
        <p>Para jugar necesitas ser mayor de 18 años y cumplir los requisitos de Steam y de tu región. Algunas competiciones tienen costo.</p>
        <div class="vc-botones">
          <button class="vc-boton vc-rojo" type="button" data-salir="torneos">Ver competiciones</button>
          <button class="vc-boton" type="button" data-salir="registro">Cómo registrarme</button>
        </div>
        <button type="button" class="vc-reglas" data-salir="reglas">Consultar condiciones de Overskill</button>
      </div>
    </div>
    <div class="vc-nota">${icono('seguridad')}<div><h3>Tu cuenta sigue en VANTS</h3>
      <p>Las cuentas, los resultados, los créditos y las sanciones se gestionan por separado. No hay vinculación de cuentas ni registro automático.</p></div>
      <a class="vc-boton" href="#torneos">Torneos de VANTS</a>
    </div>
  </section>`;
  page.addEventListener('click', e => {
    const boton = e.target.closest('[data-salir]');
    if (boton) confirmar(boton.dataset.salir);
  }, { signal });
}
