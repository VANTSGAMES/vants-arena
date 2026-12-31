var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/antiguas.js
var EXACTAS = new Map(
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
      "/resumen",
      "/estadisticas",
      "/progreso",
      "/track",
      "/perfil/estadisticas",
      "/workspace",
      "/nube"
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
    "/ui/vants-compartir.jpg": ["/og.png", "/img/og.jpg"]
  }).flatMap(([destino, rutas]) => rutas.map((ruta) => [ruta, destino]))
);
var FAMILIAS = [
  [/^\/[a-z]{2}\/tournaments(?:\/|$)/, "/#torneos"],
  [/^\/juegos\/[^/]+$/, "/#torneos"],
  [/^\/jugadores\/[^/]+$/, "/#ranking"],
  [/^\/equipos\/[^/]+$/, "/#equipos"],
  [/^\/track\/[^/]+$/, "/#perfil"],
  [/^\/clips(?:\/|$)/, "/#cs2/clips"],
  [/^\/tienda\//, "/#planes"]
];
var seguro = /* @__PURE__ */ __name((v) => /^\w{1,120}$/.test(v) ? v : "error", "seguro");
function conexiones({ searchParams }) {
  for (const clave of ["linked", "linkerr"]) {
    if (searchParams.has(clave)) return `/#configuracion/conexiones?${clave}=${seguro(searchParams.get(clave))}`;
  }
  return "/#configuracion/conexiones";
}
__name(conexiones, "conexiones");
function destinoAntiguo(url) {
  const { pathname, searchParams } = url;
  const ruta = pathname.replace(/\/$/, "");
  if (ruta === "/perfil/cuentas" || ruta === "/cuentas") return conexiones(url);
  if (ruta === "/perfil/creditos" && searchParams.has("youtube")) {
    const motivo = searchParams.get("motivo") ?? "";
    return "/youtube?estado=" + seguro(searchParams.get("youtube")) + (motivo ? "&motivo=" + seguro(motivo) : "");
  }
  if (/^\/(?:membresias|transacciones)$/.test(ruta) && searchParams.has("paid")) {
    return "/#planes?pago=" + (searchParams.get("paid") === "cancel" ? "cancelado" : "hecho");
  }
  const exacta = EXACTAS.get(ruta);
  if (exacta) return exacta;
  const jugador = ruta.match(/^\/u\/(valorant-[a-f0-9]{16}|[A-Za-z0-9-]{3,24})$/);
  if (jugador) return "/#u/" + jugador[1].toLowerCase();
  const ficha = ruta.match(/^\/(noticias|torneos)\/([^/]+)$/);
  if (ficha) return (ficha[1] === "noticias" ? "/#novedades" : "/#torneos") + (/^[a-z0-9][a-z0-9-]{0,139}$/.test(ficha[2]) ? "?" + ficha[2] : "");
  return FAMILIAS.find(([patron]) => patron.test(ruta))?.[1] ?? null;
}
__name(destinoAntiguo, "destinoAntiguo");

// src/http.js
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
__name(json, "json");

// src/inyectar.js
var SCRIPT_SESION = '<script src="/arena-sesion.js" defer><\/script>';

// src/muestra.json
var muestra_default = {
  jugador: {
    sub: "muestra",
    name: "Ejemplo",
    picture: null
  },
  respuestas: {
    yo: {
      ok: true,
      nuevo: false,
      jugador: {
        nick: "Ejemplo",
        foto: "/ui/vants-emblema-v.png",
        correoVerificado: false
      },
      ficha: {
        alias: "ejemplo",
        frase: "",
        pais: "VE",
        portada: "/ui/venue.webp",
        desde: "2024-06-01",
        creador: true,
        fundador: false,
        plan: "pro",
        amigos: 0,
        solicitudes: 0
      },
      creditos: {
        saldo: 120,
        racha: 4,
        movimientos: [
          {
            delta: 15,
            motivo: "bono",
            creado: "2026-12-20 10:00:00"
          }
        ]
      },
      equipos: [
        {
          slug: "los-v",
          nombre: "Los V",
          tag: null,
          juego: null,
          region: null,
          logo: null,
          rol: "capitan",
          unido: null
        }
      ]
    },
    ficha: {
      ok: true,
      ficha: {
        alias: "ejemplo",
        frase: "",
        pais: null,
        portada: null,
        oculta: false,
        amigos: true
      },
      revisar: false,
      jugador: {
        alias: "ejemplo",
        pid: "e620228b1ea91f51",
        nick: "Ejemplo",
        foto: "/ui/vants-emblema-v.png",
        frase: "",
        pais: "VE",
        portada: "/ui/venue.webp",
        fundador: false,
        plan: "pro",
        desde: "2024-06-01",
        creador: {
          red: "twitch",
          usuario: "ejemplo",
          url: "https://www.twitch.tv/ejemplo"
        },
        redes: [
          {
            red: "steam",
            usuario: "ejemplo",
            url: "https://steamcommunity.com"
          },
          {
            red: "faceit",
            usuario: "ejemplo",
            url: "https://www.faceit.com/es/players/ejemplo"
          },
          {
            red: "twitch",
            usuario: "ejemplo",
            url: "https://www.twitch.tv/ejemplo"
          },
          {
            red: "youtube",
            usuario: "@ejemplo",
            url: "https://www.youtube.com/@ejemplo"
          },
          {
            red: "x",
            usuario: "@ejemplo",
            url: "https://x.com/ejemplo"
          }
        ]
      },
      faceit: {
        nick: "ejemplo",
        nivel: 8,
        elo: 1690,
        partidas: 412,
        victorias: 52,
        kd: 1.12,
        url: "https://www.faceit.com/es/players/ejemplo"
      },
      fortnite: null,
      equipos: [
        {
          slug: "los-v",
          nombre: "Los V",
          tag: "LV",
          juego: "cs2",
          logo: "/int/equipos/logo/los-v?v=1",
          rol: "Capit\xE1n"
        }
      ],
      clips: [
        {
          id: "clip-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          fuente: "clip",
          titulo: "Ace en Nuke",
          autor: "ejemplo",
          juego: "cs2",
          fecha: "2026-12-10T10:00:00.000Z",
          video: "/int/clips/archivo/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          poster: "/int/clips/mini/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        }
      ],
      partidas: [
        {
          origen: "vants",
          modo: "duelo",
          fecha: "2026-12-30T23:06:10.332Z",
          propias: 9,
          rivales: 13,
          mapa: "mirage",
          resultado: -1
        },
        {
          origen: "faceit",
          fecha: "2026-12-21T07:10:00.000Z",
          propias: 13,
          rivales: 0,
          bajas: 21,
          muertes: 14,
          asistencias: 3,
          adr: 88.1,
          hs: 48,
          mapa: "nuke",
          resultado: 1,
          sala: "1-bbb"
        },
        {
          origen: "faceit",
          fecha: "2026-12-20T22:00:00.000Z",
          propias: 13,
          rivales: 7,
          bajas: 21,
          muertes: 14,
          asistencias: 3,
          adr: 88.1,
          hs: 48,
          mapa: "mirage",
          resultado: 1,
          sala: "1-aaa"
        }
      ],
      totalPartidas: 3,
      progresoVants: {
        jugadas: 1,
        ganadas: 0
      },
      dias: {
        "2026-12-20": 1,
        "2026-12-21": 1,
        "2026-12-30": 1
      },
      mapas: [
        {
          modo: "faceit",
          mapa: "mirage",
          jugadas: 150,
          ganadas: 80,
          kd: 1.5
        },
        {
          modo: "faceit",
          mapa: "dust2",
          jugadas: 60,
          ganadas: 31
        },
        {
          modo: "faceit",
          mapa: "nuke",
          jugadas: 1,
          ganadas: 1,
          kd: 1.5
        },
        {
          modo: "duelo",
          mapa: "mirage",
          jugadas: 1,
          ganadas: 0
        }
      ],
      totales: {
        partidas: 412,
        victorias: 214,
        nivel: 8,
        elo: 1690,
        kd: 1.12,
        adr: 82.4,
        cabezaMedia: 47,
        racha: 9,
        bajas: 7100,
        cabezas: 3300,
        asistencias: 1800,
        mvps: 990,
        dobles: 310,
        triples: 260,
        cuatros: 48,
        aces: 6,
        unoContraUno: 41,
        unoContraDos: 12,
        entradas: 88,
        maxBajas: 34,
        maxAdr: 131
      },
      logros: {
        conseguidos: 45,
        secretos: 1,
        niveles: {
          "a-cero": 1,
          apertura: 2,
          asistencias: 2,
          bajas: 2,
          bisturi: 1,
          brillo: 1,
          "cabeza-fria": 1,
          cabezas: 2,
          capitan: 1,
          cinco: 2,
          "como-en-casa": 1,
          "con-nivel": 1,
          "con-premio": 1,
          cuatro: 2,
          cuchillo: 1,
          cumple: 2,
          "dano-constante": 2,
          "de-cinto": 2,
          discord: 1,
          dobles: 3,
          escalera: 3,
          "estaba-alli": 1,
          estanteria: 2,
          estreno: 1,
          fogonazo: 2,
          "largo-alcance": 2,
          "mapa-dust2": 1,
          "mapa-mirage": 2,
          martillo: 1,
          "mejor-ronda": 2,
          partidas: 3,
          partidazo: 2,
          plantilla: 1,
          "primera-victoria": 1,
          "primeros-creditos": 1,
          racha: 2,
          redes: 1,
          saldo: 1,
          "todo-conectado": 1,
          triples: 2,
          "uno-dos": 2,
          "uno-uno": 2,
          utilidad: 2,
          victorias: 3
        }
      },
      amigos: {
        total: 0,
        lista: []
      },
      alDia: true
    },
    logros: {
      ok: true,
      primera: false,
      faceit: true,
      sinRespuesta: [],
      logros: {
        estreno: {
          valor: 412,
          nivel: 1,
          fechas: [
            null
          ]
        },
        "primera-victoria": {
          valor: 214,
          nivel: 1,
          fechas: [
            null
          ]
        },
        "con-nivel": {
          valor: 8,
          nivel: 1,
          fechas: [
            null
          ]
        },
        presentado: {
          valor: 2,
          nivel: 0,
          fechas: []
        },
        discord: {
          valor: 1,
          nivel: 1,
          fechas: [
            null
          ]
        },
        "primeros-creditos": {
          valor: 1,
          nivel: 1,
          fechas: [
            null
          ]
        },
        partidas: {
          valor: 412,
          nivel: 3,
          fechas: [
            null,
            null,
            null
          ]
        },
        victorias: {
          valor: 214,
          nivel: 3,
          fechas: [
            null,
            null,
            null
          ]
        },
        racha: {
          valor: 9,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        "a-cero": {
          valor: 1,
          nivel: 1,
          fechas: [
            null
          ]
        },
        bajas: {
          valor: 7100,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        cabezas: {
          valor: 3300,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        asistencias: {
          valor: 1800,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        "mejor-ronda": {
          valor: 990,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        dobles: {
          valor: 310,
          nivel: 3,
          fechas: [
            null,
            null,
            null
          ]
        },
        triples: {
          valor: 260,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        cuatro: {
          valor: 48,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        cinco: {
          valor: 6,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        "uno-uno": {
          valor: 41,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        "uno-dos": {
          valor: 12,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        apertura: {
          valor: 88,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        partidazo: {
          valor: 34,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        martillo: {
          valor: 131,
          nivel: 1,
          fechas: [
            null
          ]
        },
        bisturi: {
          valor: 72,
          nivel: 1,
          fechas: [
            null
          ]
        },
        "todo-cabeza": {
          valor: 72,
          nivel: 0,
          fechas: []
        },
        cuchillo: {
          valor: 2,
          nivel: 1,
          fechas: [
            null
          ]
        },
        fogonazo: {
          valor: 420,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        utilidad: {
          valor: 6100,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        "cabeza-fria": {
          valor: 47,
          nivel: 1,
          fechas: [
            null
          ]
        },
        saldo: {
          valor: 1.12,
          nivel: 1,
          fechas: [
            null
          ]
        },
        "dano-constante": {
          valor: 82.4,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        "siempre-suma": {
          valor: 2,
          nivel: 0,
          fechas: []
        },
        "largo-alcance": {
          valor: 210,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        "de-cinto": {
          valor: 150,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        "de-gira": {
          valor: 3,
          nivel: 0,
          fechas: []
        },
        "mapa-completo": {
          valor: 2,
          nivel: 0,
          fechas: []
        },
        "como-en-casa": {
          valor: 80,
          nivel: 1,
          fechas: [
            null
          ]
        },
        "sin-rastro": {
          valor: 1,
          nivel: 0,
          fechas: []
        },
        "mapa-mirage": {
          valor: 80,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        "mapa-dust2": {
          valor: 31,
          nivel: 1,
          fechas: [
            null
          ]
        },
        escalera: {
          valor: 8,
          nivel: 3,
          fechas: [
            null,
            null,
            null
          ]
        },
        "fuera-tabla": {
          valor: 1690,
          nivel: 0,
          fechas: []
        },
        "en-forma": {
          valor: 2,
          nivel: 0,
          fechas: []
        },
        "dia-tras-dia": {
          valor: 2,
          nivel: 0,
          fechas: []
        },
        "cada-semana": {
          valor: 2,
          nivel: 0,
          fechas: []
        },
        cumple: {
          valor: 2,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        capitan: {
          valor: 1,
          nivel: 1,
          fechas: [
            null
          ]
        },
        plantilla: {
          valor: 5,
          nivel: 1,
          fechas: [
            null
          ]
        },
        redes: {
          valor: 2,
          nivel: 1,
          fechas: [
            null
          ]
        },
        "todo-conectado": {
          valor: 3,
          nivel: 1,
          fechas: [
            null
          ]
        },
        "con-premio": {
          valor: 1,
          nivel: 1,
          fechas: [
            null
          ]
        },
        estanteria: {
          valor: 43,
          nivel: 2,
          fechas: [
            null,
            null
          ]
        },
        brillo: {
          valor: 1,
          nivel: 1,
          fechas: [
            null
          ]
        },
        "lo-sabias": {
          valor: 1,
          nivel: 0,
          fechas: []
        },
        "estaba-alli": {
          valor: 1,
          nivel: 1,
          fechas: [
            null
          ]
        }
      },
      secretos: [
        {
          id: "lechuza",
          nombre: "Lechuza",
          texto: "Acabaste una partida entre las tres y las cinco de la madrugada.",
          niveles: [
            {
              meta: 1,
              rareza: "comun"
            }
          ],
          dibujo: "luna",
          valor: 1,
          nivel: 1,
          fechas: [
            null
          ]
        }
      ],
      reparto: null
    },
    jugar: {
      ok: true,
      sala: {
        codigo: "MNCSN3",
        modo: "equipo",
        region: "latam-norte",
        estado: "formando",
        plazas: 5,
        lider: true,
        buscandoDesde: null,
        aviso: null,
        miembros: [
          {
            nick: "Ejemplo",
            foto: "/ui/vants-emblema-v.png",
            lider: true,
            tu: true
          }
        ]
      },
      cola: {
        buscando: 0
      },
      partida: null
    },
    amigos: {
      ok: true,
      amigos: [],
      recibidas: [],
      enviadas: [],
      siguiendo: [],
      bloqueados: []
    },
    chat: {
      ok: true,
      yo: {
        pid: "e620228b1ea91f51",
        moderador: false,
        silenciado: null
      },
      canales: [
        {
          id: "equipo-los-v",
          tipo: "equipo",
          slug: "los-v",
          nombre: "Los V",
          tag: null,
          juego: null,
          logo: null,
          capitan: true,
          sin_leer: 0,
          ultimo: null
        }
      ]
    },
    conexiones: {
      ok: true,
      cuentas: [
        {
          red: "steam",
          estado: "vinculada",
          cuenta: "ejemplo"
        },
        {
          red: "faceit",
          estado: "vinculada",
          cuenta: "ejemplo"
        },
        {
          red: "discord",
          estado: "vinculada",
          cuenta: "ejemplo"
        },
        {
          red: "epic",
          estado: "libre"
        },
        {
          red: "riot",
          estado: "no_disponible"
        },
        {
          red: "twitch",
          estado: "no_disponible"
        },
        {
          red: "kick",
          estado: "no_disponible"
        },
        {
          red: "tiktok",
          estado: "no_disponible"
        },
        {
          red: "youtube",
          estado: "desconocido"
        }
      ],
      allstar: {
        estado: "pendiente",
        conectada: true,
        visible: true,
        clips: 0
      },
      canales: {
        twitch: null,
        kick: "ejemplo"
      }
    },
    ajustes: {
      ok: true,
      fotoPropia: true,
      redes: {
        twitch: "ejemplo",
        youtube: "",
        x: "ejemplo",
        tiktok: "",
        instagram: ""
      }
    },
    "mis-equipos": {
      ok: true,
      equipos: [
        {
          slug: "los-v",
          nombre: "Los V",
          tag: null,
          juego: null,
          region: null,
          logo: null,
          capitan: true,
          miembros: [
            {
              nick: "J0",
              rol: "jugador",
              yo: false
            },
            {
              nick: "J1",
              rol: "jugador",
              yo: false
            },
            {
              nick: "J2",
              rol: "jugador",
              yo: false
            },
            {
              nick: "J3",
              rol: "jugador",
              yo: false
            },
            {
              nick: "J4",
              rol: "jugador",
              yo: false
            }
          ]
        }
      ]
    },
    planes: {
      ok: true,
      plan: {
        id: "pro",
        renueva: false
      }
    },
    clips: {
      ok: true,
      limite: 3,
      usados: 0,
      steam: true,
      conexion: {
        estado: "pendiente",
        conectada: true,
        visible: true,
        clips: 0
      },
      propios: [],
      clips: []
    },
    competir: {
      ok: true,
      inscripciones: [],
      equipos: [
        {
          nombre: "Los V",
          tag: null,
          juego: null,
          region: null,
          capitan: null
        }
      ]
    },
    soporte: {
      ok: true,
      consultas: [
        {
          id: "VNT-100001",
          categoria: "Torneos y equipos",
          asunto: "Cambio de alineaci\xF3n",
          mensaje: "Queremos cambiar a un jugador.",
          estado: "en_revision",
          creado: "2026-12-22T09:00:00.000Z"
        }
      ]
    },
    difusion: {
      ok: true,
      difusion: null,
      canales: {
        twitch: null,
        kick: "ejemplo"
      },
      sinSenal: false,
      overlay: {
        clave: "d698ac8d36724ce2a09d146b0cc74639",
        modo: "partidas",
        partidas: "barra",
        torneo: "recorrido",
        idioma: "es"
      },
      vista: null,
      historial: []
    },
    copas: {
      ok: true,
      yo: "e620228b1ea91f51",
      copas: [],
      limite: {
        maximo: 8,
        plazas: 32
      },
      usados: 0
    },
    tickets: {
      ok: true,
      tickets: []
    },
    "cuenta/creditos": {
      ok: true,
      items: [
        {
          saldo: 120,
          racha: 4
        }
      ]
    },
    "cuenta/recompensas": {
      ok: true,
      items: [
        {
          motivo: "victoria",
          creditos: 2
        },
        {
          motivo: "clip",
          creditos: 5
        },
        {
          motivo: "inscripcion",
          creditos: 20
        }
      ]
    },
    "cuenta/inscripciones": {
      ok: true,
      items: []
    },
    "cuenta/conexiones": {
      ok: true,
      items: [
        {
          platform: "faceit",
          handle: "ejemplo"
        },
        {
          platform: "discord",
          handle: "ejemplo"
        },
        {
          platform: "steam",
          handle: "ejemplo"
        }
      ]
    },
    "cuenta/clips": {
      ok: true,
      items: []
    },
    "jugador/ejemplo": {
      ok: true,
      jugador: {
        alias: "ejemplo",
        pid: "e620228b1ea91f51",
        nick: "Ejemplo",
        foto: "/ui/vants-emblema-v.png",
        frase: "",
        pais: "VE",
        portada: "/ui/venue.webp",
        fundador: false,
        plan: "pro",
        desde: "2024-06-01",
        creador: {
          red: "twitch",
          usuario: "ejemplo",
          url: "https://www.twitch.tv/ejemplo"
        },
        redes: [
          {
            red: "steam",
            usuario: "ejemplo",
            url: "https://steamcommunity.com"
          },
          {
            red: "faceit",
            usuario: "ejemplo",
            url: "https://www.faceit.com/es/players/ejemplo"
          },
          {
            red: "twitch",
            usuario: "ejemplo",
            url: "https://www.twitch.tv/ejemplo"
          },
          {
            red: "youtube",
            usuario: "@ejemplo",
            url: "https://www.youtube.com/@ejemplo"
          },
          {
            red: "x",
            usuario: "@ejemplo",
            url: "https://x.com/ejemplo"
          }
        ]
      },
      faceit: {
        nick: "ejemplo",
        nivel: 8,
        elo: 1690,
        partidas: 412,
        victorias: 52,
        kd: 1.12,
        url: "https://www.faceit.com/es/players/ejemplo"
      },
      fortnite: null,
      equipos: [
        {
          slug: "los-v",
          nombre: "Los V",
          tag: "LV",
          juego: "cs2",
          logo: "/int/equipos/logo/los-v?v=1",
          rol: "Capit\xE1n"
        }
      ],
      clips: [
        {
          id: "clip-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          fuente: "clip",
          titulo: "Ace en Nuke",
          autor: "ejemplo",
          juego: "cs2",
          fecha: "2026-12-10T10:00:00.000Z",
          video: "/int/clips/archivo/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          poster: "/int/clips/mini/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        }
      ],
      partidas: [
        {
          origen: "vants",
          modo: "duelo",
          fecha: "2026-12-30T23:06:10.332Z",
          propias: 9,
          rivales: 13,
          mapa: "mirage",
          resultado: -1
        },
        {
          origen: "faceit",
          fecha: "2026-12-21T07:10:00.000Z",
          propias: 13,
          rivales: 0,
          bajas: 21,
          muertes: 14,
          asistencias: 3,
          adr: 88.1,
          hs: 48,
          mapa: "nuke",
          resultado: 1,
          sala: "1-bbb"
        },
        {
          origen: "faceit",
          fecha: "2026-12-20T22:00:00.000Z",
          propias: 13,
          rivales: 7,
          bajas: 21,
          muertes: 14,
          asistencias: 3,
          adr: 88.1,
          hs: 48,
          mapa: "mirage",
          resultado: 1,
          sala: "1-aaa"
        }
      ],
      totalPartidas: 3,
      progresoVants: {
        jugadas: 1,
        ganadas: 0
      },
      dias: {
        "2026-12-20": 1,
        "2026-12-21": 1,
        "2026-12-30": 1
      },
      mapas: [
        {
          modo: "faceit",
          mapa: "mirage",
          jugadas: 150,
          ganadas: 80,
          kd: 1.5
        },
        {
          modo: "faceit",
          mapa: "dust2",
          jugadas: 60,
          ganadas: 31
        },
        {
          modo: "faceit",
          mapa: "nuke",
          jugadas: 1,
          ganadas: 1,
          kd: 1.5
        },
        {
          modo: "duelo",
          mapa: "mirage",
          jugadas: 1,
          ganadas: 0
        }
      ],
      totales: {
        partidas: 412,
        victorias: 214,
        nivel: 8,
        elo: 1690,
        kd: 1.12,
        adr: 82.4,
        cabezaMedia: 47,
        racha: 9,
        bajas: 7100,
        cabezas: 3300,
        asistencias: 1800,
        mvps: 990,
        dobles: 310,
        triples: 260,
        cuatros: 48,
        aces: 6,
        unoContraUno: 41,
        unoContraDos: 12,
        entradas: 88,
        maxBajas: 34,
        maxAdr: 131
      },
      logros: {
        conseguidos: 45,
        secretos: 1,
        niveles: {
          "a-cero": 1,
          apertura: 2,
          asistencias: 2,
          bajas: 2,
          bisturi: 1,
          brillo: 1,
          "cabeza-fria": 1,
          cabezas: 2,
          capitan: 1,
          cinco: 2,
          "como-en-casa": 1,
          "con-nivel": 1,
          "con-premio": 1,
          cuatro: 2,
          cuchillo: 1,
          cumple: 2,
          "dano-constante": 2,
          "de-cinto": 2,
          discord: 1,
          dobles: 3,
          escalera: 3,
          "estaba-alli": 1,
          estanteria: 2,
          estreno: 1,
          fogonazo: 2,
          "largo-alcance": 2,
          "mapa-dust2": 1,
          "mapa-mirage": 2,
          martillo: 1,
          "mejor-ronda": 2,
          partidas: 3,
          partidazo: 2,
          plantilla: 1,
          "primera-victoria": 1,
          "primeros-creditos": 1,
          racha: 2,
          redes: 1,
          saldo: 1,
          "todo-conectado": 1,
          triples: 2,
          "uno-dos": 2,
          "uno-uno": 2,
          utilidad: 2,
          victorias: 3
        }
      },
      amigos: {
        total: 0,
        lista: []
      },
      alDia: true
    }
  }
};

// src/vista-previa.js
var PRODUCCION = "https://vants.cc";
var PUBLICAS = /^\/api\/arena\/(?:(?:inicio|ranking|torneos|equipos|highlights|recompensas|novedades|buscar)|(?:torneos|novedades|jugador|tarjeta|portada)\/[\w.-]+)$/;
var ARCHIVOS = /^\/int\/(?:clips\/(?:archivo|mini)|foto|equipos\/logo)\/[\w.-]+$/;
var COOKIE = "va_previa";
var conMuestra = /* @__PURE__ */ __name((request) => new RegExp(`(?:^|;\\s*)${COOKIE}=1(?:;|$)`).test(request.headers.get("cookie") ?? ""), "conMuestra");
var galleta = /* @__PURE__ */ __name((valor, segundos) => ({ "set-cookie": `${COOKIE}=${valor}; Path=/; Max-Age=${segundos}; HttpOnly; Secure; SameSite=Lax` }), "galleta");
var ir = /* @__PURE__ */ __name((url, destino, cabeceras = {}) => new Response(null, { status: 302, headers: { location: new URL(destino, url).href, "cache-control": "no-store", ...cabeceras } }), "ir");
var pagina = /* @__PURE__ */ __name((html) => new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }), "pagina");
var etiqueta = /* @__PURE__ */ __name((muestra) => `<div style="position:fixed;left:10px;bottom:74px;z-index:90;display:flex;gap:12px;padding:9px 12px;background:#fff;color:#0a0a0a;font:600 13px/1.2 Archivo,Arial,sans-serif">Vista previa \xB7 solo lectura <a style="color:#c00722;text-decoration:underline" href="/previa/${muestra ? "sin" : "con"}-sesion">${muestra ? "Ver sin sesi\xF3n" : "Ver con un jugador de ejemplo"}</a></div>`, "etiqueta");
var ENTRAR = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vista previa \xB7 VANTS</title>
<link rel="stylesheet" href="/arena/base.css"></head><body style="display:grid;place-content:center;min-height:100vh;padding:24px;background:#0a0a0a;color:#fff">
<h1 style="font:900 44px/.95 Archivo,Arial,sans-serif;font-stretch:125%;letter-spacing:-.05em">Esto es una vista previa</h1>
<p style="max-width:46ch;margin:18px 0 26px">Aqu\xED no se entra con cuentas de verdad ni se guarda nada. Puedes ver las pantallas con sesi\xF3n con un jugador inventado.</p>
<p style="display:flex;flex-wrap:wrap;gap:12px"><a style="padding:15px 22px;background:#e5092b;font-weight:700" href="/previa/con-sesion">Ver con un jugador de ejemplo</a><a style="padding:15px 22px;outline:2px solid #fff;outline-offset:-2px;font-weight:700" href="/">Volver</a></p></body></html>`;
async function portada(request, env) {
  const res = await env.ASSETS.fetch(request);
  if (res.status !== 200) return res;
  const html = (await res.text()).replace("</head>", SCRIPT_SESION + "\n</head>").replace("</body>", etiqueta(conMuestra(request)) + "\n</body>");
  return pagina(html);
}
__name(portada, "portada");
async function atender(request, env) {
  const url = new URL(request.url);
  const { pathname } = url;
  const muestra = conMuestra(request);
  if (pathname === "/auth/refresh" && request.method === "POST") {
    return muestra ? json({ ok: true, access_token: "muestra", expires_in: 3600, user: muestra_default.jugador }) : json({ ok: false, error: "sin_sesion" }, 401);
  }
  if (pathname === "/auth/logout" && request.method === "POST") return Response.json({ ok: true }, { headers: galleta("", 0) });
  if (request.method !== "GET" && request.method !== "HEAD") return json({ ok: false, error: "solo_lectura" }, 503);
  if (pathname === "/previa/con-sesion") return ir(url, "/", galleta("1", 86400));
  if (pathname === "/previa/sin-sesion") return ir(url, "/", galleta("", 0));
  if (pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n");
  if (pathname.startsWith("/auth/")) return pagina(ENTRAR);
  if (pathname.startsWith("/api/arena/")) {
    const recurso = pathname.slice("/api/arena/".length);
    if (muestra && Object.hasOwn(muestra_default.respuestas, recurso)) return json(muestra_default.respuestas[recurso]);
    if (!PUBLICAS.test(pathname)) return json({ ok: false, error: "sin_sesion" }, 401);
    const r = await fetch(PRODUCCION + pathname + url.search, { headers: { accept: request.headers.get("accept") ?? "*/*" } });
    return new Response(r.body, { status: r.status, headers: { "content-type": r.headers.get("content-type") ?? "application/json", "cache-control": "no-store" } });
  }
  if (ARCHIVOS.test(pathname)) return ir(url, PRODUCCION + pathname + url.search);
  if (pathname === "/" || pathname === "/index.html") return portada(request, env);
  const destino = pathname === "/perfil" ? "/#perfil" : destinoAntiguo(url);
  if (destino) return ir(url, destino);
  const archivo = await env.ASSETS.fetch(request);
  if (archivo.status !== 404) return archivo;
  const no = await env.ASSETS.fetch(new Request(new URL("/no-encontrada", url)));
  return new Response(no.body, { status: 404, headers: no.headers });
}
__name(atender, "atender");
var vista_previa_default = {
  async fetch(request, env) {
    const res = await atender(request, env);
    const copia = new Response(res.body, res);
    copia.headers.set("x-robots-tag", "noindex, nofollow");
    return copia;
  }
};

// ../vants-arena/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../vants-arena/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-12hNdm/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = vista_previa_default;

// ../vants-arena/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-12hNdm/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=vista-previa.js.map
