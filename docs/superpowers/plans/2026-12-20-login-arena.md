# Login real en arena.vants.cc — plan de construcción

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que jugadores reales entren en arena.vants.cc con su cuenta VANTS (Google, Discord, Steam, email con código) y vean su perfil, créditos y equipos migrados.

**Architecture:** El Worker `vants-arena-preview` reenvía `/auth/*` a `vants-integraciones` por service binding (las cookies quedan en arena), sirve `/api/arena/yo` desde `vantsgg-data-v1` e inserta un script en la demo compilada. Páginas estáticas nuevas `/entrar` y `/perfil`. `vants-integraciones` aprende a devolver el login al origen arena.vants.cc.

**Tech Stack:** Cloudflare Workers (ES modules, static assets, D1, service bindings, HTMLRewriter), JavaScript sin build, `node --test`, Miniflare 4, Playwright (preinstalado: `require('playwright')`).

**Spec:** `/home/user/vants-arena/docs/superpowers/specs/2026-12-20-login-arena-design.md`

## Global Constraints

- Repos: arena en `/home/user/vants-arena` (git local; se subirá a `VANTSGAMES/vants-arena` cuando exista). `vants-integraciones` en `VANTSGAMES/VANTS-web`, carpeta `integraciones/`, cambio por PR.
- Ningún otro Worker cambia. No se borra ninguna base. Observability del Worker activada.
- D1 `DB` = `vantsgg-data-v1`, id `e9afd86f-4e43-40a4-9e47-46a65d4243e8`.
- `compatibility_date = "2026-08-01"` (la más nueva que soporta el workerd de Miniflare 4).
- `run_worker_first = ["/api/arena/*", "/auth/*", "/", "/index.html"]`.
- Logros e insignias: no se leen ni se muestran (`dataset='ach'` nunca se consulta).
- `/api/arena/yo` nunca devuelve emails ni vínculos de identidad. Sin cabeceras CORS. `Cache-Control: no-store`.
- El access token vive solo en memoria (ni localStorage ni sessionStorage). El refresh token solo en su cookie HttpOnly `vants_rt`.
- Nunca dos `POST /auth/refresh` a la vez en el mismo navegador (reutilizar un refresh token ya rotado revoca todas las sesiones del jugador, también en vants.cc).
- Aviso en la demo con sesión, texto exacto: `Has entrado con tu cuenta VANTS. El resto de Arena es una demo: aquí no se compra ni se registra nada.`
- `AUTH_SITE_ORIGINS = "https://vants.cc,https://arena.vants.cc"`.
- `SITE_ORIGINS = "https://vants.cc,https://www.vants.cc,https://vants.prod.page,https://preview.vants.cc,https://arena.vants.cc"`.
- URIs de vuelta: `https://arena.vants.cc/auth/google/callback`, `https://arena.vants.cc/auth/discord/callback`.
- Datos de prueba sintéticos: nunca copiar filas reales (contienen emails) a fixtures ni a logs.

## Review Focus

1. **Dos pestañas o recarga rápida** → no debe revocarse la sesión (Task 5: prueba de dos páginas concurrentes con backend falso que revoca al reutilizar).
2. **Datos migrados de subjects no vinculados** (p. ej. `auth0|…`) → no se muestran a nadie (Task 4: prueba `no muestra datos no atribuibles`).
3. **Backend de sesión caído** (refresh responde 500 o no responde) → la demo sigue funcionando y `/perfil` muestra un error legible (Tasks 7 y 8).
4. **Email: código erróneo o demasiados intentos** → mensaje claro y se puede reintentar (Task 6).
5. **Petición condicional de la portada** (`If-None-Match` → 304) y origen fuera de la lista en `vants-integraciones` → sin errores y con vuelta a vants.cc (Tasks 3 y 10).

---

## Parte 1 — Arena (`/home/user/vants-arena`)

### Task 1: Base del proyecto y entorno de pruebas

**Files:**
- Create: `package.json`, `.gitignore`, `tests/helpers/entorno.mjs`, `tests/helpers/int-falso.mjs`, `tests/fixtures/datos.sql`, `tests/salud.test.mjs`, `src/http.js`, `src/salud.js`
- Modify: `src/worker.js`, `wrangler.toml`, `public/index.html`, `public/ui/*`

**Interfaces:**
- Produces:
  - `src/http.js`: `export function json(data: any, status = 200): Response` (JSON utf-8 + `Cache-Control: no-store`).
  - `src/salud.js`: `export async function salud(env): Promise<Response>`, `export async function stats(env): Promise<Response>` (comportamiento actual de `/api/arena/salud` y `/api/arena/stats`).
  - `tests/helpers/int-falso.mjs`: `export function crearIntFalso(): IntFalso` con `fetch(request): Promise<Response>`, `crearSesion(user: {sub, name, picture?, email?}): string` (devuelve refresh token), `refreshes: number`, `revocaciones: number`, `ultimaPeticion: Request|null`, `otp: Map<email, code>`, `fallarRefresh: false|number` (status forzado). Implementa `POST /auth/refresh` (rota; token ya rotado → revoca todas las del usuario, `revocaciones++`, 401 `sesion_revocada`), `GET /auth/me` (Bearer válido → `{ok:true,user:{sub,name,picture,amr}}`; si no 401), `POST /auth/email/start`, `POST /auth/email/verify` (código correcto → como refresh y `Set-Cookie: vants_rt=…; Path=/; HttpOnly; Secure; SameSite=Lax`; erróneo → 400 `codigo_invalido`; 4º intento → 429 `demasiados_intentos`), `POST /auth/logout`, `GET /auth/google/start` (302 a `https://accounts.google.com/...`).
  - `tests/helpers/entorno.mjs`: `export async function crearEntorno({ int?: IntFalso, puerto?: number } = {}): Promise<{ mf, url: string, int: IntFalso, dispose(): Promise<void> }>` — Miniflare con `scriptPath: 'src/worker.js'`, `modules: true`, `compatibilityDate: '2026-08-01'`, `assets: { directory: 'public', binding: 'ASSETS', routerConfig: { has_user_worker: true, static_routing: { user_worker: [<run_worker_first>] } } }`, `d1Databases: ['DB']` sembrada con `tests/fixtures/datos.sql`, `serviceBindings` con `VANTS_INT: int.fetch` y el resto de bindings del `wrangler.toml` respondiendo 200.
  - `tests/fixtures/datos.sql`: esquema `arena_*` idéntico al de producción + filas sintéticas: cuenta `google-oauth2|111` (link google `111`, perfil nick `Jhoan`, créditos saldo 250 racha 3, 12 movimientos, miembro `rol: capitan` del equipo `los-v` juego `cs2`, foto con pid `sha16('google-oauth2|111')` url `https://img.test/111.png`); cuenta `google-oauth2|222` con sus propios créditos (saldo 999) y equipo `otros`; perfil `auth0|333` con créditos (saldo 777) sin cuenta ni link.

- [ ] **Step 1:** `git init`; `.gitignore` con `node_modules/`; `package.json` con `"type": "module"`, devDependencies `miniflare@^4` y `wrangler@^4`, script `"test": "node --test tests/"`; `npm install`.
- [ ] **Step 2:** Sustituir `public/index.html` y cada `public/ui/*` por las copias de `https://vants-arena-preview.vants.workers.dev/` (sin inyecciones del dominio). Comprobar: `grep -c "agent:instructions\|webmcp\|__CF\$cv" public/index.html` → `0`.
- [ ] **Step 3:** `wrangler.toml`: `compatibility_date = "2026-08-01"` y el `run_worker_first` de Global Constraints.
- [ ] **Step 4: Prueba que falla** — `tests/salud.test.mjs`:
  - `salud responde 200 con los 9 servicios ok y conteos 2 cuentas` (fixture: 2 cuentas).
  - `stats devuelve base vantsgg-data-v1`.
  - `/api/arena/sesion ya no existe` → 404.
- [ ] **Step 5:** `npm test` → falla `/api/arena/sesion ya no existe` (hoy responde 401).
- [ ] **Step 6:** Mover `json`, `salud`, `conteos`/`stats` a `src/http.js` y `src/salud.js`; quitar `/api/arena/sesion` de `src/worker.js`.
- [ ] **Step 7:** `npm test` → PASS.
- [ ] **Step 8:** Commit `base del proyecto arena y entorno de pruebas`.

### Task 2: Reenvío de `/auth/*` a `vants-integraciones`

**Files:**
- Create: `src/auth-proxy.js`, `tests/auth-proxy.test.mjs`
- Modify: `src/worker.js`

**Interfaces:**
- Consumes: `crearEntorno`, `crearIntFalso` (Task 1).
- Produces: `export function esRutaAuth(pathname: string): boolean` (true si empieza por `/auth/`); `export function reenviarAuth(request: Request, env): Promise<Response>` (= `env.VANTS_INT.fetch(request)`, sin modificar petición ni respuesta).

- [ ] **Step 1: Prueba que falla** — `tests/auth-proxy.test.mjs`:
  - `reenvía conservando URL de arena, método, cookie y cuerpo`: `POST https://arena.vants.cc/auth/email/start` con body `{"email":"a@test.dev"}` y cookie `x=1` → `int.ultimaPeticion.url === 'https://arena.vants.cc/auth/email/start'`, método POST, cookie `x=1`, mismo body.
  - `devuelve la respuesta tal cual, con todas las Set-Cookie`: fake responde 302 con `Location` y dos `Set-Cookie` → status 302, mismo `Location`, `getSetCookie().length === 2`.
  - `/authx no se reenvía` → no llega al fake.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar `src/auth-proxy.js` y enrutar en `src/worker.js` antes de `/api/arena/*`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `reenviar /auth/* a vants-integraciones`.

### Task 3: Inserción del script de sesión en la demo

**Files:**
- Create: `src/inyectar.js`, `tests/inyectar.test.mjs`, `public/arena-sesion.js` (vacío por ahora: `// Task 8`)
- Modify: `src/worker.js`

**Interfaces:**
- Produces: `export const SCRIPT_SESION = '<script src="/arena-sesion.js" defer></script>'`; `export function inyectarSesion(res: Response): Response` (si `content-type` es `text/html`, HTMLRewriter añade `SCRIPT_SESION` al final de `<head>` salvo que ya exista un `script[src="/arena-sesion.js"]`; si no es HTML o falla, devuelve `res` sin tocar).

- [ ] **Step 1: Prueba que falla** — `tests/inyectar.test.mjs`:
  - `GET / incluye el script una sola vez` (cuenta de `arena-sesion.js` === 1) y el resto del HTML no cambia (mismo `<title>VANTS Arena · Preview 2027</title>`).
  - `GET /index.html también lo incluye`.
  - `GET /ui/arena.webp no se toca` (bytes idénticos al archivo).
  - `petición condicional con If-None-Match del ETag de / → 304 sin error`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar; en `src/worker.js`, para `/` y `/index.html`: `inyectarSesion(await env.ASSETS.fetch(request))`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `insertar arena-sesion.js en la demo`.

### Task 4: `GET /api/arena/yo`

**Files:**
- Create: `src/yo.js`, `tests/yo.test.mjs`
- Modify: `src/worker.js`

**Interfaces:**
- Consumes: `json` (Task 1).
- Produces:
  - `export async function manejarYo(request: Request, env): Promise<Response>`.
  - `export async function sha16(s: string): Promise<string>` — primeros 8 bytes de SHA-256 en hex (como `integraciones/src/perfiles.js`).
  - `export function subjectsDeCuenta(sub: string, links: {provider: string, provider_subject: string}[]): string[]` — `[sub]` + `'google-oauth2|' + provider_subject` por cada link `google` de la cuenta, sin duplicados. Nada más se considera del jugador.
  - Respuesta 200, forma exacta:
    `{ ok: true, nuevo: boolean, jugador: { nick: string, foto: string|null }, creditos: { saldo: number, racha: number, actualizado: string, movimientos: [{ delta: number, motivo: string, creado: string }] } | null, equipos: [{ slug: string, juego: string, rol: string, unido: string }] }`
  - 401 `{ ok: false, error: "sin_sesion" }` sin Bearer o si `GET /auth/me` (vía `env.VANTS_INT`, misma cabecera `Authorization`) no responde 200.
- Reglas de datos (todo desde `arena_migration_rows`, `dataset='main'`, filtrando `payload.auth0_sub` ∈ subjects):
  - nick: `arena_profiles.nickname` más reciente de los subjects → si no, `perfiles_publicos.nickname` → si no, `name` del token.
  - foto: `integ_foto` con `pid = sha16(sub)` y `url` que empiece por `https://` → si no, `picture` del token → si no, `null`.
  - créditos: fila `integ_creditos` del subject (si hay varias, la de `sub`); movimientos de `integ_creditos_mov`, 10 más recientes por `creado` desc.
  - equipos: `integ_equipo_miembros` de los subjects, unidos a `integ_equipos` por `slug`.
  - Primera vez (no existe `arena_accounts.id = sub`): insertar `arena_accounts(id)` y `arena_profiles(legacy_subject=sub, nickname=name del token, updated_at=now)`; `nuevo: true`.

- [ ] **Step 1: Prueba que falla** — `tests/yo.test.mjs` (tokens del fake vía `int.crearSesion` + refresh):
  - `sin Authorization → 401 sin_sesion`; `token inválido → 401`.
  - `jugador migrado ve sus datos`: `nick === 'Jhoan'`, `foto === 'https://img.test/111.png'`, `creditos.saldo === 250`, `creditos.racha === 3`, `creditos.movimientos.length === 10` y ordenados desc, `equipos` = `[{slug:'los-v', juego:'cs2', rol:'capitan', ...}]`, `nuevo === false`.
  - `no muestra datos de otro jugador`: el JSON de `111` no contiene `999` ni `otros`.
  - `no muestra datos no atribuibles`: ninguna respuesta contiene `777`.
  - `nunca devuelve emails`: el texto de la respuesta no contiene `@`.
  - `jugador nuevo`: sub `vants|nuevo` → `nuevo === true`, `creditos === null`, `equipos` vacío, nick = name del token; segunda llamada → `nuevo === false`; existe fila en `arena_accounts`.
  - `sin cabeceras CORS y no-store`.
  - `subjectsDeCuenta` y `sha16('google-oauth2|111')` con valores esperados calculados en la prueba con `crypto.subtle`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar `src/yo.js` con consultas preparadas (`env.DB.prepare(...).bind(...)`, filtro JSON con `json_extract(payload,'$.auth0_sub') IN (...)`); enrutar `GET /api/arena/yo`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `endpoint /api/arena/yo`.

### Task 5: Módulo de sesión del navegador

**Files:**
- Create: `public/vants-sesion.js`, `tests/helpers/navegador.mjs`, `tests/sesion.test.mjs`

**Interfaces:**
- Consumes: `crearEntorno({ puerto })` (Task 1).
- Produces:
  - `window.VantsSesion = { restaurar(): Promise<{ token: string, user: { sub, name, picture } } | null>, token(): string | null, cerrar(): Promise<void> }`.
    - `restaurar()`: si hay token en memoria vigente, lo devuelve; si no, toma `navigator.locks.request('vants-sesion-refresh', …)`, pregunta por `BroadcastChannel('vants-sesion')` si otra pestaña tiene token vigente (espera ≤ 200 ms) y lo usa; si no, hace un único `POST /auth/refresh` (`credentials: 'same-origin'`), guarda en memoria y lo anuncia por el canal. 401 → `null`. Error de red o 5xx → `null` sin lanzar.
    - `cerrar()`: `POST /auth/logout`, borra memoria y avisa por el canal.
  - `tests/helpers/navegador.mjs`: `export async function abrir(entorno, ruta, { cookie?: string } = {}): Promise<{ browser, context, page }>` (Chromium de `require('playwright')`, cookie `vants_rt` en el dominio del servidor local).

- [ ] **Step 1: Prueba que falla** — `tests/sesion.test.mjs` (cada página navega a `${entorno.url}/ui/vants-emblema-v.png` para estar en el origen local y carga el módulo con `page.addScriptTag({ url: '/vants-sesion.js' })`):
  - `sin cookie → restaurar() es null`.
  - `con cookie válida → devuelve user.sub y token`.
  - `dos pestañas a la vez → un solo refresh y ninguna revocación`: dos páginas del mismo contexto llaman `restaurar()` simultáneamente → `int.refreshes === 1`, `int.revocaciones === 0`, ambas con token.
  - `refresh con 500 → null sin excepción`.
  - `cerrar() → logout y después restaurar() es null`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar `public/vants-sesion.js` (sin dependencias, IIFE).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `módulo de sesión compartido entre pestañas`.

### Task 6: Página `/entrar`

**Files:**
- Create: `public/entrar.html`, `tests/entrar.test.mjs`

**Interfaces:**
- Consumes: `VantsSesion` (Task 5), `abrir` (Task 5).
- Produces: página con estilo de arena (variables `--red #ff193b`, `--bg #0a0b0f`, fuentes de `public/ui/`), botones `a[data-proveedor="google|discord|steam"]` con `href="/auth/<p>/start?returnTo=%2Fperfil"`, formulario email `form#email` → `form#codigo`, zona de mensajes `[role="alert"]`.

- [ ] **Step 1: Prueba que falla** — `tests/entrar.test.mjs`:
  - `los tres proveedores apuntan a su start con returnTo=/perfil`.
  - `email con código correcto termina en /perfil`.
  - `código erróneo muestra aviso y permite reintentar`; `cuarto intento muestra demasiados intentos`.
  - `?auth_error=discord_no_configurado muestra un aviso legible` (no muestra el código crudo).
  - `con sesión ya iniciada redirige a /perfil`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar `public/entrar.html` (carga `/vants-sesion.js`).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `página /entrar`.

### Task 7: Página `/perfil`

**Files:**
- Create: `public/perfil.html`, `tests/perfil.test.mjs`

**Interfaces:**
- Consumes: `VantsSesion` (Task 5), `GET /api/arena/yo` (Task 4).
- Produces: página con `[data-nick]`, `img[data-foto]`, `[data-saldo]`, `[data-racha]`, lista `[data-movimientos] li`, lista `[data-equipos] li`, botón `button[data-salir]` ("Cerrar sesión"), enlace `a[href="/"]` ("Volver a Arena").

- [ ] **Step 1: Prueba que falla** — `tests/perfil.test.mjs`:
  - `sin sesión → /entrar`.
  - `jugador migrado ve nick, saldo 250, racha 3, 10 movimientos y el equipo los-v`.
  - `jugador nuevo ve bienvenida y sin créditos`.
  - `Cerrar sesión → vuelve a / y restaurar() es null`.
  - `si /api/arena/yo responde 500 se ve un aviso, no una página rota` (forzado con `page.route('**/api/arena/yo', r => r.fulfill({ status: 500 }))`).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar `public/perfil.html`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `página /perfil`.

### Task 8: `arena-sesion.js` en la demo

**Files:**
- Modify: `public/arena-sesion.js`
- Create: `tests/demo.test.mjs`

**Interfaces:**
- Consumes: `VantsSesion` (Task 5; `arena-sesion.js` lo carga con un `<script>` dinámico si no está), `/api/arena/yo` (Task 4).
- Produces: comportamiento sobre los botones de la demo `button.profile` y `button.feiss` (los que tienen `aria-label="Entrar en demo"` o el nombre de la demo).

- [ ] **Step 1: Prueba que falla** — `tests/demo.test.mjs` (con el `index.html` real):
  - `sin sesión: el botón dice Entrar y lleva a /entrar` (captura el clic antes que React).
  - `con sesión: los botones muestran el nick y la foto y llevan a /perfil`.
  - `tras cambiar de pantalla (#torneos y volver) sigue mostrando el nick` (MutationObserver).
  - `con sesión se ve el aviso exacto de Global Constraints`.
  - `si el refresh responde 500, la demo funciona igual y no hay errores en consola de arena-sesion.js`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar `public/arena-sesion.js` (IIFE; si no encuentra los botones, no hace nada).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `script de sesión para la demo`.

### Task 9: Despliegue y verificación en producción

**Files:**
- Create: `.github/workflows/deploy.yml` (para el repo futuro: en push a `main`, `npm ci && npm test && npx wrangler deploy` con `secrets.CLOUDFLARE_API_TOKEN`, cuenta `8f2424e95fec4860e19257226f209fbc`)

- [ ] **Step 1:** `npm test` → todo PASS.
- [ ] **Step 2:** Desplegar con `npx wrangler deploy` (token de Cloudflare como secreto de red para `api.cloudflare.com` pedido con `request_credential`; `CLOUDFLARE_API_TOKEN` con valor ficticio). Versión anterior para rollback: la activa antes del despliegue (anotarla).
- [ ] **Step 3:** Verificar en `https://arena.vants.cc`: `/`, `/index.html` contienen `arena-sesion.js` una vez; `/entrar`, `/perfil`, `/vants-sesion.js`, `/arena-sesion.js` → 200; `/api/arena/yo` sin token → 401; `/api/arena/salud` → 200 con 9 servicios ok; `POST /auth/refresh` sin cookie → 401 de `vants-integraciones` (no 404); bindings y observability intactas en la configuración del Worker.
- [ ] **Step 4:** Revisar logs del Worker: sin 5xx.
- [ ] **Step 5:** Pedir al propietario la prueba humana con email con código en `https://arena.vants.cc/entrar` (no se puede recibir el correo desde aquí) y confirmar que llega a `/perfil`.
- [ ] **Step 6:** Commit `workflow de despliegue`; cuando exista `VANTSGAMES/vants-arena`, subir la rama.

## Parte 2 — `vants-integraciones` (repo `VANTSGAMES/VANTS-web`)

### Task 10: Volver al origen arena.vants.cc

**Files:**
- Modify: `integraciones/src/auth.js`, `integraciones/wrangler.toml`, `.github/workflows/integraciones-deploy.yml` (añadir la prueba nueva a la lista)
- Create: `tests/loginOrigen.test.mjs`

**Interfaces:**
- Produces (en `integraciones/src/auth.js`):
  - `export function siteBaseDe(url: URL, env): string` — `url.origin` si está en `env.AUTH_SITE_ORIGINS` (lista separada por comas, sin `/` final); si no, `(env.SITE_URL || 'https://vants.cc')` sin `/` final.
  - `export function redirectUriDe(base: string, env, proveedor: 'google'|'discord'): string` — si `base` es la de `SITE_URL`: `env.GOOGLE_OAUTH_REDIRECT_URI` / `env.DISCORD_REDIRECT_URI` si existen, si no `base + '/auth/<p>/callback'`; si no, `base + '/auth/<p>/callback'`.
  - Sustituir cada `siteBase` / `redirectUri` de `/auth/google/*`, `/auth/discord/*` y `/auth/steam/*` (líneas ~874–1325) por estas funciones. Steam: `openid.return_to` y `openid.realm` con la base. El flujo `native` no cambia.

- [ ] **Step 1:** Pedir acceso de escritura (`add_repo` con `access: "push"`), rama `claude/login-arena-origen`.
- [ ] **Step 2: Prueba que falla** — `tests/loginOrigen.test.mjs` (mismo patrón que `tests/loginDiscord.test.mjs`: `rutasAuth` con `dbFalsa` y `H`), env con `SITE_URL`, `AUTH_SITE_ORIGINS`, `GOOGLE_OAUTH_REDIRECT_URI: 'https://vants.cc/auth/google/callback'`, claves falsas:
  - `google desde vants.cc usa la redirect_uri de siempre`.
  - `google desde arena usa https://arena.vants.cc/auth/google/callback`.
  - `google callback desde arena pide el token con la misma redirect_uri` (stub de `globalThis.fetch` que captura el cuerpo de la petición al token endpoint; state y cookie `vants_oidc` sacados del start) y su redirección de error va a `https://arena.vants.cc/entrar?auth_error=…`.
  - `discord desde arena usa https://arena.vants.cc/auth/discord/callback`.
  - `steam desde arena usa return_to y realm de arena`.
  - `origen fuera de la lista (https://vants.prod.page) vuelve a vants.cc`.
- [ ] **Step 3:** `npx -y tsx@4 --test tests/loginOrigen.test.mjs` → FAIL.
- [ ] **Step 4:** Implementar `siteBaseDe` y `redirectUriDe` y sustituir los usos.
- [ ] **Step 5:** `wrangler.toml [vars]`: añadir `AUTH_SITE_ORIGINS` y el nuevo `SITE_ORIGINS` (valores de Global Constraints). Añadir `../tests/loginOrigen.test.mjs` a la lista de pruebas del workflow.
- [ ] **Step 6:** Ejecutar la lista completa del workflow (`npx -y tsx@4 --test ../tests/vantsControl.test.ts … ../tests/riot.test.ts ../tests/loginOrigen.test.mjs` desde `integraciones/`) → PASS, incluidas `loginDiscord` y `loginSteam` sin cambios.
- [ ] **Step 7:** Commit, push y PR en borrador a `main` explicando el cambio, los pasos del propietario (URIs en Google y Discord) y que vants.cc no cambia.

### Task 11: Puesta en marcha con el propietario

- [ ] **Step 1:** El propietario añade `https://arena.vants.cc/auth/google/callback` en Google Cloud Console y `https://arena.vants.cc/auth/discord/callback` en Discord Developer Portal.
- [ ] **Step 2:** El propietario fusiona el PR; el workflow despliega `vants-integraciones`.
- [ ] **Step 3:** Verificar sin iniciar sesión: `GET https://arena.vants.cc/auth/google/start` → 302 a Google con `redirect_uri=https://arena.vants.cc/auth/google/callback`; lo mismo para Discord y Steam (`openid.return_to` en arena); `GET https://vants.cc/auth/google/start` sigue con `redirect_uri=https://vants.cc/auth/google/callback`.
- [ ] **Step 4:** El propietario entra con Google, Discord y Steam en arena (llega a `/perfil` con sus datos) y en vants.cc (vuelve a vants.cc).
- [ ] **Step 5:** Revisar logs de `vants-arena-preview` y `vants-integraciones`: sin 5xx nuevos.
