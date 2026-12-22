// Difusión, en la columna de comunidad: abrir una cuando vas a emitir en Twitch o Kick, elegir el overlay viendo cómo queda,
// copiar su enlace para OBS, cerrarla y ver las de los últimos 30 días. Los datos son de /api/arena/difusion.
// difusion(caja) la pinta y devuelve la función que la para (el panel se cierra o pasa a otra cosa).
import { pedirArena } from './api.js';
import { dialogoForm, esc, icono, mensajes, vacio } from './base.js';
import { MEDIDAS, pintarOverlay } from './overlay-piezas.js';
import { logoRed, nombreRed } from './redes.js';

const CADA_MS = 30000;
const MODOS = {
  partidas: ['Partidas', 'Tu ELO, tu nivel y tu racha en esta difusión.'],
  torneo: ['Torneo', 'Cómo le va a tu equipo en el torneo que está jugando.'],
  auto: ['Automático', 'El torneo desde media hora antes de empezar; el resto del tiempo, tus partidas.'],
};
const DISENOS = {
  partidas: { barra: 'Barra', compacto: 'Compacto', ficha: 'Ficha' },
  torneo: { recorrido: 'Recorrido', cuadro: 'Cuadro' },
};
const IDIOMAS = { es: 'Español', en: 'English', pt: 'Português' };
const CUANDO = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const mensaje = mensajes({
  datos_invalidos: 'Elige el canal en el que vas a emitir.',
  falta_retraso: 'Confirma que tu directo lleva retraso.',
  canal_no_vinculado: 'Ese canal ya no está en tu cuenta. Ponlo en Configuración, en Conexiones.',
  ya_abierta: 'Ya tienes una difusión abierta. Cierra este panel y vuelve a abrirlo para verla.',
  servicio_no_disponible: 'No se han podido leer tus canales. Inténtalo de nuevo en un momento.',
});

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const duracion = (min) => (min < 1 ? 'menos de un minuto' : min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`);
const resultado = (v, d) => `${plural(v, 'victoria', 'victorias')} y ${plural(d, 'derrota', 'derrotas')}`;
const vincular = (red) => `<a class="va-btn" href="#configuracion/conexiones?${red}">Vincular ${nombreRed(red)}</a>`;
const medidas = ([ancho, alto]) => `${ancho} × ${alto}`;
const opcion = (grupo, id, texto, elegida, detalle = '') =>
  `<label><input type="radio" name="va-dif-${grupo}" value="${id}"${id === elegida ? ' checked' : ''}><span>${texto}${detalle && ` <small>${detalle}</small>`}</span></label>`;

const estilos = document.createElement('link');
estilos.rel = 'stylesheet';
estilos.href = '/arena/overlay.css';

export function difusion(caja) {
  document.head.append(estilos);
  const parar = new AbortController();
  let d = null;
  let turno = 0; // solo vale la respuesta a lo último que se pidió
  let reloj;
  let avisoCierre = '';
  const vista = document.createElement('div');
  vista.className = 'va-dif-vista';
  vista.setAttribute('role', 'img');
  vista.setAttribute('aria-label', 'Vista previa del overlay');
  new ResizeObserver(escalar).observe(vista);

  async function pedir(ruta, cuerpo) {
    const mio = ++turno;
    clearTimeout(reloj);
    try {
      const nuevo = await pedirArena(ruta, { cuerpo, signal: parar.signal });
      if (mio === turno && !parar.signal.aborted) recibir(nuevo);
    } finally {
      if (mio === turno && !parar.signal.aborted && d?.difusion) reloj = setTimeout(refrescar, CADA_MS);
    }
  }
  // Si una consulta de fondo falla, se queda lo que había y se vuelve a probar en la siguiente.
  const refrescar = () => pedir('difusion').catch(() => {});

  async function cargar() {
    caja.innerHTML = '<p class="va-dif-nota" role="status">Cargando tu difusión…</p>';
    try {
      await pedir('difusion');
    } catch (e) {
      if (!parar.signal.aborted) fallo(e.codigo === 'sin_sesion' ? mensaje('sin_sesion') : 'No se pudo cargar tu difusión.');
    }
  }
  function fallo(texto) {
    caja.innerHTML = `<div class="va-dif-fallo" role="alert"><p>${texto}</p><button type="button" class="va-btn">Reintentar</button></div>`;
    caja.querySelector('button').onclick = cargar;
  }

  function recibir(nuevo) {
    const antes = d;
    d = nuevo;
    if (antes?.difusion && !d.difusion) {
      const [ultima] = d.historial;
      const nueva = ultima && ultima.desde !== antes.historial[0]?.desde;
      avisoCierre = nueva ? `Difusión cerrada: ${duracion(ultima.minutos)}, ${resultado(ultima.victorias, ultima.derrotas)}.` : d.sinSenal ? '' : 'Difusión cerrada sin haber emitido.';
    }
    if (!d.difusion) return cerrada();
    avisoCierre = '';
    if (!antes?.difusion || !caja.querySelector('.va-dif-canal')) armar();
    actualizar();
  }

  // Sin difusión abierta.
  function cerrada() {
    if (!d.canales) return fallo('No se han podido leer tus canales.');
    const alguno = d.canales.twitch || d.canales.kick;
    caja.innerHTML = `<div class="va-stream">${avisoCierre ? `<p class="va-dif-aviso" role="status">${avisoCierre}</p>` : ''}
        ${d.sinSenal ? `<div class="va-dif-aviso va-dif-ojo" role="status">${icono('alerta')}<p>Cerramos tu difusión: en 30 minutos no vimos señal en tu canal.</p><button type="button" class="va-btn" data-entendido>Entendido</button></div>` : ''}
        ${vacio('emitir', 'Difusión', alguno
          ? 'Ábrela cuando vayas a emitir: pon tu marcador en OBS y lleva la cuenta de las partidas del directo.'
          : 'Vincula tu canal de Twitch o Kick para abrir una difusión.')}
        ${alguno ? '<button type="button" class="va-btn va-accent" data-abrir>Abrir difusión</button>' : vincular('twitch') + vincular('kick')}</div>
      ${pieAnteriores}`;
    caja.querySelector('[data-abrir]')?.addEventListener('click', abrir);
    caja.querySelector('[data-entendido]')?.addEventListener('click', () => {
      d.sinSenal = false;
      cerrada();
      pedir('difusion/entendido', {}).catch(() => {});
    });
    caja.querySelector('.va-streams').onclick = anteriores;
  }
  const pieAnteriores = `<button type="button" class="va-streams">Ver mis difusiones ${icono('ir')}</button>`;

  function abrir() {
    const con = ['twitch', 'kick'].filter((p) => d.canales[p]);
    const dialogo = dialogoForm({
      id: 'va-dif-abrir',
      titulo: 'Abrir difusión',
      cuerpo: `<p>Elige dónde vas a emitir y confirma el retraso.</p>
        <fieldset><legend>Tu canal</legend>${['kick', 'twitch'].map((p) =>
          d.canales[p]
            ? `<label class="va-jg-opcion"><input type="radio" name="plataforma" value="${p}"${con.length === 1 ? ' checked' : ''}>${logoRed(p)}<span>${esc(d.canales[p])}<small>${nombreRed(p)}</small></span></label>`
            : `<div class="va-jg-opcion va-dif-sin">${logoRed(p)}<span>${nombreRed(p)}</span>${vincular(p)}</div>`).join('')}</fieldset>
        <label class="va-jg-opcion va-dif-retraso"><input type="checkbox" name="retraso" value="si"><span>Mi directo lleva al menos 3 minutos de retraso
          <small>En OBS está en Ajustes, Avanzado, Retraso de la emisión: pon 180 segundos o más. Así nadie puede seguir tu partida en tiempo real.</small></span></label>
        <p class="va-dif-letra">Mientras esté abierta, VANTS mira cada dos minutos si tu canal emite y cuenta las partidas que termines en Jugar y en FACEIT.
          Si tu equipo está confirmado en un torneo, tu directo sale en la página del torneo. Las difusiones se guardan 30 días y la lista solo la ves tú.
          <a href="/privacidad" target="_blank" rel="noopener">Privacidad</a></p>`,
      boton: 'Abrir difusión',
      cancelar: 'Cancelar',
      valido: (c) => !!c.plataforma && !!c.retraso,
      mensaje,
      hacer: (c) => pedir('difusion/abrir', { plataforma: c.plataforma, retraso: true }),
    });
    // Se abre en otra pestaña: el diálogo sigue como estaba.
    dialogo.querySelector('a[target]').addEventListener('click', (e) => e.stopPropagation());
  }

  // Con la difusión abierta: la estructura se pone una vez y actualizar() cambia lo que llega nuevo.
  function armar() {
    caja.innerHTML = `<section class="va-dif-canal"></section>
      <p class="va-dif-nota" data-resumen></p>
      <details class="va-dif-bloque" data-overlay open><summary>Overlay</summary>
        <div class="va-dif-modos" role="radiogroup" aria-label="Qué enseña el overlay">${Object.entries(MODOS).map(([id, [texto]]) => opcion('modo', id, texto, d.overlay.modo)).join('')}</div>
        <p class="va-dif-nota" data-explica></p>
        <div class="va-dif-disenos" role="radiogroup" aria-label="Diseño del overlay"></div>
        <label class="va-dif-idioma"><span>Idioma del overlay</span><select>${Object.entries(IDIOMAS).map(([id, texto]) => `<option value="${id}">${texto}</option>`).join('')}</select></label>
      </details>
      <details class="va-dif-bloque"><summary>Ponerlo en OBS <span data-medidas></span></summary><ol data-pasos></ol></details>
      <div class="va-dif-botones"><button type="button" class="va-btn va-accent" data-copiar>${icono('link')}Copiar enlace</button>
        <button type="button" class="va-btn" data-cerrar aria-label="Cerrar difusión" title="Cerrar difusión">${icono('parar')}</button></div>
      <p class="va-dif-nota" role="status" data-copiado></p>
      ${pieAnteriores}`;
    const bloque = caja.querySelector('[data-overlay]');
    // Va dentro del bloque: al plegarlo desaparece y se ve la web.
    vista.onclick = () => (bloque.open = false);
    bloque.querySelector('.va-dif-idioma').before(vista);
    bloque.addEventListener('change', (e) => {
      const { name, value } = e.target;
      ajustar(name === 'va-dif-modo' ? { modo: value } : name === 'va-dif-diseno' ? { [d.overlay.modo]: value } : { idioma: value });
    });
    caja.querySelector('[data-copiar]').onclick = copiar;
    caja.querySelector('[data-cerrar]').onclick = cerrar;
    caja.querySelector('.va-streams').onclick = anteriores;
  }

  function actualizar() {
    const { difusion: f, overlay, vista: v } = d;
    const canal = caja.querySelector('.va-dif-canal');
    const vivo = f.estado === 'en_vivo';
    canal.innerHTML = `<div>${logoRed(f.plataforma)}<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.canal)}</a>
        <span class="va-dif-estado" data-estado="${vivo ? (f.senal ? 'vivo' : 'corte') : 'espera'}">${vivo ? (f.senal ? 'En directo' : 'Sin señal') : 'Esperando señal'}</span></div>
      <p>${!vivo
        ? `Empieza a emitir en ${nombreRed(f.plataforma)}. Si la señal no llega, se cierra en <b data-cuenta></b>.`
        : f.senal
          ? [f.espectadores != null && plural(f.espectadores, 'espectador', 'espectadores'), 'desde las ' + new Date(f.desde).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })].filter(Boolean).join(' · ')
          : 'Tu canal ha dejado de emitir. Si no vuelve en diez minutos, la difusión se cierra sola.'}</p>`;
    contar();
    const m = v.marcador;
    caja.querySelector('[data-resumen]').innerHTML = !m
      ? ''
      : (m.victorias + m.derrotas ? resultado(m.victorias, m.derrotas) + ' en esta difusión.' : 'Sin partidas todavía en esta difusión.') +
        (m.elo == null ? ' <a href="#configuracion/conexiones?faceit">Vincula FACEIT</a> para enseñar tu ELO.' : '');

    caja.querySelector(`[name="va-dif-modo"][value="${overlay.modo}"]`).checked = true;
    caja.querySelector('[data-explica]').textContent = MODOS[overlay.modo][1];
    const disenos = caja.querySelector('.va-dif-disenos');
    if (disenos.dataset.modo !== overlay.modo) {
      disenos.dataset.modo = overlay.modo;
      disenos.innerHTML = Object.entries(DISENOS[overlay.modo] ?? {}).map(([id, texto]) => opcion('diseno', id, texto, overlay[overlay.modo], medidas(MEDIDAS[id]))).join('');
      disenos.hidden = overlay.modo === 'auto';
    }
    const elegido = disenos.querySelector(`[value="${overlay[overlay.modo]}"]`);
    if (elegido) elegido.checked = true;
    caja.querySelector('.va-dif-idioma select').value = overlay.idioma;
    const tamano = MEDIDAS[overlay[overlay.modo] ?? 'barra'];
    caja.querySelector('[data-medidas]').textContent = medidas(tamano);
    caja.querySelector('[data-pasos]').innerHTML = `<li>En OBS, añade una fuente de tipo <b>Navegador</b>.</li><li>Copia el enlace de aquí abajo y pégalo en <b>URL</b>.</li>
      <li>Pon <b>${tamano[0]}</b> de ancho y <b>${tamano[1]}</b> de alto, y no la estires después.</li><li>Colócala donde quieras. El enlace es siempre el mismo: solo hay que volver a OBS si cambias de diseño, para poner su tamaño.</li>`;
    vista.innerHTML = pintarOverlay(v) || '<p>Aparecerá cuando tu equipo esté en un torneo.</p>';
    escalar();
  }

  // La cuenta atrás hasta que se cierre por no haber señal.
  let segundero;
  function contar() {
    clearInterval(segundero);
    const cuenta = caja.querySelector('[data-cuenta]');
    if (!cuenta) return;
    const fin = Date.parse(d.difusion.cierra);
    const pintar = () => {
      const s = Math.max(0, Math.round((fin - Date.now()) / 1000));
      cuenta.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    };
    pintar();
    segundero = setInterval(pintar, 1000);
  }

  // El overlay se enseña a su tamaño, o más pequeño si no cabe.
  function escalar() {
    const hoja = vista.querySelector('.vo');
    if (!hoja) return;
    const e = getComputedStyle(vista);
    const libre = vista.clientWidth - parseFloat(e.paddingLeft) - parseFloat(e.paddingRight);
    if (libre > 0) hoja.style.zoom = Math.min(1, libre / parseFloat(hoja.style.width));
  }

  function ajustar(cambio) {
    pedir('difusion/overlay', cambio).catch((e) => {
      if (parar.signal.aborted) return;
      actualizar(); // vuelve a lo que está guardado
      caja.querySelector('[data-copiado]').textContent = e.codigo === 'sin_sesion' ? mensaje('sin_sesion') : 'No se ha guardado el cambio. Inténtalo de nuevo.';
    });
  }

  async function copiar() {
    const enlace = `${location.origin}/overlay#${d.overlay.clave}`;
    const aviso = caja.querySelector('[data-copiado]');
    try {
      await navigator.clipboard.writeText(enlace);
      aviso.textContent = 'Enlace copiado. Pégalo en OBS.';
    } catch {
      aviso.textContent = enlace;
    }
  }

  function cerrar() {
    dialogoForm({
      id: 'va-dif-cerrar',
      titulo: 'Cerrar difusión',
      cuerpo: '<p>El overlay desaparecerá de tu directo y dejarán de contarse tus partidas. Tu canal sigue emitiendo: esto no lo para.</p>',
      boton: 'Cerrar difusión',
      cancelar: 'Seguir',
      peligro: true,
      mensaje: mensajes({ sin_difusion: 'Esta difusión ya estaba cerrada.' }),
      hacer: () => pedir('difusion/cerrar', {}),
    });
  }

  function anteriores() {
    clearInterval(segundero);
    clearTimeout(reloj);
    turno++; // lo que esté en camino ya no pinta encima de la lista
    caja.innerHTML = `<div class="va-dif-anteriores"><button type="button" class="va-btn" data-volver>${icono('volver')}Volver a Difusión</button>
      <h3>Mis difusiones</h3><p class="va-dif-nota">Las de los últimos 30 días.</p>
      ${d.historial.length
        ? `<ul class="va-dif-lista">${d.historial.map((h) => `<li>${logoRed(h.plataforma)}<div><b>${esc(h.canal)}</b><small>${CUANDO.format(new Date(h.desde))} · ${duracion(h.minutos)}</small>
            <p>${resultado(h.victorias, h.derrotas)}</p>${h.espectadores ? `<small>Hasta ${plural(h.espectadores, 'espectador', 'espectadores')}</small>` : ''}</div></li>`).join('')}</ul>`
        : vacio('emitir', 'Todavía no hay ninguna', 'Cuando emitas con una difusión abierta, saldrá aquí.')}</div>`;
    caja.querySelector('[data-volver]').onclick = () => {
      avisoCierre = '';
      recibir(d);
      if (d.difusion) refrescar();
    };
  }

  cargar();
  return () => {
    parar.abort();
    clearTimeout(reloj);
    clearInterval(segundero);
  };
}
