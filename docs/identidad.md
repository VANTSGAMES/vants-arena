# La identidad de VANTS

Lo que hace que una pantalla sea de VANTS y no de otra plataforma. Vale para la web, para VANTS PC y para lo que se publique.
El código está en `public/arena/identidad.css`, `base.css` y `cinetica.js`.

## De dónde sale

VANTS se hace en Venezuela, un país que cambió el arte del siglo XX con el arte cinético: líneas quietas que se mueven cuando se
mueve quien las mira. Esa es la idea del dibujo de VANTS: un campo de líneas verticales y, al cambiar su ritmo, aparece la V del
emblema. Es una tradición, no una cita: el dibujo se calcula en `campo()` con las proporciones de nuestro emblema y no reproduce
la obra de nadie.

## Color: tres reglas

| Color | Valor | Qué significa |
| --- | --- | --- |
| Rojo lleno | `#e5092b` | Lo que se puede hacer (el botón principal) y el primer puesto. Nada más. |
| Blanco lleno | `#ffffff` | Lo que está elegido y lo que se ha ganado. |
| Negro | `#0a0a0a` | Todo lo demás. |

- Una derrota no es roja: es un contorno. El rojo nunca castiga.
- El texto rojo sobre negro usa `--vivo` (`#ff4a5f`), que se lee mejor. El texto secundario, `--soft` (`#a6a6a6`).
- No hay un cuarto color para decorar. Las banderas, los rangos de otros juegos y los logotipos ajenos conservan el suyo.

## Letra: una sola, de estrecha a ancha

Archivo (variable, licencia OFL en `public/ui/archivo-OFL.txt`). La anchura dice qué es cada texto:

| Uso | Anchura | Grosor |
| --- | --- | --- |
| Titulares | 125 % | 850–900, interletra −0,05 em |
| Texto corrido | 100 % | 450 |
| Datos, fechas y notas | 85 % | 450–650 |

- Mayúscula solo al empezar la frase: ni títulos ni botones en mayúsculas.
- Al pasar el ratón, la letra se ensancha. Es el gesto propio de VANTS: se usa en botones, modos y zonas.

## Composición

- Títulos muy grandes y a la izquierda. Sin icono al lado, sin raya debajo y sin centrar.
- Las listas son filas separadas por una línea blanca de 2 px, no tarjetas flotantes.
- Ninguna esquina redonda, ninguna sombra y ningún degradado de adorno.
- Lo importante va por delante: en Recompensas, la cifra; en Novedades, el día y el titular; en Ranking, el puesto.
- Las tablas del podio son actas: fondo blanco y el primer puesto en rojo.
- Cuando algo está vacío se dice qué falta y qué se puede hacer. Un cero no se anuncia.

## Movimiento

- El campo de líneas sigue al puntero en la portada y en las portadillas. En el resto no hay fondos animados.
- Los cambios duran entre 0,16 y 0,30 s.
- Con «reducir movimiento» o ahorro de datos, todo se queda quieto y se ve igual.

## Navegación

Se organiza por lo que quieres hacer, no por juegos: **Compite**, **Comunidad**, **Gana** y **Ecosistema**, siempre arriba. Debajo,
las páginas de la zona abierta. En el móvil, una barra con Jugar en el centro y un menú con las mismas zonas.

## Cómo se escribe

- Español de América: «ustedes», nunca «vosotros».
- Frases cortas y verbos: «Buscar partida», «Entra y juega», «Mirar sin cuenta».
- Las horas, en la de Venezuela y, al lado, en la de quien mira.
- No se promete lo que no existe ni se da por hecha una alianza.

## Antes de dar por buena una pantalla

1. ¿Hay más de un botón rojo compitiendo? Deja uno.
2. ¿Algo está dentro de una caja sin necesitarla? Quítale la caja.
3. ¿Se lee a 390 px sin que el texto pise el dibujo?
4. Si tapas el logotipo, ¿se sigue notando que es VANTS?
