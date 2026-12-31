// Los logros de VANTS: grupos, nombres, textos, metas y dibujo. Los lee la página (public/arena/logros.js) y también el
// Worker (src/logros.js), que es quien cuenta. Los secretos no están aquí, porque este archivo lo puede abrir cualquiera:
// están en src/logros-secretos.js. Los dibujos, en logros-dibujos.js.
//
// Cada logro: [id, nombre, texto, métrica, metas, dibujo].
// · métrica: lo que se cuenta (src/logros-metricas.js). null: todavía no se puede medir y sale como «Pronto».
// · metas: una por nivel, con su rareza: «10C 50R 250E 1000L» (común, raro, épico y legendario).
// Los identificadores se guardan con cada jugador: no se cambian ni se reutilizan.

export const RAREZAS = { C: 'comun', R: 'raro', E: 'epico', L: 'legendario' };
export const NOMBRES_RAREZA = { comun: 'Común', raro: 'Raro', epico: 'Épico', legendario: 'Legendario' };

export const MAPAS = {
  mirage: 'Mirage',
  inferno: 'Inferno',
  nuke: 'Nuke',
  ancient: 'Ancient',
  anubis: 'Anubis',
  dust2: 'Dust II',
  train: 'Train',
  overpass: 'Overpass',
  vertigo: 'Vertigo',
  cache: 'Cache',
  cobblestone: 'Cobblestone',
};
// Arma: su nombre, cómo se dice («con el AK-47») y su dibujo.
const ARMAS = {
  ak47: ['AK-47', 'el AK-47', 'fusil'],
  m4a4: ['M4A4', 'la M4A4', 'carabina'],
  m4a1s: ['M4A1-S', 'la M4A1-S', 'carabina'],
  awp: ['AWP', 'la AWP', 'francotirador'],
  ssg08: ['SSG 08', 'la SSG 08', 'francotirador'],
  deagle: ['Desert Eagle', 'la Desert Eagle', 'deagle'],
  usps: ['USP-S', 'la USP-S', 'pistola'],
  glock: ['Glock-18', 'la Glock-18', 'pistola'],
  p250: ['P250', 'la P250', 'pistola'],
  mp9: ['MP9', 'la MP9', 'subfusil'],
  mac10: ['MAC-10', 'la MAC-10', 'subfusil'],
};
const armas = (hacer, lista = Object.keys(ARMAS)) => lista.map((id) => hacer(id, ...ARMAS[id]));

const TABLA = [
  ['primeros', 'Primeros pasos', 'Lo que se consigue nada más llegar.', 'bandera', [
    ['estreno', 'Calentamiento', 'Termina tu primera partida, en VANTS o en FACEIT.', 'partidas', '1C', 'mira'],
    ['primera-victoria', 'Rompehielos', 'Gana una partida por primera vez.', 'victorias', '1C', 'bandera'],
    ['con-nivel', 'Con nivel', 'Vincula FACEIT con tu nivel de CS2.', 'nivel', '1C', 'nivel'],
    ['presentado', 'Con nombre propio', 'Confirma tu correo, pon tu foto y añade una red.', 'presentado', '3C', 'carnet'],
    ['discord', 'Uno de los nuestros', 'Conecta tu Discord con VANTS.', 'discord', '1C', 'charla'],
    ['primeros-creditos', 'Primeras monedas', 'Gana tus primeros créditos VANTS.', 'creditos', '1C', 'moneda'],
  ]],
  ['trayectoria', 'Trayectoria', 'Lo que se va acumulando al jugar.', 'pista', [
    ['partidas', 'Horas de vuelo', 'Juega partidas de CS2.', 'partidas', '10C 50R 250E 1000L', 'pista'],
    ['victorias', 'Costumbre de ganar', 'Gana partidas de CS2.', 'victorias', '5C 25R 100E 500L', 'laurel'],
    ['modos', 'Todos los frentes', 'Gana en Duelo, en Pareja y en Equipo.', 'modosGanados', '3R', 'tres'],
  ]],
  ['rachas', 'Rachas y sustos', 'Victorias seguidas y partidas que se deciden por muy poco.', 'avance', [
    ['racha', 'Sin freno', 'Gana varias partidas seguidas.', 'racha', '3C 5R 10E 15L', 'avance'],
    ['a-cero', 'Cero para ellos', 'Gana sin que el rival sume una sola ronda.', 'aCero', '1R 10E 50L', 'cero'],
    ['prorroga', 'Horas extra', 'Gana una partida que se fue a la prórroga.', 'prorrogas', '1R', 'reloj'],
    ['justas', 'Por los pelos', 'Gana por dos rondas o menos.', 'justas', '1C 10R 50E', 'tijera'],
    ['sin-morir', 'Volver a casa', 'Gana una partida de equipo sin morir.', 'sinMorir', '1E', 'casa'],
    ['remontada', 'Nadie la daba por ganada', 'Gana una partida que ibas perdiendo por mucho.', null, '1E', 'vuelta'],
    ['obra', 'Obra de arte', 'Gana un Duelo sin ceder rondas y solo con disparos a la cabeza.', null, '1L', 'estrella'],
    ['sin-dano', 'Ni un rasguño', 'Gana un Duelo sin recibir daño.', null, '1L', 'pluma'],
    ['contra-pared', 'Contra la pared', 'Gana rondas cuando al rival solo le falta una.', null, '10C 50R 200E', 'muro'],
    ['rondas-seguidas', 'Apisonadora', 'Encadena rondas ganadas de una partida a otra.', null, '10R 20E 40L', 'rodillo'],
  ]],
  ['jugadas', 'Jugadas', 'Lo que se recuerda al acabar la partida.', 'rayo', [
    ['bajas', 'Cuenta larga', 'Suma bajas en FACEIT.', 'bajas', '500C 2500R 10000E 25000L', 'mira'],
    ['cabezas', 'Directo al casco', 'Suma bajas a la cabeza en FACEIT.', 'cabezas', '100C 1000R 5000E', 'casco'],
    ['asistencias', 'Para eso estamos', 'Ayuda a tus compañeros a cerrar bajas.', 'asistencias', '50C 500R 2500E', 'manos'],
    ['mejor-ronda', 'El de la ronda', 'Sé el mejor jugador de la ronda.', 'mvps', '10C 100R 1000E', 'medalla'],
    ['dobles', 'De dos en dos', 'Consigue dos bajas en la misma ronda.', 'dobles', '10C 50R 250E', 'txt:×2'],
    ['triples', 'Tres de una tacada', 'Consigue tres bajas en la misma ronda.', 'triples', '10C 100R 500E', 'txt:×3'],
    ['cuatro', 'Casi todos', 'Consigue cuatro bajas en la misma ronda.', 'cuatros', '1C 25R 100E', 'txt:×4'],
    ['cinco', 'El equipo entero', 'Elimina a los cinco rivales en la misma ronda.', 'aces', '1R 5E 25L', 'txt:×5'],
    ['uno-uno', 'Mano a mano', 'Gana rondas cuando quedáis uno contra uno.', 'unoContraUno', '1C 25R 100E', 'txt:1v1'],
    ['uno-dos', 'Dos son pocos', 'Gana rondas tú solo contra dos.', 'unoContraDos', '1R 10E 50L', 'txt:1v2'],
    ['apertura', 'Abre la puerta', 'Gana el primer duelo de la ronda.', 'entradas', '10C 50R 200E', 'puerta'],
    ['partidazo', 'Partidazo', 'Acaba una partida con muchas bajas.', 'maxBajas', '20C 30R 40E', 'llama'],
    ['martillo', 'Martillo', 'Acaba una partida con 120 de daño por ronda o más.', 'maxAdr', '120E', 'martillo'],
    ['bisturi', 'Bisturí', 'Acaba una partida con un 70 % de bajas a la cabeza (y al menos diez).', 'maxCabeza', '70E', 'bisturi'],
    ['todo-cabeza', 'Ninguna al cuerpo', 'Acaba una partida con todas tus bajas a la cabeza (y al menos diez).', 'maxCabeza', '100L', 'diana'],
    ['cuchillo', 'De cerca y en silencio', 'Consigue bajas con el cuchillo.', 'cuchillo', '1R 10E 50L', 'cuchillo'],
    ['zeus', 'Alto voltaje', 'Consigue una baja con el Zeus.', 'zeus', '1E', 'rayo'],
    ['fogonazo', 'Fogonazo', 'Ciega a rivales con tus granadas.', 'cegados', '25C 100R 500E', 'sol'],
    ['utilidad', 'Lluvia de granadas', 'Haz daño con granadas.', 'danoGranadas', '500C 2500R 10000E', 'granada'],
    ['pared', 'Tras el muro', 'Consigue bajas atravesando una pared.', null, '1R 10E 50L', 'pared'],
    ['salto', 'Sin pisar suelo', 'Consigue bajas en pleno salto.', null, '1R 10E 50L', 'alas'],
    ['humo', 'Entre la niebla', 'Consigue bajas a través del humo.', null, '1R 10E 50L', 'nube'],
    ['cegado', 'De memoria', 'Consigue bajas con la pantalla en blanco.', null, '1R 10E 50L', 'ojo'],
    ['cadera', 'De cadera', 'Consigue bajas de francotirador sin usar la mira.', null, '1R 10E 50L', 'sinmira'],
    ['salto-mira', 'Un segundo en el cielo', 'Consigue una baja de francotirador saltando.', null, '1E', 'saltomira'],
    ['dos-una-bala', 'Dos por una', 'Elimina a dos rivales con la misma bala.', null, '1E', 'dosbala'],
    ['poca-vida', 'Con un hilo de vida', 'Consigue bajas con 10 de vida o menos.', null, '1R 10E 50L', 'corazon'],
    ['lejos', 'Vista de águila', 'Consigue bajas a mucha distancia.', null, '10R 50E', 'montana'],
    ['ultima', 'La última palabra', 'Haz la baja que termina la partida.', null, '10C 50R', 'punto'],
    ['contra-tres', 'Contra el mundo', 'Gana rondas tú solo contra tres, cuatro o cinco.', null, '3E 4E 5L', 'txt:1v5'],
    ['manos-seda', 'Manos de seda', 'Desactiva la bomba con rivales vivos.', null, '1E', 'antifaz'],
    ['ojo-por-ojo', 'Ojo por ojo', 'Venga a tus compañeros al momento.', null, '10C 50R 200E', 'flechas'],
    ['presente', 'Siempre presente', 'Aporta algo en nueve de cada diez rondas de una partida.', null, '1R 10E 50L', 'lista'],
    ['plantar', 'En su sitio', 'Deja la bomba plantada.', null, '10C 50R 200E', 'bomba'],
    ['desactivar', 'Corta el cable azul', 'Llega a tiempo y desactiva la bomba.', null, '10C 50R 200E', 'alicates'],
    ['ronda-limpia', 'Ronda de libro', 'Gana rondas sin que nadie de tu equipo reciba daño.', null, '10C 50R 250E', 'libro'],
    ['a-dos-metros', 'Nariz con nariz', 'Consigue bajas a dos metros o menos.', null, '10C 50R', 'caras'],
    ['extremo', 'De punta a punta', 'Consigue una baja al límite del alcance de tu arma.', null, '1E', 'regla'],
    ['pared-cabeza', 'Lo vi venir', 'Consigue una baja a la cabeza a través de una pared.', null, '1E', 'pared'],
    ['cadera-cabeza', 'Pura intuición', 'Consigue una baja a la cabeza con francotirador y sin mira.', null, '1E', 'sinmira'],
    ['salto-cabeza', 'Vuelo sin motor', 'Consigue una baja a la cabeza en el aire.', null, '1E', 'alas'],
    ['granada', 'Regalo explosivo', 'Consigue bajas con granada.', null, '1R 10E 50L', 'granada'],
    ['fuego', 'Juega con fuego', 'Consigue bajas con cócteles molotov.', null, '1R 10E', 'llama'],
    ['decide', 'El que cierra', 'Haz la baja que da la ronda a tu equipo.', null, '25C 100R 500E', 'candado'],
    ['aqui-no', 'Aquí no se pasa', 'Consigue bajas con la bomba ya plantada.', null, '10R 50E', 'barrera'],
    ['parpadeo', 'En un parpadeo', 'Consigue dos bajas en segundo y medio.', null, '1R', 'cronometro'],
  ]],
  ['pulso', 'Pulso', 'Cómo apuntas, partida a partida.', 'diana', [
    ['cabeza-fria', 'Cabeza fría', 'Mantén un buen porcentaje de bajas a la cabeza en FACEIT (tras 20 partidas).', 'cabezaMedia', '40C 50R 60E', 'copo'],
    ['saldo', 'Saldo a favor', 'Mantén más bajas que muertes en FACEIT (tras 20 partidas).', 'kd', '1C 1.2R 1.5E', 'mas'],
    ['dano-constante', 'Sin aflojar', 'Mantén un buen daño por ronda en FACEIT (tras 20 partidas).', 'adr', '70C 80R 90E', 'onda'],
    ['siempre-suma', 'Siempre suma', 'Encadena partidas con más bajas que muertes.', 'rachaPositiva', '3C 5R 10E', 'barras'],
    ['frenada', 'Frena y dispara', 'Dispara en el momento en que te paras.', null, '1R 10E 50L', 'punto'],
    ['primera-bala', 'A la primera', 'Acierta con la primera bala.', null, '1R 10E 50L', 'bala'],
    ['mira-alta', 'A la altura', 'Lleva la mira donde van a salir las cabezas.', null, '1R 10E 50L', 'altura'],
    ['rafaga', 'Mano firme', 'Controla el retroceso en las ráfagas largas.', null, '1R 10E 50L', 'puntos'],
    ['acierto', 'Cada bala cuenta', 'Acierta una buena parte de lo que disparas.', null, '1R 10E 50L', 'porcentaje'],
    ['sin-fallo', 'Sin fallo', 'Clava todas las medidas de puntería en una partida.', null, '1L', 'estrella'],
    ['un-toque', 'Un toque', 'Consigue bajas con un solo disparo a la cabeza.', null, '10R 100E 500L', 'toque'],
    ['una-tras-otra', 'Una tras otra', 'Encadena bajas a la cabeza.', null, '10R 25E 50L', 'cadena'],
  ]],
  ['arsenal', 'Arsenal', 'Lo que haces con cada arma.', 'fusil', [
    ['largo-alcance', 'Largo alcance', 'Consigue bajas con fusiles de francotirador.', 'francotirador', '25C 100R 500E', 'francotirador'],
    ['de-cinto', 'De cinto', 'Consigue bajas con pistola.', 'pistola', '25C 100R 500E', 'pistola'],
    ['caja-sorpresas', 'Caja de sorpresas', 'Gana un Duelo con varias armas distintas.', null, '2R 3E', 'caja'],
    ...armas((id, nombre, con, dibujo) => ['arma-' + id, nombre, `Consigue bajas con ${con}.`, null, '25C 100R 500E', dibujo]),
    ...armas((id, nombre, con, dibujo) => ['casco-' + id, nombre + ' al casco', `Consigue bajas a la cabeza con ${con}.`, null, '10C 50R 250E', dibujo]),
    ...armas((id, nombre, con, dibujo) => ['duelo-' + id, 'Duelos de ' + nombre, `Gana Duelos con ${con}.`, null, '5C 25R 100E', dibujo], ['ak47', 'awp', 'deagle', 'ssg08']),
    ['armero', 'Armero', 'Sube de nivel todas las armas.', null, '1E 2L', 'cargador'],
  ]],
  ['territorio', 'Territorio', 'Lo que has ganado en cada mapa.', 'mapa', [
    ['de-gira', 'De gira', 'Juega en varios mapas.', 'mapasJugados', '5C 9R', 'mapa'],
    ['mapa-completo', 'El mapa completo', 'Gana en siete mapas distintos.', 'mapasGanados', '7E', 'globo'],
    ['como-en-casa', 'Como en casa', 'Gana muchas veces en tu mejor mapa.', 'mejorMapa', '25C 100R 300E', 'casa'],
    ['sin-rastro', 'Sin dejar rastro', 'Gana a cero en tres mapas distintos.', 'mapasACero', '3L', 'cero'],
    ...Object.entries(MAPAS).map(([id, nombre]) => ['mapa-' + id, nombre, `Gana partidas en ${nombre}.`, 'mapa:' + id, '10C 50R 200E', id]),
  ]],
  ['economia', 'Dinero y rondas', 'Rondas de pistolas y rondas con los bolsillos vacíos.', 'billete', [
    ['pistolas', 'Empezar ganando', 'Gana rondas de pistolas.', null, '10C 50R 200E', 'pistola'],
    ['dos-pistolas', 'Las dos pistolas', 'Gana las dos rondas de pistolas de una partida.', null, '1R 10E', 'txt:×2'],
    ['segunda-ronda', 'Y la siguiente', 'Gana la ronda que va detrás de la de pistolas.', null, '10C 50R', 'txt:2.ª'],
    ['con-lo-puesto', 'Con lo puesto', 'Gana una partida perdiendo las dos rondas de pistolas.', null, '1E', 'ola'],
    ['sin-un-duro', 'Sin un duro', 'Gana rondas gastando lo mínimo.', null, '1R 10E 50L', 'billete'],
    ['apaga-awp', 'Apaga la AWP', 'Elimina al francotirador rival.', null, '10R 50E', 'francotirador'],
  ]],
  ['ascenso', 'Ascenso', 'Niveles, ELO y puestos en la clasificación.', 'escalera', [
    ['escalera', 'Escalera', 'Sube de nivel en FACEIT.', 'nivel', '3C 5R 7R 9E 10L', 'escalera'],
    ['cuesta-arriba', 'Cuesta arriba', 'Gana ELO desde que llegaste a la nueva VANTS.', 'eloGanado', '200R 500E 1000L', 'montana'],
    ['fuera-tabla', 'Fuera de la tabla', 'Pasa de 2.500 de ELO en FACEIT.', 'elo', '2500L', 'cohete'],
    ['en-forma', 'En forma', 'Llega a una partida con cinco victorias seguidas.', 'rachaActiva', '5R', 'llama'],
    ['caer-volver', 'Caer y volver', 'Recupera el mejor nivel que habías tenido.', 'recuperado', '1R', 'rebote'],
    ['goliat', 'David y Goliat', 'Gana a rivales con mucho más ELO que tú.', null, '1E 10L', 'espadas'],
    ['temporada-alta', 'En lo más alto', 'Acaba una temporada entre los 100 primeros, entre los 10 y, al final, el primero.', null, '1E 2E 3L', 'podio'],
    ['cae-primero', 'Cae el primero', 'Gana al número uno de la clasificación.', null, '1L', 'corona'],
    ['pisando-fuerte', 'Pisando fuerte', 'Gana todas tus partidas de clasificación.', null, '1E', 'lista'],
    ['puesto-defendido', 'Puesto defendido', 'Gana a quien te persigue en la clasificación.', null, '1E 10L', 'escudo'],
  ]],
  ['rivalidad', 'Cuentas pendientes', 'Rivales con los que tienes algo pendiente.', 'espejo', [
    ['lista-nombres', 'Lista de nombres', 'Gana a rivales distintos.', 'rivalesVencidos', '10C 50R 200E', 'lista'],
    ['siempre-el-mismo', 'Siempre el mismo', 'Gana cinco veces al mismo rival.', 'mismoRival', '5R', 'espejo'],
    ['cuenta-saldada', 'Cuenta saldada', 'Gana a quien te había ganado.', 'revanchas', '1C 10R 25E', 'balanza'],
    ['se-acabo', 'Se acabó la racha', 'Corta la racha de victorias de un rival.', null, '1R 10E', 'tijera'],
    ['pez-gordo', 'Pez gordo', 'Gana a un rival de nivel 10.', null, '1E', 'pez'],
  ]],
  ['fronteras', 'Fronteras', 'Rivales y servidores de otros países.', 'mundo', [
    ['buen-ping', 'Buen ping en todas partes', 'Juega en regiones distintas.', 'regiones', '2C 3R', 'servidor'],
    ['pasaporte', 'Pasaporte sellado', 'Juega contra rivales de países distintos.', null, '5C 15R 30E', 'pasaporte'],
    ['vuelta-mundo', 'La vuelta al mundo', 'Juega contra rivales de varios continentes.', null, '3E 6L', 'mundo'],
    ['visitante', 'Visitante', 'Gana en una región que no es la tuya.', null, '1C', 'maleta'],
  ]],
  ['copas', 'Copas', 'Los torneos de VANTS: de la inscripción al título.', 'copa', [
    ['en-la-lista', 'En la lista', 'Juega tu primer torneo.', 'copas', '1C', 'inscripcion'],
    ['cita-fija', 'Cita fija', 'Juega torneos.', 'copas', '5C 25R 100E', 'calendario'],
    ['partido-a-partido', 'Partido a partido', 'Gana eliminatorias de torneo.', 'eliminatorias', '10C 50R 200E', 'espadas'],
    ['entre-cuatro', 'Entre los cuatro', 'Llega a una semifinal.', 'semifinales', '1R', 'llave'],
    ['foto-podio', 'Foto de podio', 'Acaba entre los tres primeros.', 'podios', '1R', 'podio'],
    ['a-un-paso', 'A un paso', 'Juega una final.', 'finales', '1E', 'final'],
    ['levanta-copa', 'Levanta la copa', 'Gana torneos.', 'titulos', '1L 3L 10L', 'copa'],
    ['campeon-invicto', 'Campeón sin perder', 'Gana un torneo sin perder ninguna eliminatoria.', 'invicto', '1L', 'escudo'],
    ['ni-un-mapa', 'Ni un mapa', 'Gana un torneo sin perder un solo mapa.', 'sinMapas', '1L', 'mapa'],
    ['doblete', 'Doblete', 'Gana dos torneos seguidos.', 'titulosSeguidos', '2L', 'txt:×2'],
    ['cita-grande', 'Cita grande', 'Gana un torneo de 32 equipos o más.', null, '1L', 'estadio'],
    ['a-la-hora', 'Siempre a la hora', 'Confirma tu asistencia a los torneos.', null, '10R', 'reloj'],
    ['la-sorpresa', 'La sorpresa', 'Gana un torneo con el equipo de menos nivel.', null, '1L', 'explosion'],
  ]],
  ['constancia', 'Constancia', 'Días, semanas y años en VANTS.', 'calendario', [
    ['dia-tras-dia', 'Día tras día', 'Juega en días distintos.', 'dias', '7C 30R 100E 365L', 'calendario'],
    ['cada-semana', 'Cada semana', 'Juega varias semanas seguidas.', 'semanas', '4R 12E 26L', 'semanas'],
    ['fichar', 'En el cuadro', 'Gana eliminatorias en torneos de VANTS.', 'eliminatorias', '3C 7R 30E 100L', 'moneda'],
    ['cumple', 'Velas en la tarta', 'Cumple años en VANTS.', 'anios', '1R 2E 3L', 'tarta'],
    ['temporadas', 'Temporada a temporada', 'Juega en varias temporadas.', null, '2R 3E 5L', 'hoja'],
  ]],
  ['comunidad', 'Equipo y comunidad', 'Compañeros, equipos e invitaciones.', 'dos', [
    ['duo-estable', 'Dúo estable', 'Juega en modo Pareja.', 'parejas', '10R 50E', 'dos'],
    ['cinco-de-cinco', 'Cinco de cinco', 'Juega en modo Equipo.', 'deEquipo', '25E', 'cinco'],
    ['muchos-companeros', 'Agenda llena', 'Juega con compañeros distintos.', 'companeros', '10C 50R', 'lista'],
    ['mejor-en-grupo', 'Mejor en grupo', 'Juega con alguien de tu sala.', 'enGrupo', '10C 50R 250E', 'cinco'],
    ['en-mi-casa', 'En mi casa', 'Lidera una sala con gente que acabe en partida.', 'anfitrion', '10C', 'llavero'],
    ['pasate', 'Pásate por la sala', 'Juega con jugadores distintos en una sala tuya.', 'invitados', '5C 25R', 'sobre'],
    ['me-apunto', 'Me apunto', 'Juega desde la sala de otro.', 'deInvitado', '10C 50R', 'puerta'],
    ['otra-mas', 'Otra más', 'Repite partida con la misma sala.', 'repetidas', '5C 25R', 'repetir'],
    ['capitan', 'Brazalete', 'Crea un equipo.', 'equiposCreados', '1R', 'txt:C'],
    ['plantilla', 'Plantilla completa', 'Ten un equipo con cinco jugadores.', 'plantilla', '5R', 'cinco'],
    ['trae-a-los-tuyos', 'Trae a los tuyos', 'Invita a jugadores que se queden en VANTS.', null, '1R 5E 20L', 'regalo'],
    ['se-te-oye', 'Se te oye', 'Habla con tu equipo en las partidas.', null, '10C 50R', 'micro'],
    ['de-confianza', 'Gente de confianza', 'Suma amigos en VANTS.', 'amigos', '1C 10R 50E', 'manos'],
    ['conversador', 'Conversador', 'Escribe en el chat global en días distintos.', 'diasDeChat', '5C 25R', 'charla'],
    ['buenas-referencias', 'Buenas referencias', 'Recibe una buena opinión de un compañero.', null, '1C', 'pulgar'],
    ['reto', 'Reto aceptado', 'Gana un reto entre equipos.', null, '1E', 'espadas'],
  ]],
  ['ficha', 'Tu ficha', 'Un perfil que dice quién eres.', 'carnet', [
    ['redes', 'Dónde encontrarte', 'Añade una red a tu perfil.', 'redes', '1C', 'arroba'],
    ['todo-conectado', 'Todo conectado', 'Vincula cuentas de juego y canales.', 'cuentas', '3C 5R', 'enchufe'],
    ['en-antena', 'En antena', 'Haz un directo con Difusión.', 'directosMes', '1R', 'emitir'],
    ['canal-en-marcha', 'Canal en marcha', 'Haz varios directos en un mes.', 'directosMes', '5C 15R 25E', 'pantalla'],
    ['con-publico', 'Con público', 'Junta espectadores en un directo.', 'espectadores', '10C 50R 250E', 'ojoabierto'],
    ['fondo', 'Fondo de pantalla', 'Ponle una portada a tu perfil.', 'fondo', '1C', 'imagen'],
    ['en-pocas-palabras', 'En pocas palabras', 'Escribe la frase de tu perfil.', 'frase', '1C', 'comillas'],
    ['ficha-completa', 'Ficha completa', 'Pon foto, portada, frase, país y una red en tu perfil.', 'fichaCompleta', '1R', 'carnet'],
    ['horas-servicio', 'Horas de servicio', 'Suma horas de CS2 en Steam.', null, '1000C 5000R 10000E', 'arena'],
  ]],
  ['grabadas', 'Jugadas grabadas', 'Los vídeos que subes a VANTS.', 'claqueta', [
    ['en-el-archivo', 'En el archivo', 'Sube jugadas a VANTS.', 'clips', '1C 10R 50E', 'claqueta'],
    ['con-premio', 'Jugada con premio', 'Recibe créditos por partidas confirmadas.', 'partidasPremiadas', '1C 10R', 'moneda'],
    ['elegida', 'Elegida', 'Consigue que VANTS destaque una jugada tuya.', null, '1E', 'estrella'],
    ['canal-vants', 'En el canal de VANTS', 'Consigue que VANTS publique una jugada tuya.', null, '1E 5E 25L', 'pantalla'],
    ['camara-mapas', 'Una cámara por mapa', 'Graba jugadas en mapas distintos.', null, '3R 6E', 'camara'],
    ['camara-armas', 'Una cámara por arma', 'Graba jugadas con armas distintas.', null, '5R 10E', 'camara'],
    ['grabada-torneo', 'Grabada en torneo', 'Graba una jugada en un torneo.', null, '1E', 'copa'],
  ]],
  ['deportividad', 'Deportividad', 'Acabar lo que se empieza, jugar limpio y ayudar.', 'escudo', [
    ['hasta-el-final', 'Hasta el final', 'Acaba partidas de Jugar con su resultado.', 'cerradas', '10C 50R 150E 500L', 'inscripcion'],
    ['firma-acta', 'Firma el acta', 'Apunta tú el resultado de una partida.', 'reportes', '1C 10R 50E', 'firma'],
    ['de-fiar', 'De fiar', 'Sube tu nivel de confianza.', null, '1R 2E', 'escudo'],
    ['ejemplar', 'Ejemplar', 'Llega al nivel de confianza más alto.', null, '1L', 'laurel'],
    ['expediente', 'Expediente limpio', 'Juega partidas sin una sola sanción.', null, '100E 500E 1000L', 'libro'],
    ['embajador', 'Embajador', 'Lleva VANTS en tu nombre de Steam.', null, '30R 90E', 'placa'],
    ['caza-fallos', 'Caza fallos', 'Avísanos de un fallo que acabemos arreglando.', null, '1R', 'insecto'],
    ['vigia', 'Vigía', 'Denuncia a un tramposo que acabe sancionado.', null, '1R 5E', 'ojoabierto'],
    ['columna', 'Columna de la casa', 'Ayuda a la comunidad de forma constante.', null, '1E', 'pilar'],
  ]],
];

// Los que se cuentan sobre los demás: cuántos llevas y qué grupos tienes enteros.
const ESTANTERIA = [
  ['estanteria', 'Estantería', 'Consigue logros.', 'logros', '10C 25R 50E 100L', 'estanteria'],
  ['brillo', 'Brillo propio', 'Consigue logros de nivel legendario.', 'legendarios', '1R 5E 15L', 'brillo'],
  ['lo-sabias', 'Lo sabías', 'Descubre todos los secretos.', 'secretos', '14L', 'interrogante'],
];
const EDICION = [
  ['estaba-alli', 'Estaba allí', 'Entra en la nueva VANTS antes de que acabe 2026.', 'pionero', '1L', "txt:'26"],
  ['primera-copa', 'La primera copa', 'Juega el primer torneo de la primera temporada.', null, '1L', 'copa'],
  ['temporada-1', 'Primera temporada', 'Juega diez partidas en la primera temporada.', null, '10R', 'txt:T1'],
];

// Los que dependían de la cola de partidas, que se retiró: ya no se pueden conseguir. Quien los tiene los conserva.
const RETIRADOS = new Set(['modos', 'lista-nombres', 'siempre-el-mismo', 'cuenta-saldada', 'buen-ping', 'duo-estable', 'cinco-de-cinco', 'muchos-companeros',
  'mejor-en-grupo', 'en-mi-casa', 'pasate', 'me-apunto', 'otra-mas', 'hasta-el-final', 'firma-acta']);

export const niveles = (metas) => metas.split(' ').map((m) => ({ meta: Number(m.slice(0, -1)), rareza: RAREZAS[m.at(-1)] }));
const logro = (grupo) => ([id, nombre, texto, metrica, metas, dibujo]) => ({ id, grupo, nombre, texto, metrica, niveles: niveles(metas), dibujo, ...(RETIRADOS.has(id) && { retirado: true }) });

const base = TABLA.map(([id, nombre, texto, dibujo, filas]) => ({ id, nombre, texto, dibujo, logros: filas.map(logro(id)) }));
// Un grupo solo se puede completar cuando todos los que quedan se pueden conseguir ya.
const completos = base.map((g) => [
  'todo-' + g.id, g.nombre, `Consigue todos los logros de «${g.nombre}».`, g.logros.every((l) => l.metrica || l.retirado) ? 'grupo:' + g.id : null, '1E', g.dibujo,
]);

export const GRUPOS = [
  ...base,
  { id: 'vitrina', nombre: 'Vitrina', texto: 'Logros por conseguir logros.', dibujo: 'estanteria', logros: [...ESTANTERIA, ...completos].map(logro('vitrina')) },
  { id: 'edicion', nombre: 'Edición limitada', texto: 'Tienen fecha de fin y no se repiten.', dibujo: 'arena', logros: EDICION.map(logro('edicion')) },
];
export const LOGROS = GRUPOS.flatMap((g) => g.logros);
export const SECRETOS = 14; // cuántos hay; cuáles son lo dice el servidor cuando se consiguen
