// La sala más antigua tiene prioridad. Se amplía el margen hasta admitir cualquier nivel a los 3 minutos.
// Guarda una combinación por ocupación de A y B (como máximo 36) para no partir grupos.
export function formarEquipos(cola, plazas) {
  for (const primera of cola) {
    const distancia = s => Math.abs(s.nivel - primera.nivel);
    const cercanas = cola.filter(s => s !== primera && distancia(s) <= 10 + Math.max(primera.espera, s.espera) / 2)
      .sort((a, b) => distancia(a) - distancia(b));
    if (cercanas.reduce((n,s) => n + s.n, primera.n) < plazas * 2) continue;
    const opciones = new Map([[primera.n * 10, [[primera], []]]]);
    for (const s of cercanas) {
      for (const [clave, [a, b]] of [...opciones]) {
        if (Math.floor(clave / 10) + s.n <= plazas && !opciones.has(clave + s.n * 10))
          opciones.set(clave + s.n * 10, [[...a,s], b]);
        if (clave % 10 + s.n <= plazas && !opciones.has(clave + s.n))
          opciones.set(clave + s.n, [a, [...b,s]]);
      }
      const llenos = opciones.get(plazas * 11);
      if (llenos) return equilibrar(llenos.flat(), plazas);
    }
  }
  return null;
}

// Entre esas salas elegimos el reparto de menor diferencia. La primera queda en A.
function equilibrar(salas, plazas) {
  let mejor, margen = Infinity;
  function repartir(i, a, b, n, diferencia) {
    if (!margen || n > plazas) return;
    if (i === salas.length) {
      if (n === plazas && Math.abs(diferencia) < margen) {
        margen = Math.abs(diferencia);
        mejor = [a,b];
      }
      return;
    }
    const s = salas[i];
    repartir(i+1, [...a,s.id], b, n+s.n, diferencia+s.nivel*s.n);
    if (i) repartir(i+1, a, [...b,s.id], n, diferencia-s.nivel*s.n);
  }
  repartir(0, [], [], 0, 0);
  return mejor;
}
