// ¿ESTA CONEXIÓN ES LA DE LA BASE DEL CDE, Y NINGUNA OTRA?
//
// Lo usa `npm run cde-en-pruebas` (migrar.mjs --solo-pruebas), que corre las
// migraciones del CDE —de la 500 en adelante—. Esas migraciones van SOLO a
// foreman-cde: no a producción, y tampoco a foreman-pruebas, que es la base de
// pruebas de ADMIN (Hernán, 1/12/2026: «quiero que los dos trabajen en
// paralelo, de forma independiente»).
//
// Los identificadores salen de scripts/bases.sh, que es de donde los toman los
// demás comandos: acá no hay ninguno escrito.
//
// SI ALGO NO SE PUEDE COMPROBAR, LA RESPUESTA ES NO. Sin bases.sh, sin el
// identificador del CDE o con una conexión que no se entiende, no se escribe.

/** El identificador `REF_ALGO="…"` de bases.sh, o "" si no está. */
export function refDe(nombre, bases) {
  return (String(bases || "").match(new RegExp(`^${nombre}="([a-z0-9]{15,30})"\\s*$`, "m")) || [])[1] || "";
}

/**
 * @param url    la conexión (postgresql://postgres.IDENTIFICADOR:clave@…)
 * @param bases  el texto de scripts/bases.sh
 * @returns "" si es la del CDE, o por qué no
 */
export function porQueNoEsLaDelCde(url, bases) {
  const cde = refDe("REF_CDE", bases);
  if (!cde) return "No encuentro el identificador de la base del CDE (REF_CDE) en scripts/bases.sh. No hago nada.";
  const conexion = String(url || "");
  // Las otras dos, por nombre: aunque el identificador del CDE apareciera en otra parte de la conexión.
  if (refDe("REF_PRODUCCION", bases) && conexion.includes(refDe("REF_PRODUCCION", bases))) return "Esta conexión es la de PRODUCCIÓN. Las migraciones del CDE no van ahí. No hago nada.";
  if (refDe("REF_ADMIN", bases) && conexion.includes(refDe("REF_ADMIN", bases))) return "Esta conexión es la de foreman-pruebas, la base de pruebas de ADMIN. Las migraciones del CDE van a foreman-cde. No hago nada.";
  // El identificador va en el usuario de la conexión, o en la dirección del proyecto.
  if (!conexion.includes(`postgres.${cde}:`) && !conexion.includes(`@db.${cde}.supabase.co`)) return "Esta conexión no es la de la base del CDE (foreman-cde). No hago nada.";
  return "";
}
