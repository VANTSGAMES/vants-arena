// Durable Object que pone al día las difusiones abiertas (src/difusiones.js) sin una tarea programada: la cuenta ya usa las
// cinco que da el plan gratuito. Solo hay uno. Se despierta al abrir una difusión y se vuelve a poner la alarma él mismo:
// cada dos minutos mientras haya alguna abierta y una vez al día mientras quede alguna que borrar. Sin nada, se para.
import { revisarAbiertas } from "./difusiones.js";

const CADA_MS = 2 * 60000;
const ENSEGUIDA_MS = 20000; // no han cabido todas en esta vuelta
const DIA_MS = 86400000;

export class RevisorDifusiones {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  // Lo despierta: deja puesta la próxima revisión.
  async fetch() {
    await this.poner(CADA_MS);
    return new Response(null, { status: 204 });
  }

  async alarm() {
    let espera = CADA_MS;
    try {
      const { abiertas, faltan, guardadas } = await revisarAbiertas(this.env);
      espera = faltan ? ENSEGUIDA_MS : abiertas ? CADA_MS : guardadas ? DIA_MS : null;
    } catch (e) {
      console.error("arena difusión: revisión", (e && e.message) || e);
    }
    if (espera !== null) await this.poner(espera);
  }

  // Si ya había una puesta para antes, se queda esa.
  async poner(espera) {
    const hora = Date.now() + espera;
    const puesta = await this.ctx.storage.getAlarm();
    if (puesta === null || puesta > hora) await this.ctx.storage.setAlarm(hora);
  }
}

// Si no responde, la difusión sigue: se pone al día cada vez que se abre el panel, que también lo vuelve a despertar.
export async function despertarRevisor(env) {
  try {
    await env.REVISOR.get(env.REVISOR.idFromName("difusiones")).fetch("https://revisor/");
  } catch (e) {
    console.error("arena difusión: revisor", (e && e.message) || e);
  }
}
