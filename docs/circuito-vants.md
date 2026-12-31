# Circuito VANTS · Diseño y propuesta de colaboración

**30 de diciembre de 2026 · Preview**  
VANTS nace en Venezuela. Su propuesta es que un equipo pueda encontrar una competición, jugar, demostrar su progreso y publicar su mejor jugada dentro del mismo circuito. La posibilidad de conocer otras plataformas es opcional en cada paso. No hay una alianza confirmada.

## Qué se parece y qué cambia

Se revisaron la interfaz de invitados de Arena, los módulos de esta aplicación y la documentación de la revisión `7c718d2`. El contraste externo se limita a la [portada de Overskill](https://overskill.gg/), su [calendario público de CS2](https://app.overskill.gg/es/cs2/tournaments) y sus [condiciones de participación](https://overskill.gg/terms/). No se inició sesión en Overskill ni se usaron sus componentes, imágenes, código o datos privados.

| Hallazgo | Decisión para VANTS | Cómo revisarlo |
| --- | --- | --- |
| El encargo anterior de Arena pedía reproducir la estructura y los flujos de otra plataforma. La interfaz heredó una barra lateral, acentos lima y navegación centrada en CS2. | Sustituir ese mandato por criterios propios. En escritorio la navegación superior prioriza la agenda y los equipos. La cuenta y las herramientas sociales siguen disponibles. | `AGENTS.md`, `circuito.js`, `movil.js` |
| Ambas propuestas ofrecen acceso por Steam, equipos, torneos, clasificaciones y formatos de uno, dos y cinco jugadores. Son funciones útiles que los jugadores ya conocen. | Abrir en la agenda multijuego. Mostrar cómo jugar CS2 y cómo guardar una jugada con el cliente de Windows. Conservar rutas antiguas y sus redirecciones. | `#inicio`, `#torneos`, `#cs2/play` |
| El panel original separaba los torneos con premio del resto. Un equipo podía perder de vista una copa gratuita. | Ordenar por estado, con los eventos en curso primero y luego los próximos. Mostrar inscripción, plazas, juego, premio si lo hay y hora de Venezuela. Ofrecer un calendario personal. | `inicio.js`, `torneos.js`, `torneo.js`, `calendario.js` |
| Un podio sin una fuente clara puede confundir la competición interna con la de otra red. | Separar ELO de FACEIT, rangos de VALORANT y actividad diaria y semanal en VANTS. Filtrar lo recibido sin cambiar el puesto. | `#ranking`, `#ranking?semana` |
| El alta por Steam en las dos webs puede dar la impresión de que hay una cuenta común. | Mostrar el dominio y una decisión de salida independiente para calendario, información de registro o reglas. No hay autenticación cruzada. | `#connect`, `connect.js` |

Overskill comunica que dispone de servidores dedicados y anticheat. Arena conserva su flujo de salas y confirmación de marcador entre rivales. VANTS no debe prometer infraestructura o garantías que todavía no ofrece. No se presupone elegibilidad para competir desde Venezuela ni desde ningún otro territorio.

## Sistema visual

- **Marca.** Emblema de VANTS, fondo `#09090C`, superficies `#141419` y texto blanco. El rojo `#F51C3E` destaca la marca y la sección activa. Los botones principales usan `#D70E31`. El rojo claro `#FF5369` señala enlaces y detalles sobre fondo oscuro. Los estados se leen también en texto.
- **Tipografía.** Anton para el nombre del circuito y las portadas, Saira Condensed para secciones, Inter para texto y controles, Chakra Petch para horarios y Oxanium para la firma. Fuentes locales. El corte diagonal de los títulos retoma la V.
- **Composición.** Un titular con una acción de competición y otra de acceso o juego, fichas con arte específico por juego y una franja de progreso. Tres columnas en escritorio, dos en tableta y una en móvil. Barra inferior en pantallas pequeñas. El menú Más mantiene el acceso a planes, soporte, premios y cuenta.
- **Movimiento y accesibilidad.** Entrada breve, elevación moderada al señalar un torneo, foco visible, navegación con teclado, cierre con Escape y movimiento reducido según preferencias del sistema o modo ahorro.
- **Procedencia.** La portada, marca y tipografías proceden de Arena. Las tres imágenes de respaldo de las fichas provienen del repositorio de VANTS `VANTSGAMES/VANTS-web`, en `client/public/img/juegos`. Son `cs2/darryl.webp`, `cs2/banner.webp` y `valorant/fade.webp`. Validar los derechos de uso de imágenes de videojuegos antes de una campaña comercial. No se exportó contenido de Overskill.

## Arquitectura funcional

El Worker y los servicios conservan sus contratos. `principal.js` conecta las vistas al enrutador de Arena. `circuito.css` se carga después de los estilos base. Los módulos disponen de la misma señal de cancelación al cambiar de pantalla. El cliente compilado conserva los controles de cuenta existentes.

| Recorrido | Implementación y límites |
| --- | --- |
| Descubrir y competir | `/api/arena/inicio` y `/api/arena/torneos` siguen siendo las fuentes. El filtro CS2 o VALORANT trabaja en memoria. En un torneo próximo con fecha válida, `Guardar en calendario` genera un archivo ICS con hora UTC, nombre, enlace al torneo e identificador estable. El calendario del dispositivo adapta la zona horaria. Descargarlo no reserva plaza. |
| Equipos y jugadores | `#equipos` conserva plantillas, invitaciones y creación de equipo. `#u/<alias>` respeta la ficha pública y `#perfil` abre la cuenta propia. Las operaciones privadas requieren la sesión existente. |
| Ranking global VANTS | `/api/arena/ranking` conserva el orden de cada fuente. Global se refiere a los registros devueltos por VANTS, no al universo de jugadores de cada juego. Buscar por alias y filtrar por país en CS2 o región en VALORANT no envía consultas adicionales. La carrera usa el reloj de Caracas. |
| Progreso y premios | `#perfil/logros` y `#recompensas` mantienen las reglas actuales. La semana, las rachas y el historial siguen usando resultados de VANTS. No se convierten premios, niveles ni saldos entre plataformas. |
| Captura y difusión | `/descargas` lleva al cliente VANTS PC. La guía explica VANTS Clipper y las conexiones opcionales. `#cs2/clips` es la biblioteca de Highlights. Se mantiene la gestión del dueño. Conservar atribución, visibilidad y reproductor de cada proveedor, incluido Allstar. La publicación en YouTube depende de la elección del creador. |
| Integraciones | Mantener las conexiones que el jugador ya autorizó en VANTS. Steam, FACEIT y Discord conservan sus funciones propias. No activar una nueva conexión de Riot ni prometer un juego con torneos sin datos disponibles. |
| Otras plataformas | `#connect` es un directorio editorial. Los destinos HTTPS están cerrados en código y solo aparecen como enlace en el diálogo. No hay precarga, píxeles, parámetros de referidos, formularios, perfiles o sesiones enviados. Al continuar, el navegador se conecta al sitio elegido, que recibe la conexión normal del visitante. |

## Propuesta de piloto comercial

Por ahora solo está implementado el directorio. La difusión recíproca, el uso de marcas, cualquier compensación y el calendario conjunto requerirían aprobación por ambas partes.

| Aporte posible | Beneficio para la otra comunidad | Valor propio aunque termine el piloto |
| --- | --- | --- |
| VANTS organiza una copa venezolana en horario de Caracas, produce resúmenes con permiso de sus creadores y ofrece una salida opcional a torneos compatibles. | Overskill puede recibir jugadores de CS2 interesados y visibilidad entre comunidades hispanohablantes que cumplan sus requisitos. | VANTS desarrolla organizadores, equipos recurrentes, catálogo de jugadas y patrocinios de copa. |
| Overskill podría difundir una fecha abierta de VANTS y dar a conocer la captura de jugadas en Windows en los mercados donde decida participar. | Más rivales y exposición para equipos venezolanos. Un jugador extranjero puede probar un circuito multijuego y seguir a sus creadores. | Overskill conserva su calendario, relación con sus jugadores, ingresos y normas. |

1. **Preparación.** Medir cuatro semanas previas de asistencia, repetición de equipos y alcance de clips por separado. Confirmar reglas, regiones elegibles, moderación, responsable de soporte y permiso editorial. Excluir eventos no aptos para el público previsto.
2. **Semanas 1 y 2.** Una convocatoria gratuita por comunidad y un resumen autorizado por evento. Cada operador controla cupos, registros, premios y disputas. No hay exclusividad ni obligación de crear una segunda cuenta. No se intercambian listas.
3. **Semanas 3 y 4.** Repetir la convocatoria con horarios alternos y medir asistencia efectiva, inscripciones voluntariamente atribuidas mediante una pregunta opcional de origen y regreso al segundo evento. Comunicar solo totales de grupos suficientemente grandes, sin identificadores. Estos indicadores son una propuesta, la Preview no incorpora seguimiento.
4. **Decisión.** Meta inicial propuesta para cada parte, al menos 10 participantes nuevos que declaren proceder de la otra comunidad y asistencia de al menos 60 % de las inscripciones atribuibles. Contrastar la repetición con la línea de base. Si la muestra es pequeña, ampliar la observación sin afirmar causalidad. Suspender la difusión si hay confusión de marca, incidentes de datos o incompatibilidad regional.

Los ingresos de VANTS pueden provenir de patrocinio de sus propias fechas, producción de resúmenes para organizadores y planes vigentes de PC y creación. No se presupone comisión por registro, reparto de premios ni venta de datos. Una retirada de la ficha de Connect no altera la operación competitiva.

## Si en el futuro se autoriza una API

No se presume que exista una API de cuentas de Overskill ni que se permita usarla. La primera opción sería un calendario público autorizado de solo lectura, con procedencia visible y enlace de inscripción externo. Si el proveedor falla se oculta el calendario externo. La agenda de VANTS sigue funcionando.

Para vincular cuentas, exigir especificación y autorización por escrito, entorno de pruebas aislado y revisión de privacidad. Si el proveedor admite OAuth, iniciar desde Conexiones por acción del jugador, indicar finalidad, campos, duración y opción de rechazo, y usar código de autorización con PKCE, estado de un solo uso y retorno registrado. Intercambiar el código en el servidor. Comprobar que el jugador controla ambas cuentas. No deducir correspondencias por correo, Steam, alias o redes.

Pedir únicamente un identificador opaco para el vínculo. Mantener credenciales protegidas en servidor, permisos mínimos, registro de consentimiento por versión, revocación desde la cuenta y borrado de la asociación. Probar rechazo, caducidad, respuesta duplicada, revocación y caída del proveedor. No sincronizar sanciones, contactos, clips, saldos ni clasificaciones. Cualquier uso distinto requiere una autorización independiente.

## Verificación y reversión

La Preview privada usa datos sintéticos de solo lectura y un marcador de ejemplo. No ejecuta el Worker real, no admite sesiones ni inscripciones y no procesa cobros. Esos datos y el vídeo no están en el código de Arena. La rama conserva las llamadas de Arena y se valida en Miniflare y Chromium con servicios simulados.

- Probar sin sesión y con cuenta de prueba, navegación móvil y de escritorio, filtro sin coincidencias, agenda vacía o con fallos, exportación de calendario y retorno a VANTS al cancelar una salida.
- Antes de cualquier despliegue real, validar inscripción, visibilidad de perfiles y clips, conexiones y descargas con servicios de ensayo autorizados. Verificar los requisitos y destinos de Overskill de nuevo.
- Para descartar este cambio basta con cerrar el borrador y retirar la Preview privada. No hay migración, cambio de DNS, de configuración del Worker ni de claves. La llegada a producción queda fuera de este trabajo.
