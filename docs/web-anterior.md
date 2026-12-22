# Qué abre todavía la web anterior

Todo lo que vants.cc no tiene en la web nueva lo sirve el Worker `vants`, con el diseño antiguo. Esta es la
lista completa, revisada el 22/12/2026: el código propio, la demo compilada de `public/index.html`, los datos en
vivo, los avisos y correos de vants-integraciones, y un recorrido con navegador que pulsó cada botón de cada
sección (con y sin sesión, en ordenador y en móvil).

Cuando se porta algo: se quita de aquí, su dirección antigua pasa a `src/antiguas.js` y a
`tests/direcciones-antiguas.test.mjs`, y se anota en `MEJORAS` (`src/novedades.js`).

## 1. Botones y enlaces de la web nueva que abren la anterior

Ninguno. Si aparece uno nuevo, se apunta aquí con la página donde está, lo que se pulsa y la dirección que abre.

## 2. Direcciones antiguas que todavía no tienen sección nueva

Se llega a ellas desde Google, Discord, avisos y correos, no desde la web nueva.

| Dirección | Qué hace | Qué falta |
| --- | --- | --- |
| `/membresias`, `/transacciones`, `/recargar`, `/tienda` | Planes de verdad (Stripe) e historial de compras. El canje de créditos y de códigos ya está en Recompensas | Una sección Planes real: la de la web nueva es una simulación |
| `/clips`, `/clips/publicar`, `/clipper`, `/apps` | Subir y publicar clips en VANTS | El gestor nuevo guarda los vídeos solo en el navegador |
| `/u/<id>` | Perfil público de un jugador | Un perfil público en la web nueva |
| `/perfil/creditos?…` | Vuelta de YouTube | Vincular YouTube desde la web nueva |
| `/control`, `/publicar` | Paneles de la organización | Un panel nuevo |

Las demás (torneos, ranking, equipos, noticias, comunidad, en vivo, registro, soporte…) ya llevan a su sección:
`src/antiguas.js`. `/terminos`, `/privacidad`, `/eula`, `/descargas`, `/riot` y `/marcas` conservan su dirección, pero
son páginas de la web nueva (`public/*.html`).

### Las propuestas de torneo no caben en su tabla

`pt_torneos` (en `vants-db`) solo admite `source` `vants`, `faceit` o `demo` y `estado` `upcoming`, `ongoing`, `finished`
o `cancelled`, pero `vants-integraciones` guarda las propuestas con `comunidad` y `pendiente`: la base las rechaza y el
servicio responde `datos_invalidos`. Pasaba igual en la web anterior. Mientras no se rehaga la tabla (hace falta el
permiso del propietario), Arena manda la propuesta al equipo como consulta de soporte (`src/torneo.js`). Cuando la tabla
las admita, la propuesta entrará a revisión sin tocar nada más.

## 3. Partes de la web nueva que no van a la anterior, pero son una simulación

Las pinta la demo compilada (o código propio con datos de prueba) y no hacen nada de verdad.

| Dónde | Qué es |
| --- | --- |
| Barra lateral | Planes («Hazte Premium») y Tienda |
| Buscador (Ctrl+K) | Equipos, jugadores y productos inventados |
| Columna de comunidad | Chat global y de equipo, amigos y emisión: solo los ves tú |
| Perfil → Análisis | Pendiente de datos |
| Gestor de highlights | Los vídeos se guardan solo en tu navegador |
| Sin enlace, pero se abren por su dirección | `#patrocinios`, `#core`, `#admin`, `#pases` |
