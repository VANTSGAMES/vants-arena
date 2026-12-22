// Sesión real dentro de la demo compilada de Arena (el Worker inserta este script en la portada).
//
// - Sin sesión: los botones de perfil de la demo (button.profile, button.feiss) dicen "Entrar"
//   y llevan a /entrar.
// - Con sesión: muestran el nick y la foto reales del jugador, abren el menú de cuenta
//   y, en las secciones que aún son de la demo, aparece un aviso fijo que lo dice (interfaz.css lo
//   oculta en las secciones propias).
// - React puede redibujar los botones: un MutationObserver vuelve a aplicar los cambios.
// - Si algo falla o no encuentra los botones, no hace nada: la demo sigue igual.
(function () {
  "use strict";
  if (window.__vantsArenaSesion) return;
  window.__vantsArenaSesion = true;

  var AVISO = "Esta sección todavía es una demostración: aquí no se compra ni se registra nada.";
  var BOTONES = "button.profile, button.feiss";
  var interfaz = import("/arena/principal.js").catch(function () { return null; });
  var estado = null; // null mientras no se sabe; luego { conSesion, nick, foto }

  function estilos() {
    if (document.getElementById("vants-sesion-estilos")) return;
    var css = document.createElement("style");
    css.id = "vants-sesion-estilos";
    css.textContent =
      "button.profile[data-vants-sesion] small{display:none}" +
      "#vants-aviso-sesion{position:fixed;left:12px;right:12px;bottom:16px;margin:0 auto;width:fit-content;" +
      "max-width:560px;z-index:2147483000;padding:9px 14px;border-radius:10px;" +
      "background:rgba(14,14,18,.92);border:1px solid rgba(255,25,59,.45);color:#e9e9f0;" +
      "font:12.5px/1.4 Inter,Arial,sans-serif;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.45);" +
      "pointer-events:none;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}" +
      "@media (max-width:900px){#vants-aviso-sesion{bottom:calc(76px + env(safe-area-inset-bottom))}}";
    (document.head || document.documentElement).appendChild(css);
  }

  // Primer texto visible del botón que no esté dentro de <small> (la etiqueta "DEMO").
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
    var saludo = document.querySelector(".horizon h1");
    if (saludo) {
      var titulo = estado.conSesion ? "Hola, " + estado.nick : "Bienvenido a VANTS";
      if (saludo.textContent !== titulo) saludo.textContent = titulo;
    }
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

  function mostrarAviso() {
    if (document.getElementById("vants-aviso-sesion")) return;
    var div = document.createElement("div");
    div.id = "vants-aviso-sesion";
    div.setAttribute("role", "status");
    div.textContent = AVISO;
    document.body.appendChild(div);
  }

  function cargarSesion() {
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
    if (estado.conSesion) mostrarAviso();
  }

  // Configuración (arena/ajustes.js) avisa cuando cambian tu nombre o tu foto.
  window.addEventListener("arena:jugador", function (ev) {
    if (!estado || !estado.conSesion) return;
    if (ev.detail.nick) estado.nick = ev.detail.nick;
    if ("foto" in ev.detail) estado.foto = https(ev.detail.foto);
    aplicar();
  });

  // Capturar el botón antes de que la demo abra su panel de ejemplo.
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
    estilos();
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
