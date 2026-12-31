// Direcciones de la web anterior que ya tienen sección en la nueva. Siguen en Google, en Discord y en los
// avisos y correos que manda vants-integraciones, así que se conservan y llevan a su sección.
// También las direcciones cortas de las secciones nuevas (/jugar, /ecosistema, /plataformas...), para compartirlas.
// Las que no están aquí dan la 404 de la web nueva (public/no-encontrada.html).
// Son redirecciones temporales (302) porque las secciones se navegan por fragmento y eso va a cambiar.

const EXACTAS = new Map(
  Object.entries({
    "/#cs2/play": ["/play", "/jugar"],
    "/#torneos": ["/torneos", "/torneos/competir", "/torneos/crear", "/juegos", "/copas", "/agenda", "/partidos", "/bracket", "/llaves", "/ligas"],
    "/#torneos?finalizados": ["/resultados"],
    "/#torneos?mios": ["/mi-calendario", "/perfil/torneos"],
    "/#ranking": ["/clasificacion", "/ranking", "/rankings", "/rangos", "/ranked", "/rankeds", "/jugadores"],
    "/#equipos": ["/equipos", "/equipo-vants", "/sala", "/comunidad/lfg"],
    "/#equipos?mios": ["/mi-equipo", "/mi-equipo/plantilla"],
    "/#novedades": ["/noticias", "/novedades", "/eventos", "/comunidad/eventos"],
    "/#inicio": ["/comunidad", "/comunidad/foro", "/comunidad/votaciones", "/en-vivo", "/streams", "/creadores", "/historia", "/arena-3d"],
    "/#recompensas": ["/recompensas", "/inventario", "/comunidad/misiones"],
    "/#recompensas?codigo": ["/canjear"],
    "/#perfil": [
      "/resumen", "/estadisticas", "/progreso", "/track", "/perfil/estadisticas", "/workspace", "/nube",
    ],
    "/#perfil/logros": ["/logros", "/insignias", "/perfil/logros"],
    "/#perfil?movimientos": ["/perfil/creditos"],
    "/#perfil/historial": ["/perfil/partidas"],
    "/#configuracion": ["/perfil/ajustes", "/configuracion"],
    "/#soporte": ["/soporte", "/perfil/soporte", "/ayuda", "/servicios"],
    "/#guia": ["/guia"],
    "/#ecosistema": ["/ecosistema"],
    "/#plataformas": ["/plataformas"],
    "/#cs2/clips": ["/highlights"],
    "/descargas": ["/descargar", "/apps", "/clipper", "/VANTSMovil.apk"],
    "/#cs2/clips/manage": ["/clips/publicar", "/clips/biblioteca"],
    "/marcas": ["/patrocinadores", "/patrocinantes", "/patrocinio", "/sponsors", "/colabora", "/colaborar"],
    "/#planes": ["/planes", "/membresias", "/recargar", "/tienda"],
    "/#configuracion/plan": ["/transacciones"],
    "/entrar": ["/registro", "/recuperar", "/login"],
    "/ui/vants-emblema-v.png": ["/favicon.ico"],
    "/ui/vants-compartir.jpg": ["/og.png", "/img/og.jpg"],
  }).flatMap(([destino, rutas]) => rutas.map((ruta) => [ruta, destino])),
);

const FAMILIAS = [
  [/^\/[a-z]{2}\/tournaments(?:\/|$)/, "/#torneos"],
  [/^\/juegos\/[^/]+$/, "/#torneos"],
  [/^\/jugadores\/[^/]+$/, "/#ranking"],
  [/^\/equipos\/[^/]+$/, "/#equipos"],
  [/^\/track\/[^/]+$/, "/#perfil"],
  [/^\/clips(?:\/|$)/, "/#cs2/clips"],
  [/^\/tienda\//, "/#planes"],
];

// www.vants.cc → vants.cc con 301, conservando ruta y consulta.
export function redireccionWww(url) {
  if (url.hostname !== "www.vants.cc") return null;
  return new Response(null, { status: 301, headers: { location: "https://vants.cc" + url.pathname + url.search } });
}

// Conexiones, con el resultado si es la vuelta de vincular una cuenta: ?linked=<red> o ?linkerr=<motivo>.
// Vuelven aquí el vinculador (/es/settings/connections) y Epic Games (/perfil/cuentas).
const seguro = (v) => (/^\w{1,120}$/.test(v) ? v : "error");
export function conexiones({ searchParams }) {
  for (const clave of ["linked", "linkerr"]) {
    if (searchParams.has(clave)) return `/#configuracion/conexiones?${clave}=${seguro(searchParams.get(clave))}`;
  }
  return "/#configuracion/conexiones";
}

// Ruta de la web nueva para una dirección antigua, o null si no la hay.
export function destinoAntiguo(url) {
  const { pathname, searchParams } = url;
  const ruta = pathname.replace(/\/$/, "");
  if (ruta === "/perfil/cuentas" || ruta === "/cuentas") return conexiones(url);
  // La vuelta de conectar YouTube desde VANTS PC (?youtube=conectado|cancelado|error&motivo=…). Se abre en el navegador,
  // que puede no tener la sesión: por eso es una página suelta.
  if (ruta === "/perfil/creditos" && searchParams.has("youtube")) {
    const motivo = searchParams.get("motivo") ?? "";
    return "/youtube?estado=" + seguro(searchParams.get("youtube")) + (motivo ? "&motivo=" + seguro(motivo) : "");
  }
  // La vuelta de Stripe (vants-functions): ?paid=<plan> o ?paid=cancel.
  if (/^\/(?:membresias|transacciones)$/.test(ruta) && searchParams.has("paid")) {
    return "/#planes?pago=" + (searchParams.get("paid") === "cancel" ? "cancelado" : "hecho");
  }
  const exacta = EXACTAS.get(ruta);
  if (exacta) return exacta;
  // El perfil de un jugador: vants.cc/u/<dirección>, que es la que se comparte.
  const jugador = ruta.match(/^\/u\/(valorant-[a-f0-9]{16}|[A-Za-z0-9-]{3,24})$/);
  if (jugador) return "/#u/" + jugador[1].toLowerCase();
  const ficha = ruta.match(/^\/(noticias|torneos)\/([^/]+)$/);
  if (ficha) return (ficha[1] === "noticias" ? "/#novedades" : "/#torneos") + (/^[a-z0-9][a-z0-9-]{0,139}$/.test(ficha[2]) ? "?" + ficha[2] : "");
  return FAMILIAS.find(([patron]) => patron.test(ruta))?.[1] ?? null;
}
