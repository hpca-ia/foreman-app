import { supabase } from "../../lib/supabase";

// LO QUE SE LES DEBE A LOS PROVEEDORES, DE LA BASE.
//
// Hernán, 15/12/2026: «Un solo cálculo central en SQL o backend, con tipos
// numéricos exactos, usado por todas las pantallas». La cuenta la hace
// deuda_con_proveedores (migración 225), orden por orden y papel por papel;
// las pantallas la piden por acá y la juntan con deudaPorProveedor.js. Ninguna
// la vuelve a hacer por su lado.
//
// Si la 225 todavía no corrió, se dice y cada pantalla sigue con lo de antes.

export const FALTA_225 = "Falta correr la migración 225 en la base: sin ella no se puede calcular lo que se debe a los proveedores.";

const esFalta225 = e => /deuda_con_proveedores|does not exist|schema cache|PGRST202|42883/i.test(`${e?.message || ""} ${e?.code || ""}`);

/**
 * Las filas de deuda_con_proveedores de esas obras.
 * @returns { filas, falta225, error } — error es el texto para mostrar, o ""
 */
export async function deudaDeLaBase(obraIds = []) {
  const ids = [...new Set((obraIds || []).map(Number).filter(x => x > 0))];
  if (!ids.length) return { filas: [], falta225: false, error: "" };
  const { data, error } = await supabase.rpc("deuda_con_proveedores", { p_obras: ids });
  if (error) {
    const falta225 = esFalta225(error);
    return { filas: [], falta225, error: falta225 ? FALTA_225 : `No se pudo calcular lo que se debe: ${error.message || error}` };
  }
  // La función devuelve siempre una lista; otra cosa es que contestó otra cosa.
  if (!Array.isArray(data)) return { filas: [], falta225: false, error: "La base no devolvió la lista de lo que se debe." };
  return { filas: data, falta225: false, error: "" };
}

/** Lo de todas las obras de un proyecto: la caja y las órdenes son del proyecto. */
export async function deudaDelProyecto(leadId) {
  if (leadId == null) return { filas: [], falta225: false, error: "" };
  const { data: obras, error } = await supabase.from("obras").select("id").eq("lead_id", leadId);
  if (error) return { filas: [], falta225: false, error: `No se pudo calcular lo que se debe: ${error.message}` };
  return deudaDeLaBase((obras || []).map(o => o.id));
}

/**
 * La fila de UNA orden de compra, para su ventana: lo que se le debe al
 * proveedor por ella, con factura y sin factura. null si no se pudo.
 */
export async function deudaDeLaOrden(solicitud) {
  if (!solicitud?.id || solicitud.lead_id == null) return null;
  const { filas, error } = await deudaDelProyecto(solicitud.lead_id);
  if (error) return null;
  return filas.find(f => f.tipo === "orden" && Number(f.solicitud_id) === Number(solicitud.id)) || null;
}
