#!/usr/bin/env node
// GUARDAR LA CONEXIÓN DE foreman-cde EN LA CARPETA DE CDE.
//
//   npm run conexion-cde
//
// Hernán, 3/12/2026: «una segunda base de Supabase "foreman-cde" solo para la
// rama cde». La base ya existe; falta que la carpeta de CDE la use. Las claves
// no pasan por el chat ni se suben a GitHub: las escribe Hernán acá, sin eco,
// y quedan solo en el .env.local de la carpeta de CDE, que git ignora.
//
// Pide dos cosas de foreman-cde:
//   1. la contraseña de la base   (Supabase → Connect → Session pooler)
//   2. la llave «publishable»     (Supabase → Project Settings → API Keys)
//
// Antes de guardar prueba que la contraseña entre a foreman-cde. Si no entra,
// no toca nada. Del archivo reemplaza solo las tres líneas de la conexión
// (DATABASE_URL, REACT_APP_SUPABASE_URL y REACT_APP_SUPABASE_KEY) y conserva
// lo demás. Lo que había apuntaba a foreman-pruebas, y esa conexión sigue
// guardada en la carpeta de ADMIN: no se pierde nada.
//
// No puede apuntar a producción ni a la base de ADMIN: el identificador sale
// de scripts/bases.sh y es siempre el de foreman-cde.
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SERVIDOR = "aws-1-us-west-2.pooler.supabase.com:5432/postgres";
const LINEAS = ["DATABASE_URL", "REACT_APP_SUPABASE_URL", "REACT_APP_SUPABASE_KEY"];

/** El identificador de foreman-cde, de scripts/bases.sh. */
export function refDelCde(bases) {
  return bases.match(/^REF_CDE="([a-z]{20})"$/m)?.[1] || null;
}

/** La carpeta de la rama cde, de lo que dice `git worktree list --porcelain`. */
export function carpetaDelCde(lista) {
  let carpeta = null;
  for (const l of lista.split("\n")) {
    if (l.startsWith("worktree ")) carpeta = l.slice("worktree ".length);
    if (l === "branch refs/heads/cde") return carpeta;
  }
  return null;
}

/** Por qué no sirve lo que se pegó como llave, o null si sirve. */
export function llaveMala(llave) {
  if (!llave) return "No pegaste la llave.";
  if (/^sb_secret_/.test(llave) || /service_role/.test(llave)) return "Esa es la llave SECRETA. Acá va la «publishable»: la secreta va solo en Vercel.";
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(llave)) return "No parece la llave «publishable» de Supabase: empieza con sb_publishable_.";
  return null;
}

/** El archivo nuevo: lo que había, sin las tres líneas de la conexión, y las tres de foreman-cde. */
export function archivoNuevo(antes, { ref, clave, llave }) {
  const resto = String(antes || "").split("\n")
    .filter(l => !LINEAS.some(n => new RegExp(`^\\s*${n}\\s*=`).test(l)))
    .join("\n").trimEnd();
  const cabeza = resto || "# La conexión a la base de pruebas del CDE, foreman-cde. No se sube a GitHub.";
  return `${cabeza}\n\nDATABASE_URL=postgresql://postgres.${ref}:${encodeURIComponent(clave)}@${SERVIDOR}\n`
    + `REACT_APP_SUPABASE_URL=https://${ref}.supabase.co\nREACT_APP_SUPABASE_KEY=${llave}\n`;
}

async function correr() {
  const ref = refDelCde(readFileSync(new URL("./bases.sh", import.meta.url), "utf8"));
  if (!ref) { console.log("No encuentro el identificador de foreman-cde en scripts/bases.sh. No hago nada."); return 1; }
  const carpeta = carpetaDelCde(execFileSync("git", ["worktree", "list", "--porcelain"], { encoding: "utf8" }));
  if (!carpeta) { console.log("No encuentro la carpeta de CDE (la de la rama cde). No hago nada."); return 1; }
  const archivo = join(carpeta, ".env.local");

  console.log("\nLa conexión de foreman-cde, la base de pruebas del CDE.\n");
  console.log(`Se guarda en ${archivo}, que no se sube a GitHub.`);
  console.log("Lo que pegues no se ve en la pantalla: es a propósito.\n");

  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  // Sin eco: la clave no aparece mientras se escribe ni se pega.
  const escribir = rl._writeToOutput.bind(rl);
  let tapando = false;
  rl._writeToOutput = s => { if (!tapando) escribir(s); else if (s.includes("\n")) escribir("\n"); };
  const preguntar = texto => new Promise(listo => {
    tapando = false;
    rl.question(texto, r => { tapando = false; listo(String(r || "").trim()); });
    tapando = true;
  });

  console.log("1 de 2 · La contraseña de la base foreman-cde.");
  console.log("   Si no la tenés: Supabase → proyecto foreman-cde → Connect → Session pooler → Reset database password.");
  const clave = await preguntar("   Pegala acá y dale Enter: ");
  if (!clave) { rl.close(); console.log("\nNo escribiste nada. No toqué el archivo."); return 1; }

  console.log("\n2 de 2 · La llave «publishable» de foreman-cde.");
  console.log("   Supabase → proyecto foreman-cde → Project Settings → API Keys → Publishable key.");
  const llave = await preguntar("   Pegala acá y dale Enter: ");
  rl.close();
  const mala = llaveMala(llave);
  if (mala) { console.log(`\n${mala} No toqué el archivo.`); return 1; }

  console.log("\nProbando que la contraseña entre a foreman-cde…");
  const url = `postgresql://postgres.${ref}:${encodeURIComponent(clave)}@${SERVIDOR}`;
  const { default: pg } = await import("pg");
  const cliente = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  try {
    await cliente.connect();
    await cliente.query("select 1");
  } catch (e) {
    console.log(/password authentication failed/i.test(e.message)
      ? "La contraseña no es la de foreman-cde. No toqué el archivo."
      : `No pude entrar a foreman-cde (${e.message}). No toqué el archivo.`);
    return 1;
  } finally {
    await cliente.end().catch(() => {});
  }

  writeFileSync(archivo, archivoNuevo(existsSync(archivo) ? readFileSync(archivo, "utf8") : "", { ref, clave, llave }));
  console.log("Entra bien. Guardada: la carpeta de CDE ya usa foreman-cde.");
  console.log("Avisale a Claude: «ya guardé la conexión del CDE».");
  return 0;
}

// Solo al llamarlo como comando; la prueba lo importa para mirar las cuentas.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(await correr());
