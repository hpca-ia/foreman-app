// UNA VISTA PREVIA SIN SU BASE NO SE ARMA.
//
// Corre antes de compilar. En una vista previa mira que la rama tenga su base,
// para la pantalla y para el servidor (src/lib/ambiente.js dice cuál). Si falta
// algo, corta acá: Vercel lo muestra en rojo y lo anterior sigue como estaba.
// En Production y en una computadora no mira nada.
import { readFileSync } from "node:fs";

if (process.env.VERCEL_ENV === "preview") {
  // Se lee como texto para no depender de cómo importe .js la versión de Node.
  const codigo = readFileSync(new URL("../src/lib/ambiente.js", import.meta.url), "utf8");
  const { BASES, baseDeVistaPrevia, esRamaDelCde } = await import(`data:text/javascript,${encodeURIComponent(codigo)}`);
  const e = process.env, rama = e.VERCEL_GIT_COMMIT_REF;
  const fallas = [
    ["la pantalla", baseDeVistaPrevia({ rama, url: e.REACT_APP_SUPABASE_URL, llave: e.REACT_APP_SUPABASE_KEY, llaveCde: e.REACT_APP_SUPABASE_KEY_CDE })],
    ["el servidor", baseDeVistaPrevia({ rama, url: e.SUPABASE_URL, llave: e.SUPABASE_SECRET_KEY, llaveCde: e.SUPABASE_SECRET_KEY_CDE })],
  ].filter(([, b]) => b.falta);
  const base = BASES[esRamaDelCde(rama) ? "cde" : "admin"].nombre;
  if (fallas.length) {
    console.error(`\nNO SE ARMA: la rama «${rama || "sin nombre"}» va con la base ${base}, y:`);
    for (const [quien, b] of fallas) console.error(`  · para ${quien}, ${b.falta}`);
    console.error("Las variables están en COMO-TRABAJAR.md, en «Las dos bases de pruebas».\n");
    process.exit(1);
  }
  console.log(`vista previa de «${rama || "sin nombre"}» con la base ${base}`);
}
