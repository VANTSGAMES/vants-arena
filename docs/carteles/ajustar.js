// Mete el texto en su caja: primero lo parte en líneas y, si no basta, lo encoge. Se repite si alguien cambia el texto.
function ajustar(caja) {
  if (!caja || caja.vigilada) return;
  caja.vigilada = true;
  const texto = caja.firstElementChild;
  const medir = () => {
    for (let escala = 1; escala > 0.2; escala -= 0.02) {
      const ancho = caja.clientWidth / escala;
      texto.style.width = ancho + 'px';
      texto.style.transform = 'scale(' + escala + ')';
      if (texto.scrollWidth <= Math.ceil(ancho) && texto.offsetHeight * escala <= caja.clientHeight) return;
    }
  };
  medir();
  document.fonts.ready.then(medir);
  new MutationObserver(medir).observe(caja, { childList: true, characterData: true, subtree: true });
}

for (const caja of document.querySelectorAll('[data-ajusta]')) ajustar(caja);
