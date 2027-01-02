// LOS ENLACES DEL CDE, SIN LOS QUE SON SOLO DE LIQUIDACIONES (migración 531)
//
// Hernán, 31/12/2026: «hay porveedores que oslo deberina poder ingresar a
// liquidaciones y no al resto del cde, me explico? Al CDE pueden entrar
// clientes. El ingreso a liquidaciones deberia ser unico».
//
// `documento_accesos` guarda las dos clases de enlace. Todo lo del CDE
// (Documentos → Externos, los envíos, las consultas, los materiales y el punch
// list) lista SOLO los del CDE: a un enlace solo de Liquidaciones no se le
// elige un documento, no se le pregunta nada y no se le manda una lista. Los de
// Liquidaciones se manejan en el contrato («Enlace del Externo»).
//
// En una base sin la 531 esa columna no existe y la base contesta 42703: ahí
// se lee como antes, que da lo mismo, porque sin la 531 no hay enlaces de la
// otra clase. Si falla por cualquier otra cosa, el error sale tal cual.
//
// No trae nada de afuera: recibe la consulta ya empezada, para poder probarlo.

/** ¿La base contestó que esa columna no existe? */
export const sinLaColumna = error => error?.code === "42703";

/**
 * Los enlaces del CDE de una consulta a `documento_accesos`.
 * @param armar  recibe `soloDelCde` y devuelve la consulta armada. El filtro va antes de ordenar:
 *               soloDelCde => soloDelCde(supabase.from("documento_accesos").select(…).eq("lead_id", id)).order("nombre")
 * @returns lo que devuelve la consulta: { data, error }
 */
export async function losEnlacesDelCde(armar) {
  const con = await armar(consulta => consulta.eq("solo_liquidaciones", false));
  if (!sinLaColumna(con?.error)) return con;
  return armar(consulta => consulta);
}
