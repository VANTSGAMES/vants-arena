// Canjear un código VANTS desde Recompensas (/api/arena/canje), con los diálogos de Arena.
import { pedirArena } from './api.js';
import { dialogoForm, esc, mensajes } from './base.js';

const entero = (n) => Math.round(n).toLocaleString('es-ES');

const mensaje = mensajes({
  codigo_invalido: 'Escribe el código entero, como VANTS-AB12-CD34.',
  codigo_no_existe: 'Ese código no existe. Revisa que esté bien escrito.',
  codigo_retirado: 'Los códigos de créditos se han retirado. Puedes ganar créditos jugando.',
  codigo_caducado: 'Ese código ha caducado.',
  codigo_agotado: 'Ese código ya se ha usado todas las veces que se podía.',
  ya_canjeado: 'Ya has canjeado este código con tu cuenta.',
  demasiados_intentos: 'Has probado demasiados códigos. Vuelve a intentarlo dentro de una hora.',
  sin_perfil: 'Ese código ya no se puede usar.',
});
// `avisar(texto)` escribe junto a la tarjeta; `alCambiar()` se llama cuando los créditos han cambiado.
export function canje({ avisar, alCambiar }) {
  function codigo(escrito = '') {
    avisar('');
    dialogoForm({
      id: 'va-canje-codigo',
      titulo: 'Canjear un código VANTS',
      cuerpo: `<p>Los códigos los da VANTS en sus sorteos, eventos y avisos. Cada uno vale una vez por cuenta.</p>
        <label class="va-jg-campo"><span>Código</span>
          <input name="codigo" value="${esc(escrito)}" maxlength="40" placeholder="VANTS-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>`,
      boton: 'Canjear',
      cancelar: 'Cancelar',
      valido: (campos) => campos.codigo.replace(/[^a-z0-9]/gi, '').length >= 4,
      mensaje,
      hacer: async (campos) => {
        const { creditos } = await pedirArena('canje/codigo', { cuerpo: { codigo: campos.codigo } });
        if (creditos) alCambiar();
        avisar(creditos ? `Código canjeado: +${entero(creditos)} créditos.` : 'Código canjeado. Recompensa añadida a tu cuenta.');
      },
    });
  }

  return { codigo };
}
