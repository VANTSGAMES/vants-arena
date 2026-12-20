// VANTS Arena — Worker de la web nueva (formato ES module).
// Los assets estáticos (public/) los sirve la capa de assets directamente;
// este código solo corre para /api/arena/* (ver run_worker_first en wrangler.toml).

// Ruta de salud de solo lectura de cada Worker enlazado (sacada de su propio código).
const SERVICIOS = {
  VANTS_WEB: "/api/health",        // vants
  VANTS_FN: "/salud",              // vants-functions
  VANTS_INT: "/salud",             // vants-integraciones
  VANTS_TRACK: "/api/auth/me",     // vants-track (no tiene health; 401 sin cookie = vivo)
  VANTS_RECURSOS: "/salud",        // vants-recursos
  VANTS_BUS: "/health",            // vants-bus
  VANTS_AI: "/healthz",            // vants-ai
  VANTS_GATEWAY: "/healthz",       // vants-ai-gateway
  VANTS_COMMAND: "/healthz",       // vants-command-preview
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

async function salud(env) {
  const servicios = {};
  await Promise.all(
    Object.entries(SERVICIOS).map(async ([nombre, ruta]) => {
      const b = env[nombre];
      if (!b || typeof b.fetch !== "function") {
        servicios[nombre] = { ok: false, error: "binding undefined" };
        return;
      }
      const t0 = Date.now();
      try {
        const r = await b.fetch(new Request("https://internal" + ruta, { method: "GET" }));
        // Cualquier respuesta < 500 demuestra que el binding llega al Worker destino.
        servicios[nombre] = { ok: r.status < 500, status: r.status, ms: Date.now() - t0 };
      } catch (e) {
        servicios[nombre] = { ok: false, error: String(e && e.message || e).slice(0, 200) };
      }
    })
  );
  let db;
  try {
    db = { ok: true, ...(await conteos(env)) };
  } catch (e) {
    db = { ok: false, error: String(e && e.message || e).slice(0, 200) };
  }
  const ok = db.ok && Object.values(servicios).every((s) => s.ok);
  return json({ ok, db, servicios, ts: new Date().toISOString() }, ok ? 200 : 503);
}

async function conteos(env) {
  const [a, p, l] = await env.DB.batch([
    env.DB.prepare("SELECT count(*) AS n FROM arena_accounts"),
    env.DB.prepare("SELECT count(*) AS n FROM arena_profiles"),
    env.DB.prepare("SELECT count(*) AS n FROM arena_identity_links"),
  ]);
  return {
    base: "vantsgg-data-v1",
    cuentas: a.results[0].n,
    perfiles: p.results[0].n,
    vinculos: l.results[0].n,
  };
}

// Sesión: la valida `vants` (dueño de VANTS_SESION_SEC) a través del service binding,
// reenviando la cookie que llegue a este host. Si hay sesión, se añade el perfil de jugador
// desde vantsgg-data-v1.
async function sesion(request, env) {
  const cookie = request.headers.get("Cookie") || "";
  const r = await env.VANTS_WEB.fetch(
    new Request("https://vants.cc/api/agentid/sesion", { method: "GET", headers: { Cookie: cookie } })
  );
  const datos = await r.json().catch(() => ({ ok: false, error: "respuesta_invalida" }));
  if (!r.ok || !datos.ok) return json({ ok: false, error: datos.error || "sin_sesion" }, 401);
  const perfil = await env.DB.prepare(
    "SELECT legacy_subject, nickname, updated_at FROM arena_profiles WHERE legacy_subject = ?"
  )
    .bind(datos.sub)
    .first();
  return json({ ok: true, sesion: { sub: datos.sub, nick: datos.nick, tipo: datos.tipo }, perfil: perfil || null });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const metodo = request.method.toUpperCase();

    if (url.pathname.startsWith("/api/arena/")) {
      if (metodo !== "GET") return json({ ok: false, error: "Solo GET" }, 405);
      try {
        switch (url.pathname) {
          case "/api/arena/salud":
            return await salud(env);
          case "/api/arena/stats":
            return json({ ok: true, ...(await conteos(env)) });
          case "/api/arena/sesion":
            return await sesion(request, env);
          default:
            return json({ ok: false, error: "no_encontrado" }, 404);
        }
      } catch (e) {
        console.error("arena api", url.pathname, e && e.stack || e);
        return json({ ok: false, error: "error_interno" }, 500);
      }
    }

    // Todo lo demás: la web estática.
    return env.ASSETS.fetch(request);
  },
};
