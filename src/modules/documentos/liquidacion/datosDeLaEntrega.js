// LA PLANILLA QUE LLENÓ EL PROVEEDOR, VISTA POR EL EQUIPO: LO QUE SE LEE Y SE GUARDA (CDE)
//
// En qué está la planilla que un proveedor llena por su enlace se guarda en
// `liq_planilla_entregas` (migración 530): llenando, entregada o devuelta. La
// lee quien ve Liquidaciones, con las columnas por nombre. No se escribe a
// mano: devolverla lo hace la función de la base, que comprueba el permiso,
// cierra la tarea de revisarla y lo deja en el historial con quien la devolvió.

import { supabase } from "../../../lib/supabase";

/** En qué está esa planilla, o null si ningún proveedor la tocó. En una base sin la 530 la tabla no está: también null. */
export async function entregaDe(planillaId) {
  const { data, error } = await supabase.from("liq_planilla_entregas")
    .select("planilla_id,estado,externo_nombre,empezada_por_el,entregada_at,devuelta_at,devuelta_texto,devuelta_nombre")
    .eq("planilla_id", planillaId).maybeSingle();
  return error ? null : data || null;
}

/** Devolverle la planilla al proveedor, con lo que tiene que corregir. @returns { entrega } o { error } */
export async function devolverAlProveedor(planillaId, texto) {
  const { data, error } = await supabase.rpc("liq_externo_devolver", { p_planilla: planillaId, p_texto: texto });
  if (error) return { error: error.message || "No se pudo devolver. Probá de nuevo." };
  return { entrega: data || null };
}
