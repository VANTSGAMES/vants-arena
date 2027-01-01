# VANTS · La casa de VALORANT en Venezuela

## Encargo para Claude Code y Codex

Diseñen y construyan sobre VANTSGAMES/vants-arena una web donde el equipo VANTS organice sus torneos de VALORANT y cada jugador vuelva a competir, ver su rango y reunirse con su equipo. Imaginen a una capitana que abre la web en su teléfono cinco minutos antes del partido. Tiene que saber contra quién juega, a qué hora y qué le toca hacer. Alguien que entra por primera vez debe entender quién organiza, qué puede jugar y cómo entrar.

Trabajen por entregas completas en Preview. Este documento describe el producto que queremos construir. Antes de implementar una función comprueben si existe, de dónde salen los datos y quién puede usarla. Si falta el servicio, registren la dependencia y oculten la acción hasta que funcione. Conserven los flujos, URLs y preferencias existentes.

## 1. Una portada que cambia según el jugador

- **Primera visita.** Mostrar al equipo entrando al escenario, el origen venezolano, el juego y acciones claras para entrar con Discord, explorar la plantilla o ir al torneo. El visitante puede ver cuadro, reglas y resultados antes de registrarse. Tras entrar, devolverlo al punto donde estaba.
- **Con sesión.** Mostrar su nombre, rango y puesto en VANTS, equipo y competición en la primera pantalla o inmediatamente después. Dar prioridad a la acción pendiente más próxima. Si tiene un cruce asignado, abrir ese partido. Si está inscrito, mostrar el estado. Si no tiene competición, ofrecer la próxima copa o la plantilla.
- **Sin equipo.** Ofrecer crear uno, entrar con invitación o solicitar una prueba para VANTS. Distinguir la plantilla del equipo oficial, los aspirantes y la comunidad de Discord. Un rol de Discord no convierte a nadie en fichaje oficial.
- **Sin torneos abiertos.** Dejar disponible el cuadro interactivo y la creación de un torneo de comunidad. Nunca fabricar premios, actividad, puestos, acuerdos ni partidas. Destacar la autoría de VANTS en torneos oficiales y el organizador real en los de la comunidad.

## 2. Recorrido completo de competición

1. **Descubrir.** Filtrar por fecha, estado, región, modalidad y nivel cuando existan los datos. Mostrar plazas, formato, coste, organizador, reglas, premio confirmado, fecha en Venezuela y equivalencia local con el día correcto. Diferenciar inscripción abierta, lista de espera, en curso y terminado.
2. **Inscribir.** Una ficha compartible con requisitos, calendario, plantilla, suplentes, cierre, reglas de desempate y contacto. El capitán elige equipo, comprueba elegibilidad y duplicados, confirma alineación y recibe constancia. La última plaza se adjudica en servidor una sola vez. Permitir cancelar según las reglas y avisar a los afectados.
3. **Antes de jugar.** Confirmación de asistencia con hora límite y zona horaria, aviso al capitán, rival y siguiente acción. El organizador decide sustituciones o ausencias con registro de la decisión. La hora válida viene del servidor.
4. **Jugar.** Cuadro legible y navegable por ronda, buscador por equipo, acceso al propio cruce y enlace compartible. Dentro del partido, nombres y lados, formato, vetos y selección de mapas por turnos, instrucciones privadas para entrar, marcadores por mapa, pruebas y botón de ayuda. Guardar tras cada paso y recuperar al recargar. Solo hay cruces dentro de torneos.
5. **Resolver.** Los capitanes envían y validan resultados. Si discrepan, congelar el avance del cruce y abrir disputa con pruebas privadas, plazo y árbitro asignado. Registrar resolución, correcciones y responsables. Hacer que reintentar un envío nunca duplique un resultado ni un premio.
6. **Volver.** Podio y cuadro final, estadísticas verificables, historial y próximo torneo. Crear cartel para compartir en formato 4:5 y versión horizontal desde resultados confirmados. Dar crédito al autor de los clips y respetar visibilidad y permisos.

## 3. Mi casa y mi rango

Usar la ficha autenticada para el rango de VALORANT y su puesto en la comunidad. Identificar la fuente como rol del Discord de VANTS. Mantener por separado el rango de juego, el puesto en la tabla y cualquier futura puntuación de torneos de VANTS. No deducir identidad por nombre o foto. No simular RR, MMR, verificación de Riot ni historial previo.

Si no hay rango, mostrar cómo revisar la conexión y obtener el rol. Ante un error, ofrecer reintento sin afirmar que se perdió el vínculo. Mostrar la fecha de actualización solo si existe. Conservar el ranking navegable, la ciudad por rangos, los perfiles públicos y privados, los equipos con permisos por rol, el calendario, las invitaciones, los avisos y los clips. Habilitar evolución de rango únicamente a partir de mediciones reales con fecha.

Mantener Equipo, Jugadores y Torneos. En móvil conservar Inicio, Plantilla, Torneos, Ranking y Menú. Respetar la decisión del 01/01/2027 de no ofrecer PvP, sala 5v5 ni acceso a partidas externas. Mantener el acceso desde Opciones → Configuración → Conexiones. No recuperar Ecosistema. Solo Riot Games queda en «Próximamente» mientras esté pendiente. Conservar CS2 donde ya funciona. No reintroducir la cola de partidas ni el pase retirado.

## 4. Dirección de arte y experiencia

- La noche de Caracas. Negro profundo, luz roja de estadio, blanco y acero. Archivo variable, titulares de anchura 70–76 %, peso 820 e interletra −0,016 em. Un solo botón principal por bloque. El emblema de VANTS debe seguir reconocible a tamaño de móvil.
- Usar los originales de los seis carteles de VANTS. En portada, colocar la palabra VANTS detrás del quinteto con luz de escenario. En Torneos, llevar las líneas del cuadro hacia la copa. Para pruebas, la camiseta sin dueño. Reservar Fichaje y Resultado para datos confirmados o invitaciones sin atribuir identidades. Mantener los textos como HTML legible. Nada de texto diminuto horneado en imágenes.
- Usar encuadres distintos para móvil y escritorio. Proteger caras, nombres y acciones. El fondo lleva un velo localizado. Evitar repetir grandes paneles cuando basta una decisión. Cargar primero la imagen principal, diferir las demás y reservar su espacio. Usar arte propio o autorizado. Las personas generadas son ilustrativas.
- Para cada acción diseñar carga, vacío, error con recuperación, éxito y permisos insuficientes. Explicar qué ocurrió y cómo seguir. Conservar el foco y lo escrito, soportar teclado, lectores de pantalla, zoom al 200 %, nombres largos y pantallas táctiles.

## 5. Movimiento a cargo de Claude Code

Conservar el estadio WebGL, la banda roja entre secciones, la apertura de carteles, la ciudad, el recorrido del ganador y la copa. Solo Claude implementa animaciones nuevas. Codex entrega estructura, datos, estados, pruebas y revisión visual.

Para la siguiente iteración, Claude debe proponer en una rama de Preview el encendido del emblema al recibir el rango, una señal breve de confirmación de inscripción y un cambio de turno de mapa. El estado se actualiza antes del efecto. Cada gesto es interrumpible, de 160 a 360 ms, sin bloquear el siguiente toque. Nada parpadea sin fin. No iniciar sonido. Respetar movimiento reducido, ahorro de datos, pestaña oculta y ausencia de GPU. Ofrecer una imagen fija equivalente. Verificar que no se acumulen eventos o contextos gráficos al navegar.

## 6. Herramientas de organización y confianza

Separar permisos de visitante, jugador, capitán, árbitro, organizador y administrador en el servidor. Preparar un panel para crear borradores, publicar al aprobar, gestionar plazas y suplentes, sembrar el cuadro, seguir retrasos, resolver disputas y exportar resultados. Registrar cada operación con responsables y fechas. Las acciones irreversibles muestran una vista previa de los afectados antes de confirmar.

Mantener denuncias, bloqueo, soporte, moderación de chat, privacidad de perfiles y controles de notificaciones. Usar las integraciones ya aprobadas. Las credenciales de los encuentros, tokens y pruebas de disputa quedan fuera de páginas públicas, analítica y logs. Verificar las normas y autorizaciones vigentes antes de activar datos oficiales, patrocinio, cobros o premios. No prometer antitrampas ni asociación con Riot. Mantener el aviso de independencia.

## 7. Orden de trabajo y criterios de entrega

- **Primera entrega.** Portada con arte de los carteles, rango de la ficha, equipo y acceso a competición. Verificar las rutas de Discord, plantilla, equipos, ranking y torneos. Conservar lo existente y documentar qué queda pendiente.
- **Segunda entrega.** Cubrir del registro al partido y la disputa. Probar la última plaza con dos capitanes, reconexión, dos envíos del mismo resultado, un participante sin permisos y una corrección de árbitro. No avanzar de ronda con un resultado en disputa.
- **Tercera entrega.** Historial, carteles compartibles, clips y mejoras de movimiento. Medir de forma agregada inscripciones completadas, asistencia, tiempo hasta el primer partido y retorno a otra copa, sin exponer identidades.
- Antes de tocar código, leer AGENTS.md, docs/identidad.md y los cambios pendientes. Primero escribir una prueba que falle. Mantener JavaScript de módulos, estilos del proyecto y dependencias de producción actuales. Usar ramas separadas y el hilo #67 para coordinar qué toca cada agente.
- Revisar a 360, 390, 768, 1440 y 1920 px, con y sin sesión, con teclado y con movimiento reducido. Evitar desbordes y controles tapados. Objetivos de rendimiento en el percentil 75 de visitas reales cuando haya mediciones suficientes, con LCP ≤ 2,5 s, INP ≤ 200 ms y CLS ≤ 0,1. No declarar métricas sin medirlas.
- Entregar enlace de Preview, rama, revisión, capturas o evidencia de pruebas, limitaciones y siguiente decisión. Nunca fusionar en main, publicar en producción, vincular cuentas reales ni activar pagos desde este encargo.
