# Competición en VANTS

## VANTS no busca partidas

El 01/01/2027 el propietario confirmó que VANTS se dedica al equipo, a sus jugadores y a sus torneos. También se retiran la sala privada 5v5 y el acceso a PvP externo. Se retiraron la cola
(`/api/arena/jugar`), las salas, la carrera semanal, la hora doble y las tablas de rivales, rachas y campeones. No deben volver a la
web salvo que el propietario lo pida.

- Las direcciones que se repartieron (`/jugar`, `/play`, `/es/cs2/play`, `#cs2/play?sala=…`) y los enlaces a `#sala` o `#plataformas` abren Torneos (`#torneos`), sin arrastrar invitaciones.
- Las partidas ya jugadas no se borran: siguen contando en el perfil, los logros y las difusiones (`src/partidas-tablas.js`). Las
  tablas `arena_salas` y `arena_sala_miembros` quedan en D1 sin uso.
- La última semana jugada se paga al cerrarse (`src/carrera.js`): 15, 10 y 5 créditos a los tres primeros con tres rivales distintos.
- Los logros que dependían de la cola están en `RETIRADOS` (`public/arena/logros-catalogo.js`): solo los ve quien ya los tiene, no
  cuentan en el total y no impiden completar su grupo.
- Los créditos por partida siguen en las copas 1v1 de la comunidad (`src/copas.js`), que tienen sus propias tablas.

## Publicar un sorteo gratuito con tickets

1. Crea un evento de tipo `sorteo` en el gestor de eventos de VANTS. Usa un identificador nuevo y define el comienzo y el cierre de la participación.
2. Inicia la descripción con `[tickets:50]` para ofrecer los números del 1 al 50. Admite de 1 a 100. Después indica el premio, las condiciones y la forma de entrega. Sin la marca y las dos fechas válidas se conserva el funcionamiento habitual por enlace.
3. Revisa la tarjeta de Recompensas. Cada cuenta puede reservar gratis un único número, que queda fijo. No cambies la cantidad ni reutilices el evento para otro sorteo.
4. Al consultar Recompensas tras el cierre, D1 elige un número entre los reservados y conserva el resultado. Si no hubo participaciones se cierra sin ganador. El Historial enseña el número, sin datos personales. La entrega del premio se gestiona por Soporte. Verifica la reserva de la cuenta ganadora antes de entregarlo.

Las reservas se guardan en `arena_tickets` y el resultado en `arena_sorteos_cerrados`. No hay tareas programadas ni débitos de créditos. La API autenticada usa `GET /api/arena/tickets` y `POST /api/arena/tickets/elegir` con `id` del evento y `numero` entero.
