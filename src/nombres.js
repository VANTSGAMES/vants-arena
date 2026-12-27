// Quién es el dueño de VANTS y de quién es cada nombre.
//
// El dueño es una sola cuenta: la de este identificador público (FE1SS; las pruebas ponen otro). Que otra comparta con ella un Discord o un
// Steam no la hace suya: basta con vincularlo en un ordenador donde está abierta la sesión de otra persona.
//
// Un nombre es de quien lo tiene (arena_profiles): nadie más puede ponérselo, ni con otras mayúsculas. A quien estrena cuenta con
// uno cogido se le da el mismo con un número, y luego elige el que quiera. El del dueño tampoco se puede imitar.
import { sha16 } from "./huella.js";

const DUENO = "a8a8e1459d18d86b";
export const pidDueno = (env) => env.DUENO ?? DUENO;
export const esDueno = (env, pid) => pid === pidDueno(env);

// Lo que se lee al ver un nombre: FE1SS, Feiss y fe_1ss son lo mismo.
const COMO = { 0: "o", 1: "i", l: "i", 3: "e", 4: "a", 5: "s", $: "s" };
const parecido = (v) => String(v).normalize("NFKD").toLowerCase().replace(/[01l345$]/g, (c) => COMO[c]).replace(/[^a-z0-9]/g, "");
export const esDelDueno = (nombre) => parecido(nombre) === "feiss";

const COGIDO = "EXISTS (SELECT 1 FROM arena_profiles WHERE lower(trim(nickname)) = lower(trim(?2)) AND legacy_subject <> ?1)";

export async function nombreCogido(env, sub, nombre) {
  if (esDelDueno(nombre) && !esDueno(env, await sha16(sub))) return true;
  return (await env.DB.prepare(`SELECT ${COGIDO} AS si`).bind(sub, nombre).first()).si === 1;
}

// Se lo queda, si sigue libre: se mira y se guarda en la misma sentencia.
export async function quedarseNombre(env, sub, nombre) {
  const r = await env.DB.prepare(
    `INSERT INTO arena_profiles (legacy_subject, nickname, updated_at) SELECT ?1, ?2, ?3 WHERE NOT ${COGIDO}
      ON CONFLICT(legacy_subject) DO UPDATE SET nickname = excluded.nickname, updated_at = excluded.updated_at`,
  ).bind(sub, nombre, new Date().toISOString()).run();
  return r.meta.changes > 0;
}

// El primer nombre de una cuenta: el que trae o, si es de otro, el mismo con un número.
export async function estrenarNombre(env, sub, deseado) {
  const pid = await sha16(sub);
  const suyo = String(deseado || "").trim().slice(0, 34) || "Jugador";
  const base = esDelDueno(suyo) && !esDueno(env, pid) ? "Jugador" : suyo;
  for (let n = 1; n <= 9; n++) {
    const nombre = n === 1 ? base : `${base}-${n}`;
    if (await quedarseNombre(env, sub, nombre)) return nombre;
  }
  const nombre = `${base}-${pid.slice(0, 5)}`;
  await quedarseNombre(env, sub, nombre);
  return nombre;
}
