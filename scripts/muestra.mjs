// Genera src/muestra.json: lo que responde la vista previa cuando se mira con un jugador de ejemplo (src/vista-previa.js). Sale de las
// pruebas, con sus datos inventados: node scripts/muestra.mjs
import { writeFile } from 'node:fs/promises';
import { crearEntorno } from '../tests/helpers/entorno.mjs';
import { montarFichas } from '../tests/helpers/fichas-falso.mjs';
import { montarClips } from '../tests/helpers/clips-falso.mjs';
import { crearIntFalso } from '../tests/helpers/int-falso.mjs';
import { montarSoporte } from '../tests/helpers/soporte-falso.mjs';

const RECURSOS = [
  'yo', 'ficha', 'logros', 'amigos', 'chat', 'conexiones', 'ajustes', 'mis-equipos', 'planes', 'clips', 'competir', 'soporte', 'difusion', 'copas', 'tickets',
  'cuenta/creditos', 'cuenta/recompensas', 'cuenta/inscripciones', 'cuenta/conexiones', 'cuenta/clips', 'jugador/jhoan',
];
const int = crearIntFalso();
const estado = montarFichas(int, { membresia: { plan: 'pro', activo: true } });
estado.servicios['/allstar/comunidad'] = { clips: [] }; // sin clips de Allstar: su reproductor no tendría qué enseñar
montarClips(int);
montarSoporte(int, { consultas: [{ id: 'VNT-100001', categoria: 'Torneos y equipos', asunto: 'Cambio de alineación', mensaje: 'Queremos cambiar a un jugador.', estado: 'en_revision', creado: '2026-12-22T09:00:00Z' }] });
const e = await crearEntorno({ int, plataforma: { fetch: estado.vants }, bindings: { VANTS_FN: estado.fn } });
const entrada = await fetch(e.url + '/auth/refresh', { method: 'POST', headers: { cookie: 'vants_rt=' + int.crearSesion({ sub: 'google-oauth2|111', name: 'Jhoan' }) } });
const headers = { authorization: 'Bearer ' + (await entrada.json()).access_token };
const leer = async (recurso) => (await fetch(e.url + '/api/arena/' + recurso, { headers })).json();
await leer('logros');
await leer('ficha');
const hace = (n) => new Date(Date.now() - n * 3600000).toISOString();
await e.db.prepare("INSERT INTO arena_partidas (id, modo, region, mapa, estado, puntos_a, puntos_b, creada, terminada) VALUES ('p1','duelo','latam-norte','Mirage','terminada',13,9,?1,?1)").bind(hace(3)).run();
await e.db.prepare("INSERT INTO arena_partida_jugadores (partida, sub, equipo, nick) VALUES ('p1','google-oauth2|111',2,'Jhoan'), ('p1','google-oauth2|7',1,'Rival')").run();

const respuestas = {};
for (const recurso of RECURSOS) {
  const d = await leer(recurso);
  if (d?.ok) respuestas[recurso.replace('jhoan', 'ejemplo')] = d;
  else console.log('sin muestra:', recurso, d?.error);
}
await e.dispose();
// Solo en la vista previa. La cuenta ficticia no ocupa un puesto en la clasificación real.
for (const ruta of ['ficha', 'jugador/ejemplo']) {
  respuestas[ruta].jugador.valorant = { rango: 'Ascendente 2', icono: null, region: 'latam', pos: null, ejemplo: true };
}
// Los nombres, las direcciones y las imágenes de las pruebas pasan a ser los del jugador de ejemplo.
const texto = JSON.stringify({ jugador: { sub: 'muestra', name: 'Ejemplo', picture: null }, respuestas }, null, 1)
  .replace(/https:\/\/img\.test\/[^"]*/g, '/ui/vants-emblema-v.png')
  .replace(/https:\/\/steamcommunity\.com\/profiles\/\d+/g, 'https://steamcommunity.com')
  .replace(/https:\/\/(?:int\.)?vants\.cc\/(?:int\/)?clips\/mini\/a{32}/g, '/ui/cs2.webp')
  .replace(/Jhoan(?:Epic| Google)?/g, 'Ejemplo').replace(/jhoan/g, 'ejemplo').replace(/feis(?:real|tv)?\b/gi, 'ejemplo').replace(/SECRETO1/g, 'EJEMPLO1');
await writeFile(new URL('../src/muestra.json', import.meta.url), texto + '\n');
console.log(Object.keys(respuestas).length, 'respuestas,', texto.length, 'bytes');
