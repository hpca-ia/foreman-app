import { supabase } from "../../lib/supabase";
import { anotarCambio } from "../../lib/cambiosDeTR";

// ANULAR EN VEZ DE BORRAR (migración 204).
//
// Hernán, 28/11/2026: «no veo por qué se debería borrar una carga». Un
// documento que sobra —el mismo papel dos veces— se anula: queda a la vista
// con su TR, dice quién lo anuló, cuándo y por qué, deja de sumar, y se puede
// volver a contar. Si se puede o no, lo decide `puedeAnularse` (queCambio.js).

const falta = e => /relation|column|does not exist|schema cache|constraint/i.test(e?.message || "");
export const SIN_MIGRACION_204 = "Falta correr la migración 204 en Supabase para anular documentos.";

/**
 * Anula un documento del control. La orden de compra que lo tenía enganchado
 * se suelta: vuelve a esperar su factura, con la misma TR.
 */
export async function anularFactura(factura, motivo, quien) {
  const porQue = String(motivo || "").trim();
  if (!porQue) return { error: "Escribí por qué se anula: es lo que va a leer quien lo encuentre después." };
  const { data, error } = await supabase.from("obra_facturas").update({
    anulada_at: new Date().toISOString(), anulada_por: quien?.id ?? null,
    anulada_nombre: quien?.name || null, anulada_motivo: porQue,
  }).eq("id", factura.id).select("id");
  if (error) return { error: /anulada/i.test(error.message) && falta(error) ? SIN_MIGRACION_204 : error.message };
  if (!data?.length) return { error: "La base no dejó anular este documento y no dijo por qué. Puede ser el permiso, o que ya no exista." };

  const { data: sueltas } = await supabase.from("compras_solicitudes")
    .update({ factura_id: null }).eq("factura_id", factura.id).select("id");
  const ordenes = (sueltas || []).map(s => `ODC${s.id}`);
  await anotarCambio({
    tr: factura.tr, facturaId: factura.id, tabla: "obra_facturas", filaId: factura.id, que: "Se anuló el documento",
    nota: [porQue, ordenes.length ? `${ordenes.join(", ")} vuelve a esperar su factura` : ""].filter(Boolean).join(" · "),
    antes: { total: factura.total, numero_factura: factura.numero_factura, razon_social: factura.razon_social }, quien,
  });
  return { ok: true, ordenes };
}

/** Vuelve a contar un documento anulado. La orden de compra no se engancha sola. */
export async function reactivarFactura(factura, quien) {
  const { data, error } = await supabase.from("obra_facturas").update({
    anulada_at: null, anulada_por: null, anulada_nombre: null, anulada_motivo: null,
  }).eq("id", factura.id).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "La base no dejó volver a contar este documento." };
  await anotarCambio({
    tr: factura.tr, facturaId: factura.id, tabla: "obra_facturas", filaId: factura.id, que: "Se volvió a contar el documento",
    nota: factura.anulada_motivo ? `Estaba anulado: ${factura.anulada_motivo}` : "", quien,
  });
  return { ok: true };
}

/**
 * Lo que se le pregunta a quien anula. Devuelve el motivo, o null si se
 * arrepintió.
 */
export function pedirMotivo(factura) {
  const quien = factura.razon_social || "proveedor";
  const cual = factura.numero_factura ? ` ${factura.numero_factura}` : "";
  const r = window.prompt(
    `Anular el documento${cual} de ${quien} por $${(Number(factura.total) || 0).toFixed(2)}.\n\n`
    + "No se borra: queda a la vista, tachado, con su TR, y deja de sumar en la obra. Se puede volver a contar.\n\n"
    + "¿Por qué se anula? (por ejemplo: «repetida de la TR52»)");
  if (r == null) return null;
  return r.trim();
}
