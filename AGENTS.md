# VANTS · vants-arena (Worker `vants-web`)

Instrucciones comunes para los agentes que trabajan en este repo: ChatGPT Codex lee este archivo y
Claude Code lo lee a través de `CLAUDE.md`. Si cambias algo de aquí, cámbialo aquí y solo aquí.

## Qué es

Este repo es el Worker de Cloudflare **`vants-web`**, la web nueva de VANTS. Sirve **vants.cc**,
**www.vants.cc** (redirige a vants.cc) y **arena.vants.cc**. Sustituye poco a poco al Worker antiguo
`vants` (repo `VANTSGAMES/VANTS-web`): lo que la web nueva todavía no tiene se le pasa a `vants`.

## Cómo atiende cada petición

La entrada de producción es `src/vants-web.js` (`wrangler.toml` → `main`). Primero filtra:

- Hosts: vants.cc, arena.vants.cc, www.vants.cc y vants-web.vants.workers.dev; cualquier otro, 404. `fn.vants.cc` solo
  recoge `GET /fn/linker/api/link/callback` y lo pasa a vants.cc: es la dirección de vuelta que FACEIT tiene guardada.
  www redirige (GET/HEAD) y da 405 a las escrituras; workers.dev solo sirve portada, estáticos y salud.
- `/auth/*`: solo la lista `AUTENTICACION`. Descubrimiento OIDC (`/.well-known/*`) → `vants-integraciones`.
- Rutas antiguas (`/api`, `/int`, `/fn`, `/bot`, `/clipper`, salvo `/api/arena/*`): solo la lista cerrada
  `SERVICIOS`, en vants.cc y arena.vants.cc. El resto, 404; logros e insignias nunca pasan.
  Detalle y origen de la lista: `docs/paso-8-vants-web.md`.

Lo que pasa el filtro lo atiende la Arena de `src/worker.js`:

1. `www.vants.cc/...` → 301 a `https://vants.cc/...` (`src/antiguas.js`).
2. `/auth/*` → `vants-integraciones` por service binding, tal cual (`src/auth-proxy.js`). Login real con Google, Discord, Steam y email.
   `POST /auth/refresh` lleva un margen de un minuto (`src/renovar.js`): si el navegador corta la respuesta al recargar,
   repite un pase ya gastado y el servicio cerraría todas las sesiones del jugador; con el margen recibe la misma
   renovación, que se guarda cifrada en `arena_renovaciones`. Un pase gastado nunca se reenvía dentro del margen.
3. `/api/arena/salud`, `/api/arena/stats`, `/api/arena/yo`, `/api/arena/ranking`, `/api/arena/torneos`,
   `/api/arena/inicio`, `/api/arena/equipos`, `/api/arena/highlights`, `/api/arena/recompensas`,
   `/api/arena/novedades` y `/api/arena/novedades/<slug>` → solo GET (`src/salud.js`, `src/yo.js`,
   `src/ranking.js`, `src/torneos.js`, `src/inicio.js`, `src/equipos.js`, `src/highlights.js`,
   `src/recompensas.js`, `src/novedades.js`). El ranking lee las tablas públicas de FACEIT y VALORANT de `vants-integraciones` y
   devuelve solo lo que se muestra (sin XP antigua ni identificadores internos). En VALORANT salen todos los miembros del
   Discord de VANTS con rol de rango, también sin cuenta VANTS (`soloDiscord`), por decisión del propietario.
   La carrera semanal se retiró con la cola de partidas; `src/carrera.js` solo paga lo que se debía de la última semana jugada
   (`arena_carrera_pagos`). Nada de premios en dinero sin verificar antes los resultados. Los torneos leen `/api/tournaments` de `vants-integraciones` (próximos, en curso y
   finalizados), sin los de demostración y solo con los campos que se pintan. La portada cuenta las cuentas de
   la web nueva en D1 (solo el número), y lee de `vants-integraciones` los canales de Twitch y Kick y los clips
   de la comunidad, y también los últimos vídeos del YouTube de VANTS (si no hay clips). Los
   equipos leen `/api/teams` y `/api/teams/<slug>` y `/int/equipos/<slug>` de `vants-integraciones`
   (foto y nivel de FACEIT); el logo se sirve desde `vants.cc/int`. Los highlights son los clips públicos que
   sube la comunidad (`/clips/comunidad` de `vants-integraciones`; el vídeo y la portada se sirven desde `/int`
   y solo si son archivos de VANTS) y, detrás, los últimos vídeos del YouTube de VANTS. Las recompensas son
   los sorteos que publica VANTS (eventos de tipo `sorteo` de `/eventos` de `vants-integraciones`) y la tabla
   de créditos; `vants-integraciones` solo da esa tabla con sesión, así que `REGLAS` de `src/recompensas.js`
   es una copia de la suya (`integraciones/src/recompensas.js` y `creditos.js`): si cambia allí, cambia aquí.
   Lo de cada cuenta va por `/api/arena/cuenta/<recurso>` (`src/cuenta.js`), también `creditos` (saldo,
   tope, racha y bono de hoy) y `recompensas` (lo abonado). Las novedades juntan las mejoras de la web nueva
   (`MEJORAS` de `src/novedades.js`), los anuncios de VANTS (`/api/articles` de `vants`, sin autor ni los de
   demostración; el anuncio entero en `/api/articles/<slug>`, que hoy en `vants` no llega a ejecutarse y devuelve la
   página web: entonces el anuncio sale de la lista, sin cuerpo), los torneos próximos y en curso y los eventos de
   la comunidad. **Cada cambio que se lanza y se nota en la web añade su entrada a `MEJORAS`**, con la fecha en
   que llegó a producción.
   **VANTS no busca partidas** (decisión del propietario, 31/12/2026): la cola, las salas y la hora doble se quitaron y no deben volver
   salvo que lo pida. Las partidas ya jugadas siguen en D1 (`src/partidas-tablas.js`) y cuentan en el perfil, los logros y las
   difusiones: no se borran. Qué se quitó y qué se conserva, en `docs/competicion.md`.
   Tus equipos (`src/mis-equipos.js`): `GET /api/arena/mis-equipos` y `POST /api/arena/mis-equipos/<acción>` (`crear`,
   `unirse`, `salir`, `expulsar`, `codigo`, `logo`). Lo hace todo `vants-integraciones` (`/mis-equipos`, `/equipos/...`);
   aquí se filtra y nunca sale el `sub` de nadie: el capitán recibe un id propio de cada jugador. Si sale el último
   jugador, el servicio **borra el equipo**, también su ficha pública: por eso la vista pide escribir la etiqueta.
   Configuración: `/api/arena/ajustes` (`src/ajustes.js`; GET y `POST /<acción>`: `nombre`, `foto`, `redes`) y
   `/api/arena/conexiones` (`src/conexiones.js`; GET y `vincular`, `desconectar`, `canales`). El nombre lo guarda `vants`
   (`/api/account/perfil`, que solo admite el origen vants.cc y limita por IP) y, si lo acepta, Arena actualiza el suyo.
   La foto, las redes, los canales, Epic Games, Riot y YouTube son de `vants-integraciones`; las demás cuentas, del vinculador de
   `vants-functions` (`/fn/linker`). Al vincular se comprueba que la página es la oficial del proveedor, y la vuelta es a
   `/es/settings/connections` o `/perfil/cuentas`, que abren Conexiones con el resultado (`?linked=` o `?linkerr=`).
   YouTube vuelve a `/youtube`, que también usa VANTS PC: si se empezó en la web, esa página devuelve a Conexiones.
   Tickets (`src/tickets.js`): sorteos gratuitos con números, activados por evento. Ver `docs/competicion.md`.
   Canje (`src/canje.js`): `POST /api/arena/canje/codigo`. El PASE S4 se retiró por decisión del propietario: ni se vende ni se
   canjea por créditos, y no debe volver a la web (`vants-integraciones` y `vants-functions` aún lo conocen). Lo que no puede ser un código se para aquí, porque en
   `vants-integraciones` cada fallo gasta uno de los intentos de esa hora.
   Soporte (`src/soporte.js`): `GET /api/arena/soporte` (tus consultas y su estado) y `POST /api/arena/soporte/enviar`. Las
   guarda `vants-integraciones` (`/soporte`), que avisa al equipo en Discord y admite 5 al día por jugador.
   Torneos (`src/torneo.js`): `GET /api/arena/torneos/<slug>` es la ficha pública (datos, equipos confirmados, cuadro y
   partidos, sin capitanes ni identificadores) y `/api/arena/competir` lo de cada jugador: GET (inscripciones y equipos) y
   `POST /inscribir`. `vants` guarda la inscripción sin mirar si el torneo existe, está abierto o tiene plazas, así que se
   comprueba aquí. Los torneos los publica VANTS y nadie más: «Proponer torneo» se retiró por decisión del propietario
   (24/12/2026) y no debe volver a la web. `POST /competir/asistencia` es el check-in del capitán, desde una hora antes.
   Organizar (`src/organizar.js`, `/api/arena/organizar`): solo para el dueño (`esDueno`, y `organiza: true` en `/api/arena/yo`).
   GET `?torneo=<slug>` y POST `/abrir`, `/cambiar`, `/equipo`, `/asistencia`, `/sortear` y `/resultado`. Abrir y dar plazas lo hace
   `vants-integraciones` (`/admin/torneo`, `/admin/inscripcion`), que avisa a los jugadores; el cuadro se escribe en D1 con el
   identificador de cada equipo. **Un cruce no se cambia con UPDATE:** el disparador `tm_avanza` no mira la ronda y estropea la
   primera semifinal; se reemplaza la fila. Crea `arena_torneo_asistencia`. Cómo se lleva una copa: `docs/competicion.md`.
   Difusión (`src/difusion.js` y `src/difusiones.js`): el jugador la abre cuando va a emitir en Twitch o Kick.
   `GET /api/arena/difusion` y `POST /abrir`, `/cerrar`, `/overlay` y `/entendido`, con sesión; `GET /api/arena/overlay/<clave>`,
   sin ella, es lo que pinta la página `/overlay#<clave>` que se pone en OBS (sin identificadores de nadie). Guarda en D1
   `arena_difusiones`, `arena_difusion_partidas` y `arena_overlays`; las difusiones se borran a los 30 días. Mientras haya
   alguna abierta, el Durable Object `RevisorDifusiones` (`src/revisor.js`) las pone al día cada dos minutos con su alarma
   (señal en `/directos`; ELO y partidas en `/faceit/jugador`; las antiguas de VANTS, en D1). Media hora sin señal al empezar, o diez
   minutos de corte, y se cierra sola.
   Perfil público (`src/fichas.js`): `GET /api/arena/jugador/<dirección o pid>` (sin sesión, 60 s de caché) y
   `GET /api/arena/portada/<pid>-<versión>`; con sesión, `GET /api/arena/ficha` y `POST /guardar` y `/portada`. Cada persona
   tiene una dirección propia (`#u/<dirección>`; `/u/<…>` redirige). Se identifica por su `pid`, calculado como en `vants-integraciones`
   (`arena_accesos` dice de qué cuenta es), y nunca sale un `sub`, un correo ni el id de Discord. De `/u/<pid>` de ese servicio se
   leen cuentas, FACEIT, Fortnite, equipos y clips, y **no** el sello, las insignias ni los logros antiguos que también manda. El
   rango de Fortnite va aparte (`/epic/rangos?pid=`): Epic no lo da y `vants-integraciones` lo busca en Osirion. Tablas
   `arena_fichas`, `arena_accesos` y `arena_portadas`. «Creador verificado» es quien ha vinculado su Twitch o su Kick.
   Ese servicio y `vants` tardan varios segundos, así que la ficha contesta al momento con lo último que se supo
   (`arena_fichas.publico`, `src/ficha-servicio.js`) y lo de D1 (`src/ficha-partidas.js`). `alDia: false` dice que hay que volver
   a preguntar (`?ahora`, que lo guarda) y `sinRespuesta`, que algo falta por saberse: la web lo dice, nunca lo da por vacío.
   **El dueño de VANTS es una sola cuenta** (`DUENO` de `src/nombres.js`, su `pid`): solo ella sale como fundadora,
   tiene todos los planes y modera el chat. No se usan `/rol` ni el `fundador` de `vants-integraciones`, que valen también para quien
   comparte un vínculo con ella. Por lo mismo cada cuenta tiene su ficha (`pid` = huella de su `sub`) y nunca la de otra.
   **Un nombre es de quien lo tiene** (`arena_profiles`): no se repite, ni con otras mayúsculas, y los parecidos a FE1SS son del dueño.
   Los amigos salen en el perfil salvo que se quite en Configuración (`arena_sin_amigos`).
   En VALORANT, `#u/valorant-<huella>` abre una ficha de comunidad con datos del ranking, sin cuenta ni acciones sociales.
   `src/valorant.js` enlaza esa dirección con la ficha de VANTS al verificar Discord, también para quienes acceden por Steam o
   Google y lo vinculan. `arena_perfiles_valorant` relaciona dos identificadores públicos, nunca nombres ni correos. El vínculo
   se retira al desconectar Discord. La dirección solo funciona mientras se publique el rango y respeta el perfil oculto.
   Chat (`src/chat.js`): `GET /api/arena/chat` (tus equipos y lo que tienes sin leer; con `?canal=`, sus mensajes) y `POST
   /enviar`, `/borrar`, `/denunciar`, `/bloquear`, `/leido`, `/moderar` y `/entrada`, con sesión. Canales: `es` y `en`, de todos,
   y `equipo-<slug>`, solo de sus jugadores (lo dice `/mis-equipos` en cada petición), y `privado-<pid>-<pid>`, entre dos amigos. Los mensajes se guardan en D1
   (`src/comunidad-tablas.js`) 90 días y se van borrando al escribir otros. `SalaChat` (`src/sala.js`), un Durable Object por canal,
   solo avisa a quien lo tiene abierto, por WebSocket: se entra con una entrada de un solo uso, nunca con la sesión en la
   dirección, y si falla el chat sigue. Los límites de velocidad van en la misma sentencia que el alta. Tres denuncias de
   personas distintas ocultan un mensaje; el dueño de VANTS lo restaura, borra en el global y silencia; el capitán
   borra en el de su equipo. Imágenes, solo en el de equipo. Los enlaces se quedan como texto.
   Amigos (`src/amigos.js`): `GET /api/arena/amigos` (amigos, solicitudes, a quién sigues y a quién bloqueas) y `POST /pedir`,
   `/aceptar`, `/quitar` y `/seguir`, con sesión. `GET /api/arena/tarjeta/<alias o pid>` es la tarjeta de un jugador, y con
   sesión dice qué tienes con él; `GET /api/arena/buscar?q=`, los jugadores por su nombre o su dirección. Bloquear a alguien
   rompe la amistad y el seguimiento, y al bloqueado nunca se le dice. Cuándo entró cada uno solo lo ven sus amigos.
   En las listas públicas (ranking y equipos) sale el `pid`, que es público, para abrir su perfil; nunca el `sub`.
   Logros (`src/logros.js`): `GET /api/arena/logros` (lo que lleva el jugador) y `POST /api/arena/logros/visto`, con sesión. Son
   un sistema nuevo y propio: el catálogo está en `public/arena/logros-catalogo.js` (lo usan el navegador y el Worker), los
   secretos solo en `src/logros-secretos.js` (no salen hasta que se consiguen) y el cálculo, sin efectos, en
   `src/logros-metricas.js`. Lee FACEIT, conexiones, equipos, créditos, clips y torneos de sus servicios y las partidas antiguas
   en D1; revisa como mucho cada diez minutos y guarda `arena_logros`, `arena_logros_datos` y `arena_partidas_faceit`. Un
   nivel conseguido no se pierde nunca. Los que dependían de la cola están retirados (`RETIRADOS`): solo los ve quien los tiene. Un logro con `metrica: null` sale como «Pronto»: al existir lo que necesita, se le
   pone su métrica. Las insignias son dibujos propios (`public/arena/logros-dibujos.js`).
   **La cuenta de Cloudflare está en el plan gratuito**: 100.000 ejecuciones al día entre todos los Workers, 50 consultas a D1
   por ejecución y cinco tareas programadas, ya usadas (otra más hace fallar el despliegue, y `--dry-run` no lo avisa). Por
   eso lo periódico va con la alarma de un Durable Object y no con `[triggers]`, los archivos de `public/arena` y `public/ui`
   se sirven sin pasar por el Worker (`run_worker_first`; lo que no exista ahí responde 404) y nada pregunta al servidor cada
   pocos segundos.
   Las rutas con acciones se registran en `CON_ACCIONES` (`src/worker.js`) y usan las piezas de `src/acciones.js`
   (errores con código, cuerpo acotado y `pedirServicio`, que llama a un servicio con la sesión del jugador).
   `/api/arena/yo` lee los créditos, los equipos y la foto en vivo de `vants-integraciones`: `null` es que no respondió.
   Antes de todo eso, en GET y HEAD: las direcciones con idioma (`/es/...`, mapa `enlaces`) y las de la web
   anterior que ya tienen sección (`/torneos`, `/ranking`, `/equipos`, `/noticias`, `/registro`..., `src/antiguas.js`)
   redirigen con 302 a su sección.
4. `/` y `/index.html` → portada de `public/` con el script de sesión insertado (`src/inyectar.js`).
5. `/perfil` → 302 a `/#perfil`: el perfil se ve dentro de Arena. Archivos de `public/` (`/entrar`,
   `arena-sesion.js`, `ui/...`) en GET/HEAD. `/entrar?volver=/#seccion` vuelve a esa sección al terminar (solo
   secciones de Arena): lo usan los enlaces de invitación a un equipo (`#equipos?codigo=`).
   `/terminos`, `/privacidad`, `/eula`, `/descargas`, `/riot` y `/marcas` son páginas sueltas (`public/*.html`, con
   `documento.css` y `documento.js`): conservan su dirección porque están en Google, en las aplicaciones y en la revisión de
   Riot (App ID 907444). Los textos legales son copia literal de los de la web anterior: solo los cambia el propietario.
   `robots.txt` y `sitemap.xml` son de la web nueva: en el mapa del sitio solo van páginas que responden 200.
   `sw.js` y `registerSW.js` retiran del navegador el service worker de la web anterior; no se instala ninguno.
6. Todo lo demás → 404: la página `public/no-encontrada.html` en GET y HEAD, y JSON en lo demás. La web anterior (Worker
   `vants`) ya no se usa: lo que usaban VANTS PC, Clipper y la app Android está en `vants-integraciones` (`src/plataforma.js`).

Base de datos: D1 `vantsgg-data-v1` (binding `DB`, tablas `arena_*`). Bindings de servicio: `VANTS_FN`, `VANTS_INT`
y `VANTS_BOT` (ver `wrangler.toml`).

## Comandos

- Preparar el entorno (dependencias y Chromium): `bash scripts/preparar-entorno.sh`
- Todas las pruebas (Miniflare + Chromium/Playwright): `npm test`
- Solo las pruebas sin navegador (las que corre Cloudflare antes de desplegar): `npm run test:worker`

Las pruebas no salen a internet. Una prueba nueva que no abra el navegador **tiene que** ir en
`test:worker` (lo vigila `tests/scripts.test.mjs`).

## Despliegue

- **`main` es producción.** Cloudflare (Workers Builds, trigger «vants-arena main») despliega cada
  push a `main`: `npm ci && npm run test:worker` y, si pasa, `npx wrangler deploy`.
- GitHub Actions («Pruebas arena», `.github/workflows/pruebas.yml`) corre `npm test` completo en cada
  push y en cada PR. No despliega.
- **Vista previa** (`src/vista-previa.js`, `wrangler.preview.toml`): enseña una rama en `vants-arena-preview.vants.workers.dev` sin
  tocar producción. Solo lleva los archivos de la rama: ni base de datos, ni servicios, ni claves. Los datos públicos los lee de
  vants.cc sin sesión, `/previa/con-sesion` enseña un jugador inventado (`src/muestra.json`, que genera `scripts/muestra.mjs`) y todo lo
  que escriba responde 503. La publica un flujo de `VANTS-web` que solo vive en su rama
  `claude/vista-previa-arena`: lleva una copia de estos archivos en `vista-previa-arena/` (los dos repositorios son privados) y publica
  con cada push. Esa rama no se fusiona nunca.
- **Ningún agente despliega a mano** ni guarda tokens de Cloudflare en el repo o en GitHub: no hacen falta.

## Reglas que no se rompen

- No borrar nunca las bases D1 `vants-arena-data-v1` ni `vantsgg-data-v1`.
- No borrar un Worker antes de mover su dominio y comprobar el nuevo destino.
- No tocar los demás Workers (`vants-functions`, `vants-integraciones`, `vants-recursos`, `vants-track`,
  `vants-bus`, `vantsbot`, `vants-ai`, `vants-ai-gateway`, `vants-command-preview`,
  `vants-faceit-webhook`) salvo que el propietario lo pida.
- No desactivar la observability del Worker.
- No duplicar claves de terceros (Twitch, Discord, Faceit, Stripe, Gemini, etc.): viven en
  `vants-integraciones` y se usan a través de él.
- Nada de los logros ni insignias antiguos (dataset `ach`, `vants-logros-db`): todo es nuevo en la web nueva. Los Logros de
  ahora (`src/logros.js`) no leen de allí, y sus nombres, textos y dibujos son propios.
- No copiar recursos, código, textos ni diseño de otra plataforma, y no presentar una alianza como hecha si no lo está.
- Los datos personales de los jugadores y del propietario son privados: no van en commits, logs ni servicios externos.
- Cada fase se comprueba antes de pasar a la siguiente.

## Forma de trabajar

- Una rama por tarea: `claude/<tema>` para Claude, `codex/<tema>` para Codex. Abre un PR contra `main`;
  «Pruebas arena» tiene que pasar. Solo se empuja directo a `main` si el propietario lo pide.
- Antes de empezar, mira los PR abiertos para no pisar el trabajo del otro agente.
- Primero la prueba que falla, luego el código que la hace pasar (TDD). Pruebas en `tests/*.test.mjs`
  con `node:test`, Miniflare (`tests/helpers/entorno.mjs`) y Chromium (`tests/helpers/navegador.mjs`).
- Código, comentarios, commits y PR en español.
- JavaScript de módulos ES sin dependencias en producción y sin paso de build.

## Estado (21/12/2026)

Hecho: login real en arena; vants-web sirve los tres dominios; `vants-integraciones` (binding `VANTS`) y
`vants-ai-gateway` (binding `VANTS_WEB`) apuntan a vants-web; borrado el Worker `vants-arena-preview`;
despliegue con Workers Builds; cuenta, configuración, comunidad y Highlights (Codex, #2); en producción la
entrada `src/vants-web.js` con la lista cerrada de rutas antiguas (PR #1 de Codex ampliado con las rutas en uso).

Pendiente:
- `vants-ai-gateway` vive en `feispla/vantscore` (`workers/gateway-prod`); su `wrangler.jsonc` ya dice
  `VANTS_WEB` → `vants-web` (feispla/vantscore#13). Los despliegues de vantscore desde GitHub fallan desde el
  17/12 sin desplegar nada: al del gateway le falta `zod` y al de `vants-ai` la carpeta `workers/command-preview/public`.
- `vants-faceit-webhook` vive en `VANTSGAMES/VANTS-Bus`, carpeta `faceit-webhook/` (el repo antiguo se archiva) y se
  despliega a mano: `cd faceit-webhook && npx wrangler deploy`. El despliegue automático de `vantsbot` ignora esa carpeta.
- `feispla/VANTScloud` vive en `VANTSGAMES/VANTS-Clipper`, carpeta `cloud/`. `feispla/VANTSstudio` se archiva (sin Workers ni DNS).
- Menores: HEAD da 405 en `/api/arena/*`; `/api/arena/yo`
  escribe en D1 en cada llamada; espera de 200 ms en la primera carga; `/api/arena/salud` es pública;
  el script de sesión no lleva versión.
- Siguientes proyectos:
  - **Identidad propia** (decisión del propietario, 31/12/2026; sustituye a la «opción B», que pedía parecerse a otra
    plataforma): VANTS se reconoce por sí mismo, se hace desde Venezuela y mira al mundo. El sistema de diseño está en
    `docs/identidad.md` y en `public/arena/identidad.css`: léelo antes de tocar una vista. En una frase: la noche de
    Caracas. Imagen propia a todo lo ancho fundida en negro, letra Archivo alta y apretada, el corte inclinado de la V para separar
    piezas y paneles oscuros. El propietario rechazó la versión de las líneas verticales y la letra ancha: no la recuperes. No se copia nada de otra plataforma: ni recursos, ni código, ni textos, ni forma.
    La cáscara es `public/arena/cabecera.js`: arriba, tres zonas (Compite, Comunidad y Gana) y debajo las páginas de
    la que está abierta; en el móvil, la barra de abajo con Torneos en el centro (`movil.js`) y un menú con las mismas zonas. Una
    sección nueva se añade a `ZONAS`, al buscador (`buscador.js`) y a la Guía. `public/index.html` es una página corta, sin maqueta.
    Las direcciones con idioma (`/es/cs2/play`…) se conservan porque ya se han repartido y porque Steam vuelve a una de ellas; las
    propias son `/donde-jugar`, `/ranking`, `/torneos`, `/guia`… (`src/antiguas.js`).
    Lo avanzado de la portada: `estadio.js` mueve la imagen con WebGL propio (sin tarjeta gráfica, con «reducir movimiento», bajo
    consumo o ahorro de datos queda la imagen) y `cuadro.js` arma y juega de prueba un cuadro, sin guardar nada, y pasa lo elegido al
    diálogo (`#torneos?crear&juego=…&plazas=…&nombre=…`). El corte entre secciones está en `principal.js`; las acciones de Ctrl K, en
    `buscador.js`.
    Opciones abre Configuración en la columna derecha y en el menú móvil. Conexiones es una pestaña de Configuración.
    Los antiguos enlaces a Ecosistema abren la Guía. **Dónde jugar** (`#plataformas`, `plataformas.js`): primero los torneos de VANTS y los que crean los jugadores
    (`#torneos?crear` abre el diálogo); para una partida suelta de CS2, y solo como otra opción, Overskill. **VANTS no puede parecer que depende
    de Overskill** (decisión del propietario): lo de VANTS va siempre delante, y en Inicio Overskill solo sale al final. La página cuenta las dos formas de jugar, el camino hasta el perfil y cómo podría ser la colaboración
    (lo que hay hoy en una columna y lo que solo es una propuesta en otra). Overskill es independiente: **no hay ningún acuerdo y no
    se puede dar a entender que lo haya** (`acuerdo: false`) hasta que el propietario lo diga. El enlace avisa antes de salir, no lleva datos de nadie, y no se cargan sus imágenes ni su código. Cada plataforma
    conserva su marca, sus usuarios, sus datos, sus reglas y sus servicios; vincular cuentas solo sería con una API autorizada y
    con el permiso de cada jugador.
    Ranking con datos reales (`public/arena/ranking.js`): FACEIT de
    CS2 y rango de VALORANT. Torneos con datos reales
    (`public/arena/torneos.js`): Descubrir, Mis torneos (recurso de cuenta `inscripciones`) y Finalizados; la ficha con su
    cuadro y la inscripción en `#torneos?<slug>` (`torneo.js`), con sus cuatro pasos (inscripción, check-in, cuadro y campeón) y la
    pestaña «Organizar» (`organizar.js`), que solo ve el dueño; abre torneos en `#torneos?organizar`. Inicio con datos reales
    (`public/arena/inicio.js`): cifras, los tres carteles de «Compite en VANTS», directos, torneos,
    jugadas recientes y los dos rankings; sin sorteos porque VANTS no los tiene. Equipos con datos reales (`public/arena/equipos.js`):
    tarjetas con plantilla y países, jugadores de los equipos y, con sesión, Mis equipos (`public/arena/mis-equipos.js`):
    crear, invitar con código o enlace, logo, retirar jugadores y salir, sin pasar por `vants`. Las vistas piden con la
    sesión a través de `pedirArena` (`public/arena/api.js`, que renueva el acceso) y preguntan con `dialogoForm`
    (`base.js`). Highlights con datos reales
    (`public/arena/highlights.js`): un highlight por pantalla con su reproductor, Compartir (enlace
    `#cs2/clips?<id>`), el vídeo o YouTube, y flechas, espacio y M; YouTube y Allstar solo se cargan al pulsar
    (youtube-nocookie) y con sesión hay enlace a «Tus clips» (`clips.js`). Recompensas con datos
    reales (`public/arena/recompensas.js`): Descubrir (sorteos de VANTS, cómo se ganan créditos y el canje),
    En juego (saldo, racha, bono diario que se reclama en `/int/creditos/bono`, y los torneos en los que juegas)
    e Historial (lo abonado y los sorteos finalizados). El canje de códigos va en un diálogo (`canje.js`);
    `#recompensas?codigo` y `?historial` lo abren directamente. Las secciones de ejemplo de la demo que ya existen
    de verdad redirigen a ella (`MUDADAS` en `public/arena/principal.js`).
    Novedades con datos reales (`public/arena/novedades.js`): por meses y por tipo (Mejoras, Anuncios, Torneos,
    Eventos); el anuncio entero se lee en `#novedades?<slug>`, los torneos abren su ficha y los eventos su enlace.
    Mi perfil dentro de Arena (`#perfil`, `public/arena/perfil.js`): portada
    de lado a lado con foto, insignias, dirección, país, frase y redes, y las pestañas Canal (solo creadores: clips,
    dónde emite y cómo juega), Resumen, Análisis, Historial, Highlights y Logros. Las vistas están en `ficha.js` (cabecera, Canal
    y Resumen), `ficha-analisis.js` y `ficha-historial.js`, con las piezas de `ficha-piezas.js`; `ficha-datos.js` pide los datos y
    cada vista se pinta primero con huecos, después con lo guardado y otra vez con lo nuevo, solo en los bloques que cambian
    (`pintarEn`). Los mapas son dibujos propios (`public/ui/mapas`). Son las mismas para tu perfil y para el que ven los demás (`#u/<dirección>[/pestaña]`, `jugador.js`); en el tuyo, el Resumen
    lleva además tu cuenta, tus créditos con los últimos movimientos (`#perfil?movimientos`) y tus equipos. La dirección, la
    frase, el país, la portada y ocultarlo se cambian en Configuración (`ficha-ajustes.js`). Las banderas son imágenes
    (`paises.js`, `public/ui/banderas`) porque Windows no pinta las de los emojis. Sin comentarios. La página suelta
    `/perfil` ya no existe y lleva allí.
    Chat (`public/arena/chat.js`, se abre desde la columna derecha, `social.js`, debajo del nombre del jugador): una ventana con el global, por idiomas, o el
    de tu equipo: quién hay, mensajes en directo, imágenes, emojis, y menús para borrar, denunciar y bloquear.
    Jugadores: cualquier elemento con `data-jugador="<pid>"` enseña su tarjeta al pasar el ratón (`tarjeta.js`), y los botones de
    seguir y agregar son los mismos en la tarjeta y en el perfil (`amigos.js`, que también pinta el panel de amigos y los contactos
    de Configuración). Con `data-canal` se abre una conversación. El buscador es `buscador.js`.
    Configuración de verdad (`#configuracion`, `public/arena/ajustes.js` y `conexiones.js`): nombre, foto (se recorta en el
    navegador, `imagen.js`), redes, cuentas vinculadas (Riot espera a que aprueben la aplicación) y canales de directo. Un
    cambio de nombre o de foto se ve sin recargar: `ajustes.js` avisa a `arena-sesion.js` con el evento `arena:jugador`.
    Guía (`#guia`, `public/arena/guia.js`): primeros pasos con lo que falta por conectar, cómo salen los clips y todas las
    funciones con su enlace. Si una sección cambia, se cambia también ahí.
    Soporte de verdad (`#soporte`, `public/arena/soporte.js`): enviar una consulta, ver las tuyas con su estado y ayuda
    rápida; `#soporte?disputa` (y `?cuenta`, `?torneos`, `?pagos`…) llega con el tema elegido.
    Planes (`#planes`, `public/arena/planes.js`; tu plan, en `/api/arena/planes`, `src/planes.js`, y en Configuración → Plan y
    pagos): Gratis, VANTS PRO y VANTS CREATOR, y solo lo que cada uno da ya en esta web. Gratis se elige
    sin pagar (la elección se recuerda en el navegador) y los otros dos se compran en la página de Stripe:
    `POST /api/arena/planes/comprar` pide la dirección a `vants-functions` y se niega si ya hay un plan de pago activo (se
    cobrarían los dos). El aviso de Stripe activa el plan en `vants-functions`, cuyo código de cobro sale de `VANTS-web`
    (`script/ci/parchear-pagos.mjs`, workflow `functions-pagos.yml`, que publica solo el propietario o con su permiso).
    Cancelar o cambiar de plan se pide por soporte: aún no hay forma de hacerlo en la web. La vuelta de Stripe (`/membresias?paid=…`) abre `#planes?pago=hecho` o `?pago=cancelado`.
    Falta: la dirección en la barra sin `#`.
  - VANTS Highlights: Allstar para los clips de CS2 y League of Legends, que se guardan en Allstar y se ven solo en su
    reproductor (sus condiciones prohíben copiarlos y revenderlos). Desde la web no se suben vídeos (decisión del
    propietario); VANTS PC sigue publicando los suyos. Una sola biblioteca en la que cada clip muestra cómo se creó.
    Hecho de Allstar: `vants-integraciones` pide el clip de una partida (`crearClip`, `integraciones/src/allstar.js` de
    `VANTS-web`), recibe los avisos en `vants.cc/int/allstar/webhook` y guarda su estado en `integ_allstar_clips`. Los
    listos salen en Highlights (`/allstar/clips`, interna) mezclados por fecha con los de la comunidad, en su
    reproductor (`public/arena/allstar.js`), que solo se carga al pulsar. Cada clip gasta créditos de Allstar.
    **Pedir un clip no es gratis**: solo con un plan de pago (decisión del propietario). Se pide en «Tus clips»
    (`public/arena/clips.js`) pegando el enlace de descarga que da Steam (`replayN.valve.net`); `/api/arena/clips`
    (`src/clips.js`) lo pasa a `vants-integraciones` (`/allstar/pedir` y `/allstar/mios`), que comprueba el plan, el
    Steam vinculado (Allstar busca al jugador por su SteamID) y el límite (3 cada siete días con PRO, 6 con CREATOR o
    SOCIO) y guarda quién lo pide en `integ_allstar_pedidos`. VANTS PC usa las mismas rutas con la sesión del
    jugador: contrato en `docs/clips-desde-el-launcher.md`.
    Falta: las partidas de FACEIT (permiso de descargas de FACEIT).
    Los clips que cada jugador ya tiene en su cuenta de Allstar salen solos, y eso no cuesta créditos. `vants-integraciones`
    (`integraciones/src/clipsAllstar.js`) los lee por su SteamID y los guarda en `player_integrations` y `player_clips`;
    solo de quien tiene Steam y Discord vinculados en la misma cuenta y está en el servidor de Discord. La web los pide en
    `/allstar/comunidad`: en Highlights con autor, filtros, destacados y «Cargar más» (`src/highlights.js`), y en el perfil
    (`src/fichas.js`). Solo de quien pulsa «Conectar» en su fila de Configuración › Conexiones
    (`allstar_conexiones`; al desconectar se borran de VANTS): Allstar no tiene página para autorizarlo. En «Tus clips» se buscan y se ocultan
    (`/api/arena/clips/revisar` y `/visible`). Sus condiciones prohíben descargar, editar o volver a subir los vídeos sin un acuerdo
    escrito, así que no se les pone la intro de VANTS ni van a YouTube. VANTS nunca pide la contraseña de Allstar. Si cambian los
    dos, se lanza primero el servicio y después la web.
