// Añade el script de sesión al final del <head> de la demo compilada (que no se edita).
// Solo toca respuestas HTML 200; cualquier otra cosa, o un fallo, sale sin cambios.
export const SCRIPT_SESION = '<script src="/arena-sesion.js" defer></script>';

export function inyectarSesion(res) {
  try {
    const tipo = res.headers.get("content-type") || "";
    if (res.status !== 200 || !tipo.includes("text/html") || !res.body) return res;
    let yaEsta = false;
    return new HTMLRewriter()
      .on('script[src="/arena-sesion.js"]', {
        element() {
          yaEsta = true;
        },
      })
      .on("head", {
        element(head) {
          head.onEndTag((fin) => {
            if (!yaEsta) fin.before(SCRIPT_SESION, { html: true });
          });
        },
      })
      .transform(res);
  } catch (e) {
    console.error("inyectarSesion", e && e.stack || e);
    return res;
  }
}
