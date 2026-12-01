// EN QUÉ BASE TRABAJA CADA COPIA DE FOREMAN.
//
// Hernán, 1/12/2026: con una sola base de pruebas, ADMIN y CDE trabajaban por
// turnos, porque refrescarla borraba lo del CDE. «Quiero que los dos trabajen
// en paralelo, de forma independiente». Hay dos bases de pruebas:
//
//   foreman-pruebas   ADMIN: todas las ramas que no son del CDE
//   foreman-cde       CDE: la rama cde y sus hijas, que se llaman cde-algo
//                     (git no deja crear cde/algo mientras exista cde)
//
// Vercel deja poner variables para una rama, pero no dice que acepte «todas
// las que empiezan con…». Por eso elige este archivo, con el nombre de la
// rama (VERCEL_GIT_COMMIT_REF), y las variables de Preview van una sola vez.
//
// UNA VISTA PREVIA SIN SU BASE SE QUEDA SIN BASE. Antes, si faltaba una
// variable usaba producción. Ahora nunca usa producción ni la base del otro
// chat: no se arma (scripts/base-del-build.mjs) y, si igual se armara, no se
// conecta a ninguna. Production y las computadoras siguen como siempre.
//
// Este archivo está DOS VECES, igual: src/lib/ambiente.js para la pantalla y
// api/_ambiente.js para el servidor, porque lo que corre en Vercel no puede
// importar de src/. Los identificadores están también en scripts/bases.sh.
// pruebas/dosBases.test.mjs compara los tres.

export const PRODUCCION = "https://qxoincfvscvbqvoxamdi.supabase.co";

export const BASES = {
  admin: { nombre: "foreman-pruebas", ref: "kmjvowggbuvukzskyopz" },
  // Vacío hasta que exista: mientras tanto, las ramas del CDE se quedan sin base.
  cde: { nombre: "foreman-cde", ref: "" },
};

/** No existe ni puede existir («.invalid» está reservado): ahí no llega nada. */
export const SIN_BASE = "https://sin-base.invalid";

export const direccionDe = cual => (BASES[cual]?.ref ? `https://${BASES[cual].ref}.supabase.co` : SIN_BASE);

/** cde y cde-algo. «cdelta» o «mi-cde» no son del CDE. */
export const esRamaDelCde = rama => /^cde(?:-.+)?$/.test(String(rama || ""));

/** "produccion", "admin", "cde" u "otra", por su dirección. */
export function cualBase(url) {
  const u = String(url || "").trim().replace(/\/+$/, "");
  if (u === PRODUCCION) return "produccion";
  return Object.keys(BASES).find(k => BASES[k].ref && u === direccionDe(k)) || "otra";
}

/** ¿Es una de las dos bases de pruebas? */
export const esDePruebas = url => ["admin", "cde"].includes(cualBase(url));

/**
 * La base de una vista previa: { url, llave }, o sin base y con `falta`, que
 * dice por qué.
 *
 * @param url, llave  las variables de Preview de siempre, que son las de ADMIN
 * @param llaveCde    la llave de foreman-cde; su dirección sale de acá arriba
 */
export function baseDeVistaPrevia({ rama, url, llave, llaveCde }) {
  const sin = falta => ({ url: SIN_BASE, llave: "", falta });
  if (esRamaDelCde(rama)) {
    if (!BASES.cde.ref) return sin("todavía no existe la base foreman-cde");
    const k = String(llaveCde || "").trim();
    return k ? { url: direccionDe("cde"), llave: k } : sin("falta la llave de foreman-cde");
  }
  if (cualBase(url) !== "admin") return sin("la dirección no es la de foreman-pruebas");
  const k = String(llave || "").trim();
  return k ? { url: direccionDe("admin"), llave: k } : sin("falta la llave de foreman-pruebas");
}
