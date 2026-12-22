// Una sala del chat en directo: un Durable Object por canal. Solo reparte avisos; los mensajes se escriben y se guardan en
// src/chat.js, así que si la sala falla el chat sigue (el navegador pregunta de vez en cuando). Las conexiones se duermen
// solas (acceptWebSocket): una sala con gente callada no gasta.
//
// Se entra con una entrada de un solo uso que pide el servidor cuando ya sabe quién es y que puede estar en ese canal: así la
// sesión nunca va en la dirección. Al cabo de una hora la conexión se renueva, para volver a comprobarlo.
const ENTRADA_MS = 30000;
const CONEXION_MS = 3600000;
const POR_JUGADOR = 4; // pestañas a la vez
const TOPE = 2000;
const A_LA_VISTA = 12;

const error = (codigo, status) => Response.json({ ok: false, error: codigo }, { status, headers: { "Cache-Control": "no-store" } });

export class SalaChat {
  constructor(ctx) {
    this.ctx = ctx;
    this.entradas = new Map(); // clave → { jugador, hasta }. En memoria: valen segundos.
    this.aviso = null;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/entrada") return this.darEntrada(await request.json());
    if (url.pathname === "/emitir") {
      this.repartir(await request.json());
      return new Response(null, { status: 204 });
    }
    return this.conectar(url.searchParams.get("entrada") ?? "");
  }

  darEntrada(jugador) {
    const ahora = Date.now();
    for (const [clave, e] of this.entradas) if (e.hasta < ahora) this.entradas.delete(clave);
    const entrada = crypto.randomUUID().replaceAll("-", "");
    this.entradas.set(entrada, { jugador, hasta: ahora + ENTRADA_MS });
    return Response.json({ entrada });
  }

  conectar(clave) {
    const entrada = this.entradas.get(clave);
    this.entradas.delete(clave);
    if (!entrada || entrada.hasta < Date.now()) return error("entrada_no_valida", 403);
    const { jugador } = entrada;
    if (this.ctx.getWebSockets().length >= TOPE) return error("sala_llena", 503);
    const suyas = this.ctx.getWebSockets(jugador.pid);
    for (const vieja of suyas.slice(0, Math.max(0, suyas.length - POR_JUGADOR + 1))) cerrar(vieja, 4000, "otra_pestana");
    const [cliente, servidor] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(servidor, [jugador.pid]);
    servidor.serializeAttachment({ jugador, desde: Date.now() });
    this.avisarPresentes();
    return new Response(null, { status: 101, webSocket: cliente });
  }

  repartir(evento) {
    const texto = JSON.stringify(evento);
    const caduca = Date.now() - CONEXION_MS;
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.deserializeAttachment()?.desde < caduca) {
        cerrar(ws, 4001, "renovar");
        continue;
      }
      try {
        ws.send(texto);
      } catch {} // se está cerrando
    }
  }

  // Quién hay, juntando en un aviso las entradas y salidas seguidas. Con nombre solo en los equipos (src/chat.js).
  avisarPresentes() {
    this.aviso ??= setTimeout(() => {
      this.aviso = null;
      const gente = new Map();
      for (const ws of this.ctx.getWebSockets()) {
        if (ws.readyState !== WebSocket.OPEN) continue;
        const { jugador } = ws.deserializeAttachment() ?? {};
        if (jugador) gente.set(jugador.pid, jugador);
      }
      this.repartir({ tipo: "presentes", total: gente.size, jugadores: [...gente.values()].filter((j) => j.nick).slice(0, A_LA_VISTA) });
    }, 300);
  }

  webSocketMessage() {} // por aquí no se escribe

  webSocketClose(ws, codigo) {
    cerrar(ws, codigo === 1005 || codigo === 1006 ? 1000 : codigo, "");
    this.avisarPresentes();
  }

  webSocketError() {
    this.avisarPresentes();
  }
}

function cerrar(ws, codigo, motivo) {
  try {
    ws.close(codigo, motivo);
  } catch {}
}

const salaDe = (env, canal) => env.SALAS.get(env.SALAS.idFromName(canal));

export async function pedirEntrada(env, canal, jugador) {
  const r = await salaDe(env, canal).fetch("https://sala/entrada", { method: "POST", body: JSON.stringify(jugador) });
  return (await r.json()).entrada;
}

// Avisa a quien tenga el canal abierto. Si no se puede, no pasa nada: lo verán al preguntar.
export async function emitir(env, canal, evento) {
  try {
    await salaDe(env, canal).fetch("https://sala/emitir", { method: "POST", body: JSON.stringify(evento), signal: AbortSignal.timeout(2000) });
  } catch (e) {
    console.error("arena chat: sala", canal, (e && e.message) || e);
  }
}

export const conectarASala = (env, canal, request) => salaDe(env, canal).fetch(request);
