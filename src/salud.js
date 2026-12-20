import { json } from "./http.js";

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

export async function salud(env) {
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

export async function stats(env) {
  return json({ ok: true, ...(await conteos(env)) });
}
