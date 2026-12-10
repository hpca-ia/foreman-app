import { supabase } from "../../lib/supabase";
import { anotarCambio } from "../../lib/cambiosDeTR";
import {
  APROBADO, NO_APROBADO, POR_APROBAR, autorizadosDeLaFactura, tareasCumplidas,
  tituloDeLaTarea, notaAlPedir, notaAlResolver, plata,
} from "./pagosAutorizados.js";

// EL IR Y VENIR DE LOS PAGOS AUTORIZADOS (migración 216). Las cuentas están en
// pagosAutorizados.js; acá se lee, se escribe y se avisa.
//
// El aviso es una tarea, como en las compras: primero a quien da el visto,
// después a compras. Queda escrito en la historia de la TR de la factura.

export const SIN_216 = "Falta correr la migración 216 en Supabase para autorizar pagos de una factura.";

const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");
// Sin la 216 se pregunta UNA vez por sesión: cada error de la base manda un
// aviso, y no puede salir uno por cada obra que se abre.
let _sin216 = false;

/** Los de una obra. @returns { filas, sinTabla } */
export async function autorizadosDeObra(obraId) {
  if (!obraId || _sin216) return { filas: [], sinTabla: _sin216 };
  const { data, error } = await supabase.from("obra_pagos_autorizados").select("*").eq("obra_id", obraId).order("created_at");
  if (error) { _sin216 = falta(error); return { filas: [], sinTabla: _sin216 }; }
  return { filas: data || [], sinTabla: false };
}

/** Los de una factura, con sus pagos. @returns { filas, pagos, sinTabla } */
export async function autorizadosDeUnaFactura(facturaId) {
  if (!facturaId || _sin216) return { filas: [], pagos: [], sinTabla: _sin216 };
  const [a, p] = await Promise.all([
    supabase.from("obra_pagos_autorizados").select("*").eq("factura_id", facturaId).order("created_at"),
    supabase.from("obra_pagos").select("id,factura_id,monto,created_at").eq("factura_id", facturaId),
  ]);
  if (a.error) { _sin216 = falta(a.error); return { filas: [], pagos: [], sinTabla: _sin216 }; }
  return { filas: a.data || [], pagos: p.data || [], sinTabla: false };
}

/**
 * Quién da el visto y quién paga, sacado del equipo. Solo las columnas que
 * hacen falta: nunca la fila entera de `usuarios`.
 */
export async function equipoParaPagos() {
  const { data } = await supabase.from("usuarios").select("id,nombre,rol").eq("activo", true);
  const gente = data || [];
  const director = gente.find(u => u.rol === "owner");
  const aprueba = gente.find(u => u.rol === "gerente")?.id || director?.id || null;
  return { paraAprobar: aprueba, paraPagar: gente.find(u => u.rol === "assistant")?.id || aprueba };
}

async function tarea({ titulo, paraQuien, quien, leadId = null, nota = "" }) {
  if (!paraQuien) return null;
  const { data } = await supabase.from("tasks").insert({
    title: titulo, lead_id: Number(leadId) > 0 ? Number(leadId) : null, assignee_id: paraQuien,
    due_date: null, priority: "media", status: "en-progreso", type: "Gestión",
    notes: `Proveedores · pago de una factura${nota ? `\n${nota}` : ""}`, created_by: quien?.id ?? null,
  }).select().single();
  // A uno mismo no se le manda un correo.
  if (data?.id && String(paraQuien) !== String(quien?.id)) {
    fetch("/api/aviso?de=tarea", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tareaId: data.id }),
    }).catch(() => {});
  }
  return data || null;
}

const cerrarTarea = id => (id ? supabase.from("tasks").update({ status: "listo" }).eq("id", id) : null);

/**
 * Autorizar (o pedir que se autorice) un pago de la factura.
 *
 * Si lo hace quien da el visto, nace aprobado y la tarea le llega a compras.
 * Si lo pide otra persona, espera el visto: la tarea va a quien aprueba.
 *
 * @param factura  la del control: { id, obra_id, tr, razon_social, numero_factura }
 * @param pedido   { monto, nota }
 * @param equipo   { aprueba, paraAprobar, paraPagar, leadId }
 * @returns { fila } o { error }
 */
export async function pedirPagoAutorizado(factura, pedido, quien, equipo = {}) {
  const a = { monto: Math.round(Number(pedido.monto) * 100) / 100, nota: String(pedido.nota || "").trim() };
  if (!(a.monto > 0)) return { error: "Escribí cuánto se autoriza pagar." };
  const aprobado = !!equipo.aprueba;
  if (!aprobado && !equipo.paraAprobar) return { error: "No hay a quién pedirle el visto: falta un gerente o el Director en el equipo." };
  const ahora = new Date().toISOString();
  const { data: fila, error } = await supabase.from("obra_pagos_autorizados").insert({
    factura_id: factura.id, obra_id: factura.obra_id ?? null, monto: a.monto, nota: a.nota || null,
    estado: aprobado ? APROBADO : POR_APROBAR,
    pedido_por: quien?.id ?? null, pedido_nombre: quien?.name || null,
    ...(aprobado ? { resuelto_por: quien?.id ?? null, resuelto_nombre: quien?.name || null, resuelto_at: ahora } : {}),
  }).select().single();
  if (error) return { error: falta(error) ? SIN_216 : error.message };

  const t = await tarea(aprobado
    ? { titulo: tituloDeLaTarea("Pagar", a, factura), paraQuien: equipo.paraPagar, quien, leadId: equipo.leadId, nota: a.nota }
    : { titulo: tituloDeLaTarea("Aprobar el pago de", a, factura), paraQuien: equipo.paraAprobar, quien, leadId: equipo.leadId, nota: a.nota });
  if (t?.id) await supabase.from("obra_pagos_autorizados").update({ tarea_id: t.id }).eq("id", fila.id);
  await anotarCambio({ tr: factura.tr ?? null, facturaId: factura.id, tabla: "obra_pagos_autorizados", filaId: fila.id,
    que: aprobado ? "Se autorizó un pago" : "Se pidió el visto para un pago", nota: notaAlPedir(a, { aprobado }), quien });
  return { fila: { ...fila, tarea_id: t?.id ?? null } };
}

/**
 * El visto: sí o no. Con el sí, la tarea le llega a compras; con el no, a quien lo pidió.
 *
 * @returns { ok } o { error }
 */
export async function resolverPagoAutorizado(factura, fila, { aprobar, motivo = "" }, quien, equipo = {}) {
  const porque = String(motivo || "").trim();
  if (!aprobar && !porque) return { error: "Para no aprobarlo hay que decir por qué." };
  // Solo si sigue esperando: desde otra pantalla ya pudo decidirse.
  const { data, error } = await supabase.from("obra_pagos_autorizados").update({
    estado: aprobar ? APROBADO : NO_APROBADO, resuelto_por: quien?.id ?? null, resuelto_nombre: quien?.name || null,
    resuelto_at: new Date().toISOString(), resuelto_nota: porque || null, tarea_id: null,
  }).eq("id", fila.id).eq("estado", POR_APROBAR).select("id");
  if (error) return { error: falta(error) ? SIN_216 : error.message };
  if (!data?.length) return { error: `El pago de ${plata(fila.monto)} ya se decidió desde otra pantalla. Volvé a abrir Proveedores.` };
  await cerrarTarea(fila.tarea_id);
  const a = { monto: fila.monto };
  if (aprobar) {
    const t = await tarea({ titulo: tituloDeLaTarea("Pagar", a, factura), paraQuien: equipo.paraPagar, quien, leadId: equipo.leadId, nota: fila.nota || "" });
    if (t?.id) await supabase.from("obra_pagos_autorizados").update({ tarea_id: t.id }).eq("id", fila.id);
  } else if (fila.pedido_por != null && String(fila.pedido_por) !== String(quien?.id)) {
    await tarea({ titulo: tituloDeLaTarea("No se aprobó el pago de", a, factura), paraQuien: fila.pedido_por, quien,
      leadId: equipo.leadId, nota: `No se aprobó: ${porque}` });
  }
  await anotarCambio({ tr: factura.tr ?? null, facturaId: factura.id, tabla: "obra_pagos_autorizados", filaId: fila.id,
    que: aprobar ? "Se aprobó un pago" : "No se aprobó un pago", nota: notaAlResolver(a, { aprobado: aprobar, motivo: porque }), quien });
  return { ok: true };
}

/**
 * Después de un pago: las tareas de «Pagar…» que ya se cumplieron se cierran
 * solas. Si no, a compras le queda en el tablero algo que ya hizo.
 */
export async function cerrarAutorizadosPagados(facturaId) {
  const { filas, pagos, sinTabla } = await autorizadosDeUnaFactura(facturaId);
  if (sinTabla || !filas.some(f => f.tarea_id != null && f.estado === APROBADO)) return;
  for (const t of tareasCumplidas(autorizadosDeLaFactura({ filas, pagos }))) {
    await cerrarTarea(t.tarea_id);
    await supabase.from("obra_pagos_autorizados").update({ tarea_id: null }).eq("id", t.id);
  }
}

/**
 * La factura de una orden de compra, para autorizarle un pago desde la orden:
 * lo justo para nombrarla y sacar su saldo.
 *
 * @returns { factura, filas, pagos, sinTabla } o null si no está en el control
 */
export async function facturaParaAutorizar(facturaId) {
  if (!facturaId) return null;
  const { data: factura, error } = await supabase.from("obra_facturas")
    .select("id,obra_id,tr,razon_social,numero_factura,detalle,total,clase,anulada_at").eq("id", facturaId).maybeSingle();
  if (error || !factura || factura.anulada_at) return null;
  const { filas, pagos, sinTabla } = await autorizadosDeUnaFactura(facturaId);
  return { factura, filas, pagos, sinTabla };
}
