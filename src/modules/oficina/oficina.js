import { supabase } from "../../lib/supabase";
import { cargarContrapartes } from "../controlObra/fondos";

// Lo de la oficina, en la base (migración 219). Lo que se ve acá lo decide la
// base con el permiso «oficina.ver»: sin él, las cuentas, los movimientos y los
// préstamos entre la central y una persona vuelven vacíos.

const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");

/**
 * Todo lo que muestra el módulo.
 * @returns { prestamos, devoluciones, cuentas, movimientos, proyectos, personas, sinTabla, error }
 */
export async function cargarOficina() {
  const vacio = { prestamos: [], devoluciones: [], cuentas: [], movimientos: [], proyectos: [], personas: [], sinTabla: false, error: null };
  const r = await Promise.all([
    supabase.from("prestamos").select("*"),
    supabase.from("prestamo_devoluciones").select("*"),
    supabase.from("oficina_cuentas").select("*").order("id"),
    supabase.from("oficina_movimientos").select("*").order("fecha", { ascending: false }).order("id", { ascending: false }),
  ]);
  const mal = r.find(x => x.error)?.error;
  if (mal) return { ...vacio, sinTabla: falta(mal), error: falta(mal) ? null : mal.message };
  const [prestamos, devoluciones, cuentas, movimientos] = r.map(x => x.data || []);
  const { proyectos, personas } = await cargarContrapartes(prestamos.flatMap(p => [p.presta_lead_id, p.recibe_lead_id]));
  return { ...vacio, prestamos, devoluciones, cuentas, movimientos, proyectos, personas };
}

async function guardarEn(tabla, fila, id, quien) {
  const { error } = id
    ? await supabase.from(tabla).update(fila).eq("id", id)
    : await supabase.from(tabla).insert({ ...fila, creado_por: quien?.id ?? null, creado_nombre: quien?.name || null });
  return error ? error.message : null;
}

export const guardarCuenta = (fila, id, quien) => guardarEn("oficina_cuentas", fila, id, quien);
export const guardarMovimiento = (fila, id, quien) => guardarEn("oficina_movimientos", fila, id, quien);

export async function borrarMovimiento(id) {
  const { error } = await supabase.from("oficina_movimientos").delete().eq("id", id);
  return error ? error.message : null;
}
