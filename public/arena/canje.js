// El canje de Recompensas: créditos por días de PASE S4 y códigos VANTS (/api/arena/canje), con los diálogos de Arena.
import { pedirArena } from './api.js';
import { dialogoForm, esc, mensajes } from './base.js';

const LARGA = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
const dia = (iso) => (Number.isFinite(Date.parse(iso)) ? LARGA.format(Date.parse(iso)) : '');
const entero = (n) => Math.round(n).toLocaleString('es-ES');

// Por qué no se puede cambiar créditos por el pase: lo dice el estado al abrir el diálogo o el error al confirmar.
const SIN_PASE = {
  acceso_total: 'Tu cuenta de la organización ya tiene acceso total.',
  plan_superior: 'Tu plan ya incluye el PASE S4: no hace falta que gastes créditos.',
  pase_comprado: 'Ya tienes el PASE S4 activo.',
};
const mensaje = mensajes({
  creditos_insuficientes: 'No tienes créditos suficientes.',
  owner_sin_coste: SIN_PASE.acceso_total,
  plan_superior: SIN_PASE.plan_superior,
  pase_comprado: SIN_PASE.pase_comprado,
  codigo_invalido: 'Escribe el código entero, como VANTS-AB12-CD34.',
  codigo_no_existe: 'Ese código no existe. Revisa que esté bien escrito.',
  codigo_caducado: 'Ese código ha caducado.',
  codigo_agotado: 'Ese código ya se ha usado todas las veces que se podía.',
  ya_canjeado: 'Ya has canjeado este código con tu cuenta.',
  demasiados_intentos: 'Has probado demasiados códigos. Vuelve a intentarlo dentro de una hora.',
  sin_perfil: 'Ese código es de la web anterior y aquí no se puede usar.',
});
// Al pagar con créditos, sin respuesta no se sabe si se han cobrado.
const mensajePase = (codigo) =>
  codigo === undefined || codigo === 'fallo' || codigo === 'servicio_no_disponible'
    ? 'No ha llegado la respuesta: mira si tu saldo ha bajado antes de repetirlo.'
    : mensaje(codigo);

function dialogoPase({ saldo, pase }, hacer) {
  const { coste, dias, estado, hasta } = pase;
  const detalle =
    SIN_PASE[estado] ??
    (estado === 'faltan_creditos'
      ? `Tienes ${entero(saldo)}: te faltan ${entero(coste - saldo)}. Se ganan con el bono diario, en los torneos y con tus clips.`
      : `Tienes ${entero(saldo)}: te quedan ${entero(saldo - coste)}.`);
  return dialogoForm({
    id: 'va-canje-pase',
    titulo: 'Canjear días de PASE S4',
    cuerpo: `<p>Cambias ${entero(coste)} créditos por ${entero(dias)} días de PASE S4${hasta ? `, que se suman a los que ya tienes, hasta el ${esc(dia(hasta))}` : ''}.</p>
      <p>${esc(detalle)}</p>`,
    boton: 'Canjear',
    cancelar: 'Cancelar',
    valido: () => estado === 'disponible',
    mensaje: mensajePase,
    hacer,
  });
}

// `avisar(texto)` escribe junto a las tarjetas; `alCambiar(saldo)` se llama cuando los créditos han cambiado, con el saldo
// nuevo si se sabe.
export function canje({ avisar, alCambiar, signal }) {
  let ocupado = false;
  // Al cambiar de vista (el botón de atrás), el diálogo se va con ella.
  const conVista = (d) => signal.addEventListener('abort', () => d.close(), { once: true });

  async function pase(boton) {
    if (ocupado) return;
    ocupado = true;
    boton?.setAttribute('aria-busy', 'true');
    avisar('');
    try {
      const actual = await pedirArena('canje', { signal });
      if (signal.aborted) return;
      conVista(dialogoPase(actual, async () => {
        try {
          const { dias, hasta, saldo } = await pedirArena('canje/pase', { cuerpo: {} });
          alCambiar(saldo);
          avisar(`PASE S4 activo${dia(hasta) ? ` hasta el ${dia(hasta)}` : ` durante ${dias} días`}.`);
        } catch (e) {
          alCambiar();
          throw e;
        }
      }));
    } catch (e) {
      if (!signal.aborted) avisar(mensaje(e?.codigo));
    } finally {
      ocupado = false;
      boton?.removeAttribute('aria-busy');
    }
  }

  function codigo(escrito = '') {
    avisar('');
    conVista(dialogoForm({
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
        avisar(creditos ? `Código canjeado: +${entero(creditos)} créditos.` : 'Código canjeado. No daba créditos: su premio era de la web anterior.');
      },
    }));
  }

  return { pase, codigo };
}
