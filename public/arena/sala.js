// La sala 5v5 (#sala): lo que hace falta para montar una partida personalizada de VALORANT. Eliges quién juega (la plantilla de VANTS
// o invitados), salen dos equipos parejos por rango, se deciden los mapas por turnos y queda un cartel para compartir.
// Las cuentas están en sala-logica.js. No guarda nada en el servidor: lo empezado se queda en esta pestaña (sessionStorage).
// Con #sala?prueba entra con diez de la plantilla elegidos al azar.
import { esc } from './base.js';
import { quieto } from './estadio.js';
import { gestos, turnoNuevo } from './gestos.js';
import { cartel } from './cartel.js';
import { leerPlantilla } from './ciudad.js';
import { RANGOS, fuerza } from './rangos.js';
import { LADOS, MAPAS, OTROS, bitacora, dictado, repartir, textoDiscord } from './sala-logica.js';

const CLAVE = 'va-sala';
const MAXIMO = 10;
const NOMBRES = { a: 'Ávila', b: 'Caribe' };
const otro = (lado) => (lado === 'a' ? 'b' : 'a');
const nuevo = () => ({ elegidos: [], listos: [], invitados: [], vuelta: 0, equipos: null, nombres: { ...NOMBRES }, formato: 1, mapas: [...MAPAS], empieza: null, jugadas: [] });

function guardado() {
  try {
    const s = JSON.parse(sessionStorage.getItem(CLAVE));
    return s && Array.isArray(s.elegidos) && Array.isArray(s.mapas) ? { ...nuevo(), ...s } : nuevo();
  } catch {
    return nuevo();
  }
}
const azar = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
function barajar(lista) {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) {
    const k = azar(i + 1);
    [l[i], l[k]] = [l[k], l[i]];
  }
  return l;
}

const foto = (j) =>
  j.avatar ? `<img src="${esc(j.avatar)}" alt="" width="44" height="44" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : `<i aria-hidden="true">${esc([...j.nombre][0].toUpperCase())}</i>`;
const rango = (j) => esc(j.rango ?? 'Sin rango');
// Relieves originales de VANTS. Cada carta recibe una maqueta isométrica a partir del nombre, no el plano de juego.
function relieve(mapa) {
  let semilla = [...mapa].reduce((s, c) => Math.imul(s, 31) + c.charCodeAt(0), 11);
  const numero = n => ((semilla = Math.imul(1664525, semilla) + 1013904223 >>> 0) >>> 16) % n;
  let piezas = '';
  const cruce = numero(4) + 1;
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 6; j++) {
      const x = 70 + (i - j) * 17;
      const y = 49 + (i + j) * 9;
      const calle = i === cruce || j === (i < cruce ? 2 : 4);
      const h = calle ? 0 : 7 + numero(5) * 8;
      const encendido = !calle && numero(9) === 0;
      const techo = calle ? '#15161a' : encendido ? '#ff3652' : `hsl(225 5% ${30 + numero(32)}%)`;
      piezas += `<g transform="translate(${x} ${y - h})">
        <path d="M-16 0 0 8V${h + 14}L-16 ${h + 6}Z" fill="${encendido ? '#93051e' : '#303038'}"/>
        <path d="M16 0 0 8V${h + 14}L16 ${h + 6}Z" fill="${encendido ? '#460416' : '#101015'}"/>
        <path d="M-16 0 0-8 16 0 0 8Z" fill="${techo}"/>
        ${h > 23 ? '<path d="M-14 4 -3 9m-11 0 11 5" stroke="#fff" stroke-opacity=".24"/>' : ''}
      </g>`;
    }
  }
  return `<svg viewBox="0 0 140 155" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${piezas}</svg>`;
}

function historial(estado, d) {
  const { formato, mapas, empieza, jugadas, nombres } = estado;
  const pasos = bitacora(formato, mapas, empieza, jugadas);
  const ultima = d.juegan.at(-1)?.mapa;
  const filas = pasos.map(({ equipo, mapa, tipo, lado }, i) => {
    const verbo = tipo === 'lado' ? `empieza de ${LADOS[lado].toLowerCase()} en` : tipo === 'quita' ? 'vetó' : 'eligió';
    return `<li data-equipo="${equipo}"><span>${String(i + 1).padStart(2, '0')}</span><b>${esc(nombres[equipo])}</b> ${verbo} <strong>${esc(mapa)}</strong></li>`;
  });
  return `<div class="va-sl-historial"><h3>Historial del veto</h3>
    ${pasos.length ? `<ol>${filas.join('')}</ol>` : '<p>Aquí aparecerá cada decisión de los equipos.</p>'}
    ${d.turno ? '' : `<p>Mapa decisivo · <strong>${esc(ultima)}</strong></p>`}</div>`;
}

export function sala(page, usuario, signal) {
  let plantilla; // undefined: cargando · null: falló · lista
  let estado = guardado();
  let cambio = null; // jugador tocado para cambiarlo de equipo
  let busca = '';
  const gesto = gestos(signal);

  page.innerHTML = `<section class="va-sl va-lleno" aria-label="Sala 5v5">
    <div class="va-portadilla va-sl-portada"><div class="va-ancho"><h1>Sala 5v5</h1>
      <p>Elige quién juega, saca dos equipos parejos, decidan los mapas y comparte el cartel. Esta sala privada se guarda en esta pestaña.</p></div></div>
    <div class="va-ancho va-sl-cuerpo">
      <div data-etapas role="group" aria-label="Pasos de la sala"></div>
      <section data-parte="jugadores"></section><section data-parte="equipos"></section>
      <section data-parte="mapas"></section><section data-parte="cartel"></section>
      <p class="va-rk-oculto" role="status" data-voz></p>
    </div></section>`;
  const parte = (n) => page.querySelector(`[data-parte="${n}"]`);
  const decir = (t) => (page.querySelector('[data-voz]').textContent = t);
  const guardar = () => {
    try {
      sessionStorage.setItem(CLAVE, JSON.stringify(estado));
    } catch {
      /* Sin sitio o en privado: la sala sigue, pero no sobrevive a recargar. */
    }
  };
  const todos = () => [...(plantilla ?? []), ...estado.invitados];
  const dentro = () => estado.elegidos.map((id) => todos().find((j) => j.id === id)).filter(Boolean);
  const equipos = () => {
    if (!estado.equipos) return null;
    const de = (ids) => ids.map((id) => todos().find((j) => j.id === id)).filter(Boolean);
    const r = { a: de(estado.equipos.a), b: de(estado.equipos.b) };
    return r.a.length && r.a.length === r.b.length ? r : null;
  };

  /* ---------------------------------------------------------------- pintar */

  // Repintar no le quita el sitio a quien usa el teclado.
  function poner(nombre, html) {
    const caja = parte(nombre);
    const foco = caja.contains(document.activeElement) ? document.activeElement.dataset.foco : null;
    caja.innerHTML = html;
    caja.hidden = !html;
    if (foco) caja.querySelector(`[data-foco="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  }

  const etapas = page.querySelector('[data-etapas]');
  function progreso() {
    const n = estado.elegidos.length;
    const listo = equipos();
    const veto = listo && estado.empieza && dictado(estado.formato, estado.mapas, estado.empieza, estado.jugadas);
    const actual = !listo ? 0 : !veto ? 1 : veto.turno ? 2 : 3;
    const pasos = [['jugadores', 'Sala', `${n}/10`], ['equipos', 'Equipos', listo ? `${estado.listos.length}/${n} listos` : 'Por armar'],
      ['mapas', 'Veto', veto ? veto.turno ? `Turno ${estado.jugadas.length + 1}` : 'Terminado' : `Bo${estado.formato}`],
      ['cartel', 'Cartel', listo ? 'Compartir' : 'Sin equipos']];
    if (!etapas.childElementCount) etapas.innerHTML = pasos.map(([id, nombre], i) =>
      `<button type="button" data-ir="${id}"><b>0${i + 1}</b><span>${nombre}<small></small></span></button>`).join('');
    pasos.forEach(([, , nota], i) => {
      const b = etapas.children[i];
      b.disabled = i > 0 && !listo;
      if (i === actual) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
      b.querySelector('small').textContent = nota;
    });
  }

  function asistencia(e) {
    const gente = [...e.a, ...e.b];
    return `<div class="va-sl-presentes">
      <div><h3>¿Quién está listo?</h3><span data-listos role="status">${estado.listos.length === gente.length ? 'Todos listos' : estado.listos.length + ' de ' + gente.length}</span></div>
      <p>Marca a quienes ya confirmaron contigo. Esta lista solo la ves tú en esta pestaña.</p>
      <div class="va-sl-confirmar">${gente.map(j => `<button type="button" data-listo="${esc(j.id)}" aria-pressed="${estado.listos.includes(j.id)}"><i aria-hidden="true"></i>${esc(j.nombre)}</button>`).join('')}</div>
      <button type="button" data-ir="mapas" class="va-btn va-hueco">Ir al veto de mapas</button>
    </div>`;
  }

  function jugadores() {
    const n = estado.elegidos.length;
    const lista = todos().filter((j) => j.nombre.toLowerCase().includes(busca.toLowerCase()));
    const vale = n >= 2 && n % 2 === 0;
    poner('jugadores', `<header class="va-sl-cabeza"><h2>¿Quiénes juegan?</h2><p><b>${n}</b> de ${MAXIMO}</p></header>
      <div class="va-sl-filtros">
        <label><span class="va-rk-oculto">Buscar en la plantilla</span><input type="search" data-buscador data-foco="buscador" placeholder="Buscar en la plantilla" value="${esc(busca)}" autocomplete="off"></label>
        <button type="button" class="va-btn" data-azar data-foco="azar"${(plantilla?.length ?? 0) < 2 ? ' disabled' : ''}>Elegir al azar</button>
        <button type="button" class="va-btn" data-vaciar data-foco="vaciar"${n ? '' : ' disabled'}>Quitar a todos</button>
      </div>
      ${plantilla === undefined ? '<p class="va-sl-nota" role="status">Cargando la plantilla…</p>' : ''}
      ${plantilla === null ? '<div class="va-sl-nota" role="alert"><p>No se pudo cargar la plantilla. Puedes jugar con invitados.</p><button type="button" class="va-btn" data-recargar>Reintentar</button></div>' : ''}
      <ul class="va-sl-gente">${lista.map((j) => {
        const si = estado.elegidos.includes(j.id);
        return `<li><button type="button" data-jugador-sala="${esc(j.id)}" data-foco="j${esc(j.id)}" aria-pressed="${si}"${!si && n >= MAXIMO ? ' disabled' : ''}>${foto(j)}<span><b>${esc(j.nombre)}</b><small>${rango(j)}</small></span></button></li>`;
      }).join('')}</ul>
      ${plantilla && !lista.length ? '<p class="va-sl-nota">Nadie con ese nombre. Añádelo como invitado.</p>' : ''}
      <form class="va-sl-invitado" data-invitado><label><span>Invitado</span><input name="nombre" maxlength="24" autocomplete="off" placeholder="Su nombre" data-foco="invitado"></label>
        <label><span>Rango</span><select name="rango" data-foco="rango"><option value="">Sin rango</option>${RANGOS.map((r) => `<option>${r}</option>`).join('')}</select></label>
        <button type="submit" class="va-btn">Añadir</button></form>
      <div class="va-sl-sigue"><button type="button" class="va-btn va-accent" data-armar data-foco="armar"${vale ? '' : ' disabled'}>${estado.equipos ? 'Armar de nuevo' : 'Armar los equipos'}</button>
        <small>${vale ? `Salen dos equipos de ${n / 2}.` : n % 2 ? 'Falta uno: tiene que ser un número par.' : 'Elige entre 2 y 10 jugadores.'}</small></div>`);
  }

  function dosEquipos() {
    const e = equipos();
    if (!e) return poner('equipos', '');
    const peso = { a: 0, b: 0 };
    for (const lado of ['a', 'b']) for (const x of e[lado]) peso[lado] += fuerza(x.rango);
    const parte = Math.round((peso.a / (peso.a + peso.b)) * 100);
    const columna = (lado) => `<div class="va-sl-equipo" data-lado="${lado}">
        <input aria-label="Nombre del equipo ${lado === 'a' ? 'blanco' : 'rojo'}" data-nombre="${lado}" data-foco="n${lado}" value="${esc(estado.nombres[lado])}" maxlength="18" autocomplete="off" spellcheck="false">
        <ul>${e[lado].map((j) => `<li><button type="button" data-cambiar="${esc(j.id)}" data-foco="c${esc(j.id)}" aria-pressed="${cambio === j.id}">${foto(j)}<span><b>${esc(j.nombre)}</b><small>${rango(j)}</small></span></button></li>`).join('')}</ul></div>`;
    poner('equipos', `<header class="va-sl-cabeza"><h2>Dos equipos parejos</h2><button type="button" class="va-btn" data-mezcla data-foco="mezcla">Otra mezcla</button></header>
      <div class="va-sl-duelo">${columna('a')}${columna('b')}</div>
      <div class="va-sl-balanza" style="--a:${parte}%"><i></i><p><b>${parte} %</b><span>${Math.abs(parte - 50) <= 2 ? 'Fuerzas igualadas, según el rango' : 'Un lado va más fuerte, según el rango'}</span><b>${100 - parte} %</b></p></div>
      <p class="va-sl-nota">Para cambiar a dos jugadores de equipo, toca a uno de cada lado.</p>${asistencia(e)}`);
  }

  function mapas() {
    const e = equipos();
    if (!e) return poner('mapas', '');
    const { formato, empieza, jugadas, nombres } = estado;
    const d = empieza && dictado(formato, estado.mapas, empieza, jugadas);
    const cabeza = `<header class="va-sl-cabeza"><h2>Los mapas</h2>${d ? `<span><button type="button" class="va-btn" data-deshacer data-foco="deshacer"${jugadas.length ? '' : ' disabled'}>Deshacer</button><button type="button" class="va-btn" data-reiniciar data-foco="reiniciar">Empezar de nuevo</button></span>` : ''}</header>`;
    if (!d) {
      const faltan = estado.mapas.length < formato;
      return poner('mapas', `${cabeza}
        <div class="va-sl-formato" role="radiogroup" aria-label="Formato">${[1, 3, 5].map((n) => `<label><input type="radio" name="formato" value="${n}" data-foco="f${n}"${n === formato ? ' checked' : ''}><span>${n === 1 ? 'Un mapa' : `Al mejor de ${n}`}</span></label>`).join('')}</div>
        <p class="va-sl-nota">En blanco, los mapas que entran. La rotación competitiva es la del 31 de diciembre de 2026: si Riot la cambia, toca para ponerlos o quitarlos.</p>
        <ul class="va-sl-rotacion">${[...MAPAS, ...OTROS].map((m) => `<li><button type="button" data-rota="${m}" data-foco="r${m}" aria-pressed="${estado.mapas.includes(m)}">${m}</button></li>`).join('')}</ul>
        <div class="va-sl-sigue"><button type="button" class="va-btn va-accent" data-moneda data-foco="moneda"${faltan ? ' disabled' : ''}>Lanzar la moneda</button><small>${faltan ? `Hacen falta ${formato} mapas o más.` : 'Quien gane empieza a quitar.'}</small></div>`);
    }
    const { turno } = d;
    const toca = turno && esc(nombres[turno.equipo]);
    const orden = !turno ? '<b>Mapas listos.</b> Ya pueden crear la partida personalizada.'
      : turno.tipo === 'lado' ? `<b data-lado="${turno.equipo}">${toca}</b> elige de qué lado empieza en ${turno.mapa}`
      : `<b data-lado="${turno.equipo}">${toca}</b> ${turno.tipo === 'quita' ? 'quita un mapa' : 'elige un mapa para jugar'}`;
    const carta = (m) => {
      const n = d.juegan.findIndex((x) => x.mapa === m);
      const x = d.juegan[n];
      const f = d.fuera.find((y) => y.mapa === m);
      const pie = f ? `Lo quitó ${esc(nombres[f.equipo])}` : x ? [x.elige ? `Lo eligió ${esc(nombres[x.elige])}` : 'El que quedaba', x.lado && `${esc(nombres[x.lado.equipo])}: ${LADOS[x.lado.cual].toLowerCase()}`].filter(Boolean).join('<br>') : '';
      return `<li><button type="button" data-mapa="${m}" data-foco="m${m}"${f ? ' data-fuera' : x ? ` data-juega="${n + 1}"` : ''}${f || x || turno?.tipo === 'lado' || !turno ? ' disabled' : ''}>${relieve(m)}<b>${m}</b><small>${pie}</small></button></li>`;
    };
    poner('mapas', `${cabeza}<div class="va-sl-estado">Bo${formato} · ${turno ? `Turno ${jugadas.length + 1} de ${estado.mapas.length + formato - 2}` : "Veto terminado"}</div><p class="va-sl-turno">${orden}</p>
      ${turno?.tipo === 'lado' ? `<div class="va-sl-lados">${Object.entries(LADOS).map(([id, t]) => `<button type="button" class="va-btn" data-elige-lado="${id}" data-foco="l${id}">${t}</button>`).join('')}</div>` : ''}
      <ul class="va-sl-mapas" data-tipo="${turno?.tipo ?? 'fin'}">${estado.mapas.map(carta).join('')}</ul>${historial(estado, d)}`);
  }

  const resumen = () => {
    const d = estado.empieza && dictado(estado.formato, estado.mapas, estado.empieza, estado.jugadas);
    return { nombres: estado.nombres, equipos: equipos(), formato: estado.formato, juegan: d && !d.turno ? d.juegan : [] };
  };
  let dibujo = 0;
  async function elCartel() {
    const e = equipos();
    if (!e) return poner('cartel', '');
    if (!parte('cartel').querySelector('canvas')) {
      poner('cartel', `<header class="va-sl-cabeza"><h2>El cartel</h2></header>
        <div class="va-sl-cartel"><canvas width="1080" height="1350" role="img" aria-label="Cartel de la partida"></canvas>
          <div><p>Súbelo a tus historias o pégalo en el Discord. Se hace en tu navegador: nadie más lo ve hasta que lo compartes.</p>
            <div class="va-sl-acciones"><button type="button" class="va-btn va-accent" data-descargar data-foco="descargar">Descargar imagen</button><button type="button" class="va-btn" data-copiar data-foco="copiar">Copiar para Discord</button></div>
            <p class="va-sl-nota" role="status" data-copiado></p></div></div>`);
    }
    const este = ++dibujo;
    const lienzo = await cartel(resumen());
    if (signal.aborted || este !== dibujo) return;
    parte('cartel').querySelector('canvas')?.getContext('2d').drawImage(lienzo, 0, 0);
  }
  function pintar(...partes) {
    guardar();
    progreso();
    const hay = { jugadores, equipos: dosEquipos, mapas, cartel: elCartel };
    for (const p of partes.length ? partes : Object.keys(hay)) hay[p]();
  }

  /* ---------------------------------------------------------------- acciones */

  const sinMapas = () => Object.assign(estado, { empieza: null, jugadas: [] });
  const irA = (nombre) => {
    const destino = parte(nombre);
    const titulo = destino.querySelector('h2');
    if (titulo) { titulo.tabIndex = -1; titulo.focus({ preventScroll: true }); }
    destino.scrollIntoView({ block: 'start', behavior: quieto() ? 'auto' : 'smooth' });
  };
  function armar(vuelta) {
    const r = repartir(dentro(), vuelta);
    if (!r) return;
    cambio = null;
    estado.vuelta = vuelta;
    estado.equipos = { a: r.a.map((j) => j.id), b: r.b.map((j) => j.id) };
    pintar();
    decir(`${estado.nombres.a}: ${r.a.map((j) => j.nombre).join(', ')}. ${estado.nombres.b}: ${r.b.map((j) => j.nombre).join(', ')}.`);
  }
  // Si cambia quién juega, los equipos y los mapas de antes ya no valen.
  function elegir(ids) {
    estado.elegidos = ids.slice(0, MAXIMO);
    estado.equipos = null;
    estado.listos = estado.listos.filter(id => estado.elegidos.includes(id));
    sinMapas();
    pintar();
  }
  const deLaPlantilla = () => barajar(plantilla ?? []).slice(0, Math.min(MAXIMO, (plantilla?.length ?? 0) & ~1)).map((j) => j.id);

  const alPulsar = {
    ir: irA,
    listo(id) {
      const lista = new Set(estado.listos);
      if (lista.has(id)) lista.delete(id);
      else lista.add(id);
      estado.listos = [...lista];
      const zona = parte('equipos');
      zona.querySelector(`[data-listo="${CSS.escape(id)}"]`).setAttribute('aria-pressed', String(lista.has(id)));
      zona.querySelector('[data-listos]').textContent = lista.size === estado.elegidos.length ? 'Todos listos' : `${lista.size} de ${estado.elegidos.length}`;
      guardar();
      progreso();
    },
    jugadorSala: (id) => elegir(estado.elegidos.includes(id) ? estado.elegidos.filter((x) => x !== id) : [...estado.elegidos, id]),
    azar: () => elegir(deLaPlantilla()),
    vaciar: () => elegir([]),
    recargar: () => cargar(),
    armar: () => (armar(0), irA('equipos')),
    mezcla: () => armar(estado.vuelta + 1),
    cambiar(id) {
      const lado = estado.equipos.a.includes(id) ? 'a' : 'b';
      if (cambio === id) cambio = null;
      else if (!cambio || estado.equipos[lado].includes(cambio)) cambio = id;
      else {
        const suyo = estado.equipos[otro(lado)];
        suyo[suyo.indexOf(cambio)] = id;
        estado.equipos[lado][estado.equipos[lado].indexOf(id)] = cambio;
        cambio = null;
        pintar('cartel');
      }
      pintar('equipos');
    },
    rota(m) {
      const van = estado.mapas.includes(m) ? estado.mapas.filter((x) => x !== m) : [...estado.mapas, m];
      estado.mapas = [...MAPAS, ...OTROS].filter((x) => van.includes(x));
      pintar('mapas');
    },
    moneda() {
      estado.empieza = azar(2) ? 'a' : 'b';
      estado.jugadas = [];
      pintar('mapas', 'cartel');
      parte('mapas').scrollIntoView({ block: 'start', behavior: 'instant' });
      decir(`La moneda dice ${estado.nombres[estado.empieza]}. ${parte('mapas').querySelector('.va-sl-turno').textContent}`);
      gesto(turnoNuevo(parte('mapas')));
    },
    mapa: (m) => jugar({ mapa: m }),
    eligeLado: (lado) => jugar({ lado }),
    deshacer() {
      estado.jugadas.pop();
      pintar('mapas', 'cartel');
      gesto(turnoNuevo(parte('mapas')));
    },
    reiniciar() {
      sinMapas();
      pintar('mapas', 'cartel');
    },
    async descargar() {
      // Se dibuja para bajarlo: el que se ve puede estar esperando a sus imágenes.
      const lienzo = await cartel(resumen());
      const blob = await new Promise((r) => lienzo.toBlob(r, 'image/png'));
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'vants-valorant-5v5.png' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    },
    async copiar() {
      const aviso = parte('cartel').querySelector('[data-copiado]');
      try {
        await navigator.clipboard.writeText(textoDiscord(resumen()));
        aviso.textContent = 'Copiado. Pégalo en el Discord.';
      } catch {
        aviso.textContent = 'Tu navegador no deja copiar. Descarga la imagen.';
      }
    },
  };
  function jugar(jugada) {
    const quien = parte('mapas').querySelector('.va-sl-turno b').dataset.lado;
    estado.jugadas.push(jugada);
    pintar('mapas', 'cartel');
    decir(parte('mapas').querySelector('.va-sl-turno').textContent);
    gesto(turnoNuevo(parte('mapas'), jugada.mapa, quien));
  }

  page.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    const accion = b && !b.disabled && Object.keys(b.dataset).find((k) => Object.hasOwn(alPulsar, k));
    if (accion) alPulsar[accion](b.dataset[accion]);
  }, { signal });
  page.addEventListener('input', (e) => {
    const { dataset, value } = e.target;
    if ('buscador' in dataset) {
      busca = value;
      const { selectionStart: s } = e.target;
      jugadores();
      parte('jugadores').querySelector('[data-buscador]').setSelectionRange(s, s);
    } else if (dataset.nombre) {
      estado.nombres[dataset.nombre] = value.trim() || NOMBRES[dataset.nombre];
      pintar('mapas', 'cartel');
    } else if (e.target.name === 'formato') {
      estado.formato = Number(value);
      pintar('mapas', 'cartel');
    }
  }, { signal });
  page.addEventListener('submit', (e) => {
    if (!e.target.matches('[data-invitado]')) return;
    e.preventDefault();
    const { nombre, rango: r } = Object.fromEntries(new FormData(e.target));
    const limpio = nombre.trim();
    if (!limpio) return e.target.elements.nombre.focus();
    if (estado.elegidos.length >= MAXIMO) return decir('Ya hay diez jugadores. Quita a uno antes.');
    const id = 'i' + Date.now().toString(36) + azar(1000);
    estado.invitados.push({ id, nombre: limpio, rango: r || undefined });
    elegir([...estado.elegidos, id]);
    parte('jugadores').querySelector('[data-invitado] input').focus({ preventScroll: true });
  }, { signal });
  page.addEventListener('error', (e) => {
    if (e.target.matches?.('.va-sl img')) e.target.replaceWith(Object.assign(document.createElement('i'), { ariaHidden: 'true', textContent: '·' }));
  }, { signal, capture: true });

  async function cargar() {
    plantilla = undefined;
    jugadores();
    progreso();
    try {
      // Sin pid, su nombre: el puesto cambia con el ranking y, al volver, señalaría a otra persona.
      const iguales = {};
      const suId = (nombre) => `v${nombre}:${(iguales['v' + nombre] = (iguales['v' + nombre] ?? 0) + 1)}`;
      plantilla = (await leerPlantilla(signal)).map((j) => ({ id: j.pid ?? suId(j.nombre), nombre: j.nombre, avatar: j.avatar, rango: j.rango }));
    } catch {
      if (signal.aborted) return;
      plantilla = null;
    }
    if (signal.aborted) return;
    if (plantilla && location.hash === '#sala?prueba') {
      history.replaceState(history.state, '', '#sala');
      estado = { ...nuevo(), elegidos: deLaPlantilla() };
      return armar(0);
    }
    // Quien ya no está en la plantilla deja de contar.
    const van = estado.elegidos.filter((id) => todos().some((j) => j.id === id));
    if (plantilla && van.length !== estado.elegidos.length) return elegir(van);
    pintar();
  }
  cargar();
}
