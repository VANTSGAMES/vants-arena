// Doble de prueba de vants-integraciones: imita las respuestas reales de
// integraciones/src/auth.js (refresh con rotación y revocación por reutilización,
// /auth/me, email con código, logout) sin claves ni red.
import { Response } from 'miniflare';

const COOKIE = 'vants_rt';
const OTP_MAX_ATTEMPTS = 5; // igual que integraciones/src/auth.js

let contador = 0;
const nuevo = (prefijo) => `${prefijo}-${Date.now().toString(36)}-${(++contador).toString(36)}`;

function cookieRt(valor, maxAge) {
  return `${COOKIE}=${valor}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

function json(data, status = 200, extra = []) {
  return new Response(JSON.stringify(data), {
    status,
    headers: [['content-type', 'application/json; charset=utf-8'], ['cache-control', 'no-store'], ...extra],
  });
}

function leerCookie(request, nombre) {
  const c = request.headers.get('cookie') || '';
  for (const parte of c.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nombre) return v.join('=');
  }
  return '';
}

export function crearIntFalso() {
  const sesiones = new Map(); // refresh token -> { user, activa }
  const accesos = new Map(); // access token -> user
  const intentos = new Map(); // email -> intentos fallidos

  function emitir(user) {
    const refresh = nuevo('rt');
    const access = nuevo('at');
    sesiones.set(refresh, { user, activa: true });
    accesos.set(access, user);
    return { refresh, access };
  }

  function respuestaSesion(user) {
    const { refresh, access } = emitir(user);
    return json(
      { ok: true, access_token: access, refresh_token: refresh, expires_in: 3600, user: { email: null, picture: null, ...user } },
      200,
      [['set-cookie', cookieRt(refresh, 2592000)]],
    );
  }

  const int = {
    refreshes: 0,
    revocaciones: 0,
    ultimaPeticion: null,
    otp: new Map(),
    fallarRefresh: false,
    fallarMe: false, // código de estado (p. ej. 500) para simular /auth/me caído
    usuariosEmail: new Map(), // email -> user devuelto al verificar

    crearSesion(user) {
      const refresh = nuevo('rt');
      sesiones.set(refresh, { user, activa: true });
      return refresh;
    },

    async fetch(request) {
      int.ultimaPeticion = request.clone();
      const url = new URL(request.url);
      const p = url.pathname;
      const m = request.method.toUpperCase();

      if (p === '/salud') return json({ ok: true });

      if (p === '/auth/refresh' && m === 'POST') {
        int.refreshes++;
        if (int.fallarRefresh) return json({ ok: false, error: 'fallo_forzado' }, int.fallarRefresh);
        const rt = leerCookie(request, COOKIE);
        const borrar = [['set-cookie', cookieRt('', 0)]];
        if (!rt) return json({ ok: false, error: 'sin_sesion' }, 401, borrar);
        const s = sesiones.get(rt);
        if (!s) return json({ ok: false, error: 'sesion_invalida' }, 401, borrar);
        if (!s.activa) {
          // Reutilizar un refresh ya rotado revoca todas las sesiones del usuario.
          for (const otra of sesiones.values()) if (otra.user.sub === s.user.sub) otra.activa = false;
          int.revocaciones++;
          return json({ ok: false, error: 'sesion_revocada' }, 401, borrar);
        }
        s.activa = false;
        return respuestaSesion(s.user);
      }

      if (p === '/auth/me' && m === 'GET') {
        if (int.fallarMe) return json({ ok: false, error: 'fallo_forzado' }, int.fallarMe);
        const a = request.headers.get('authorization') || '';
        const user = a.startsWith('Bearer ') ? accesos.get(a.slice(7).trim()) : null;
        if (!user) return json({ ok: false, error: 'sin_sesion' }, 401);
        return json({ ok: true, user: { email: null, picture: null, amr: ['rt'], ...user } });
      }

      if (p === '/auth/email/start' && m === 'POST') {
        const b = await request.json().catch(() => ({}));
        const email = String(b.email || '').trim().toLowerCase();
        if (!email.includes('@')) return json({ ok: false, error: 'email_invalido' }, 400);
        int.otp.set(email, '123456');
        intentos.set(email, 0);
        return json({ ok: true, enviado: true });
      }

      if (p === '/auth/email/verify' && m === 'POST') {
        const b = await request.json().catch(() => ({}));
        const email = String(b.email || '').trim().toLowerCase();
        const code = String(b.code || '').trim();
        if (!email || !/^\d{6}$/.test(code)) return json({ ok: false, error: 'codigo_invalido' }, 400);
        if (!int.otp.has(email)) return json({ ok: false, error: 'codigo_invalido' }, 401);
        const n = intentos.get(email) || 0;
        if (n >= OTP_MAX_ATTEMPTS) return json({ ok: false, error: 'demasiados_intentos' }, 429);
        intentos.set(email, n + 1);
        if (int.otp.get(email) !== code) return json({ ok: false, error: 'codigo_incorrecto' }, 401);
        int.otp.delete(email);
        const user = int.usuariosEmail.get(email) || { sub: 'vants|' + email.split('@')[0], name: email.split('@')[0] };
        return respuestaSesion(user);
      }

      if (p === '/auth/logout' && m === 'POST') {
        const rt = leerCookie(request, COOKIE);
        const s = sesiones.get(rt);
        if (s) s.activa = false;
        return json({ ok: true }, 200, [['set-cookie', cookieRt('', 0)]]);
      }

      if (p === '/auth/google/start' && m === 'GET') {
        return new Response(null, {
          status: 302,
          headers: [
            ['location', 'https://accounts.google.com/o/oauth2/v2/auth?client_id=falso'],
            ['set-cookie', 'vants_oidc=estado; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax'],
            ['set-cookie', 'vants_ret=%2Fperfil; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax'],
          ],
        });
      }

      return json({ ok: false, error: 'no_encontrado' }, 404);
    },
  };
  return int;
}
