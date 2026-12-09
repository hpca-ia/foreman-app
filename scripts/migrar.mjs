#!/usr/bin/env node
//
// Correr las migraciones que faltan, sin copiar y pegar en el editor de
// Supabase.
//
// Pegar a mano funciona hasta que son cuatro archivos y uno se corre dos
// veces, o ninguna, y nadie sabe cuál. Esto lleva la cuenta en la base misma:
// cada archivo que corre queda anotado con su fecha y el resumen de su
// contenido, así que preguntar "¿qué falta?" tiene una respuesta y no una
// conversación.
//
// CÓMO SE ENCHUFA (una sola vez)
//
//   En Supabase → Project Settings → Database → Connection string → URI,
//   copiar la que dice "Session pooler" o "Direct connection" y guardarla en
//   un archivo .env.local en la raíz del proyecto:
//
//       DATABASE_URL=postgresql://postgres:LACLAVE@db.xxxx.supabase.co:5432/postgres
//
//   Ese archivo está en .gitignore y no sale de esta computadora.
//
// CÓMO SE USA
//
//   npm run migrar            · muestra qué falta, sin tocar nada
//   npm run migrar -- --dale  · las corre
//   npm run migrar -- --dale --hasta 199
//                             · corre solo las que faltan hasta la 199: las
//                               de después pueden ser de otro trabajo que
//                               todavía no está listo
//   npm run migrar -- --dale --desde 500
//                             · corre solo las que faltan de la 500 en
//                               adelante: las del CDE, que van numeradas
//                               aparte para no chocar con las de ADMIN
//   npm run migrar -- --marcar-hasta 066
//                             · anota como corridas las viejas, sin ejecutarlas
//
// Lo de --marcar-hasta es para la primera vez: de la 001 a la 066 ya están
// aplicadas a mano, y volver a correrlas duplicaría filas. Marcarlas es
// decirle a la cuenta lo que ya es cierto.

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { porQueNoEsLaDelCde } from "./soloLaBaseDelCde.mjs";

const DIR = "supabase/migrations";

// Sin dependencias para leer el .env: son tres líneas y una menos que mantener.
function cargarEnv() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  for (const archivo of [".env.local", ".env"]) {
    if (!existsSync(archivo)) continue;
    for (const linea of readFileSync(archivo, "utf8").split("\n")) {
      const m = linea.match(/^\s*DATABASE_URL\s*=\s*(.+?)\s*$/);
      if (m) return m[1].replace(/^["']|["']$/g, "");
    }
  }
  return null;
}

const archivos = () => readdirSync(DIR).filter(n => n.endsWith(".sql")).sort();
const version = n => n.split("_")[0];

/**
 * La clave, escapada para que entre en una URL.
 *
 * Supabase genera claves con símbolos, y una clave con `#`, `/` o `?` adentro
 * de una URL parte la URL en otro lado del que uno cree: el cliente termina
 * mandando media clave y el error que vuelve es "password authentication
 * failed", que manda a buscar el problema donde no está.
 *
 * Se re-escapa siempre: si ya venía escapada, `decodeURIComponent` la deja
 * igual y volver a escaparla da lo mismo.
 */
function arreglarClave(u) {
  const m = String(u).match(/^(postgres(?:ql)?:\/\/)([^:/@]+):([^@]*)@(.+)$/);
  if (!m) return u;
  let clave = m[3];
  try { clave = decodeURIComponent(clave); } catch { /* venía sin escapar */ }
  return `${m[1]}${m[2]}:${encodeURIComponent(clave)}@${m[4]}`;
}

const url = arreglarClave(cargarEnv() || "") || cargarEnv();
if (!url) {
  console.log("Falta la conexión a la base.\n");
  console.log("En Supabase → Project Settings → Database → Connection string → URI,");
  console.log("copiá la cadena y guardala en .env.local:\n");
  console.log("    DATABASE_URL=postgresql://postgres:LACLAVE@db.xxxx.supabase.co:5432/postgres\n");
  console.log("Ese archivo no se sube al repositorio.");
  process.exit(1);
}

const dale = process.argv.includes("--dale");
const marcarHasta = (process.argv.find(a => a.startsWith("--marcar-hasta")) || "").split("=")[1]
  || (process.argv[process.argv.indexOf("--marcar-hasta") + 1] || "").match(/^\d+$/)?.[0];
const hastaArg = process.argv.find(a => a === "--hasta" || a.startsWith("--hasta="));
const hasta = hastaArg
  ? ((hastaArg.split("=")[1] || process.argv[process.argv.indexOf(hastaArg) + 1] || "").match(/^\d+$/)?.[0] || "")
  : null;
if (hasta === "") {
  console.log("Falta el número: npm run migrar -- --dale --hasta 199");
  process.exit(1);
}
// --desde: el piso. Las de antes no se miran: son de otro trabajo (ADMIN) y
// correrlas acá sería aplicar en pruebas lo que todavía nadie aprobó.
const desdeArg = process.argv.find(a => a === "--desde" || a.startsWith("--desde="));
const desde = desdeArg
  ? ((desdeArg.split("=")[1] || process.argv[process.argv.indexOf(desdeArg) + 1] || "").match(/^\d+$/)?.[0] || "")
  : null;
if (desde === "") {
  console.log("Falta el número: npm run migrar -- --dale --desde 500");
  process.exit(1);
}
// --solo-pruebas: no entra a ninguna base que no sea la del CDE (foreman-cde).
// Lo usa `npm run cde-en-pruebas`, para que ese comando no pueda escribir en
// producción ni en la base de pruebas de ADMIN aunque alguien lo corra en la
// carpeta equivocada. El identificador sale de scripts/bases.sh
// (soloLaBaseDelCde.mjs); si no se puede comprobar, no se escribe.
if (process.argv.includes("--solo-pruebas")) {
  const bases = join(dirname(fileURLToPath(import.meta.url)), "bases.sh");
  const motivo = porQueNoEsLaDelCde(url, existsSync(bases) ? readFileSync(bases, "utf8") : "");
  if (motivo) {
    console.log(motivo);
    process.exit(1);
  }
  console.log("Base: foreman-cde (CDE)");
}

const cliente = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
try {
  await cliente.connect();
} catch (e) {
  // Un volcado de pg con treinta líneas de pila no le dice a nadie qué hacer.
  console.log("No pude entrar a la base.\n");
  if (/PEGA_ACA/.test(url)) console.log("El archivo .env.local todavía tiene el texto de ejemplo: falta pegar la clave.");
  else if (/password authentication/i.test(e.message)) console.log("La contraseña no es la correcta.\nEn Supabase → Connect → Session pooler podés generar una nueva con \"Reset database password\".");
  else if (/ENOTFOUND|EAI_AGAIN/i.test(e.message)) console.log("No se encontró el servidor. Revisá que la dirección sea la del Session pooler.");
  else if (/ETIMEDOUT|ECONNREFUSED/i.test(e.message)) console.log("No contesta. Si elegiste \"Direct connection\", probá con \"Session pooler\": la directa necesita IPv6.");
  else console.log(e.message);
  process.exit(1);
}

await cliente.query(`
  create table if not exists public.foreman_migraciones (
    version    text primary key,
    archivo    text not null,
    corrida_at timestamptz not null default now()
  )`);

const { rows } = await cliente.query("select version from public.foreman_migraciones");
const corridas = new Set(rows.map(r => r.version));

if (marcarHasta) {
  const marcar = archivos().filter(a => version(a) <= marcarHasta && !corridas.has(version(a)));
  for (const a of marcar) {
    await cliente.query("insert into public.foreman_migraciones (version, archivo) values ($1, $2) on conflict do nothing",
      [version(a), a]);
  }
  console.log(`Anotadas como ya corridas: ${marcar.length} migraciones hasta la ${marcarHasta}.`);
  await cliente.end();
  process.exit(0);
}

const todasLasQueFaltan = archivos().filter(a => !corridas.has(version(a)))
  .filter(a => !desde || Number(version(a)) >= Number(desde));
// Con --hasta, las de después quedan para otro día: se dicen, no se corren.
const despues = hasta ? todasLasQueFaltan.filter(a => Number(version(a)) > Number(hasta)) : [];
const faltan = todasLasQueFaltan.filter(a => !despues.includes(a));
if (!faltan.length) {
  console.log(hasta ? `No falta ninguna migración hasta la ${hasta}.` : desde ? `No falta ninguna migración de la ${desde} en adelante.` : "No falta ninguna migración.");
  if (despues.length) console.log(`Quedan para después: ${despues.join(", ")}`);
  await cliente.end();
  process.exit(0);
}

console.log(`Faltan ${faltan.length}${hasta ? ` hasta la ${hasta}` : ""}:`);
faltan.forEach(a => console.log("  ·", a));
if (despues.length) {
  console.log(`Quedan para después, sin correr (${despues.length}):`);
  despues.forEach(a => console.log("  ·", a));
}

if (!dale) {
  console.log(`\nNo corrí nada. Para hacerlo:  npm run migrar -- --dale${desde ? ` --desde ${desde}` : ""}${hasta ? ` --hasta ${hasta}` : ""}`);
  await cliente.end();
  process.exit(0);
}

for (const archivo of faltan) {
  const sql = readFileSync(join(DIR, archivo), "utf8");
  process.stdout.write(`\n${archivo} … `);
  try {
    // Cada una en su transacción: si la 069 falla, la 068 ya aplicada se
    // queda, y la 069 no deja la base a mitad de camino.
    await cliente.query("begin");
    await cliente.query(sql);
    await cliente.query("insert into public.foreman_migraciones (version, archivo) values ($1, $2)",
      [version(archivo), archivo]);
    await cliente.query("commit");
    console.log("lista");
  } catch (e) {
    await cliente.query("rollback");
    console.log("FALLÓ");
    console.log("   " + e.message);
    console.log("\nNo sigo con las que quedan: la que viene puede depender de esta.");
    await cliente.end();
    process.exit(1);
  }
}

await cliente.end();
console.log("\nTodo aplicado.");
