// LA FECHA DUDOSA, CORREGIDA EN LA BASE (Hernán, 15/12/2026: «pon eso en
// Alertas para arreglo»). Lo que se decide está en fechaDudosa.js.

import { supabase } from "../../lib/supabase";
import { anotarCambio } from "../../lib/cambiosDeTR";
import { enLetras, alCorregirLaFecha, alDecirQueEstaBien } from "./fechaDudosa.js";

const FALTA_LA_228 = "Falta la migración 228 en esta base: avisale a Claude.";
const porLaBase = e => (/fecha_revisada|column|schema cache/i.test(e?.message || "") ? FALTA_LA_228 : e?.message || "No se pudo guardar.");

/**
 * «Sí, es el …»: la fecha del documento pasa a ser la que dice el papel. El
 * gasto de caja chica del que salió se corrige igual, para que la caja y el
 * control digan el mismo día; solo si todavía tiene la fecha vieja.
 */
export async function corregirLaFecha(doc, seria, quien) {
  if (!seria) return { error: "No hay una fecha para poner: se abre el documento y se corrige a mano." };
  const cambio = alCorregirLaFecha(seria, quien);
  const { error } = await supabase.from("obra_facturas").update(cambio).eq("id", doc.id);
  if (error) return { error: porLaBase(error) };
  const viejo = String(doc.fecha || "").slice(0, 10);
  const { error: eCaja } = await supabase.from("cajas_gastos").update({ fecha: seria })
    .eq("obra_factura_id", doc.id).eq("fecha", viejo);
  await anotarCambio({ tr: doc.tr ?? null, facturaId: doc.id, tabla: "obra_facturas", filaId: doc.id,
    que: "Fecha corregida",
    nota: `Decía ${enLetras(viejo)}; el papel es del ${enLetras(seria)}.${eCaja ? " El gasto de caja chica no se pudo corregir: se corrige en la caja." : ""}`,
    antes: { fecha: viejo }, despues: { fecha: seria }, quien });
  return eCaja ? { ok: true, aviso: "La fecha del control quedó corregida, pero la del gasto de caja chica no: se corrige en la caja." } : { ok: true };
}

/** «No, está bien»: no vuelve a avisar. */
export async function laFechaEstaBien(doc, quien) {
  const cambio = alDecirQueEstaBien(quien);
  const { error } = await supabase.from("obra_facturas").update(cambio).eq("id", doc.id);
  if (error) return { error: porLaBase(error) };
  await anotarCambio({ tr: doc.tr ?? null, facturaId: doc.id, tabla: "obra_facturas", filaId: doc.id,
    que: "La fecha está bien", nota: `${enLetras(doc.fecha)}: la revisó y está bien.`, antes: null, despues: cambio, quien });
  return { ok: true };
}
