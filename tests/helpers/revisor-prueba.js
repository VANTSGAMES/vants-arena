// La Arena de verdad con una puerta para las pruebas: ver cuándo toca la próxima revisión de las difusiones y hacer que
// llegue la hora sin esperar. El Durable Object es el de src/revisor.js.
import arena from '../../src/worker.js';
import { RevisorDifusiones as Revisor } from '../../src/revisor.js';

export class RevisorDifusiones extends Revisor {
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === '/') return super.fetch(request);
    if (pathname === '/__revisor/hora') {
      await this.ctx.storage.deleteAlarm();
      await this.alarm();
    }
    const hora = await this.ctx.storage.getAlarm();
    return Response.json(hora === null ? null : hora - Date.now());
  }
}

export default {
  fetch(request, env, ctx) {
    if (request.headers.has('x-sin-revisor')) {
      const caido = { fetch: () => Promise.reject(new Error('revisor caído')) };
      return arena.fetch(request, { ...env, REVISOR: { idFromName: String, get: () => caido } }, ctx);
    }
    if (!new URL(request.url).pathname.startsWith('/__revisor/')) return arena.fetch(request, env, ctx);
    return env.REVISOR.get(env.REVISOR.idFromName('difusiones')).fetch(request);
  },
};
