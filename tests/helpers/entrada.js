// Entrada de las pruebas de la Arena (src/worker.js) sin la lista cerrada de src/vants-web.js: lo que en producción
// se reparte entre los otros servicios va aquí al doble `plataforma` de cada prueba.
import arena from '../../src/worker.js';

export { RevisorDifusiones, SalaChat } from '../../src/worker.js';

export default {
  fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const deOtro = /^\/(?:int|clipper)\//.test(pathname) || (pathname.startsWith('/api/') && !pathname.startsWith('/api/arena/'));
    return deOtro ? env.PLATAFORMA.fetch(request) : arena.fetch(request, env, ctx);
  },
};
