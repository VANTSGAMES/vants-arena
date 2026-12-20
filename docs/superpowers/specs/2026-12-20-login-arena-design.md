# Login real en arena.vants.cc — diseño

Fecha: 2026-12-20 · Estado: pendiente de aprobación

## 1. Para qué

arena.vants.cc será la web definitiva de VANTS y sustituirá a vants.cc cuando se mueva el
dominio. Hoy su frontend es una demo (todo se guarda en la pestaña; el botón dice
"Entrar en demo"). Queremos que **jugadores reales entren ya**, antes del cambio de dominio,
con **la misma cuenta VANTS que usan en vants.cc**, y vean su perfil y sus datos migrados.
El día del cambio de dominio el login tiene que seguir funcionando sin rehacerlo.

## 2. Objetivos

- Entrar con **Google, Discord, Steam y email con código**.
- Una sola cuenta: la sesión la emite `vants-integraciones`, igual que en vants.cc.
- En la cabecera de arena, el botón de perfil muestra el **nombre y la foto reales**
  (o "Entrar" sin sesión).
- Página `/perfil` real, de solo lectura, con:
  - nombre y foto;
  - **créditos**: saldo, racha y últimos movimientos;
  - **equipos**: nombre (slug), juego y rol.
- Cerrar sesión de verdad.
- Un jugador que nunca tuvo cuenta puede registrarse con los mismos proveedores; arena lo
  da de alta en `vantsgg-data-v1` la primera vez que entra.

## 3. Fuera de alcance

- **Logros e insignias**: en la web nueva empiezan de cero. No se muestran ni se leen.
- Editar perfil, créditos o equipos.
- Convertir en reales las pantallas de la demo (billetera, tienda, torneos, equipos de prueba).
- Login con Riot o Play Games (sirven para vincular cuentas de juego, no para entrar).
- VANTS Highlights (proyecto siguiente).
- Reconstruir el frontend (opción B, antes de Highlights).

## 4. Lo que haría fracasar esto aunque funcione

- Que un jugador real crea que una acción de la demo (comprar, cambiar de plan, inscribirse)
  es real.
- Que el login de **vants.cc** cambie o se rompa.
- Que un jugador vea datos de otro, o que se expongan emails o vínculos de identidad.
- Que se cierren todas las sesiones de un jugador por renovar dos veces la misma sesión
  (ver 7.4).
- Copiar claves de terceros (Google, Discord, Resend…) al Worker de arena.
- Guardar el refresh token fuera de su cookie HttpOnly.

## 5. Restricciones

- **Excepción aprobada:** se puede cambiar `vants-integraciones`, y solo para lo descrito en
  7.1. Su código está en `VANTSGAMES/VANTS-web`, carpeta `integraciones/`, y se despliega con
  `.github/workflows/integraciones-deploy.yml` (pasa pruebas antes). El código desplegado hoy
  coincide con el último commit de `main` (0b2245b).
- Ningún otro Worker cambia.
- El frontend de arena es un único `index.html` compilado, sin código fuente. No se edita.
  Navega con `#` (`#inicio`, `#perfil`…), así que las rutas reales `/entrar` y `/perfil` no
  chocan con las suyas.
- El Worker `vants-arena-preview` sirve los assets directamente y solo ejecuta código en las
  rutas de `run_worker_first`. La observability sigue activada.
- Los datos migrados están en `vantsgg-data-v1` (copia de hoy). No se borra ninguna base.

## 6. Enfoques

Decidido con el propietario: **A ahora, B antes de Highlights.**

- **A — Páginas reales junto a la demo (elegido ahora).** `/entrar` y `/perfil` nuevas con el
  estilo de arena, y un script que el Worker inserta en la demo para cambiar el botón de perfil.
  Rápido. El resto sigue siendo demo y cada función real futura tendría que ir al lado.
- **B — Reconstruir el frontend como proyecto real (después).** React + Vite en un repositorio,
  con el login dentro de sus pantallas. Es la base de la web definitiva. Todo el servidor de A
  (7.1–7.3) se reutiliza tal cual; solo se tiran las páginas temporales.
- **Descartado — modificar el archivo compilado:** frágil; cualquier cambio puede romper la web.
- **Descartado — login propio de arena con sus propias apps OAuth:** obliga a copiar claves de
  terceros a arena y crea una segunda base de cuentas.
- **Descartado — cookie de sesión compartida con `Domain=.vants.cc`:** también exige cambiar
  `vants-integraciones` y expone la sesión a todos los subdominios.

## 7. Cómo se construye (decidido)

### 7.1 Cambio en `vants-integraciones` (repo VANTS-web, `integraciones/`)

Hoy la vuelta de Google, Discord y Steam está fijada a `SITE_URL` (`https://vants.cc`) en
`src/auth.js` (start, callback, redirecciones de error y redirección final).

- Nueva variable `AUTH_SITE_ORIGINS` en `wrangler.toml [vars]`:
  `"https://vants.cc,https://arena.vants.cc"`. Solo los orígenes de esta lista pueden recibir
  la vuelta del login. (No se reutiliza `SITE_ORIGINS`: incluye `vants.prod.page` y
  `preview.vants.cc`, que no están registrados en Google y hoy caen en vants.cc.)
- Función `siteBaseDe(url, env)`: devuelve `url.origin` si está en `AUTH_SITE_ORIGINS`; si no,
  `SITE_URL`. Se usa en `/auth/google/*`, `/auth/discord/*` y `/auth/steam/*`:
  - `redirect_uri` de Google/Discord: si la base es `SITE_URL`, se mantiene exactamente el valor
    actual (`GOOGLE_OAUTH_REDIRECT_URI` / `DISCORD_REDIRECT_URI`); si es otra base de la lista,
    `<base>/auth/<proveedor>/callback`. Start y callback deben calcular el mismo valor
    (el intercambio de código lo exige).
  - Steam: `openid.return_to` y `openid.realm` con la base.
  - Redirecciones de error (`/entrar?auth_error=…`) y redirección final (`base + returnTo`) con
    la base.
- Añadir `https://arena.vants.cc` a `SITE_ORIGINS` (CORS).
- El flujo de la app nativa (`native=1`) no cambia.
- Pruebas (junto a `tests/loginDiscord.test.mjs` y `tests/loginSteam.test.mjs`, y una nueva
  para Google): desde vants.cc todo queda igual que hoy; desde arena.vants.cc la vuelta va a
  arena; desde un origen fuera de la lista, a vants.cc.
- Se entrega como PR en VANTS-web; el propietario lo revisa y lo fusiona.

### 7.2 Pasos que solo puede hacer el propietario

- Google Cloud Console, cliente OAuth de `GOOGLE_OAUTH_CLIENT_ID`: añadir la URI de
  redirección autorizada `https://arena.vants.cc/auth/google/callback`.
- Discord Developer Portal, app de `DISCORD_CLIENT_ID`: añadir el redirect
  `https://arena.vants.cc/auth/discord/callback`.
- Steam: nada.
- Crear el repositorio donde vivirá el código de arena (propuesta: `VANTSGAMES/vants-arena`).
  Hasta entonces está en `/home/user/vants-arena` de una sesión temporal.

### 7.3 Worker de arena (`vants-arena-preview`)

- `run_worker_first`: `/api/arena/*`, `/auth/*`, `/` y `/index.html`.
- **`/auth/*`**: se reenvía tal cual a `env.VANTS_INT.fetch(request)`, conservando la URL de
  arena (así `vants-integraciones` ve el origen arena.vants.cc) y devolviendo la respuesta sin
  tocar. Las cookies (`vants_rt`, `vants_oidc`) quedan en arena.vants.cc.
- **`/` y `/index.html`**: se sirve el asset y, con HTMLRewriter, se añade
  `<script src="/arena-sesion.js" defer>` una sola vez. Si algo falla, se sirve la página sin
  tocar.
- **`GET /api/arena/yo`** (sustituye a `/api/arena/sesion`, que comprobaba la sesión de agentes
  de IA y no la de jugadores; se elimina):
  - Exige `Authorization: Bearer <access_token>`. Lo valida llamando a
    `env.VANTS_INT` → `GET /auth/me` con esa cabecera (devuelve `sub`, `email`, `name`,
    `picture`, `amr`). Sin token o con token inválido → 401.
  - Busca la cuenta en `vantsgg-data-v1`: `arena_accounts.id = sub`, y los subjects que le
    pertenecen según `arena_identity_links`.
  - Devuelve solo datos del propio jugador: nombre (`arena_profiles` / `perfiles_publicos`;
    si no hay, `name` del token), foto (`integ_foto` por `pid = sha16(sub)` como en
    `integraciones/src/perfiles.js`; si no hay, `picture` del token), créditos
    (`integ_creditos` y los últimos movimientos de `integ_creditos_mov`) y equipos
    (`integ_equipo_miembros` + `integ_equipos`), todo desde `arena_migration_rows`.
  - **Regla:** si un dato no se puede atribuir con certeza a la cuenta del jugador, no se
    muestra.
  - Primera vez (no hay cuenta): crea `arena_accounts(id = sub)` y `arena_profiles` con el
    nombre del token, y responde `nuevo: true`.
  - Nunca devuelve emails ni vínculos de identidad. Sin CORS (mismo origen).
    `Cache-Control: no-store`.
- `/api/arena/salud` y `/api/arena/stats` se mantienen.

### 7.4 Sesión en el navegador

- La sesión se restaura con `POST /auth/refresh` (cookie HttpOnly), igual que el cliente de
  vants.cc (`client/src/lib/auth.tsx`). El access token vive solo en memoria.
- **Cada renovación invalida la anterior, y reutilizar una ya renovada revoca todas las
  sesiones del jugador** (`rotarSesion`, también las de vants.cc). Por eso: nunca dos
  renovaciones a la vez en el mismo navegador. Una renovación por carga de página, serializada
  entre pestañas (por ejemplo con `navigator.locks`), y reutilizando el access token vigente
  si otra pestaña acaba de renovar.

### 7.5 Páginas (assets estáticos en `public/`)

- **`/entrar`**: estilo de arena (variables de color y fuentes de su `index.html`: rojo
  `#ff193b`, fondo `#0a0b0f`, Inter / Oxanium / Saira).
  - Botones Google, Discord y Steam → `/auth/<proveedor>/start?returnTo=/perfil`.
  - Email: campo de correo → `POST /auth/email/start` → campo de código →
    `POST /auth/email/verify` → `/perfil`.
  - Muestra `auth_error` en castellano claro. Si ya hay sesión, va a `/perfil`.
- **`/perfil`**: restaura la sesión, llama a `/api/arena/yo` y muestra nombre, foto, créditos y
  equipos. Botones "Volver a Arena" (`/`) y "Cerrar sesión" (`POST /auth/logout` → `/`). Sin
  sesión → `/entrar`. Jugador nuevo: perfil vacío con un mensaje de bienvenida.
- **`/arena-sesion.js`** (insertado en la demo):
  - Restaura la sesión (7.4).
  - Con sesión: cambia el texto y la foto de los botones de perfil (`button.profile`,
    `button.feiss`, `aria-label="Entrar en demo"`) por el nombre y la foto reales, y vuelve a
    aplicarlo si React los redibuja (MutationObserver). Al pulsarlos → `/perfil`.
  - Sin sesión: el texto pasa a "Entrar" y al pulsar → `/entrar`.
  - Con sesión, muestra un aviso fijo y discreto: "Has entrado con tu cuenta VANTS. El resto de
    Arena es una demo: aquí no se compra ni se registra nada."
  - Si no encuentra los botones, no hace nada: la demo sigue igual.

### 7.6 Orden de puesta en marcha

1. Worker de arena (7.3) y páginas (7.5). El **email con código ya funciona entero** en este
   paso, porque no depende del cambio de 7.1.
2. El propietario registra las dos URIs (7.2).
3. Se fusiona y despliega el PR de 7.1 → Google, Discord y Steam funcionan en arena.

### 7.7 Verificación

- Con cada proveedor, entrar desde arena termina en `arena.vants.cc/perfil` con los datos
  correctos.
- En vants.cc, los cuatro proveedores siguen funcionando y vuelven a vants.cc.
- Un jugador migrado ve sus créditos y equipos; uno nuevo ve el perfil vacío.
- `/api/arena/yo` sin token → 401; nunca devuelve datos de otro jugador.
- Dos pestañas abiertas y recarga rápida: la sesión no se revoca.
- Cerrar sesión funciona y la demo sin sesión sigue igual que hoy.
- Sin errores 5xx en los logs del Worker.

### 7.8 Antes del cambio de dominio (fuera de este trabajo)

Volver a copiar los datos migrados, porque los créditos y equipos siguen cambiando en
vants.cc hasta ese día.

## 8. Lo que decide quien lo construya

- HTML y CSS exactos de `/entrar` y `/perfil`, y los textos de error.
- Cuántos movimientos de créditos mostrar.
- Cómo resolver los subjects de la cuenta dentro de la regla de 7.3.
- El mecanismo exacto para serializar la renovación (dentro de la regla de 7.4).
- Estructura de las pruebas.
