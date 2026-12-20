// Sesión VANTS en el navegador (arena.vants.cc).
//
// - El refresh token vive solo en la cookie HttpOnly `vants_rt` (la pone vants-integraciones).
// - El access token vive solo en memoria de la pestaña (nunca en localStorage/sessionStorage).
// - Cada POST /auth/refresh rota la cookie, y reutilizar una ya rotada revoca TODAS las sesiones
//   del jugador (también en vants.cc). Por eso nunca hay dos renovaciones a la vez: se serializan
//   entre pestañas con navigator.locks y, antes de renovar, se pregunta por BroadcastChannel si
//   otra pestaña ya tiene un access token vigente.
(function () {
  "use strict";
  if (window.VantsSesion) return;

  var CERROJO = "vants-sesion-refresh";
  var ESPERA_CANAL_MS = 200;
  var MARGEN_MS = 60 * 1000;
  var ESPERA_RED_MS = 15 * 1000; // una renovación o un cierre que no responde cuenta como fallo

  var actual = null; // { token, user: { sub, name, picture }, expira }
  var ultimoMotivo = null; // por qué la última restauración dio null: "sin_sesion" | "error"
  var esperando = [];
  var canal = null;
  try {
    canal = typeof BroadcastChannel === "function" ? new BroadcastChannel("vants-sesion") : null;
  } catch (e) {
    canal = null;
  }

  function vigente() {
    return actual && actual.expira - MARGEN_MS > Date.now() ? actual : null;
  }
  function publico(s) {
    return s ? { token: s.token, user: { sub: s.user.sub, name: s.user.name, picture: s.user.picture } } : null;
  }
  function avisar(mensaje) {
    try {
      if (canal) canal.postMessage(mensaje);
    } catch (e) {}
  }
  function despertar() {
    var lista = esperando;
    esperando = [];
    lista.forEach(function (f) { f(); });
  }

  if (canal) {
    canal.onmessage = function (ev) {
      var m = ev.data || {};
      if (m.tipo === "pregunta") {
        if (vigente()) avisar({ tipo: "sesion", sesion: actual });
      } else if (m.tipo === "sesion") {
        var s = m.sesion;
        if (s && s.token && s.user && s.expira > Date.now()) {
          actual = s;
          despertar();
        }
      } else if (m.tipo === "cerrada") {
        actual = null;
      }
    };
  }

  // Con cerrojo entre pestañas si el navegador lo tiene; si no, solo dentro de esta pestaña.
  var cola = Promise.resolve();
  function enExclusiva(fn) {
    if (navigator.locks && typeof navigator.locks.request === "function") {
      return navigator.locks.request(CERROJO, fn);
    }
    var siguiente = cola.then(fn, fn);
    cola = siguiente.catch(function () {});
    return siguiente;
  }

  function preguntarOtrasPestanas() {
    if (!canal) return Promise.resolve(null);
    return new Promise(function (resolver) {
      var hecho = false;
      function fin() {
        if (hecho) return;
        hecho = true;
        clearTimeout(t);
        resolver(vigente());
      }
      var t = setTimeout(fin, ESPERA_CANAL_MS);
      esperando.push(fin);
      avisar({ tipo: "pregunta" });
    });
  }

  // fetch con tiempo límite: si el servidor no responde, la petición se aborta y cuenta como error.
  function pedir(ruta, opciones) {
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var t = ctrl ? setTimeout(function () { ctrl.abort(); }, ESPERA_RED_MS) : null;
    if (ctrl) opciones.signal = ctrl.signal;
    return { respuesta: fetch(ruta, opciones), fin: function () { clearTimeout(t); } };
  }

  function renovar() {
    var p = pedir("/auth/refresh", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    return p.respuesta
      .then(function (r) {
        if (!r.ok) {
          if (r.status === 401) actual = null;
          ultimoMotivo = r.status === 401 ? "sin_sesion" : "error";
          return null;
        }
        return r.json().then(function (d) {
          if (!d || !d.ok || !d.access_token || !d.user || !d.user.sub) {
            ultimoMotivo = "error";
            return null;
          }
          // d.refresh_token se ignora a propósito: el refresh token solo vive en su cookie.
          actual = {
            token: d.access_token,
            user: { sub: d.user.sub, name: d.user.name || "Jugador", picture: d.user.picture || null },
            expira: Date.now() + (Number(d.expires_in) || 3600) * 1000,
          };
          avisar({ tipo: "sesion", sesion: actual });
          return publico(actual);
        });
      })
      .catch(function () {
        ultimoMotivo = "error";
        return null;
      })
      .then(function (resultado) {
        p.fin();
        return resultado;
      });
  }

  function restaurar() {
    ultimoMotivo = null;
    var v = vigente();
    if (v) return Promise.resolve(publico(v));
    return Promise.resolve(
      enExclusiva(function () {
        var v2 = vigente();
        if (v2) return publico(v2);
        return preguntarOtrasPestanas().then(function (v3) {
          return v3 ? publico(v3) : renovar();
        });
      })
    ).catch(function () {
      ultimoMotivo = "error";
      return null;
    });
  }

  function cerrar() {
    return Promise.resolve(
      enExclusiva(function () {
        var p = pedir("/auth/logout", { method: "POST", credentials: "same-origin" });
        return p.respuesta.catch(function () {}).then(p.fin);
      })
    )
      .catch(function () {})
      .then(function () {
        actual = null;
        ultimoMotivo = "sin_sesion";
        avisar({ tipo: "cerrada" });
      });
  }

  window.VantsSesion = {
    restaurar: restaurar,
    token: function () {
      var v = vigente();
      return v ? v.token : null;
    },
    cerrar: cerrar,
    // Tras un restaurar() que dio null: "sin_sesion" (hay que entrar) o "error" (servidor caído).
    motivo: function () {
      return ultimoMotivo;
    },
  };
})();
