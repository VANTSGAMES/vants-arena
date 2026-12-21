import { cerrar, dialogo, esc } from './base.js';

// Puntos de autorización del vinculador existente. El servidor conserva los secretos y el estado OAuth.
const proveedores = new Map([
  ['twitch', 'https://id.twitch.tv/oauth2/authorize'],
  ['kick', 'https://id.kick.com/oauth/authorize'],
  ['discord', 'https://discord.com/oauth2/authorize'],
  ['steam', 'https://steamcommunity.com/openid/login'],
  ['riot', 'https://auth.riotgames.com/authorize'],
  ['faceit', 'https://accounts.faceit.com/'],
]);

export async function iniciarVinculo(platform, { origen, token, pedir }) {
  const oficial = proveedores.get(platform);
  if (!oficial || !token || origen !== 'https://vants.cc') throw new Error('vinculo_no_disponible');
  const r = await pedir('/fn/linker/api/link/start', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
    body: JSON.stringify({ platform, return_to: origen + '/es/settings/connections' }),
  });
  if (!r.ok) throw new Error('inicio_fallido');
  const destino = new URL((await r.json()).url);
  if (destino.username || destino.password || destino.origin + destino.pathname !== oficial) {
    throw new Error('proveedor_incorrecto');
  }
  return destino.href;
}

export function vincular(nombre) {
  const d = dialogo('va-provider', 'Vincular cuenta');
  const principal = location.origin === 'https://vants.cc';
  const disponible = principal && window.VantsSesion?.token();
  const texto = disponible
    ? 'Autoriza el acceso en la página del proveedor. Después volverás a tus conexiones de VANTS.'
    : principal
      ? 'Entra en tu cuenta VANTS para vincular el proveedor.'
      : 'La vinculación se realiza en vants.cc con una sesión activa.';
  d.innerHTML = `<article>${cerrar}<h2>Vincular ${esc(nombre)}</h2><p role="status">${texto}</p>
    ${
      disponible
        ? '<button class="va-btn va-accent" data-go>Continuar con ' + esc(nombre) + '</button>'
        : '<a class="va-btn" href="' +
          (principal ? '/entrar' : 'https://vants.cc/es/settings/connections') +
          '">' +
          (principal ? 'Entrar' : 'Ir a vants.cc') +
          '</a>'
    }
    <button class="va-btn" data-close>Cancelar</button></article>`;
  const boton = d.querySelector('[data-go]');
  if (boton)
    boton.onclick = async () => {
      boton.disabled = true;
      try {
        const url = await iniciarVinculo(nombre.toLowerCase(), {
          origen: location.origin,
          token: window.VantsSesion.token(),
          pedir: fetch,
        });
        if (d.open) location.assign(url);
      } catch {
        d.querySelector('p').textContent =
          'No se pudo iniciar la autorización. Comprueba tu sesión o inténtalo más tarde.';
        boton.disabled = false;
      }
    };
  d.showModal();
}
