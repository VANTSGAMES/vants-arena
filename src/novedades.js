// GET /api/arena/novedades — lo nuevo en VANTS para la Arena, de más reciente a más antiguo:
// - Mejoras de la web nueva: MEJORAS, aquí abajo. Cada cambio que se lanza a vants.cc y se nota en la
//   web añade aquí su entrada, con la fecha en que llegó a producción (la del PR fusionado).
// - Anuncios que publica VANTS: /api/articles de vants-integraciones (los guarda en
//   pt_articulos). Sin los de demostración ni el autor.
// - Torneos próximos y en curso: /api/tournaments (src/torneos.js), por su fecha de inicio.
// - Eventos de la comunidad: /eventos?todos=1 de vants-integraciones (src/recompensas.js), por su fecha de inicio.
// Cada fuente puede fallar sola: `fuentes` dice cuál falló y entonces la respuesta no se guarda en caché.
// GET /api/arena/novedades/<slug> — un anuncio entero (/api/articles/<slug>), sin el autor.
// No se pasan cookies, cabeceras ni parámetros del cliente. Nada de logros ni insignias antiguos.
import { json } from "./http.js";
import { MARCA } from "./tickets.js";
import { leerEventos } from "./recompensas.js";
import { leerLista } from "./torneos.js";

const MEJORAS = [
  {
    id: "mejora-donde-jugar-vants",
    fecha: "2027-01-02T04:52:00Z",
    titulo: "Dónde jugar en VANTS",
    resumen: "Desde Dónde jugar puedes ver los torneos por equipos o crear una copa 1v1 de CS2 o VALORANT sin salir de VANTS.",
    enlace: "#plataformas",
    arte: "arena",
  },
  {
    id: "mejora-casa-valorant",
    fecha: "2027-01-01T02:18:00Z",
    titulo: "VANTS, tu casa para jugar VALORANT",
    resumen: "Portada nueva con tu rango, la plantilla de la comunidad y la Sala 5v5: equipos parejos, mapas por turnos y un cartel para compartir. Y puedes pedir una prueba para jugar con VANTS. Lo de CS2 sigue en su sitio.",
    enlace: "#inicio",
    arte: "arena",
  },
  {
    id: "mejora-conexiones-sin-contradiccion",
    fecha: "2027-01-01T01:30:00Z",
    titulo: "Steam dice su estado una sola vez",
    resumen: "En Conexiones ya no sale «Pendiente de conexión» si tienes Steam vinculado. Ese texto no tenía que ver con tu cuenta: no tienes que hacer nada.",
    enlace: "#configuracion/conexiones",
    arte: "core",
  },
  {
    id: "mejora-opciones-conexiones",
    fecha: "2026-12-31T23:35:00Z",
    titulo: "Tus cuentas, juntas en Opciones",
    resumen: "Perfil, Conexiones, Preferencias, Plan y Seguridad en un solo sitio. En Conexiones ves qué cuentas tienes vinculadas y cuáles puedes añadir. Riot Games, próximamente.",
    enlace: "#configuracion/conexiones",
    arte: "core",
  },
  {
    id: "mejora-cuadro-en-movimiento",
    fecha: "2026-12-31T09:20:00Z",
    titulo: "«Arma tu torneo» cobra vida",
    resumen: "Una luz roja recorre cada cruce ganado y la V presenta al campeón. En el móvil, el cuadro de 32 jugadores se lee y se toca mejor.",
    enlace: "#inicio",
    arte: "arena",
  },
  {
    id: "mejora-identidad-propia",
    fecha: "2026-12-31T07:55:00Z",
    titulo: "VANTS estrena su propia imagen",
    resumen: "Portada con el estadio en movimiento y «Arma tu torneo»: dibuja el cuadro, pruébalo y créalo. La búsqueda de partidas sueltas se retira; «Dónde jugar» te dice qué puedes hacer ahora.",
    enlace: "#inicio",
    arte: "arena",
  },
  {
    id: "mejora-copas-comunidad",
    fecha: "2026-12-27T19:30:00Z",
    titulo: "Crea tu torneo y gana créditos jugando",
    resumen: "Crea un torneo 1v1 de CS2 o VALORANT. Las partidas confirmadas y los torneos dan créditos. El bono diario se ha retirado y conservas tu saldo.",
    enlace: "#torneos",
    arte: "crown",
  },
  {
    id: "mejora-fichas-comunidad",
    fecha: "2026-12-27T18:50:00Z",
    titulo: "Tu perfil de VALORANT antes de registrarte",
    resumen: "Abre tu ficha desde el ranking. Al entrar con Discord o vincularlo a tu cuenta de VANTS, la misma dirección lleva a tu perfil con tu rango.",
    enlace: "#ranking?valorant",
    arte: "player",
  },
  {
    id: "mejora-ranking-valorant-discord",
    fecha: "2026-12-27T18:33:00Z",
    titulo: "El ranking de VALORANT, con todo el Discord",
    resumen: "Salen todos los miembros del Discord de VANTS que tienen rol de rango, también los que aún no tienen cuenta en la web.",
    enlace: "#ranking?valorant",
    arte: "crown",
  },
  {
    id: "mejora-tarjetas-valorant",
    fecha: "2026-12-27T18:29:00Z",
    titulo: "Tarjetas de jugador en el ranking de VALORANT",
    resumen: "Pasa el cursor sobre la fila de un jugador para ver su tarjeta de VANTS. También puedes abrir su perfil con un clic o un toque.",
    enlace: "#ranking?valorant",
    arte: "player",
  },
  {
    id: "mejora-partidas-acuerdo",
    fecha: "2026-12-27T05:17:00Z",
    titulo: "Tu modo de CS2 y un resultado entre dos equipos",
    resumen: "Elige 1v1, 2v2 o 5v5 en Inicio. La cola busca rivales de nivel parecido. Al terminar, un equipo propone el resultado y el otro lo confirma o lo impugna.",
    enlace: "#cs2/play",
    arte: "duo",
  },
  {
    id: "mejora-rachas-rivales",
    fecha: "2026-12-27T05:16:00Z",
    titulo: "Rivales, rachas y campeones en el ranking",
    resumen: "Consulta las partidas recientes en Inicio y el salón de la fama en Ranking. Si la partida empieza entre las 18:00 y las 20:00 de Venezuela, la victoria vale 6 puntos.",
    enlace: "#ranking?rachas",
    arte: "crown",
  },
  {
    id: "mejora-tickets",
    fecha: "2026-12-27T05:15:00Z",
    titulo: "Elige tu número en los sorteos con tickets",
    resumen: "En los sorteos que habiliten tickets podrás reservar un número gratis por cuenta. Cuando termine el plazo, consulta el número ganador en Historial.",
    enlace: "#recompensas",
    arte: "store",
  },
  {
    id: "mejora-logros-perfil",
    fecha: "2026-12-27T04:37:00Z",
    titulo: "Tus logros a primera vista",
    resumen: "La pestaña Logros abre directamente tus insignias y las metas que tienes más cerca. Tu rango y tu nivel siguen en el resumen del perfil.",
    enlace: "#perfil/logros",
    arte: "crown",
  },
  {
    id: "mejora-rango-vants",
    fecha: "2026-12-26T16:18:00Z",
    titulo: "Tu rango VANTS en el perfil",
    resumen: "Cada victoria cuenta para tu rango VANTS y cada partida terminada suma un nivel. Consulta ambos en el resumen de tu perfil.",
    enlace: "#perfil",
    arte: "crown",
  },
  {
    id: "mejora-guia",
    fecha: "2026-12-25T00:37:00Z",
    titulo: "Una guía con todo lo que puedes hacer",
    resumen: "Los primeros pasos, con lo que te falta por conectar, cómo salen tus clips y todas las secciones de VANTS en una página.",
    enlace: "#guia",
    arte: "core",
  },
  {
    id: "mejora-youtube-allstar",
    fecha: "2026-12-25T00:17:00Z",
    titulo: "Conecta YouTube y Allstar desde la web",
    resumen: "Los dos están en tus cuentas vinculadas, con su botón para desconectarlos. Para que tus clips de Allstar salgan en VANTS, ahora hay que conectarlo.",
    enlace: "#configuracion/conexiones",
    arte: "core",
  },
  {
    id: "mejora-adios-web-anterior",
    fecha: "2026-12-24T12:00:00Z",
    titulo: "Los enlaces antiguos de clips y tienda abren la web nueva",
    resumen: "Los de clips llevan a Highlights y los de la tienda, a Planes. Si una dirección no existe, te lo decimos y te llevamos al inicio.",
    enlace: "#inicio",
    arte: "core",
  },
  {
    id: "mejora-menu-movil",
    fecha: "2026-12-24T12:00:00Z",
    titulo: "El móvil estrena barra y menú",
    resumen: "Abajo tienes Inicio, Torneos, Highlights y Ranking, y en «Menú», el buscador y todo lo demás. La billetera abre tus créditos, y se van la tienda y el carrito, que eran de muestra.",
    enlace: "#perfil?movimientos",
    arte: "core",
  },
  {
    id: "mejora-fortnite",
    fecha: "2026-12-24T03:57:00Z",
    titulo: "Tu rango de Fortnite, en tu perfil",
    resumen: "Vincula Epic Games y en el Resumen de tu perfil salen tu rango de la temporada en cada modo y tus estadísticas: victorias, partidas, K/D y bajas.",
    enlace: "#perfil/resumen",
    arte: "arena",
  },
  {
    id: "mejora-nombre-unico",
    fecha: "2026-12-24T02:47:00Z",
    titulo: "Tu nombre es solo tuyo",
    resumen: "Nadie más puede ponerse el nombre que ya usas, ni con otras mayúsculas. Y cada cuenta tiene su propio perfil, aunque se entre desde el mismo ordenador.",
    enlace: "#configuracion",
    arte: "team",
  },
  {
    id: "mejora-perfil-nuevo",
    fecha: "2026-12-24T02:05:00Z",
    titulo: "Tu perfil, nuevo por dentro y por fuera",
    resumen: "Abre al momento y enseña tu forma reciente, tus mapas con lo que ganas en cada uno, tus logros más raros y tus amigos. El historial tiene filtros y páginas.",
    enlace: "#perfil",
    arte: "core",
  },
  {
    id: "mejora-clips-allstar",
    fecha: "2026-12-23T10:26:00Z",
    titulo: "Conecta Allstar y elige qué clips enseñas",
    resumen: "En Conexiones ves qué te falta para traer a VANTS tus clips de CS2 de Allstar, y en «Tus clips» los buscas y ocultas los que quieras. Highlights estrena filtros y el nombre de cada jugador.",
    enlace: "#cs2/clips/manage",
    arte: "player",
  },
  {
    id: "mejora-pedir-clips",
    fecha: "2026-12-23T05:45:00Z",
    titulo: "Pide el clip de tus partidas de CS2",
    resumen: "Pega el enlace de una partida de Steam y Allstar hace el vídeo de tu mejor jugada. Tienes 3 clips a la semana con PRO y 6 con CREATOR.",
    enlace: "#cs2/clips/manage",
    arte: "player",
  },
  {
    id: "mejora-tus-clips",
    fecha: "2026-12-23T04:55:00Z",
    titulo: "Highlights estrena «Tus clips», sin subir vídeos",
    resumen: "Quitamos «Subir vídeo», que solo guardaba el archivo en tu navegador. Si guardaste alguno, entra en «Tus clips» para descargarlo o borrarlo.",
    enlace: "#cs2/clips/manage",
    arte: "player",
  },
  {
    id: "mejora-comprar-planes",
    fecha: "2026-12-23T04:10:00Z",
    titulo: "Elige tu plan: Gratis, PRO o CREATOR",
    resumen: "Quédate con Gratis o compra VANTS PRO o VANTS CREATOR, al mes o al año. Pagas en la página segura de Stripe y tu plan se activa solo en tu cuenta.",
    enlace: "#planes",
    arte: "store",
  },
  {
    id: "mejora-planes",
    fecha: "2026-12-23T01:10:00Z",
    titulo: "Planes: compara lo que te da cada uno",
    resumen: "Compara Gratis, VANTS PRO y VANTS CREATOR con lo que dan hoy en la web, mira cuál tienes y revisa tus compras en Plan y pagos.",
    enlace: "#planes",
    arte: "store",
  },
  {
    id: "mejora-allstar",
    fecha: "2026-12-22T23:30:00Z",
    titulo: "Las mejores jugadas de CS2, ahora en Highlights",
    resumen: "Highlights estrena clips creados con Allstar: la mejor jugada de una partida de CS2 convertida en vídeo. Pulsa «Ver aquí» para verla sin salir de VANTS y compártela con su enlace.",
    enlace: "#cs2/clips",
    arte: "player",
  },
  {
    id: "mejora-premios",
    fecha: "2026-12-22T23:18:00Z",
    titulo: "La carrera de la semana ya da créditos VANTS",
    resumen: "Cada lunes, los tres primeros se llevan 15, 10 y 5 créditos. Se abonan solos: basta con haber jugado contra tres rivales distintos durante la semana.",
    enlace: "#ranking?semana",
    arte: "crown",
  },
  {
    id: "mejora-invitar",
    fecha: "2026-12-22T22:55:00Z",
    titulo: "Invita a tus amigos a la sala con un clic",
    resumen: "En Jugar, pulsa Invitar y elige a tus amigos: les llega un mensaje privado con un botón para entrar directamente en tu sala.",
    enlace: "#cs2/play",
    arte: "team",
  },
  {
    id: "mejora-carrera",
    fecha: "2026-12-22T22:45:00Z",
    titulo: "Carrera de la semana: tus partidas en VANTS ya suman puntos",
    resumen: "Cada partida que juegas y apuntas suma: 1 punto por jugar y 3 por ganar. Mira quién va delante en Inicio y en las tablas del día y de la semana del Ranking. El lunes se empieza de cero.",
    enlace: "#ranking?semana",
    arte: "crown",
  },
  {
    id: "mejora-amigos",
    fecha: "2026-12-22T22:38:00Z",
    titulo: "Amigos, seguidores, mensajes privados y un buscador de verdad",
    resumen: "Pasa el ratón por el nombre de un jugador para ver su tarjeta, seguirle o agregarle. Con tus amigos puedes hablar en privado, y el buscador (Ctrl K) ya encuentra jugadores, equipos y torneos.",
    enlace: "#ranking",
    arte: "duo",
  },
  {
    id: "mejora-chat",
    fecha: "2026-12-22T22:20:00Z",
    titulo: "Chat global y chat de tu equipo, en directo",
    resumen: "Desde la columna derecha: el globo es el chat de toda la comunidad y el escudo, el de tu equipo, con imágenes y quién está conectado. Puedes denunciar mensajes y bloquear jugadores.",
    enlace: "#inicio",
    arte: "team",
  },
  {
    id: "mejora-perfil-publico",
    fecha: "2026-12-22T13:20:00Z",
    titulo: "Tu perfil público, con portada, dirección propia y tu canal",
    resumen: "Cada jugador tiene su página en vants.cc/u/su-nombre: portada, frase, país, redes, partidas, mapas, clips y logros. En Configuración eliges la dirección y la portada, o lo ocultas.",
    enlace: "#configuracion",
    arte: "player",
  },
  {
    id: "mejora-logros",
    fecha: "2026-12-22T12:53:00Z",
    titulo: "Logros: más de cien metas que ya cuentan lo que juegas",
    resumen: "Abre Logros en tu perfil: tus insignias por rareza, lo que te falta para el siguiente nivel y unos cuantos secretos. Cuenta lo que juegas en VANTS y, si la vinculas, en tu cuenta de FACEIT.",
    enlace: "#perfil/logros",
    arte: "crown",
  },
  {
    id: "mejora-difusion",
    fecha: "2026-12-22T11:59:00Z",
    titulo: "Tu directo, con marcador en OBS y sus partidas contadas",
    resumen: "Abre una difusión desde la columna de la derecha cuando emitas en Twitch o Kick: pon en OBS tu ELO, tu nivel y tu racha, o el cuadro de tu torneo, y mira después cómo fue.",
    enlace: "#configuracion/conexiones",
    arte: "live",
  },
  {
    id: "mejora-ficha-torneo",
    fecha: "2026-12-22T08:50:00Z",
    titulo: "Cada torneo, con su cuadro y su inscripción, dentro de la web nueva",
    resumen: "Abre un torneo para ver sus datos, los equipos confirmados, el cuadro y los partidos, e inscribe a tu equipo.",
    enlace: "#torneos",
    arte: "venue",
  },
  {
    id: "mejora-soporte",
    fecha: "2026-12-22T08:30:00Z",
    titulo: "Soporte, VANTS PC y los textos legales, en la web nueva",
    resumen: "Envía una consulta al equipo de VANTS y mira en qué estado está. VANTS PC, Riot, Marcas, los términos y la privacidad también tienen página nueva.",
    enlace: "#soporte",
    arte: "team",
  },
  {
    id: "mejora-canje",
    fecha: "2026-12-22T08:15:00Z",
    titulo: "Canjea tus códigos VANTS en Recompensas",
    resumen: "Mete un código VANTS sin salir de la web y sus créditos se suman a tu saldo al momento.",
    enlace: "#recompensas?codigo",
    arte: "store",
  },
  {
    id: "mejora-sesion-recargas",
    fecha: "2026-12-22T08:05:00Z",
    titulo: "Recargar la página ya no cierra tu sesión",
    resumen: "Si recargabas o cambiabas de página mientras VANTS se abría, podía cerrarse tu sesión en todos tus dispositivos. Ya no pasa.",
    enlace: "#inicio",
    arte: "core",
  },
  {
    id: "mejora-configuracion",
    fecha: "2026-12-22T07:55:00Z",
    titulo: "Tu nombre, tu foto y tus cuentas, desde Configuración",
    resumen: "Cambia tu nombre de jugador y tu foto, pon tus redes, vincula o desconecta tus cuentas de juego y elige qué canal vigila VANTS cuando emites.",
    enlace: "#configuracion",
    arte: "player",
  },
  {
    id: "mejora-mis-equipos",
    fecha: "2026-12-22T07:21:00Z",
    titulo: "Crea y lleva tu equipo sin salir de Arena",
    resumen: "Crea tu equipo, invita con un código o un enlace, ponle logo y decide quién sigue en la plantilla, todo desde Equipos. Y tu perfil ya enseña tus créditos y tus equipos al momento.",
    enlace: "#equipos?mios",
    arte: "team",
  },
  {
    id: "mejora-direcciones",
    fecha: "2026-12-22T07:00:00Z",
    titulo: "Los enlaces de siempre ya abren la web nueva",
    resumen: "Si tenías guardada la página de torneos, del ranking, de los equipos o de las noticias, ahora te lleva directo a su sección nueva.",
    enlace: "#inicio",
    arte: "arena",
  },
  {
    id: "mejora-jugar-cola",
    fecha: "2026-12-22T01:39:00Z",
    titulo: "Jugar ya busca partida de verdad",
    resumen: "Invita a tus amigos con un enlace, elige 1v1, 2v2 o 5v5 y región, y la cola de VANTS forma los equipos con mapa. Al acabar, apuntáis el resultado.",
    enlace: "#cs2/play",
    arte: "vs",
  },
  {
    id: "mejora-perfil-portada",
    fecha: "2026-12-22T00:45:00Z",
    titulo: "Un perfil nuevo, con portada y tu año en VANTS",
    resumen: "Mi perfil estrena portada con tu foto y tus conexiones, tus mejores jugadas, tu sello de juego, tu actividad del año, tus créditos y tus equipos.",
    enlace: "#perfil",
    arte: "venue",
  },
  {
    id: "mejora-perfil",
    fecha: "2026-12-22T00:13:00Z",
    titulo: "Tu perfil, dentro de Arena",
    resumen: "Perfil y Ver movimientos ya no te sacan de la web: tus créditos, tu racha, tus últimos movimientos y tus equipos están en Mi perfil.",
    enlace: "#perfil",
    arte: "player",
  },
  {
    id: "mejora-novedades",
    fecha: "2026-12-21T23:29:00Z",
    titulo: "Todas las novedades de VANTS en un solo sitio",
    resumen: "Las mejoras de la web, los anuncios de VANTS, los torneos y los eventos de la comunidad, ordenados por meses.",
    enlace: "#novedades",
    arte: "core",
  },
  {
    id: "mejora-recompensas",
    fecha: "2026-12-21T23:05:52Z",
    titulo: "Recompensas con tus créditos de verdad",
    resumen: "Consulta los créditos que dan las partidas y los torneos y revisa el historial de tu cuenta.",
    enlace: "#recompensas",
    arte: "store",
  },
  {
    id: "mejora-highlights",
    fecha: "2026-12-21T08:39:52Z",
    titulo: "Highlights de la comunidad, uno por pantalla",
    resumen: "Los clips que sube la comunidad y los últimos vídeos del YouTube de VANTS, con enlace para compartir y atajos de teclado.",
    enlace: "#cs2/clips",
    arte: "live",
  },
  {
    id: "mejora-equipos",
    fecha: "2026-12-21T08:02:39Z",
    titulo: "Equipos con su plantilla y su nivel de FACEIT",
    resumen: "Cada equipo enseña sus jugadores, sus países y su nivel. Con tu cuenta ves también los equipos en los que juegas.",
    enlace: "#equipos",
    arte: "team",
  },
  {
    id: "mejora-inicio",
    fecha: "2026-12-21T07:37:57Z",
    titulo: "Una portada con lo que pasa en VANTS",
    resumen: "Cifras de la comunidad, directos de Twitch y Kick, torneos, jugadas recientes y los dos rankings nada más entrar.",
    enlace: "#inicio",
    arte: "arena",
  },
  {
    id: "mejora-torneos",
    fecha: "2026-12-21T04:42:50Z",
    titulo: "Torneos próximos, en curso y finalizados",
    resumen: "Descubre los torneos de VANTS y sigue tus inscripciones desde la misma sección.",
    enlace: "#torneos",
    arte: "crown",
  },
  {
    id: "mejora-ranking",
    fecha: "2026-12-21T04:25:37Z",
    titulo: "Ranking con tu nivel de FACEIT y tu rango de VALORANT",
    resumen: "El ranking de VANTS muestra el nivel de FACEIT en CS2 y el rango de VALORANT de los jugadores de la comunidad.",
    enlace: "#ranking",
    arte: "vs",
  },
  {
    id: "mejora-invitados",
    fecha: "2026-12-21T03:56:33Z",
    titulo: "Conecta Steam y empieza a jugar",
    resumen: "Sin cuenta, Jugar te pide conectar Steam en un clic, y en el móvil tienes cabecera propia y barra inferior.",
    enlace: "#cs2/play",
    arte: "formats",
  },
  {
    id: "mejora-cuenta",
    fecha: "2026-12-21T00:14:38Z",
    titulo: "Tu cuenta, tus ajustes y tus highlights",
    resumen: "Desde el menú de tu cuenta cambias tu perfil, tus conexiones y tus preferencias, y gestionas los highlights que subes.",
    enlace: "#configuracion",
    arte: "player",
  },
  {
    id: "mejora-web-nueva",
    fecha: "2026-12-20T22:18:00Z",
    titulo: "La nueva web de VANTS ya está en vants.cc",
    resumen: "vants.cc, www.vants.cc y arena.vants.cc abren la web nueva. Lo que todavía no tiene sigue funcionando como antes.",
    enlace: "#inicio",
    arte: "venue",
  },
  {
    id: "mejora-entrar",
    fecha: "2026-12-20T17:48:23Z",
    titulo: "Entra con Google, Discord, Steam o email",
    resumen: "Una sola cuenta VANTS para toda la web, con la sesión abierta a la vez en todas tus pestañas.",
    enlace: "/entrar",
    arte: "duo",
  },
];

const MAXIMO_ANUNCIOS = 40;
const MAXIMO = 120; // las mejoras van a más: que no se lleven por delante los 40 anuncios
const SLUG = /^[a-z0-9][a-z0-9-]{0,139}$/;
const JUEGO = /^[a-z0-9-]{1,30}$/;

const texto = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const fecha = (v) => {
  const ms = typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) ? Date.parse(v) : NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};
const limpio = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
const juego = (v) => (typeof v === "string" && JUEGO.test(v) ? v : null);

function anuncio(a, conCuerpo = false) {
  if (!a || typeof a !== "object" || a.is_demo !== false) return null;
  const slug = typeof a.slug === "string" && SLUG.test(a.slug) ? a.slug : null;
  const titulo = texto(a.titulo, 140);
  const cuando = fecha(a.publicado_at);
  if (!slug || !titulo || !cuando) return null;
  return limpio({
    slug,
    titulo,
    resumen: texto(a.resumen, 300),
    cuerpo: conCuerpo ? texto(a.cuerpo, 20000) : null,
    fecha: cuando,
    juego: juego(a.game),
  });
}

async function pedirWeb(env, ruta) {
  return env.VANTS_INT.fetch(
    new Request("https://vants.cc" + ruta, {
      headers: { Accept: "application/json" },
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    }),
  );
}

async function leerAnuncios(env) {
  try {
    const r = await pedirWeb(env, "/api/articles?pag=1&porPagina=50");
    if (!r.ok) return null;
    const datos = await r.json();
    const items = datos && datos.ok === true && datos.data && datos.data.items;
    if (!Array.isArray(items)) return null;
    return items
      .map((a) => anuncio(a))
      .filter(Boolean)
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
      .slice(0, MAXIMO_ANUNCIOS)
      .map((a) => ({ id: "anuncio-" + a.slug, tipo: "anuncio", ...a }));
  } catch {
    return null;
  }
}

async function leerTorneosNuevos(env) {
  const [proximos, enCurso] = await Promise.all([leerLista(env, "upcoming"), leerLista(env, "ongoing")]);
  if (!proximos || !enCurso) return null;
  return [...proximos, ...enCurso]
    .filter((t) => t.empieza)
    .map((t) =>
      limpio({
        id: "torneo-" + t.slug,
        tipo: "torneo",
        slug: t.slug,
        titulo: t.nombre,
        fecha: t.empieza,
        estado: t.estado,
        juego: t.juego,
        modalidad: t.modalidad,
        plazas: t.plazas,
      }),
    );
}

async function leerEventosNuevos(env) {
  const eventos = await leerEventos(env);
  if (!eventos) return null;
  const salida = [];
  for (const e of eventos) {
    if (!e || typeof e !== "object") continue;
    const id = typeof e.id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(e.id) ? e.id : null;
    const titulo = texto(e.titulo, 120);
    const cuando = fecha(e.empieza);
    if (!id || !titulo || !cuando) continue;
    const enlace = typeof e.url === "string" && e.url.length <= 400 && /^https:\/\/[^\s"'<>]+$/.test(e.url) ? e.url : null;
    salida.push(
      limpio({
        id: "evento-" + id,
        tipo: "evento",
        titulo,
        resumen: texto(e.descripcion, 240)?.replace(MARCA, "") || null,
        fecha: cuando,
        lugar: texto(e.lugar, 80),
        enlace,
        juego: juego(e.juego),
      }),
    );
  }
  return salida;
}

export async function leerNovedades(env) {
  const [anuncios, torneos, eventos] = await Promise.all([leerAnuncios(env), leerTorneosNuevos(env), leerEventosNuevos(env)]);
  const fuentes = { anuncios: !!anuncios, torneos: !!torneos, eventos: !!eventos };
  const mejoras = MEJORAS.map((m) => ({ id: m.id, tipo: "mejora", titulo: m.titulo, resumen: m.resumen, fecha: new Date(m.fecha).toISOString(), enlace: m.enlace, arte: m.arte }));
  const vistos = new Set();
  const novedades = [...mejoras, ...(anuncios ?? []), ...(torneos ?? []), ...(eventos ?? [])]
    .filter((n) => !vistos.has(n.id) && vistos.add(n.id))
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
    .slice(0, MAXIMO);
  const completo = Object.values(fuentes).every(Boolean);
  return new Response(JSON.stringify({ ok: true, novedades, fuentes }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": completo ? "public, max-age=60" : "no-store",
    },
  });
}

// El anuncio entero.
export async function leerAnuncio(env, slug) {
  if (!SLUG.test(slug)) return json({ ok: false, error: "no_encontrado" }, 404);
  try {
    const r = await pedirWeb(env, "/api/articles/" + slug);
    if (r.status === 404) return json({ ok: false, error: "no_encontrado" }, 404);
    const datos = r.ok ? await r.json() : null;
    if (!datos || datos.ok !== true) return json({ ok: false, error: "no_disponible" }, 502);
    const a = anuncio(datos.data, true);
    if (!a || a.slug !== slug) return json({ ok: false, error: "no_encontrado" }, 404);
    return new Response(JSON.stringify({ ok: true, anuncio: a }), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60" },
    });
  } catch {
    return json({ ok: false, error: "no_disponible" }, 502);
  }
}
