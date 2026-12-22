# Qué abre todavía la web anterior

Todo lo que vants.cc no tiene en la web nueva lo sirve el Worker `vants`, con el diseño antiguo. Esta es la
lista completa, revisada el 22/12/2026: el código propio, la demo compilada de `public/index.html`, los datos en
vivo, los avisos y correos de vants-integraciones, y un recorrido con navegador que pulsó cada botón de cada
sección (con y sin sesión, en ordenador y en móvil).

Cuando se porta algo: se quita de aquí, su dirección antigua pasa a `src/antiguas.js` y a
`tests/direcciones-antiguas.test.mjs`, y se anota en `MEJORAS` (`src/novedades.js`).

## 1. Botones y enlaces de la web nueva que abren la anterior

| Dónde | Qué se pulsa | Abre | Qué hace allí |
| --- | --- | --- | --- |
| Equipos | Crear equipo · Mi equipo · cada fila de Mis equipos | `/mi-equipo` | Crear, unirse con código, invitar, retirar, salir, logo |
| Torneos, Inicio, Novedades, Recompensas | Cada torneo | `/torneos/<slug>` | Ficha, reglas, cuadro e inscripción |
| Torneos, Inicio | Proponer torneo | `/torneos/crear` | Formulario de propuesta (hace falta un plan) |
| Recompensas | Canjear · Canjear código | `/recargar` | Cambiar créditos por PASE S4 y canjear códigos |
| Pie | Soporte | `/soporte` | Tickets y ayuda |
| Pie | VANTS PC | `/descargas` | Página de la aplicación de Windows |
| Pie | Términos · Privacidad | `/terminos` · `/privacidad` | Textos legales |

## 2. Direcciones antiguas que todavía no tienen sección nueva

Se llega a ellas desde Google, Discord, avisos y correos, no desde la web nueva.

| Dirección | Qué hace | Qué falta |
| --- | --- | --- |
| `/membresias`, `/transacciones`, `/recargar`, `/tienda` | Planes de verdad (Stripe) e historial de compras | Una sección Planes real: la de la web nueva es una simulación |
| `/clips`, `/clips/publicar`, `/clipper`, `/apps` | Subir y publicar clips en VANTS | El gestor nuevo guarda los vídeos solo en el navegador |
| `/u/<id>` | Perfil público de un jugador | Un perfil público en la web nueva |
| `/marcas` | Formulario para marcas y patrocinios | Una sección para marcas |
| `/riot` | Conectar la cuenta de Riot | Llevarlo a Conexiones |
| `/perfil/ajustes` | Cambiar el nombre público, la foto, el banner, las redes y los canales | Editarlos en Configuración → Perfil |
| `/perfil/cuentas` | Vincular Epic Games y desconectar cuentas | Ponerlo en Configuración → Conexiones |
| `/perfil/creditos?…` | Vuelta de YouTube | Vincular YouTube desde la web nueva |
| `/control`, `/publicar` | Paneles de la organización | Un panel nuevo |

Las demás (torneos, ranking, equipos, noticias, comunidad, en vivo, registro…) ya llevan a su sección:
`src/antiguas.js`.

## 3. Partes de la web nueva que no van a la anterior, pero son una simulación

Las pinta la demo compilada (o código propio con datos de prueba) y no hacen nada de verdad.

| Dónde | Qué es |
| --- | --- |
| Barra lateral | Planes («Hazte Premium») y Tienda |
| Menú de tu cuenta | Mis premios, Ingresar código, Disputas y Soporte |
| Buscador (Ctrl+K) | Equipos, jugadores y productos inventados |
| Columna de comunidad | Chat global y de equipo, amigos y emisión: solo los ves tú |
| Perfil → Análisis | Pendiente de datos |
| Gestor de highlights | Los vídeos se guardan solo en tu navegador |
| Sin enlace, pero se abren por su dirección | `#patrocinios`, `#core`, `#admin`, `#billetera`, `#pases`, `#equipos/crear`, `#perfil/rango` |
