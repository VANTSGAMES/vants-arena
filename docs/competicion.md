# Competición en VANTS

## VANTS no busca partidas

El 31/12/2026 el propietario pidió quitar la búsqueda de partidas y orientar la web a colaborar con Overskill. Se retiraron la cola
(`/api/arena/jugar`), las salas, la carrera semanal, la hora doble y las tablas de rivales, rachas y campeones. No deben volver a la
web salvo que el propietario lo pida.

- Las direcciones que se repartieron (`/jugar`, `/play`, `/es/cs2/play`, `#cs2/play?sala=…`) abren Dónde jugar (`#plataformas`), que empieza por los torneos de VANTS.
- Las partidas ya jugadas no se borran: siguen contando en el perfil, los logros y las difusiones (`src/partidas-tablas.js`). Las
  tablas `arena_salas` y `arena_sala_miembros` quedan en D1 sin uso.
- La última semana jugada se paga al cerrarse (`src/carrera.js`): 15, 10 y 5 créditos a los tres primeros con tres rivales distintos.
- Los logros que dependían de la cola están en `RETIRADOS` (`public/arena/logros-catalogo.js`): solo los ve quien ya los tiene, no
  cuentan en el total y no impiden completar su grupo.
- Los créditos por partida siguen en las copas 1v1 de la comunidad (`src/copas.js`), que tienen sus propias tablas.

## Llevar un torneo oficial

Todo se hace en vants.cc con la cuenta del dueño. Diseño de los cuatro pasos: prototipo del propietario del 01/01/2027.

1. **Abrir.** Torneos → «Abrir torneo oficial». El formulario trae puesta la copa de VALORANT con sus reglas. Al abrirlo se avisa a todos
   los jugadores y en Discord, una sola vez.
2. **Dar plazas.** En la ficha, pestaña «Organizar». Al dar o quitar una plaza se avisa al capitán por correo.
3. **Check-in.** Desde una hora antes, cada capitán confirma en la ficha. También se puede marcar a mano.
4. **Sortear y empezar.** Entran los equipos listos: 2, 4 u 8. La inscripción se cierra.
5. **Resultados.** Quien gana pasa de ronda. En la final van los mapas ganados; al guardarla, el torneo se cierra con su campeón.

Los créditos (5 por partido, 10 al finalista y 20 al campeón) los reparte `vants-integraciones` a la cuenta que inscribió al equipo, a
los dos minutos. Corregir después quién ganó no retira los ya abonados.

**Normas de Riot** para torneos de la comunidad: sin «Masters» ni «Champions» en el nombre, sin patrocinadores dentro del nombre, sin
apuestas, alcohol, tabaco ni criptomonedas, y con su formulario de aviso rellenado antes de jugar. Revisa el texto vigente en
valorantesports.com antes de cada torneo: aquí se ha leído a través de prensa.

## Publicar un sorteo gratuito con tickets

1. Crea un evento de tipo `sorteo` en el gestor de eventos de VANTS. Usa un identificador nuevo y define el comienzo y el cierre de la participación.
2. Inicia la descripción con `[tickets:50]` para ofrecer los números del 1 al 50. Admite de 1 a 100. Después indica el premio, las condiciones y la forma de entrega. Sin la marca y las dos fechas válidas se conserva el funcionamiento habitual por enlace.
3. Revisa la tarjeta de Recompensas. Cada cuenta puede reservar gratis un único número, que queda fijo. No cambies la cantidad ni reutilices el evento para otro sorteo.
4. Al consultar Recompensas tras el cierre, D1 elige un número entre los reservados y conserva el resultado. Si no hubo participaciones se cierra sin ganador. El Historial enseña el número, sin datos personales. La entrega del premio se gestiona por Soporte. Verifica la reserva de la cuenta ganadora antes de entregarlo.

Las reservas se guardan en `arena_tickets` y el resultado en `arena_sorteos_cerrados`. No hay tareas programadas ni débitos de créditos. La API autenticada usa `GET /api/arena/tickets` y `POST /api/arena/tickets/elegir` con `id` del evento y `numero` entero.
