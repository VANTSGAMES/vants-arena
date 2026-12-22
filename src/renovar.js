// POST /auth/refresh con margen para recargar.
//
// Cada renovación gasta el pase de la cookie `vants_rt` y da otro. Si el navegador corta la respuesta (el jugador
// recarga o cambia de página en ese momento) se queda con el gastado; al usarlo otra vez, vants-integraciones lo toma
// por robado y cierra todas las sesiones del jugador, también las de otros dispositivos. Por eso la respuesta de cada
// renovación se guarda un minuto, y quien repite el mismo pase en ese tiempo recibe la misma. Después decide el
// servicio, como siempre.
//
// La tabla no guarda ningún pase: la fila se busca por la huella del gastado y la respuesta va cifrada con una clave
// que sale de él, así que solo puede leerla quien ya lo tenía.
const MARGEN_MS = 60 * 1000; // vants-sesion.js ya descuenta un minuto a lo que dura el acceso
const ESPERA_MS = 8000; // lo que se espera a una renovación igual que está en curso
const PAUSA_MS = 150;
const NO_DISPONIBLE = {
  status: 503,
  cabeceras: [["Content-Type", "application/json; charset=utf-8"], ["Cache-Control", "no-store"]],
  cuerpo: '{"ok":false,"error":"servicio_no_disponible"}',
};

const TABLA = "CREATE TABLE IF NOT EXISTS arena_renovaciones (huella TEXT PRIMARY KEY, creada INTEGER NOT NULL, respuesta TEXT)";
let tablaLista = false;
async function asegurarTabla(env) {
  if (tablaLista) return;
  await env.DB.prepare(TABLA).run();
  tablaLista = true;
}

const aviso = (e) => console.error("arena renovar", (e && e.message) || e);
const paseDe = (request) => (request.headers.get("Cookie") || "").match(/(?:^|;\s*)vants_rt=([^;\s]+)/)?.[1] ?? null;
const hash = (texto) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
const aBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const deBase64 = (texto) => Uint8Array.from(atob(texto), (c) => c.charCodeAt(0));

// Lo que sale del pase gastado: por qué huella se busca su fila y con qué clave se cifra.
async function llavesDe(pase) {
  const [huella, clave] = await Promise.all([hash("renovacion:huella:" + pase), hash("renovacion:clave:" + pase)]);
  return {
    huella: aBase64(new Uint8Array(huella)),
    clave: await crypto.subtle.importKey("raw", clave, "AES-GCM", false, ["encrypt", "decrypt"]),
  };
}
async function cifrar(clave, datos) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrado = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, clave, new TextEncoder().encode(JSON.stringify(datos)));
  return aBase64(new Uint8Array([...iv, ...new Uint8Array(cifrado)]));
}
async function descifrar(clave, texto) {
  const bytes = deBase64(texto);
  const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, clave, bytes.slice(12));
  return JSON.parse(new TextDecoder().decode(claro));
}

// Apunta que este pase se está gastando. Devuelve false si ya estaba apuntado en el último minuto.
async function apuntar(env, huella) {
  await asegurarTabla(env);
  const ahora = Date.now();
  const [, alta] = await env.DB.batch([
    env.DB.prepare("DELETE FROM arena_renovaciones WHERE creada < ?").bind(ahora - MARGEN_MS),
    env.DB.prepare("INSERT OR IGNORE INTO arena_renovaciones (huella, creada) VALUES (?, ?)").bind(huella, ahora),
  ]);
  return alta.meta.changes === 1;
}

// La respuesta de la renovación que ya gastó este pase; si está en curso, la espera. null si no llegó a renovar.
async function repetida(env, { huella, clave }) {
  const limite = Date.now() + ESPERA_MS;
  for (;;) {
    const fila = await env.DB.prepare("SELECT respuesta FROM arena_renovaciones WHERE huella = ?").bind(huella).first();
    if (!fila) return null;
    if (fila.respuesta) return await descifrar(clave, fila.respuesta);
    if (Date.now() > limite) throw new Error("la renovación en curso no termina");
    await new Promise((f) => setTimeout(f, PAUSA_MS));
  }
}

async function pedir(request, env, cuerpo) {
  const r = await env.VANTS_INT.fetch(
    new Request(request.url, { method: "POST", headers: request.headers, body: cuerpo || undefined, redirect: "manual" }),
  );
  return { status: r.status, cabeceras: [...r.headers], cuerpo: await r.text() };
}

// Devuelve la respuesta y, si la ha dado el servicio, `guardar`: lo que queda por apuntar después de contestar.
async function conMargen(request, env, pase) {
  const cuerpo = await request.text();
  const llaves = await llavesDe(pase);
  try {
    while (!(await apuntar(env, llaves.huella))) {
      // El pase ya está gastado: mandarlo al servicio cerraría las sesiones, así que un fallo aquí sale como error.
      const igual = await repetida(env, llaves).catch((e) => {
        aviso(e);
        return NO_DISPONIBLE;
      });
      if (igual) return { respuesta: igual };
    }
  } catch (e) {
    aviso(e); // sin la base de datos no hay margen, pero la sesión se renueva igual
  }
  const respuesta = await pedir(request, env, cuerpo).catch((e) => {
    aviso(e);
    return NO_DISPONIBLE;
  });
  const guardar = async () =>
    respuesta.status === 200
      ? env.DB.prepare("UPDATE arena_renovaciones SET respuesta = ? WHERE huella = ?").bind(await cifrar(llaves.clave, respuesta), llaves.huella).run()
      : env.DB.prepare("DELETE FROM arena_renovaciones WHERE huella = ?").bind(llaves.huella).run();
  return { respuesta, guardar };
}

export async function renovar(request, env, ctx) {
  const pase = paseDe(request);
  if (!pase) return env.VANTS_INT.fetch(request);
  const trabajo = conMargen(request, env, pase);
  // El trabajo sigue aunque el navegador corte: es justo cuando hace falta la respuesta guardada.
  ctx.waitUntil(trabajo.then(({ guardar }) => guardar?.()).catch(aviso));
  const { status, cabeceras, cuerpo } = (await trabajo).respuesta;
  return new Response(cuerpo, { status, headers: cabeceras });
}
