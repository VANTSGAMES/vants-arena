# vants-web en producción: entrada `src/vants-web.js`

`wrangler.toml` despliega `src/vants-web.js` (Workers Builds, en cada push a `main`). Esa entrada filtra y
delega el resto en la Arena de `src/worker.js`. Es el único archivo de despliegue: ya no hay
`wrangler.vants-web.json`.

## Qué hace con cada host

| Host | Superficie |
| --- | --- |
| vants.cc y arena.vants.cc | Arena, login (`/auth/*` de la lista), descubrimiento OIDC, `/api/arena/*` y la lista cerrada de rutas de los otros servicios. Una dirección que no existe da la 404 de la web (`public/no-encontrada.html`). |
| www.vants.cc | GET y HEAD redirigen (301) a vants.cc con la consulta. Las escrituras reciben 405. |
| fn.vants.cc | Solo `GET /fn/linker/api/link/callback` (la vuelta de FACEIT al vincular) redirige (302) a vants.cc con la consulta. Lo demás, 404. |
| vants-web.vants.workers.dev | Portada, estáticos y salud. Sin sesión, sin API de jugador y sin rutas de otros servicios. |
| Cualquier otro | 404. |

## Lista cerrada de rutas de otros servicios (`SERVICIOS` en `src/vants-web.js`)

Solo se miran las rutas que empiezan por `/api`, `/int`, `/fn`, `/bot` o `/clipper` (salvo `/api/arena/*`).
Lo que no está en la lista recibe 404; un método que la ruta no admite, 405. Nada de eso llega a otro Worker.

| Destino | Qué pasa |
| --- | --- |
| VANTS_INT → vants-integraciones (`src/plataforma.js`) | Lo que usan VANTS PC, Clipper y la app Android: torneos, inscripción, partidos, equipos, `/api/account/perfil` y los clips (`/clipper/*`). |
| VANTS_BOT → vantsbot | `POST /bot/`: Discord manda ahí los comandos del bot. |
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

Si Clipper, VANTS PC o integraciones estrenan una ruta, hay que añadirla a `SERVICIOS` (o su prefijo a
`PREFIJOS_INT`) y a la lista de pruebas.

Nada depende ya del Worker `vants` (la web anterior): vants-web no tiene binding con él.
