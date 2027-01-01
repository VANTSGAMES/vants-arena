# La identidad de VANTS

Lo que hace que una pantalla sea de VANTS y no de otra plataforma. Vale para la web, para VANTS PC y para lo que se publique.
El código está en `public/arena/identidad.css` y `base.css`; las imágenes, en `public/ui/`.

## De dónde sale: la noche de Caracas

VANTS se hace en Venezuela. Su lugar es un estadio con la V en la fachada, sobre el valle de Caracas, de noche, con el Ávila detrás
y los focos encendidos. Todo lo demás viene de ahí: el negro es el cielo, el rojo es la luz y el blanco es el foco.

El propietario rechazó una versión anterior (31/12/2026) con un campo de líneas verticales, letra muy ancha y mucho negro vacío.
No la recuperes.

## Imagen

- Cada sección empieza con una imagen propia a todo lo ancho, fundida en el negro por abajo y por la izquierda, donde va el título.
  Se elige en `identidad.css` con `--arte` (y `--donde`, `--movil` y `--velo` para encuadrarla).
- Las personas, en blanco y negro sobre rojo. Los objetos (copa, corona, chip), en acero con la V.
- Solo imágenes de `public/ui/` hechas para VANTS. `formats.webp` no se usa: recuerda a otra plataforma.
- El texto nunca pisa la parte importante de la imagen: siempre lleva su velo.

| Sección | Imagen |
| --- | --- |
| Inicio y Entrar | `venue.webp`, el estadio |
| Dónde jugar y Planes | `arena.webp`, dos rivales y la copa |
| Torneos | `masters.webp`, la copa |
| Ranking | `crown.webp`, la corona |
| Equipos / Novedades | `team.webp` / `duo.webp` |
| Highlights y Difusión | `live.webp` |
| Recompensas | `store.webp`, la mascota |
| Configuración, Guía y VANTS PC | `core.webp`, el chip |

## El corte de la V

El emblema tiene un lado inclinado. Con ese corte se separan los tres carteles de la portada (`--corte`). Se usa
solo ahí y al pasar de una sección a otra: si está en todas partes, deja de decir algo.

Los paneles con la esquina cortada vienen de los diseños que trajo el propietario el 01/01/2027. Se usan donde se maneja algo paso a paso
(«Organizar»), no en las listas ni en las fichas de lectura. De esos diseños salen también el verde `#37d67a` («listo») y el dorado
`#f5c242`, solo para el campeón.

## Color: tres reglas

| Color | Valor | Qué significa |
| --- | --- | --- |
| Rojo | `#e5092b`, hacia `#5a0413` en los fondos | Lo que se puede hacer (el botón principal) y el primer puesto. |
| Blanco | `#ffffff` | Lo que está elegido y lo que se ha ganado. |
| Negro | `#000000` | Todo lo demás. Las superficies, `#111113` y `#1b1b1e`. |

- Una derrota no es roja: es un contorno. El rojo nunca castiga.
- El texto rojo sobre negro usa `--vivo` (`#ff4a5f`). El secundario, `--soft` (`#a3a5ab`) o `--acero` (`#c6cad2`) sobre imagen.
- No hay un cuarto color para decorar. Las banderas, los rangos de otros juegos y los logotipos ajenos conservan el suyo.

## Letra: una sola, alta y apretada

Archivo (variable, licencia OFL en `public/ui/archivo-OFL.txt`).

| Uso | Anchura | Grosor |
| --- | --- | --- |
| Titulares y cifras grandes | 70–76 % | 820, interletra −0,012 a −0,02 em, interlínea 0,84–0,95 |
| Títulos de panel | 76–84 % | 750–850 |
| Texto corrido | 100 % | 450 |

- Mayúscula solo al empezar la frase: ni títulos ni botones en mayúsculas.

## Composición

- Títulos muy grandes y a la izquierda, sobre el borde de su imagen. Sin icono al lado ni raya debajo.
- El contenido va en paneles oscuros (`--carbon`) sobre negro, separados por el hueco, no por líneas blancas.
- El primer puesto manda: más alto, en rojo que se apaga hacia la derecha y con el número enorme.
- Ninguna esquina redonda y ninguna sombra.
- Lo importante va por delante: en Recompensas, la cifra; en Novedades, el día y el titular; en Ranking, el puesto.
- Un hueco vacío es un cartel: enseña qué va ahí y qué se puede hacer («Este puesto es para ti»). Un cero no se anuncia.

## Movimiento

- El propietario pidió una web más avanzada (31/12/2026). El estadio de la portada está vivo (`estadio.js`, WebGL propio): nubes, luces
  de la ciudad y focos que apuntan adonde mira el puntero. Es lo único que se mueve solo; sin tarjeta gráfica queda la imagen.
- De una sección a otra cruza una banda roja con la inclinación de la V (0,46 s).
- Entre pestañas de Configuración no hay banda: se quedan la portada, el sitio y el foco, y el contenido entra desde el lado de su pestaña (0,22 s).
- «Arma tu torneo» (`cuadro.js`): el cuadro se juega de prueba con jugadores numerados, nunca con nombres reales; el camino del campeón va en rojo.
  - Al ganar un cruce, la luz roja recorre su línea (0,36 s) y enciende la casilla siguiente. En la final, un reflejo pasa por la V de la
    copa y descubre el nombre del campeón. Al cambiar de juego, una banda cruza por detrás: líneas y casillas no se mueven.
  - En el móvil, con 32, la primera ronda va en dos filas alternas: caben las dos cifras y cada casilla se toca bien desde 360 px.
  - El resultado se pinta antes que el efecto: corregir, repetir o salir lo corta en el acto (`mover` y `cortar`).
- Gestos cortos (`gestos.js`), de 0,16 a 0,36 s y una sola vez. El dato se pinta antes; el siguiente toque o salir de la sección los corta.
  - Llega tu rango a Inicio: el emblema se dibuja como un neón, una luz cruza la casilla y el rango se descubre. Volver a Inicio no lo repite.
  - Te inscribes, en un torneo o en una copa de la comunidad: la luz cruza la ficha y tu estado llega en rojo. También se dice con palabras.
  - Cambia el turno de mapas en la Sala 5v5: el color de quien tocó el mapa se retira con la inclinación de la V, y el nombre de quien juega se
    descubre desde su lado.
- El cartel que se mira se abre y los demás se estrechan. Los cambios duran entre 0,16 y 0,45 s.
- Con «reducir movimiento» o ahorro de datos, todo se queda quieto y se ve igual.

## Navegación

Se organiza por lo que quieres hacer, no por juegos: **Compite**, **Comunidad** y **Gana**, siempre arriba. Debajo,
las páginas de la zona abierta. En el móvil, una barra con Torneos en el centro y un menú con las mismas zonas. La Guía sigue en el menú y al pie. Para vincular cuentas, abre Opciones → Configuración → Conexiones desde la columna derecha o el menú móvil.

## VANTS y Overskill

VANTS organiza sus torneos y cada jugador puede crear los suyos: eso va siempre primero, en Inicio, en el menú y en Dónde jugar. No busca
partidas sueltas; para eso, y solo como otra opción, se enlaza a Overskill. VANTS no depende de esa plataforma: funciona igual con acuerdo o sin él.

- Lo que pasa en VANTS va lleno; lo que pasa fuera, en contorno. Así se distingue de un vistazo de quién es cada cosa.
- Overskill sale con su nombre en texto, con nuestra letra y nuestras imágenes: ni su logotipo, ni sus colores, ni sus capturas.
- Siempre se dice que es independiente y que no hay acuerdo. Lo que se propone va en su propia columna, «Con un acuerdo».
- Todo botón que sale avisa antes (`alSalir`, en `plataformas.js`) y dice que su web es para mayores de 18 años.

## La columna de la derecha

Con sesión, tu comunidad (mensajes, avisos, chat, equipo, amigos, Difusión y opciones) va en una columna a la derecha. Su cabeza es tu
nombre: mide lo mismo (`--col`) y los iconos caen debajo de tu foto. Lo pidió el propietario. Por debajo de 1381 px, solo los iconos; en el
móvil, un botón. Las zonas de arriba no llevan raya ni recuadro: la elegida va en blanco. El foco solo se ve al usar el teclado.

## Cómo se escribe

- Español de América: «ustedes», nunca «vosotros».
- Frases cortas y verbos: «Arma tu equipo», «Guarda la jugada», «Mirar sin cuenta».
- Las horas, en la de Venezuela y, al lado, en la de quien mira.
- No se promete lo que no existe ni se da por hecha una alianza.

## Antes de dar por buena una pantalla

1. ¿Hay más de un botón rojo compitiendo? Deja uno.
2. ¿Queda un trozo grande de negro sin nada? Dale imagen, contenido o quítalo.
3. ¿Se lee a 390 px sin que el texto pise la imagen?
4. Si tapas el logotipo, ¿se sigue notando que es VANTS?

## VALORANT por delante

VANTS se presenta como equipo de VALORANT y organizador de torneos. CS2 sigue en sus secciones (`#ranking?cs2`, su filtro en Torneos), pero no abre la portada.

- **La plantilla es una ciudad.** Una torre por rango, de Hierro a Radiante; cada ventana encendida es un jugador real del ranking y siempre queda una libre: «Este puesto es para ti». Roja, la torre abierta. Se enciende una vez, al llegar.
- **Dos lados: blanco contra rojo**, partidos por la inclinación de la V. En la sala 5v5, en el cartel y en la foto del escenario.
- **La equipación es negra, con una franja roja y la V.** Las personas de las fotos son inventadas: no se presentan como jugadores de VANTS. Cuando haya fotos del equipo de verdad, van en su sitio.
- **De Riot no se usa nada:** ni logo, ni agentes, ni planos de mapas, ni nombres de sus torneos («Masters», «Champions»). Los mapas llevan un dibujo de barras propio, y el pie dice que Riot no avala a VANTS.
- La rotación de mapas está en `public/arena/sala-logica.js`, con la fecha en que se miró. Si Riot la cambia, se cambia ahí y en el texto de `sala.js`.
