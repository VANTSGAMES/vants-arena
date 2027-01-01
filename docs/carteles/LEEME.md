# Carteles para redes

Seis carteles verticales de 1080 × 1350 para Instagram, con la identidad de `docs/identidad.md`. No forman parte de la web: no se publican al desplegar.

| Archivo | Uso | Qué cambia cada vez |
|---|---|---|
| `torneo.html` | Anunciar una copa | Equipos, día y hora, premio |
| `hoy-jugamos.html` | El día del partido | Rival, hora, torneo |
| `fichaje.html` | Presentar a un jugador | Foto, nick, puesto y rango |
| `resultado.html` | Después del partido | Titular, marcador, rival, fecha |
| `se-busca.html` | Buscar jugadores | Nada |
| `equipo.html` | Presentar al equipo | Nada |

El propietario los edita y los descarga desde un lienzo privado de Claude. Esta carpeta es la copia de trabajo para Claude y Codex.

## Ver el resultado

```bash
node docs/carteles/capturar.mjs /tmp/carteles
```

Guarda dos PNG por cartel, al doble de tamaño: el normal y otro con «Venezuela Esports» en todos los datos que cambian. Avisa si un texto se sale de los márgenes de 48 px o de su caja. Necesita Playwright, como las pruebas de navegador.

## Datos que cambian

Cada dato va en una caja con `data-ajusta`. `ajustar.js` parte el texto en líneas y, si no basta, lo encoge hasta que cabe. En el lienzo del propietario hace lo mismo cuando cambia un texto.

## Reglas

- Solo rojo `#e5092b`, rojo vivo `#ff4a5f`, negro `#111113`, blanco y acero `#c6cad2`. Una letra: Archivo.
- Titulares: anchura 72 %, grosor 820 e interletra −0,016 em, dentro de lo que marca `docs/identidad.md`.
- Un texto sobre una foto lleva su fondo oscuro detrás.
- Toda hora dice «Hora de Venezuela (UTC−4)», para que se pueda convertir desde cualquier país.
- Personas en blanco y negro. Sin esquinas redondas ni sombras. Mayúscula solo al empezar la frase.
- Nada de logos, agentes, mapas ni arte de Riot Games. El cartel de torneo mantiene la línea que aclara que Riot no lo organiza.
- Los datos variables son de ejemplo y se tienen que notar: «Tu rival», «Su nick». Nunca un resultado, un premio o una alianza que parezcan reales.
- Sin copiar carteles de otros equipos o plataformas.
- Las personas de las fotos son generadas. No se presentan como jugadores de VANTS y no se cambian por fotos de nadie sin su permiso.
- Cada texto en su propio elemento, para que el propietario lo cambie con doble clic.
