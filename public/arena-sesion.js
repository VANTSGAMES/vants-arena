// La sesión del jugador en la web (el Worker inserta este script en la portada).
//
// - Sin sesión: el botón de tu cuenta (button.profile, en la cabecera) dice "Entrar" y lleva a /entrar.
// - Con sesión: muestra el nick y la foto reales del jugador y abre el menú de cuenta.
// - La cabecera la pinta arena/cabecera.js: un MutationObserver aplica la sesión cuando llega.
// - Si algo falla o no encuentra el botón, no hace nada: la web sigue sin sesión.
(function () {
  "use strict";
  if (window.__vantsArenaSesion) return;
  window.__vantsArenaSesion = true;

  var BOTONES = "button.profile";
  var interfaz = import("/arena/principal.js").catch(function () { return null; });
  var estado = null; // null mientras no se sabe; luego { conSesion, nick, foto }

  // Primer texto visible del botón 
  function textoPrincipal(boton) {
    var it = document.createTreeWalker(boton, NodeFilter.SHOW_TEXT);
    var n;
    while ((n = it.nextNode())) {
      if (!n.nodeValue.trim()) continue;
      if (n.parentNode && n.parentNode.closest && n.parentNode.closest("small, svg")) continue;
      return n;
    }
    return null;
  }

  function aplicar() {
    if (!estado) return;
    var etiqueta = estado.conSesion ? estado.nick : "Entrar";
    var botones = document.querySelectorAll(BOTONES);
    for (var i = 0; i < botones.length; i++) {
      var b = botones[i];
      var marca = estado.conSesion ? "si" : "no";
      if (b.getAttribute("data-vants-sesion") !== marca) b.setAttribute("data-vants-sesion", marca);
      var t = textoPrincipal(b);
      if (t && t.nodeValue !== etiqueta) t.nodeValue = etiqueta;
      if (b.getAttribute("aria-label") !== etiqueta) b.setAttribute("aria-label", etiqueta);
      var img = b.querySelector("img");
      if (img) {
        if (!img.hasAttribute("data-vants-original")) img.setAttribute("data-vants-original", img.getAttribute("src") || "");
        var src = estado.conSesion && estado.foto ? estado.foto : img.getAttribute("data-vants-original");
        if (src && img.getAttribute("src") !== src) {
          img.onerror = estado.conSesion && estado.foto ? fotoRota : null;
          img.setAttribute("src", src);
        }
      }
    }
  }

  function fotoRota() {
    if (estado) estado.foto = null;
    aplicar();
  }

  function cargarSesion() {
    // En Preview, «Ver sin sesión» debe ignorar la cuenta de ejemplo de otras pestañas.
    if (document.querySelector('[data-previa="visita"]')) return Promise.resolve(null);
    if (window.VantsSesion) return Promise.resolve(window.VantsSesion);
    return new Promise(function (resolver) {
      var s = document.createElement("script");
      s.src = "/vants-sesion.js";
      s.onload = function () { resolver(window.VantsSesion || null); };
      s.onerror = function () { resolver(null); };
      document.head.appendChild(s);
    });
  }

  function https(u) {
    return typeof u === "string" && u.indexOf("https://") === 0 ? u : null;
  }

  function fijar(nuevo) {
    interfaz.then(function (ui) {
      if (ui) ui.iniciar(nuevo);
    });
    estado = nuevo;
    aplicar();
  }

  // Configuración (arena/ajustes.js) avisa cuando cambian tu nombre o tu foto.
  window.addEventListener("arena:jugador", function (ev) {
    if (!estado || !estado.conSesion) return;
    if (ev.detail.nick) estado.nick = ev.detail.nick;
    if ("foto" in ev.detail) estado.foto = https(ev.detail.foto);
    aplicar();
  });

  window.addEventListener(
    "click",
    function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest(BOTONES) : null;
      if (!b) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (!estado) return;
      if (estado.conSesion) {
        interfaz.then(function (ui) {
          if (ui) ui.abrirCuenta();
          else location.href = "/perfil";
        });
      } else location.href = "/entrar";
    },
    true
  );

  var pendiente = false;
  function alCambiar() {
    if (pendiente || !estado) return;
    pendiente = true;
    (window.requestAnimationFrame || setTimeout)(function () {
      pendiente = false;
      aplicar();
    });
  }

  try {
    new MutationObserver(alCambiar).observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["src", "aria-label"],
    });
  } catch (e) {}

  cargarSesion()
    .then(function (VS) {
      if (!VS) return fijar({ conSesion: false });
      return VS.restaurar().then(function (s) {
        if (!s) return fijar({ conSesion: false });
        var base = { conSesion: true, sub: s.user.sub, nick: s.user.name || "Jugador", foto: https(s.user.picture) };
        return fetch("/api/arena/yo", {
          signal: AbortSignal.timeout(10000),
          headers: { Authorization: "Bearer " + s.token, Accept: "application/json" },
          credentials: "same-origin",
        })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) {
            if (d && d.ok && d.jugador) {
              base.datos = d;
              base.nick = d.jugador.nick || base.nick;
              base.foto = https(d.jugador.foto) || base.foto;
            }
            fijar(base);
          }, function () { fijar(base); });
      });
    })
    .catch(function () { fijar({ conSesion: false }); });
})();
