// Los logros secretos. Viven en el Worker, y no con los demás en public/arena/logros-catalogo.js, para que no se puedan
// leer antes de tiempo: la página solo recibe los que el jugador ya tiene. Se cuentan en src/logros-metricas.js.
import { niveles, SECRETOS } from "../public/arena/logros-catalogo.js";

const TABLA = [
  ["lechuza", "Lechuza", "Acabaste una partida entre las tres y las cinco de la madrugada.", "1C", "luna"],
  ["maraton", "Una más y ya", "Ocho partidas en un mismo día.", "1R", "repetir"],
  ["dia-perfecto", "Un día perfecto", "Cinco victorias en un día y ninguna derrota.", "1E", "sol"],
  ["cinco-mapas", "Vuelta al mapa en un día", "Cinco mapas distintos en un solo día.", "1R", "brujula"],
  ["mismo-mapa", "Otra vez aquí", "Cinco partidas seguidas en el mismo mapa.", "1C", "ancla"],
  ["regreso", "¿Dónde estabas?", "Volviste a jugar después de un mes sin hacerlo.", "1C", "puerta"],
  ["contra-viento", "Contra viento y marea", "Ganaste después de cinco derrotas seguidas.", "1R", "ola"],
  ["empate-personal", "Ni para ti ni para mí", "Acabaste con las mismas bajas que muertes, y al menos quince.", "1C", "balanza"],
  ["apoyo-moral", "Apoyo moral", "Ganaste sin hacer una sola baja.", "1E", "manos"],
  ["perder-asi", "Perder así no cuenta", "Treinta bajas, y aun así perdisteis.", "1E", "corazon"],
  ["no-quiero-irme", "No quiero irme", "Dos prórrogas en un mismo día.", "1E", "reloj"],
  ["martes-trece", "Martes y trece", "Ganaste un martes 13.", "1R", "gato"],
  ["nochebuena", "Después de la cena", "Jugaste una partida en Nochebuena.", "1R", "regalo"],
  ["primer-dia", "Primera del año", "Jugaste una partida el 1 de enero.", "1R", "brindis"],
];

const secretos = TABLA.map(([id, nombre, texto, metas, dibujo]) => ({ id, grupo: "secretos", nombre, texto, metrica: "secreto:" + id, niveles: niveles(metas), dibujo }));
if (secretos.length !== SECRETOS) throw new Error("logros: el número de secretos no es el que anuncia el catálogo");
export default secretos;
