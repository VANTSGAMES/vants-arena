// Huella corta de un texto: los primeros 8 bytes de su SHA-256 en hexadecimal (igual que
// integraciones/src/perfiles.js). Sirve de identificador público sin enseñar el original.
export async function sha16(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s)));
  return [...new Uint8Array(b)].slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join("");
}
