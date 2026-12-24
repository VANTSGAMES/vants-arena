// Direcciones de la web anterior que ya tienen sección en la nueva. Siguen en Google, en Discord y en los
// avisos y correos que manda vants-integraciones, así que se conservan y llevan a su sección.
// Las pocas que aún abren la anterior están en src/legado.js; las que no existen dan un 404 de la web nueva.
// Son redirecciones temporales (302) porque las secciones se navegan por fragmento y eso va a cambiar.

const EXACTAS = new Map(
  Object.entries({
    "/#cs2/play": ["/play"],
    "/#torneos": ["/torneos", "/torneos/competir", "/juegos", "/copas", "/agenda", "/partidos", "/bracket", "/llaves", "/ligas"],
    "/#torneos?finalizados": ["/resultados"],
    "/#torneos?mios": ["/mi-calendario", "/perfil/torneos"],
    "/#torneos?proponer": ["/torneos/crear"],
    "/#ranking": ["/clasificacion", "/ranking", "/rankings", "/rangos", "/ranked", "/rankeds", "/jugadores"],
    "/#equipos": ["/equipos", "/equipo-vants", "/sala", "/comunidad/lfg"],
    "/#equipos?mios": ["/mi-equipo", "/mi-equipo/plantilla"],
    "/#novedades": ["/noticias", "/eventos", "/comunidad/eventos"],
    "/#inicio": ["/comunidad", "/comunidad/foro", "/comunidad/votaciones", "/en-vivo", "/streams", "/creadores", "/historia", "/arena-3d"],
    "/#recompensas": ["/inventario", "/comunidad/misiones"],
    "/#recompensas?codigo": ["/canjear"],
    "/#perfil": [
      "/resumen", "/estadisticas", "/progreso", "/track", "/perfil/estadisticas", "/workspace", "/nube",
    ],
    "/#perfil/logros": ["/logros", "/insignias", "/perfil/logros"],
    "/#perfil/historial": ["/perfil/partidas"],
    "/#configuracion": ["/perfil/ajustes"],
    "/#soporte": ["/soporte", "/perfil/soporte", "/ayuda", "/guia", "/servicios"],
    "/descargas": ["/descargar", "/apps"],
    "/#cs2/clips/manage": ["/clips/publicar", "/clips/biblioteca"],
    "/marcas": ["/patrocinadores", "/patrocinantes", "/patrocinio", "/sponsors", "/colabora", "/colaborar"],
    "/#planes": ["/membresias", "/recargar", "/tienda"],
    "/#configuracion/plan": ["/transacciones"],
    "/entrar": ["/registro", "/recuperar"],
  }).flatMap(([destino, rutas]) => rutas.map((ruta) => [ruta, destino])),
);

// Con consulta es la vuelta de YouTube, que termina en la página anterior.
const SIN_CONSULTA = new Map([["/perfil/creditos", "/#perfil?movimientos"]]);

const FAMILIAS = [
  [/^\/[a-z]{2}\/tournaments(?:\/|$)/, "/#torneos"],
  [/^\/juegos\/[^/]+$/, "/#torneos"],
  [/^\/jugadores\/[^/]+$/, "/#ranking"],
  [/^\/equipos\/[^/]+$/, "/#equipos"],
  [/^\/track\/[^/]+$/, "/#perfil"],
  [/^\/clips(?:\/|$)/, "/#cs2/clips"],
  [/^\/tienda\//, "/#planes"],
];

// Conexiones, con el resultado si es la vuelta de vincular una cuenta: ?linked=<red> o ?linkerr=<motivo>.
// Vuelven aquí el vinculador (/es/settings/connections) y Epic Games (/perfil/cuentas).
export function conexiones({ searchParams }) {
  const seguro = (v) => (/^\w{1,120}$/.test(v) ? v : "error");
  for (const clave of ["linked", "linkerr"]) {
    if (searchParams.has(clave)) return `/#configuracion/conexiones?${clave}=${seguro(searchParams.get(clave))}`;
  }
  return "/#configuracion/conexiones";
}

// Ruta de la web nueva para una dirección antigua, o null si todavía la atiende `vants`.
export function destinoAntiguo(url) {
  const { pathname, search, searchParams } = url;
  const ruta = pathname.replace(/\/$/, "");
  if (ruta === "/perfil/cuentas") return conexiones(url);
  // La vuelta de Stripe (vants-functions): ?paid=<plan> o ?paid=cancel.
  if (/^\/(?:membresias|transacciones)$/.test(ruta) && searchParams.has("paid")) {
    return "/#planes?pago=" + (searchParams.get("paid") === "cancel" ? "cancelado" : "hecho");
  }
  const exacta = EXACTAS.get(ruta) ?? (search ? undefined : SIN_CONSULTA.get(ruta));
  if (exacta) return exacta;
  // El perfil de un jugador: vants.cc/u/<dirección>, que es la que se comparte.
  const jugador = ruta.match(/^\/u\/([A-Za-z0-9-]{3,24})$/);
  if (jugador) return "/#u/" + jugador[1].toLowerCase();
  const ficha = ruta.match(/^\/(noticias|torneos)\/([^/]+)$/);
  if (ficha) return (ficha[1] === "noticias" ? "/#novedades" : "/#torneos") + (/^[a-z0-9][a-z0-9-]{0,139}$/.test(ficha[2]) ? "?" + ficha[2] : "");
  return FAMILIAS.find(([patron]) => patron.test(ruta))?.[1] ?? null;
}
