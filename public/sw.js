// La web anterior instalaba aquí su service worker, con copia de sus páginas. La web nueva no usa ninguno:
// este ocupa su sitio, borra esas copias y se da de baja. Cada navegador lo recoge solo al volver a VANTS.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      await Promise.all((await caches.keys()).map((nombre) => caches.delete(nombre)));
      await self.registration.unregister();
    })(),
  );
});
