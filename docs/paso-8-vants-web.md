# vants-web en producción: entrada `src/vants-web.js`

`wrangler.toml` despliega `src/vants-web.js` (Workers Builds, en cada push a `main`). Esa entrada filtra y
delega el resto en la Arena de `src/worker.js`. Es el único archivo de despliegue: ya no hay
`wrangler.vants-web.json`.

## Qué hace con cada host

| Host | Superficie |
| --- | --- |
| vants.cc y arena.vants.cc | Arena, login (`/auth/*` de la lista), descubrimiento OIDC, `/api/arena/*` y la lista cerrada de rutas antiguas. Las páginas que Arena no tiene pasan al Worker `vants` con su host. |
| www.vants.cc | GET y HEAD redirigen (301) a vants.cc con la consulta. Las escrituras reciben 405. |
| fn.vants.cc | Solo `GET /fn/linker/api/link/callback` (la vuelta de FACEIT al vincular) redirige (302) a vants.cc con la consulta. Lo demás, 404. |
| vants-web.vants.workers.dev | Portada, estáticos y salud. Sin sesión, sin API de jugador y sin rutas antiguas. |
| Cualquier otro | 404. |

arena.vants.cc tiene la misma lista que vants.cc porque las páginas de la web anterior que se abren allí
llaman a esa API.

## Lista cerrada de rutas antiguas (`SERVICIOS` en `src/vants-web.js`)

Solo se miran las rutas que empiezan por `/api`, `/int`, `/fn`, `/bot` o `/clipper` (salvo `/api/arena/*`).
Lo que no está en la lista recibe 404; un método que la ruta no admite, 405. Nada de eso llega a otro Worker.

| Destino | Qué pasa |
| --- | --- |
| VANTS_WEB → `vants` | Catálogo, torneos, inscripción y gestión de torneos, salas en vivo, equipos, artículos, Twitch, YouTube, FACEIT, clips destacados, `/api/account/perfil` y `/api/account/progreso`, salud del bot y Clipper (`/clipper/v1/*`). |
| VANTS_INT → vants-integraciones | `/int/<prefijo>/...` para los prefijos de `PREFIJOS_INT` (sin `/int`), `/int/auth/{refresh,email/start,email/verify}` y `/api/ai/{estado,asistente}` (sin `/api`). |
| VANTS_FN → vants-functions | Vinculación de cuentas, página e inicio de pago de Stripe y su webhook, con la ruta y el cuerpo intactos. |

Fuera a propósito: logros e insignias (`/int/logros*`, `/int/insignias*`, `/api/*badges*`,
`/api/*achievements*`), `/int/quien` (interno), `/api/webhooks/faceit` (tiene su propia regla de zona) y
cualquier ruta con `%` o segmentos vacíos.

## De dónde sale la lista

`tests/fixtures/rutas-en-uso.json` recoge lo que se usa hoy: 7 días de registros del Worker `vants`
(hasta el 21/12/2026), el código de la web anterior (`VANTS-web/client`), Clipper y las llamadas internas de
vants-integraciones y vants-ai-gateway por binding. `tests/vants-web-rutas.test.mjs` comprueba que cada una
llega a su servicio en vants.cc y en arena.vants.cc.

Si la web anterior, Clipper o integraciones estrenan una ruta, hay que añadirla a `SERVICIOS` (o su prefijo a
`PREFIJOS_INT`) y a la lista de pruebas. Para saber qué llamadas siguen dependiendo de `vants`, mira los
registros `arena_legado` en la observability de vants-web (`src/legado.js`).

## Lo que sigue dependiendo de `vants`

Las rutas de VANTS_WEB y las páginas de la web anterior. `vants` no se retira hasta portar esa API (ver
`AGENTS.md`). Apuntar `VANTS_WEB` a vants-web produciría un ciclo.
