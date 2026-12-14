import { supabase } from "../../lib/supabase";
import { nucleo } from "../../lib/proveedores";
import { anotar } from "./compras";
import { paraGuardar, hayDatos, sonIguales, delMismoProveedor } from "./transferencia.js";

// Los datos para transferirle al proveedor, en la base (migración 220), y el
// pedido al servidor de que le mande el comprobante. Las reglas, en
// transferencia.js.

const falta = e => /relation|does not exist|schema cache|could not find/i.test(e?.message || "");
export const SIN_MIGRACION_220 = "Falta correr la migración 220 en Supabase para guardar los datos de la transferencia.";

/** ¿La base ya los tiene? Sin la 220 la orden se ve como siempre. */
export async function hayTransferencias() {
  const { error } = await supabase.from("compras_transferencias").select("solicitud_id").limit(1);
  return !error;
}

/** @returns { fila, avisos } */
export async function transferenciaDe(solicitudId) {
  const [{ data: fila, error }, { data: avisos }] = await Promise.all([
    supabase.from("compras_transferencias").select("*").eq("solicitud_id", solicitudId).maybeSingle(),
    supabase.from("compras_avisos_de_pago").select("*").eq("solicitud_id", solicitudId).order("created_at", { ascending: false }),
  ]);
  return { fila: error ? null : fila || null, avisos: avisos || [], error: error ? error.message : null };
}

/**
 * Guardarlos. En el historial queda quién los puso o los cambió —cambiarle la
 * cuenta a un proveedor es justo lo que después se pregunta—, sin escribir los
 * números: el historial lo lee todo el equipo.
 */
export async function guardarTransferencia(solicitud, datos, antes, quien) {
  if (sonIguales(datos, antes)) return { fila: antes || null };
  const fila = {
    solicitud_id: solicitud.id, ...paraGuardar(datos),
    actualizado_por: quien?.id ?? null, actualizado_nombre: quien?.name || null, updated_at: new Date().toISOString(),
  };
  const { data, error } = await supabase.from("compras_transferencias").upsert(fila, { onConflict: "solicitud_id" }).select().single();
  if (error) return { error: falta(error) ? SIN_MIGRACION_220 : error.message };
  const a = paraGuardar(antes || {}), b = paraGuardar(datos);
  const que = !hayDatos(antes) ? "Cargó los datos para la transferencia"
    : !hayDatos(datos) ? "Borró los datos para la transferencia"
    : a.cuenta !== b.cuenta || a.banco !== b.banco || a.identificacion !== b.identificacion ? "Cambió la cuenta para la transferencia"
    : "Cambió el contacto o el correo del proveedor";
  await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien, que);
  return { fila: data || fila };
}

/** Los de la última orden de ese proveedor, para ofrecerlos. Si no se puede leer, nada. */
export async function buscarLosDelProveedor({ proveedor, ruc, excepto }) {
  if (!String(proveedor || "").trim() && !String(ruc || "").trim()) return null;
  const { data: filas, error } = await supabase.from("compras_transferencias").select("*").order("updated_at", { ascending: false }).limit(300);
  if (error || !filas?.length) return null;
  const { data: ordenes } = await supabase.from("compras_solicitudes").select("id,proveedor").in("id", filas.map(f => f.solicitud_id));
  return delMismoProveedor({ filas, ordenes: ordenes || [], proveedor, ruc, excepto, nucleo });
}

/**
 * Que FOREMAN le mande este comprobante al proveedor. A qué correo va y qué
 * papel lleva lo resuelve el servidor leyendo la base: de acá sale solo cuál.
 *
 * Va adentro de su expediente —su cotización, lo aprobado y el comprobante
 * (Hernán, 14/12/2026)—. Si no se puede armar, va el comprobante solo.
 *
 * @param cual { adjuntoId } un comprobante de la orden · { pagoId } uno del control
 */
export async function avisarAlProveedor(cual) {
  const { expedienteDelPago } = await import("./expedienteDelProveedorEnLaBase.js");
  const expediente = await expedienteDelPago(cual);
  return pedirElCorreo({ ...cual, ...(expediente ? { expediente } : {}) });
}

/** Mandarle la orden aprobada para que despache, con lo que ya se le haya pagado. */
export async function mandarParaDespacho(solicitudId) {
  const { prepararExpedienteDelProveedor } = await import("./expedienteDelProveedorEnLaBase.js");
  const r = await prepararExpedienteDelProveedor(solicitudId);
  if (r.error) return { ok: false, despacho: true, error: r.error };
  const enviado = await pedirElCorreo({ solicitudId, expediente: r.ruta });
  return { ...enviado, despacho: true };
}

async function pedirElCorreo(cual) {
  try {
    const r = await fetch("/api/aviso?de=pago", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cual),
    });
    const datos = await r.json().catch(() => ({}));
    return r.ok || datos?.sinPermiso ? datos : { ok: false, error: datos?.error || `el servidor respondió ${r.status}` };
  } catch {
    return { ok: false, error: "no hay conexión" };
  }
}
