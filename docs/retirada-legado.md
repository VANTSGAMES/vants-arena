# Dependencias del Worker anterior

El evento arena_legado identifica cada petición que vants-web reenvía al Worker vants.
En los registros de vants-web, filtrar por el campo evento igual a arena_legado.
Agrupar por grupo, metodo y estado y contar las peticiones por intervalo. El registro nuevo
no guarda URL, cookies, consultas, cuerpos, errores del proveedor ni datos de jugadores.
Los registros automáticos de Cloudflare se administran por separado.

- Revisar los grupos descargas, vinculos, partidas, pagos y clips. Los grupos api,
  funciones, integraciones y otros indican rutas pendientes de clasificar.
- Una respuesta 502 puede ser del origen o del puente. Los 404 también cuentan como tráfico.
  Un periodo sin eventos no demuestra que se pueda retirar un servicio.
- Antes de retirar una ruta, probarla a través de su destino nuevo, comprobar métodos,
  autenticación y reintentos, y mantener un camino de reversión.
- Revisar también dependencias internas, tareas periódicas y la sonda de src/salud.js,
  que llama al Worker anterior directamente y no pasa por este registro.
- Mantener el Worker anterior hasta portar la API y verificar datos, KV, rutas y consumidores.
  El borrado requiere confirmación explícita del propietario.
