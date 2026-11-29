import { supabase } from "./supabase";

// LA HISTORIA DE LOS CAMBIOS DE UNA TR (migración 204): anotar y leer.
//
// Anotar nunca frena lo que se estaba haciendo: si la 204 no corrió, o la base
// no contesta, el cambio se guarda igual y la historia queda sin ese renglón.
// Perder una corrección por no poder contarla sería peor.

const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");

/** La TR de una factura del control, cuando la pantalla no la tiene a mano. */
async function trDeFactura(facturaId) {
  if (!facturaId) return null;
  const { data, error } = await supabase.from("obra_facturas").select("tr").eq("id", facturaId).maybeSingle();
  return error ? null : data?.tr ?? null;
}

/**
 * @param tr         la transacción; si falta y hay `facturaId`, se busca
 * @param tabla      de qué fila se habla: obra_facturas, obra_pagos, cajas_gastos…
 * @param filaId     su id
 * @param que        qué pasó, para leer: «Se corrigió el documento»
 * @param nota       el detalle: «total: de $100,00 a $120,00»
 * @param antes, despues  los valores, por si hay que mirarlos enteros
 * @param quien      { id, name }
 */
export async function anotarCambio({ tr = null, facturaId = null, tabla, filaId = null, que, nota = "", antes = null, despues = null, quien = null }) {
  try {
    const numero = tr ?? await trDeFactura(facturaId);
    const { error } = await supabase.from("tr_cambios").insert({
      tr: numero ?? null, tabla, fila_id: filaId ?? null, que, nota: nota || null, antes, despues,
      usuario_id: quien?.id ?? null, usuario_nombre: quien?.name || null,
    });
    return error ? { error: falta(error) ? "sin la 204" : error.message } : { ok: true };
  } catch (e) {
    return { error: e?.message || "no se pudo anotar" };
  }
}

/** Los cambios de una TR, del más viejo al más nuevo. Sin la 204, ninguno. */
export async function cambiosDeTR(tr) {
  if (!(Number(tr) > 0)) return [];
  const { data, error } = await supabase.from("tr_cambios").select("*").eq("tr", Number(tr)).order("created_at");
  return error ? [] : data || [];
}
