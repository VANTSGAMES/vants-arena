// /auth/* se reenvía tal cual a vants-integraciones por service binding: conserva la URL de
// arena (para que la vuelta del login sea a arena.vants.cc) y la respuesta llega sin tocar,
// así las cookies de sesión (vants_rt, vants_oidc) quedan en este host.
export function esRutaAuth(pathname) {
  return pathname.startsWith("/auth/");
}

export function reenviarAuth(request, env) {
  return env.VANTS_INT.fetch(request);
}
