# Competición en VANTS

## Salas y resultados

Las tarjetas de Inicio abren `#cs2/play?modo=duelo`, `pareja` o `equipo`. Retake queda inactivo hasta contar con servidor. Las partidas se juegan en una sala privada de CS2. La hora de inicio es la de formación de la partida en VANTS.

Para estimar el nivel, cada victoria vale uno, el empate medio y una derrota cero. La cola usa las últimas 20 partidas terminadas de al menos cinco minutos y cuatro resultados neutros iniciales. Calcula la media del grupo sobre 100 y busca primero entre las salas más antiguas de la misma región y modalidad. El margen de 10 puntos crece medio punto por segundo hasta admitir todos los niveles a los tres minutos. La sala viaja entera. La cola reparte a los grupos seleccionados para minimizar la diferencia de nivel entre equipos.

Un participante envía el resultado. Un jugador del otro equipo confirma el mismo marcador o abre una disputa. Una disputa queda fuera de la clasificación y muestra una referencia que se puede enviar a Soporte. Si no hay acuerdo en cuatro horas, la partida pendiente vence. No se verifican resultados contra servidores de CS2 ni se modifican resultados históricos.

## Ranking

Solo las partidas terminadas de al menos cinco minutos puntúan en la carrera. Jugar suma un punto en total y ganar suma tres en total. Una victoria en una partida iniciada desde las 18:00 inclusive hasta las 20:00 exclusive de Venezuela suma seis desde el 27 de diciembre de 2026. El día de clasificación lo marca la confirmación. La carrera conserva sus premios semanales de 150, 100 y 50 créditos con al menos tres rivales distintos. No hay premios monetarios nuevos.

Rivales agrupa los enfrentamientos de cada pareja de adversarios en la semana. Una derrota o un empate corta la racha de victorias. Campeones muestra los primeros de cada día cerrado en los últimos 90 días y el salón de la fama cuenta sus títulos. Inicio muestra hasta ocho partidas en curso o recientes y las cinco mejores rachas, con los datos de la misma lectura del ranking.

## Publicar un sorteo gratuito con tickets

1. Crea un evento de tipo `sorteo` en el gestor de eventos de VANTS. Usa un identificador nuevo y define el comienzo y el cierre de la participación.
2. Inicia la descripción con `[tickets:50]` para ofrecer los números del 1 al 50. Admite de 1 a 100. Después indica el premio, las condiciones y la forma de entrega. Sin la marca y las dos fechas válidas se conserva el funcionamiento habitual por enlace.
3. Revisa la tarjeta de Recompensas. Cada cuenta puede reservar gratis un único número, que queda fijo. No cambies la cantidad ni reutilices el evento para otro sorteo.
4. Al consultar Recompensas tras el cierre, D1 elige un número entre los reservados y conserva el resultado. Si no hubo participaciones se cierra sin ganador. El Historial enseña el número, sin datos personales. La entrega del premio se gestiona por Soporte. Verifica la reserva de la cuenta ganadora antes de entregarlo.

Las reservas se guardan en `arena_tickets` y el resultado en `arena_sorteos_cerrados`. No hay tareas programadas ni débitos de créditos. La API autenticada usa `GET /api/arena/tickets` y `POST /api/arena/tickets/elegir` con `id` del evento y `numero` entero.
