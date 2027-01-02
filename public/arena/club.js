// Identidad del club, prueba de VALORANT y Open Cup. Inicio carga la plantilla real.
export const portadaClub = `<div class="va-club">
  <section class="hero" id="va-portada" aria-label="Destacados de VANTS" aria-roledescription="carrusel">

    <div class="art one"><img src="/ui/cartel-escenario.webp" alt="Ilustración del equipo de VANTS entrando a la arena" fetchpriority="high"></div>

    <div class="art two" hidden><img src="/ui/val-camiseta.webp" alt="Camiseta negra de VANTS con detalles rojos"></div>

    <div class="art three" hidden><img src="/ui/masters.webp" alt="Trofeo de VANTS en rojo y plata"></div>

    <div class="wrap stage" aria-live="polite">
    <div class="slide">
    <div class="over flag"><img src="/ui/banderas/ve.svg" alt="">Esports &nbsp;/&nbsp; Venezuela</div>

    <h1 class="heroTitle" data-titulo="Equipo y torneos de VALORANT">Somos <span>VANTS</span></h1><p>Un equipo venezolano de VALORANT. Una comunidad que organiza torneos y abre espacio a nuevos jugadores.</p>

    <div class="actions"><a class="btn" href="#equipo">Conoce al equipo</a><a class="btn glass" href="#torneos"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 3h12v6a6 6 0 0 1-12 0Z M6 5H2q0 7 5 7M18 5h4q0 7-5 7M12 15v5m-5 1h10"/></svg>Ver torneos</a></div>
    <div class="club-meta"><a href="/auth/discord/start?returnTo=%2Fes">Entrar con Discord</a><span data-bloque="cifras" class="club-cifras"></span></div></div>

    <div class="slide" hidden>
    <div class="over">Pruebas de VALORANT</div>
    <h2 class="heroTitle">JUEGA CON<span>VANTS</span></h2><p>Elige tu rol, cuéntanos cuándo juegas y solicita una prueba con el equipo.</p>
    <div class="actions"><a href="#plantilla?prueba" class="btn">Pedir una prueba</a><a class="btn glass" href="#jugadores">Ver jugadores</a></div></div>

    <div class="slide" hidden>
    <div class="over">Counter-Strike 2</div>
    <h2 class="heroTitle">VANTS<span>OPEN CUP</span></h2><p>Preparamos una copa en línea para ocho equipos de Venezuela. La inscripción será gratuita.</p>
    <div class="actions"><a href="#copa" class="btn">Ver la copa</a><a class="btn glass" href="#marcas">Patrocinar</a></div></div>
</div>
    <div class="wrap herofoot">
    <div class="row">
    <div class="pages" aria-label="Elegir destacado">
    <button aria-label="Somos VANTS" aria-pressed="true"></button>
    <button aria-label="Pruebas de VALORANT" aria-pressed="false"></button>
    <button aria-label="Open Cup de CS2" aria-pressed="false"></button></div><span class="num" aria-hidden="true"><b id="position">01</b><span>/ 03</span></span></div>

    <div class="arrows">
    <button class="ico" aria-label="Destacado anterior" id="prev"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>
    <button class="ico" aria-label="Siguiente destacado" id="next"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button></div></div></section>
</div>`;

export const anuncioCopa = `<div class="va-club">
  <aside class="cupStrip" aria-label="Próxima competición">
    <div class="wrap stripGrid">
    <div class="stripMain">
    <div class="stripImg"></div>
    <div class="stripText">
    <div class="over">En preparación</div>
    <h2 class="big">VANTS Open Cup</h2><p>Counter-Strike 2</p></div></div>

    <div class="figures">
    <div class="stat"><b>8 equipos</b><span class="mini">Capacidad</span></div>
    <div class="stat"><b>Gratis</b><span class="mini">Inscripción</span></div>
    <div class="stat"><b>Online</b><span class="mini">Modalidad</span></div></div><a class="btn glass" href="#copa">Ver la copa</a></div></aside>
</div>`;

export const camiseta = `<div class="va-club">
  <section class="wrap story space" id="equipo" data-bloque="prueba"><figure class="shot" aria-label="Camiseta de competición de VANTS"><figcaption class="mini">VANTS &nbsp; / &nbsp; VALORANT</figcaption></figure>

    <div class="copy">
    <div class="over">El equipo</div>
    <h2 class="display">Una camiseta.<br><em>Cinco puestos.</em></h2>
    <p class="desc">En VANTS buscamos jugadores que sepan comunicarse, adaptarse y jugar por el equipo. Conoce los roles de VALORANT y elige el que mejor describa tu forma de jugar.</p>

    <div class="rolebox">
    <div class="roles" role="group" aria-label="Roles del equipo">
    <button aria-pressed="true">Duelista</button>
    <button aria-pressed="false">Iniciador</button>
    <button aria-pressed="false">Controlador</button>
    <button aria-pressed="false">Centinela</button></div>
<p id="roleDesc" aria-live="polite">Abres espacio en la entrada, buscas el primer duelo y marcas el ritmo del ataque.</p></div>

    <div class="actions"><a class="btn" data-solicitar href="#plantilla?prueba">Pedir una prueba</a><a class="btn glass" href="https://discord.gg/7HdrQffZUj" target="_blank" rel="noopener noreferrer"><svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M5 4 9 3l.7 1.7a15 15 0 0 1 4.6 0L15 3l4 1q4 5 4 13l-5 3-1.8-2.7 1.9-1.2Q12 19 6 16l2 1.3L6 20l-5-3Q1 9 5 4Zm3 6a2 2.4 0 1 0 .01 0Zm8 0a2 2.4 0 1 0 .01 0Z"/></svg>Discord</a></div></div></section>
</div>`;

export const patrocinio = `<div class="va-club">
  <section class="join">
    <div class="wrap row between"><div>
    <div class="over">Patrocinio</div>
    <h2 class="display">Tu marca en la copa</h2>
    <p class="desc">Ayúdanos a mantener la entrada gratuita para los equipos.</p></div><a href="#marcas" class="btn light">Explorar patrocinio</a></div></section>
</div>`;

export const cartelCopa = `<div class="va-club">
  <div class="photo">
    <div class="copy">
    <div class="tag">CS2 &nbsp;/&nbsp; En preparación</div>
<h3 class="display">VANTS Open Cup</h3>
    <p class="desc">Ocho equipos, tres rondas y una final al mejor de tres mapas. La fecha se publicará antes de abrir las inscripciones.</p>

    <div class="actions"><a class="btn" href="#copa">Formato y cuadro</a><a class="btn glass" href="#horarios">Proponer horario</a></div>
</div></div>
</div>`;

export const fichaCopa = `<div class="va-club">
  <section id="copa">
    <div class="subhead">
    <div class="art"><img src="/ui/masters.webp" alt=""></div>
    <div class="wrap"><a class="back" href="#torneos"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>Torneos</a>
    <div class="over">Counter-Strike 2 &nbsp;/&nbsp; Venezuela</div>
    <h1 class="display" data-titulo="Open Cup de CS2">VANTS<br><em>Open Cup</em></h1><p>Preparamos esta copa independiente de CS2. La fecha está por confirmar. La inscripción será gratuita y aún no está abierta.</p>
    <div class="actions"><a class="btn" href="#horarios">Proponer horario</a><a class="btn glass" href="#cuadro">Ver cuadro</a><a class="inlineL" href="#marcas">Patrocinar</a></div></div></div>

    <div class="wrap content">
    <div class="key">
    <div class="stat"><b>8 equipos</b><span class="mini">Capacidad</span></div>
    <div class="stat"><b>5 titulares</b><span class="mini">Por equipo</span></div>
    <div class="stat"><b>En línea</b><span class="mini">Modalidad</span></div>
    <div class="stat"><b>Por confirmar</b><span class="mini">Fecha y hora</span></div></div>
<div id="horarios">
    <div class="over">Consulta de capitanes &nbsp;/&nbsp; CS2</div>
    <h2 class="display">¿Cuándo juega <em>tu equipo?</em></h2>
    <p class="desc">Queremos elegir un horario que funcione para los equipos de Venezuela. El capitán puede preparar una respuesta para Discord. Las inscripciones siguen cerradas.</p>

    <div class="composer"><div>
    <div class="formgrid">

    <label class="full">¿Ya tienen cinco titulares?<select id="squad"><option value="">Elige una opción</option><option>Cinco titulares</option><option>Faltan jugadores</option></select></label>

    <label>Día preferido<select id="matchday"><option value="">Elige el día</option><option>Lunes</option><option>Martes</option><option>Miércoles</option><option>Jueves</option><option>Viernes</option><option>Sábado</option><option>Domingo</option></select></label>

    <label>Hora de Caracas<input type="time" id="matchtime" step="60"></label>

    <label class="full">¿Dónde viste la consulta?<select id="channel"><option value="">Elige el canal</option><option>Discord</option><option>Instagram</option><option>X</option><option>Comunidades</option><option>Referidos</option><option>Otro o sin dato</option></select></label>
</div></div>

    <div class="draftArea"><span class="mini">Tu respuesta para Discord</span><p id="answer" aria-live="polite">Elige la plantilla, el día, la hora y el canal para preparar tu mensaje.</p>
    <div class="actions">
    <button class="btn" id="copytime" disabled>Copiar respuesta</button><a class="btn glass" href="https://discord.gg/7HdrQffZUj" target="_blank" rel="noopener noreferrer">Abrir Discord</a></div><div id="copiedTime" class="announce" role="status"></div>
    <p class="notice">Cuando se publique la consulta en VANTS Creators, pega tu respuesta en el hilo de la Open Cup. Basta una por equipo. Esta página no guarda ni envía datos.</p></div>
</div></div>
    <div class="info"><div>
    <h2 class="big">El camino a la final</h2>
    <p class="desc">Proponemos eliminación directa. Cada cruce de cuartos y semifinales se decide en un mapa. Para llevarse la final hay que ganar dos de tres mapas.</p></div>
<div>
    <h2 class="big">Antes de inscribirte</h2>
    <p class="desc">Reúne a tus cinco titulares y elige un capitán. VANTS anunciará la fecha, los servidores, el reglamento y los requisitos antes del registro. Aún no hay premios confirmados. El torneo está sujeto a licencia y no está afiliado a Valve.</p></div></div>

    <div class="details" id="cuadro">
    <h2 class="big">Cuadro de la copa</h2>
    <p class="muted">El sorteo se hará cuando estén confirmados los ocho equipos.</p><div id="draw" class="draw"></div></div>

    <div class="miniCard"><div><h3>Entérate de la apertura</h3><p>Sigue el anuncio de la fecha y las inscripciones en el Discord de VANTS.</p></div><a class="btn" href="https://discord.gg/7HdrQffZUj" target="_blank" rel="noopener noreferrer"><svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M5 4 9 3l.7 1.7a15 15 0 0 1 4.6 0L15 3l4 1q4 5 4 13l-5 3-1.8-2.7 1.9-1.2Q12 19 6 16l2 1.3L6 20l-5-3Q1 9 5 4Zm3 6a2 2.4 0 1 0 .01 0Zm8 0a2 2.4 0 1 0 .01 0Z"/></svg>Unirme al Discord</a></div></div></section>
</div>`;

export const oferta = `<div class="va-club">
  <section id="marcas">
    <div class="subhead">
    <div class="art"><img src="/ui/core.webp" alt=""></div>
    <div class="wrap"><a href="#inicio" class="back"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>Inicio</a>
    <div class="over">VANTS &nbsp;/&nbsp; Para marcas</div>
    <h1 class="display" data-titulo="Patrocina la Open Cup">Patrocina la<br><em>Open Cup</em></h1><p>Con tu apoyo, ocho equipos de Venezuela podrán competir gratis en nuestra copa de Counter-Strike 2.</p>
    <div class="actions"><a class="btn" href="#propuesta">Ver paquetes</a><a class="btn glass" href="#consulta"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M14 3H5v18h14V8Zm0 0v6h5M9 13h6M9 17h4"/></svg>Preparar propuesta</a></div></div></div>

    <div class="wrap content" id="propuesta"><div id="headOffers">
    <div class="over">Patrocinio por una edición</div>
    <h2 class="big packsTitle">Elige tu participación</h2>
    <p class="desc">Estos paquetes son para la Open Cup de CS2 y se contratan por separado de los niveles generales de VANTS.</p></div>

    <div class="chooser" role="group" aria-label="Paquetes de la Open Cup">

    <button type="button" data-pkg="web" aria-pressed="false"><b>Web</b><span>US$100</span></button>

    <button type="button" data-pkg="copa" aria-pressed="true"><b>Copa</b><span>US$250</span></button>

    <button type="button" data-pkg="campana" aria-pressed="false"><b>Campaña</b><span>US$500</span></button></div>
    <div class="info"><div>
    <div class="price"><strong id="amount" aria-live="polite">US$250</strong><span class="mini">Por una edición</span></div>
    <h2 class="big" id="packageName"></h2>
    <p class="desc" id="benefit"></p>
    <p class="desc">Premios, retransmisión y publicidad pagada se cotizan aparte.</p>
    <div class="actions noPrint" style="margin-top:20px">
    <button class="btn glass" id="print"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 8V3h12v5M6 18H3V8h18v10h-3M6 14h12v7H6zM17 11h1"/></svg>Imprimir o guardar PDF</button></div></div>
<ol class="steps" id="features"></ol></div><div id="consulta">
    <h2 class="big">Hablemos de tu campaña</h2>

    <div class="composer"><div>
    <div class="formgrid">
    <label>Objetivo de tu marca<select id="purpose"><option>Dar a conocer la marca</option><option>Atraer visitas al catálogo</option><option>Promocionar un producto</option><option>Apoyar la competición local</option></select></label>

    <label>Página de destino (opcional)<input type="url" id="destination" inputmode="url" placeholder="https://tumarca.com" maxlength="200" autocomplete="off"></label></div>
    <p class="notice">El enlace debe ser público. Puedes dejarlo para más adelante.</p></div>

    <div class="draftArea"><span class="mini">Tu propuesta</span><p id="brief" aria-live="polite"></p>
    <div class="actions">
    <button class="btn" id="copybrief">Copiar propuesta</button><a class="btn glass" id="abrirMarca" href="/marcas#contacto">Abrir formulario</a></div><div id="copiedBrand" class="announce" role="status"></div>
    <p class="notice">Al abrir el formulario, revisa tu propuesta y añade tus datos de contacto. Si el texto no aparece, puedes copiarlo aquí. Solo se envía al pulsar «Enviar propuesta».</p></div></div>

    <p class="notice">La fecha, el pago y el uso del logotipo se confirman por escrito. Los precios propuestos no incluyen exclusividad. La copa está sujeta a licencia y confirmación de fecha. <a href="#copa">Conocer la copa</a></p></div>
    <p class="printContact" hidden>https://vants.cc/marcas#contacto · Elige «Patrocinio», deja el nivel en «Aún no lo sé» e indica «Open Cup CS2» y tu paquete.<br>Torneo independiente sujeto a licencia y confirmación de la fecha. Sin afiliación con Valve.</p></div></section>
</div>`;

export function activarClub(page) {
  const carrusel = page.querySelector('#va-portada');
  if (carrusel) {
    const paginas = [...carrusel.querySelectorAll('.pages button')];
    const fondos = carrusel.querySelectorAll('.art');
    const textos = carrusel.querySelectorAll('.slide');
    let actual = 0;
    function ver(n) {
      actual = (n + paginas.length) % paginas.length;
      paginas.forEach((boton, i) => {
        fondos[i].hidden = textos[i].hidden = i !== actual;
        boton.setAttribute('aria-pressed', String(i === actual));
      });
      carrusel.querySelector('#position').textContent = String(actual + 1).padStart(2, '0');
    }
    paginas.forEach((boton, i) => boton.onclick = () => ver(i));
    carrusel.querySelector('#prev').onclick = () => ver(actual - 1);
    carrusel.querySelector('#next').onclick = () => ver(actual + 1);
    let inicio;
    carrusel.addEventListener('touchstart', e => { inicio = e.touches[0]; }, { passive: true });
    carrusel.addEventListener('touchend', e => {
      if (!inicio) return;
      const fin = e.changedTouches[0], dx = fin.clientX - inicio.clientX;
      if (Math.abs(dx) > 68 && Math.abs(fin.clientY - inicio.clientY) < 35) ver(actual + (dx < 0 ? 1 : -1));
      inicio = null;
    }, { passive: true });
  }

  const equipo = page.querySelector('#equipo');
  const puestos = [...equipo.querySelectorAll('.roles button')];
  const descripcion = equipo.querySelector('#roleDesc');
  const textos = [
    descripcion.textContent,
    'Buscas información, despejas posiciones y preparas la entrada para que el equipo avance junto.',
    'Controlas las líneas de visión. Coordinas los humos y ajustas los tiempos de ataque y defensa.',
    'Proteges la retaguardia, aseguras tu zona y avisas cuando el rival intenta ganar terreno.',
  ];
  puestos.forEach((boton, i) => {
    boton.onclick = () => {
      puestos.forEach(p => p.setAttribute('aria-pressed', String(p === boton)));
      descripcion.textContent = textos[i];
      equipo.querySelector('[data-solicitar]').href = '#plantilla?prueba&puesto=' + boton.textContent.toLowerCase();
    };
  });
}

const PAQUETES = {
web:{title:'Web',amount:100,desc:'Tu marca estará en la página de la copa. Elige un destino para el enlace y conoce cuántos clics recibió durante la campaña.',items: [
    ['Página de la copa','Tu logotipo y un enlace identificable al sitio de tu marca.'],
    ['Informe','Durante los siete días posteriores a la final recibirás una captura de la ubicación, los clics registrados y el número de equipos que jugaron.']]},
copa:{title:'Copa',amount:250,desc:'Acompaña a los equipos desde la convocatoria hasta la final. Tu patrocinio ayuda a cubrir la gestión de la copa y a mantener la inscripción gratuita.',items: [
    ['Convocatoria','Logotipo y enlace en la página de la copa, más una pieza de anuncio en Discord.'],
    ['Competición','Tu marca aparece en el cuadro y en la pieza que presenta al campeón en Discord.'],
    ['Informe','En los siete días posteriores a la final recibirás las piezas, los clics del enlace y el número de equipos que jugaron.']]},
campana:{title:'Campaña',amount:500,desc:'Suma a la cobertura de la copa una guía útil para la comunidad y contenido para las redes de tu marca. Acordamos el tema antes de producir las piezas.',items: [
    ['Todo el paquete Copa','Logotipo, enlace, cuadro y piezas de anuncio y del campeón en Discord.'],
    ['Contenido adicional','Una guía breve en español para Discord y tres imágenes verticales para tus redes sociales.'],
    ['Informe','En los siete días posteriores a la final recibirás las piezas, los clics del enlace y el número de equipos que jugaron.']]}};

function copiar(boton, texto, aviso) {
  boton.onclick = async () => {
    try {
      await navigator.clipboard.writeText(texto.textContent);
      aviso.textContent = 'Texto copiado. Puedes pegarlo cuando quieras.';
    } catch {
      const rango = document.createRange();
      rango.selectNodeContents(texto);
      const seleccion = window.getSelection();
      seleccion.removeAllRanges();
      seleccion.addRange(rango);
      aviso.textContent = 'Texto seleccionado. Usa la opción Copiar de tu dispositivo.';
    }
  };
}

function prepararCopa(raiz) {
  const el = id => raiz.querySelector('#' + id);
  const nodo = (tipo, texto, clase) => {
    const elemento = document.createElement(tipo);
    elemento.className = clase;
    elemento.textContent = texto;
    return elemento;
  };
  for (const [nombre, n, letra, anterior] of [['Cuartos', 4, 'C', ''], ['Semifinales', 2, 'S', 'C'], ['Final', 1, 'F', 'S']]) {
    const columna = nodo('div', '', 'round');
    const cruces = nodo('div', '', 'gameList');
    columna.append(nodo('div', nombre + (n === 1 ? ' · BO3' : ' · BO1'), 'mini'), cruces);
    for (let i = 0; i < n; i++) {
      const cruce = nodo('div', '', 'match');
      for (const j of [1, 2]) {
        const lado = nodo('div', anterior ? 'Ganador ' + anterior + (i * 2 + j) : 'Por definir', '');
        lado.append(nodo('b', j === 1 ? letra + (i + 1) : '–', ''));
        cruce.append(lado);
      }
      cruces.append(cruce);
    }
    el('draw').append(columna);
  }

  const campos = ['squad', 'matchday', 'matchtime', 'channel'].map(el);
  function respuesta() {
    const [grupo, dia, hora, medio] = campos.map(c => c.value);
    const completo = grupo && dia && hora && medio;
    el('copytime').disabled = !completo;
    el('copiedTime').textContent = '';
    el('answer').textContent = completo
      ? 'Open Cup CS2 · ' + grupo + ' · ' + dia + ' · ' + hora + ' (Caracas) · ' + medio
      : 'Elige la plantilla, el día, la hora y el canal para preparar tu mensaje.';
  }
  campos.forEach(c => c.oninput = c.onchange = respuesta);
  copiar(el('copytime'), el('answer'), el('copiedTime'));
}

function enlace(valor) {
  const texto = valor.trim();
  if (!texto) return '';
  try {
    const url = new URL(/^[a-z]+:/i.test(texto) ? texto : 'https://' + texto);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || !url.hostname.includes('.') || /\s/.test(texto)) return null;
    return url.href;
  } catch { return null; }
}

function prepararMarca(raiz) {
  const el = id => raiz.querySelector('#' + id);
  const botones = [...raiz.querySelectorAll('[data-pkg]')];
  let paquete;
  function propuesta() {
    const destino = enlace(el('destination').value);
    el('copybrief').disabled = destino === null;
    el('destination').setAttribute('aria-invalid', String(destino === null));
    el('copiedBrand').textContent = destino === null ? 'Revisa la dirección o deja el enlace en blanco.' : '';
    el('brief').textContent = 'Open Cup CS2 · Paquete ' + paquete.title + ' (US$' + paquete.amount + ' por una edición).\n'
      + 'Objetivo de la campaña: ' + el('purpose').value.toLowerCase() + '.' + (destino ? '\nEnlace: ' + destino : '')
      + '\n¿Podemos revisar la fecha y las condiciones del patrocinio?';
  }
  function elegir(clave) {
    paquete = PAQUETES[clave];
    for (const b of botones) b.setAttribute('aria-pressed', String(b.dataset.pkg === clave));
    el('amount').textContent = 'US$' + paquete.amount;
    el('packageName').textContent = 'Open Cup · Paquete ' + paquete.title;
    el('benefit').textContent = paquete.desc;
    el('features').replaceChildren(...paquete.items.map(([titulo, texto]) => {
      const li = document.createElement('li');
      const t = document.createElement('strong');
      t.textContent = titulo;
      li.append(t, texto);
      return li;
    }));
    propuesta();
  }
  botones.forEach(b => b.onclick = () => elegir(b.dataset.pkg));
  el('purpose').onchange = el('destination').oninput = propuesta;
  el('print').onclick = () => window.print();
  copiar(el('copybrief'), el('brief'), el('copiedBrand'));
  el('abrirMarca').onclick = evento => {
    if (el('copybrief').disabled) {
      evento.preventDefault();
      el('destination').focus();
      return;
    }
    // Solo al abrir el formulario. La propuesta se revisa y envía allí a mano.
    if (evento.ctrlKey || evento.metaKey || evento.shiftKey) return;
    try {
      sessionStorage.setItem('vants:open-cup:borrador', JSON.stringify({ fecha: Date.now(), texto: el('brief').textContent }));
    } catch { /* Si el navegador bloquea el almacenamiento sigue disponible Copiar propuesta. */ }
  };
  elegir('copa');
}

export function seccionClub(ruta) {
  if (['marcas', 'propuesta', 'consulta'].includes(ruta)) return 'marcas';
  if (['copa', 'horarios', 'cuadro'].includes(ruta)) return 'copa';
  return '';
}

export function abrirClub(page, seccion, ruta) {
  const patrocinar = seccion === 'marcas';
  page.innerHTML = '<div class="va-lleno">' + (patrocinar ? oferta : fichaCopa) + '</div>';
  if (patrocinar) prepararMarca(page);
  else prepararCopa(page);
  if (seccion !== ruta) enfocarClub(page, ruta);
}

export function enfocarClub(page, ruta) {
  const bloque = page.querySelector('#' + ruta);
  if (!bloque) return;
  bloque.scrollIntoView({ block: 'start' });
  const titulo = bloque.querySelector('h1,h2');
  if (titulo) {
    titulo.tabIndex = -1;
    titulo.focus({ preventScroll: true });
  }
}
