// Aislamos los datos de la ficha por juego y modalidad. Una colección por sí sola nunca concede un ascenso.
const tripletas = (nombres, sufijos) => nombres.flatMap(n => sufijos.map(s => n + ' ' + s));
export const escalas = {
  fortnite: [...tripletas(['Bronce', 'Plata', 'Oro', 'Platino', 'Diamante'], ['I','II','III']), 'Élite','Campeón','Irreal'],
  valorant: [...tripletas(['Hierro','Bronce','Plata','Oro','Platino','Diamante','Ascendente','Inmortal'], [1,2,3]), 'Radiante'],
};
export const nombresJuego = { fortnite: 'Fortnite', valorant: 'VALORANT' };

const bases = new Map([
  ['bronce',1], ['bronze',1], ['plata',4], ['silver',4], ['oro',7], ['gold',7], ['platino',10],
  ['platinum',10], ['diamante',13], ['diamond',13], ['elite',16], ['as',17], ['campeon',17],
  ['champion',17], ['irreal',18], ['unreal',18],
]);
export function divisionFN(rango) {
  const texto = String(rango ?? '').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
  const m = /^([a-z]+)(?:[\s-]+(i{1,3}|[1-3]))?$/.exec(texto);
  const base = m && bases.get(m[1]);
  if (!base) return null;
  const division = m[2]?.startsWith('i') ? m[2].length : Number(m[2] || 0);
  if (base >= 16) return division <= 1 ? base : null;
  return division ? base + division - 1 : null;
}

export function datosJuego(ficha, juego) {
  const lista = [];
  const agregar = (tipo, modo, valor, grupo = false) => lista.push({ juego, tipo, modo, valor, grupo });
  if (juego === 'fortnite' && ficha.fortnite && !ficha.fortnite.oculto) {
    for (const r of ficha.fortnite.rangos ?? []) {
      const valor = divisionFN(r.rango);
      if (valor && r.modo && !lista.some(x => x.modo === r.modo)) agregar('rango',r.modo,valor);
    }
    if (Number.isInteger(ficha.nivelPase) && ficha.nivelPase > 0 && ficha.nivelPase <= 9999) agregar('nivel','Pase',ficha.nivelPase);
  }
  if (juego === 'valorant') {
    const v = ficha.valorant;
    if (Number.isInteger(v?.tier) && v.tier >= 3 && v.tier <= 27) agregar('rango','Competitivo',v.tier - 2,!!v.grupo);
  }
  return lista;
}

export function novedades(antes, ahora) {
  return ahora.flatMap(d => {
    const a = antes.find(x => x?.juego === d.juego && x.tipo === d.tipo && x.modo === d.modo);
    if (!a || !Number.isInteger(a.valor) || a.valor <= 0 || a.valor >= d.valor) return [];
    // Una fuente puede informar solo la familia. Precisar la división no es un ascenso.
    if ((a.grupo || d.grupo) && Math.floor((a.valor-1)/3) === Math.floor((d.valor-1)/3)) return [];
    return [{ ...d, antes: a.valor, grupoAntes: a.grupo }];
  });
}

const memoriaJuegos = new Map();
export function detectar(ficha) {
  if (!ficha?.ficha || !ficha.jugador?.pid || ficha.sinRespuesta || !ficha.lecturaProgreso) return [];
  return Object.keys(escalas).flatMap(juego => {
    const clave = `vants:${juego}:progreso:1:${ficha.jugador.pid}`;
    let previo = memoriaJuegos.get(clave);
    try {
      const disco = JSON.parse(localStorage.getItem(clave));
      if (disco?.hora > (previo?.hora ?? 0)) previo = disco;
    } catch { /* Se conserva en la pestaña. */ }
    if (previo?.hora >= ficha.lecturaProgreso) return [];
    const datos = datosJuego(ficha, juego);
    const registro = { hora:ficha.lecturaProgreso, datos };
    memoriaJuegos.set(clave, registro);
    try { localStorage.setItem(clave, JSON.stringify(registro)); } catch { /* Almacenamiento desactivado. */ }
    return novedades(Array.isArray(previo?.datos) ? previo.datos : [], datos);
  });
}
