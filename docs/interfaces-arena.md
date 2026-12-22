# Cuenta, comunidad y Highlights de VANTS

## Cómo probar

La portada carga los módulos de `public/arena/` a través de `arena-sesion.js`. Se conserva el HTML compilado. La navegación principal de Arena sigue disponible y la barra social tiene un acceso en la cabecera en móvil.

| Ruta directa | Vista |
| --- | --- |
| /es/settings | Perfil y privacidad |
| /es/settings/connections | Cuentas, canales, contactos y enlaces |
| /es/settings/preferences | Idioma del chat, bajo consumo y alertas |
| /es/settings/billing | Plan, créditos e historial de cobros |
| /es/settings/security | Sesión actual y privacidad |
| /es/cs2/clips/manage | Biblioteca y editor de vídeo |

Las rutas redirigen a fragmentos de la portada. El botón de cuenta autenticada abre el menú y conserva el acceso a /perfil. Un visitante sin sesión sigue yendo a /entrar. El aviso de demo continúa en la página. Las preferencias solo se guardan en este navegador.

## Alcance de los servicios

Las consultas GET bajo /api/arena/cuenta/ requieren una sesión válida y no admiten elegir otra cuenta mediante parámetros. Se comprueba /auth/me. Solo se reenvía la autorización al destino fijo y se seleccionan los campos de respuesta. Estas rutas nuevas quedan bloqueadas en workers.dev.

| Consulta | Servicio | Ruta de destino |
| --- | --- | --- |
| conexiones | VANTS_FN | /fn/linker/api/link/mine |
| historial | VANTS_FN | /fn/mm/historial |
| notificaciones | VANTS_INT | /notificaciones |
| pagos | VANTS_INT | /pagos/mios |
| clips | VANTS_INT | /clips/mios |

La vinculación solo se inicia desde vants.cc con confirmación del jugador. Usa el contrato existente de /fn/linker/api/link/start. El retorno vuelve a /es/settings/connections. Verificar altas reales con una cuenta de prueba antes de dar por conectados los proveedores. La lectura de clips puede seguir dependiendo de vants a través de Integraciones.

## Límites de la vista previa

- El chat es local y temporal. No se envían mensajes a otros usuarios. La sincronización de amigos sigue pendiente. Difusión (Twitch y Kick) ya funciona: `src/difusion.js`.
- El editor crea una copia local en IndexedDB por cuenta y origen. Para invitados se comparte el espacio de invitado del navegador. Guarda inicio y fin para reproducción. No exporta un segundo archivo ni sube el original a la nube. Eliminar los datos del sitio también elimina esa copia.
- Las preferencias de privacidad, avisos y sonidos son locales. No se cambian el nombre, la foto ni los datos privados del jugador en el servidor. Los avisos de prueba no habilitan notificaciones push.
- No se han activado cobros, importación del rango de FACEIT ni generación de vídeos mediante Allstar. Las consultas de servicio se prueban con dobles locales.

## Comprobación

Tras preparar el entorno, ejecutar `npm run test:worker` y `npm test`. La suite completa genera un WebM de prueba con Chromium, comprueba el recorte tras recargar y comprueba que al salir de la sesión ese clip deja de verse. No usa cuentas de proveedores reales.
