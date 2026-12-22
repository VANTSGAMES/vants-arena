// Un duelo terminado hoy en Jugar: <b>Kira</b>, con ficha, gana a Runa, que no tiene.
export async function sembrarCarrera(e) {
  const { carrera } = await (await fetch(e.url + '/api/arena/ranking')).json(); // crea las tablas y dice cuándo empieza el día
  const fin = carrera.dia.desde;
  const sql = (texto, ...v) => e.db.prepare(texto).bind(...v);
  await e.db.batch([
    sql("INSERT INTO arena_fichas (pid, alias, nick, creada, actualizada) VALUES (?1, 'kira', '<b>Kira</b>', ?2, ?2)", 'a'.repeat(16), fin),
    sql("INSERT INTO arena_accesos (sub, pid) VALUES ('steam|1', ?)", 'a'.repeat(16)),
    sql("INSERT INTO arena_partidas (id, modo, region, mapa, estado, puntos_a, puntos_b, creada, terminada) VALUES ('p1', 'duelo', 'latam-norte', 'Mirage', 'terminada', 13, 5, ?, ?)", new Date(Date.parse(fin) - 1800000).toISOString(), fin),
    sql("INSERT INTO arena_partida_jugadores (partida, sub, equipo, nick) VALUES ('p1', 'steam|1', 1, 'Kira'), ('p1', 'steam|2', 2, 'Runa')"),
  ]);
}

// Kira gana además a otros dos: con tres rivales distintos, ya cobra.
export async function sembrarPremio(e) {
  const { carrera } = await (await fetch(e.url + '/api/arena/ranking')).json();
  const fin = carrera.dia.desde;
  const sql = (texto, ...v) => e.db.prepare(texto).bind(...v);
  for (const [id, sub, nick] of [['p2', 'steam|3', 'Nilo'], ['p3', 'steam|4', 'Vera']])
    await e.db.batch([
      sql("INSERT INTO arena_partidas (id, modo, region, mapa, estado, puntos_a, puntos_b, creada, terminada) VALUES (?, 'pareja', 'latam-norte', 'Mirage', 'terminada', 9, 4, ?, ?)", id, new Date(Date.parse(fin) - 1800000).toISOString(), fin),
      sql("INSERT INTO arena_partida_jugadores (partida, sub, equipo, nick) VALUES (?1, 'steam|1', 1, 'Kira'), (?1, ?2, 2, ?3)", id, sub, nick),
    ]);
}
