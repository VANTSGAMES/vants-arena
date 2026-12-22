// Lo cargan las páginas de la web anterior que quedan para instalar su service worker. Ya no hay ninguno
// (sw.js): si el navegador todavía tiene uno, se quita.
navigator.serviceWorker?.getRegistrations().then(
  (registros) => registros.forEach((r) => r.unregister()),
  () => {},
);
