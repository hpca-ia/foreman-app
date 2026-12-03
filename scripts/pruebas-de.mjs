// LAS PRUEBAS DE LO QUE SE TOCÓ, y no todas.
//
// Hernán, 3/12/2026: «mientras se trabaja, correr solo las pruebas del módulo
// que se tocó. La revisión completa (npm run revisar) solo antes de pedirme el
// "publicá"».
//
//   npm run pruebas-de                    las de lo cambiado respecto de main,
//                                         esté guardado en un commit o no
//   npm run pruebas-de -- compras         las que nombran «compras»
//   npm run pruebas-de -- anticipo visto  las que nombran cualquiera de las dos
//
// Cómo se sabe cuáles son: cada prueba nombra los archivos que revisa
// («../src/modules/compras/anticipo.js»). De un archivo de un módulo se corren
// todas las pruebas de ese módulo; de uno suelto (api/, src/lib/…), las que lo
// nombran a él. Una prueba cambiada se corre siempre.
//
// No reemplaza a `npm run revisar`: un cambio puede romper algo que ninguna de
// estas mira. La completa va una vez, antes de pedir el «publicá».
import { execFileSync, spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const git = (...a) => {
  try { return execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean); }
  catch { return []; }
};

/** De un archivo cambiado, qué hay que buscar en las pruebas. */
export function claveDe(archivo) {
  const modulo = /^src\/modules\/([^/]+)\//.exec(archivo);
  if (modulo) return `modules/${modulo[1]}/`;
  return archivo;
}

/** @returns las pruebas que nombran alguna de las claves, o que están entre las cambiadas */
export function pruebasDe({ pruebas, claves = [], cambiadas = [], leer }) {
  const buscar = claves.map(c => c.toLowerCase()).filter(Boolean);
  return pruebas.filter(p => {
    if (cambiadas.includes(p)) return true;
    if (!buscar.length) return false;
    const texto = (p + "\n" + leer(p)).toLowerCase();
    return buscar.some(c => texto.includes(c));
  });
}

function correr() {
  const palabras = process.argv.slice(2);
  const pruebas = readdirSync("pruebas").filter(f => f.endsWith(".test.mjs")).sort().map(f => `pruebas/${f}`);
  let claves = palabras, cambiadas = [];
  let titulo = `Pruebas que nombran ${palabras.map(p => `«${p}»`).join(" o ")}`, nada = `Ninguna prueba nombra ${palabras.map(p => `«${p}»`).join(" ni ")}.`;

  if (!palabras.length) {
    const desde = git("merge-base", "HEAD", "origin/main")[0] || git("merge-base", "HEAD", "main")[0];
    const archivos = [...new Set([
      ...(desde ? git("diff", "--name-only", desde) : git("diff", "--name-only", "HEAD")),
      ...git("ls-files", "--others", "--exclude-standard"),
    ])];
    if (!archivos.length) { console.log("No hay nada cambiado respecto de main: no hay qué probar."); return 0; }
    cambiadas = archivos.filter(a => pruebas.includes(a));
    claves = [...new Set(archivos.filter(a => !a.startsWith("pruebas/")).map(claveDe))];
    titulo = `Pruebas de lo cambiado respecto de main (${archivos.length} archivo${archivos.length === 1 ? "" : "s"})`;
    nada = "Ninguna prueba nombra lo cambiado respecto de main.";
  }

  const elegidas = pruebasDe({ pruebas, claves, cambiadas, leer: p => readFileSync(p, "utf8") });
  if (!elegidas.length) {
    console.log(`${nada} La completa: npm run pruebas`);
    return 0;
  }
  console.log(`${titulo}: ${elegidas.length} de ${pruebas.length} archivos.`);
  return spawnSync(process.execPath, ["--test", ...elegidas], { stdio: "inherit" }).status ?? 1;
}

// Solo al llamarlo como comando; la prueba lo importa para mirar las dos cuentas.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(correr());
