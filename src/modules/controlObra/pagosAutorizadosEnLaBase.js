import { supabase } from "../../lib/supabase";
import { anotarCambio } from "../../lib/cambiosDeTR";
import { anotar, cerrarElAvisoDePagoDeLaFactura } from "../compras/compras";
import { pasoEnteroAOficina } from "./cuentasProveedor.js";
import { loQuePasoAOficina } from "./pasoAOficina";
import {
  APROBADO, NO_APROBADO, POR_APROBAR, autorizadosDeLaFactura, tareasCumplidas,
  tituloDeLaTarea, notaAlPedir, notaAlResolver, plata,
} from "./pagosAutorizados.js";

// EL IR Y VENIR DE LOS PAGOS AUTORIZADOS (migración 216). Las cuentas están en
// pagosAutorizados.js; acá se lee, se escribe y se avisa.
//
// El aviso es una tarea, como en las compras: primero a quien da el visto,
// después a compras. Queda escrito en la historia de la TR de la factura.
//
// SI LA FACTURA VINO DE UNA ORDEN DE COMPRA, EL AVISO VA A ESA ORDEN (Hernán,
// 10/12/2026: «el anticipo pasado a compras, ¿dónde se lo ve?… ¿no va a
// ODC?»). Como el de un anticipo: es un aviso de compras —se sigue en Compras
// y al tocarlo abre la orden—, la orden lo dice en la lista y en su historial.
// Una factura cargada directo al control no tiene orden: su pago va en la
// lista de órdenes como una fila propia (Hernán, 10/12/2026: «fila en Órdenes
// de compra»), y su aviso también es de compras: abre esa fila.

export const SIN_216 = "Falta correr la migración 216 en Supabase para autorizar pagos de una factura.";

const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");
const sumaDe = pagos => (pagos || []).reduce((t, p) => t + (Number(p.monto) || 0), 0);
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

/**
 * La orden de compra de esa factura, si la tiene (y no está anulada). También
 * la que apunta al anticipo o a la proforma que esta factura reemplazó.
 */
export async function odcDeLaFactura(facturaId) {
  if (!facturaId) return null;
  const { data: papeles } = await supabase.from("obra_facturas").select("id").eq("facturada_con_id", facturaId);
  const ids = [Number(facturaId), ...(papeles || []).map(p => Number(p.id))];
  const { data } = await supabase.from("compras_solicitudes")
    .select("id,estado,lead_id,descripcion,urgente,tr,factura_id").in("factura_id", ids).order("id");
  return (data || []).find(o => o.estado !== "anulada") || null;
}

/**
 * @param odc   la orden de la factura, o null
 * @param paso  lo que el tablero de compras dice de esa tarea: «pendiente_aprobacion», «aprobada» o «requiere_info»
 */
async function tarea({ titulo, paraQuien, quien, leadId = null, nota = "", odc = null, paso = "aprobada" }) {
  if (!paraQuien) return null;
  const proyecto = Number(odc?.lead_id) > 0 ? odc.lead_id : leadId;
  const fila = {
    title: titulo, lead_id: Number(proyecto) > 0 ? Number(proyecto) : null, assignee_id: paraQuien,
    due_date: null, priority: odc?.urgente ? "urgente" : "media", status: "en-progreso", type: "Gestión",
    // «Gestión de compras» al principio: aun sin la 069 se lee como aviso de compras.
    notes: `Gestión de compras · ${odc?.descripcion ? `${odc.descripcion} · ` : ""}pago de una factura${nota ? `\n${nota}` : ""}`,
    created_by: quien?.id ?? null,
  };
  // Un aviso de compras: abre la orden o, si la factura no tiene, su fila en la lista.
  let { data } = await supabase.from("tasks").insert({ ...fila, type: "Compra", compra_id: odc?.id ?? null, compra_estado: paso }).select().single();
  if (!data) ({ data } = await supabase.from("tasks").insert(fila).select().single());
  // A uno mismo no se le manda un correo.
  if (data?.id && String(paraQuien) !== String(quien?.id)) {
    fetch("/api/aviso?de=tarea", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tareaId: data.id }),
    }).catch(() => {});
  }
  return data || null;
}

/** Una tarea de las de siempre, que se ve en Tareas. */
async function tareaComun({ titulo, paraQuien, quien, leadId = null, nota = "" }) {
  if (!paraQuien) return null;
  const { data } = await supabase.from("tasks").insert({
    title: titulo, lead_id: Number(leadId) > 0 ? Number(leadId) : null, assignee_id: paraQuien,
    due_date: null, priority: "media", status: "en-progreso", type: "Gestión",
    notes: `Proveedores · pago de una factura${nota ? `\n${nota}` : ""}`, created_by: quien?.id ?? null,
  }).select().single();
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

  const odc = await odcDeLaFactura(factura.id);
  const t = await tarea(aprobado
    ? { titulo: tituloDeLaTarea("Pagar", a, factura, odc), paraQuien: equipo.paraPagar, quien, leadId: equipo.leadId, nota: a.nota, odc, paso: "aprobada" }
    : { titulo: tituloDeLaTarea("Aprobar el pago de", a, factura, odc), paraQuien: equipo.paraAprobar, quien, leadId: equipo.leadId, nota: a.nota,
      odc, paso: "pendiente_aprobacion" });
  if (t?.id) await supabase.from("obra_pagos_autorizados").update({ tarea_id: t.id }).eq("id", fila.id);
  await anotarCambio({ tr: factura.tr ?? null, facturaId: factura.id, tabla: "obra_pagos_autorizados", filaId: fila.id,
    que: aprobado ? "Se autorizó un pago" : "Se pidió el visto para un pago", nota: notaAlPedir(a, { aprobado }), quien });
  if (odc) await anotar(odc.id, odc.estado, odc.estado, quien, notaAlPedir(a, { aprobado }));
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
  if (!data?.length) return { error: `El pago de ${plata(fila.monto)} ya se decidió desde otra pantalla: ahora se ve cómo quedó.` };
  await cerrarTarea(fila.tarea_id);
  const a = { monto: fila.monto };
  const odc = await odcDeLaFactura(factura.id);
  if (aprobar) {
    const t = await tarea({ titulo: tituloDeLaTarea("Pagar", a, factura, odc), paraQuien: equipo.paraPagar, quien, leadId: equipo.leadId,
      nota: fila.nota || "", odc, paso: "aprobada" });
    if (t?.id) await supabase.from("obra_pagos_autorizados").update({ tarea_id: t.id }).eq("id", fila.id);
  } else if (fila.pedido_por != null && String(fila.pedido_por) !== String(quien?.id)) {
    // Con orden, lo dice la orden. Sin orden no hay fila que lo diga: es una tarea de las de siempre, que se cierra a mano.
    if (odc) {
      await tarea({ titulo: tituloDeLaTarea("No se aprobó el pago de", a, factura, odc), paraQuien: fila.pedido_por, quien,
        leadId: equipo.leadId, nota: `No se aprobó: ${porque}`, odc, paso: "requiere_info" });
    } else {
      await tareaComun({ titulo: tituloDeLaTarea("No se aprobó el pago de", a, factura), paraQuien: fila.pedido_por, quien,
        leadId: equipo.leadId, nota: `No se aprobó: ${porque}` });
    }
  }
  await anotarCambio({ tr: factura.tr ?? null, facturaId: factura.id, tabla: "obra_pagos_autorizados", filaId: fila.id,
    que: aprobar ? "Se aprobó un pago" : "No se aprobó un pago", nota: notaAlResolver(a, { aprobado: aprobar, motivo: porque }), quien });
  if (odc) await anotar(odc.id, odc.estado, odc.estado, quien, notaAlResolver(a, { aprobado: aprobar, motivo: porque }));
  return { ok: true };
}

/**
 * Después de un pago, o de pasar la deuda a Oficina: las tareas de «Pagar…» que
 * ya se cumplieron se cierran solas. Si no, a compras le queda en el tablero algo que ya hizo.
 */
export async function cerrarAutorizadosPagados(facturaId) {
  // El aviso de pago de su orden de compra, si la tiene (compras/avisoDePago.js).
  await cerrarElAvisoDePagoDeLaFactura(facturaId);
  const { filas, pagos, sinTabla } = await autorizadosDeUnaFactura(facturaId);
  if (sinTabla || !filas.some(f => f.tarea_id != null && [POR_APROBAR, APROBADO].includes(f.estado))) return;
  const { data: factura } = await supabase.from("obra_facturas").select("id,total").eq("id", facturaId).maybeSingle();
  const enOficina = !!factura && pasoEnteroAOficina({ ...factura, a_oficina: (await loQuePasoAOficina([facturaId])).get(Number(facturaId)) || 0 }, sumaDe(pagos));
  for (const t of tareasCumplidas(autorizadosDeLaFactura({ filas, pagos, enOficina }))) {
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
  const [{ filas, pagos, sinTabla }, alla] = await Promise.all([autorizadosDeUnaFactura(facturaId), loQuePasoAOficina([facturaId])]);
  return { factura: { ...factura, a_oficina: alla.get(Number(facturaId)) || 0 }, filas, pagos, sinTabla };
}

const enTandas = async (ids, leer) => {
  const todos = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await leer(ids.slice(i, i + 200));
    if (error) return { error };
    todos.push(...(data || []));
  }
  return { data: todos };
};

/**
 * Lo que la lista de órdenes de compra necesita de los pagos autorizados que
 * siguen abiertos (esperan el visto o falta pagarlos):
 *   · porOrden  { [ordenId]: { filas, pagos } }: los de la factura de una orden
 *   · sinOrden  [{ factura, obra, filas, pagos }]: los de facturas cargadas
 *               directo al control, que van en la lista como una fila propia
 * Sin la 216, nada.
 */
export async function pagosAutorizadosParaCompras() {
  const nada = { porOrden: {}, sinOrden: [] };
  if (_sin216) return nada;
  const { data: filas, error } = await supabase.from("obra_pagos_autorizados")
    .select("id,factura_id,obra_id,monto,estado,nota,tarea_id,created_at,resuelto_at,pedido_por,pedido_nombre,resuelto_nombre")
    .in("estado", [POR_APROBAR, APROBADO]);
  if (error) { _sin216 = falta(error); return nada; }
  if (!filas?.length) return nada;
  const ids = [...new Set(filas.map(f => Number(f.factura_id)))];
  const [docs, papeles, pagos, alla] = await Promise.all([
    enTandas(ids, t => supabase.from("obra_facturas")
      .select("id,obra_id,tr,razon_social,numero_factura,detalle,total,clase,anulada_at").in("id", t)),
    enTandas(ids, t => supabase.from("obra_facturas").select("id,facturada_con_id").in("facturada_con_id", t)),
    enTandas(ids, t => supabase.from("obra_pagos").select("id,factura_id,monto,fecha,created_at").in("factura_id", t)),
    loQuePasoAOficina(ids),
  ]);
  // La factura de cada orden: la que tiene enganchada, o la que reemplazó a su anticipo o proforma.
  const facturaDe = new Map(ids.map(id => [id, id]));
  (papeles.data || []).forEach(p => facturaDe.set(Number(p.id), Number(p.facturada_con_id)));
  const ordenes = await enTandas([...facturaDe.keys()], t => supabase.from("compras_solicitudes")
    .select("id,estado,factura_id").in("factura_id", t).order("id"));
  const ordenDe = new Map();
  (ordenes.data || []).filter(o => o.estado !== "anulada").forEach(o => {
    const f = facturaDe.get(Number(o.factura_id));
    if (f != null && !ordenDe.has(f)) ordenDe.set(f, Number(o.id));
  });

  const docDe = new Map((docs.data || []).map(d => [Number(d.id), { ...d, a_oficina: alla.get(Number(d.id)) || 0 }]));
  const deLa = id => {
    const suyos = (pagos.data || []).filter(p => Number(p.factura_id) === id);
    return { filas: filas.filter(f => Number(f.factura_id) === id), pagos: suyos, enOficina: pasoEnteroAOficina(docDe.get(id), sumaDe(suyos)) };
  };
  const porOrden = {}, sueltas = [];
  ids.forEach(id => {
    const orden = ordenDe.get(id);
    if (orden == null) { sueltas.push(id); return; }
    const suyo = deLa(id);
    porOrden[orden] = porOrden[orden]
      ? { filas: [...porOrden[orden].filas, ...suyo.filas], pagos: [...porOrden[orden].pagos, ...suyo.pagos], enOficina: porOrden[orden].enOficina && suyo.enOficina }
      : suyo;
  });
  const obraIds = [...new Set(sueltas.map(id => docDe.get(id)?.obra_id).filter(x => x != null).map(Number))];
  const obras = obraIds.length ? await enTandas(obraIds, t => supabase.from("obras").select("id,nombre,lead_id").in("id", t)) : { data: [] };
  const obraDe = new Map((obras.data || []).map(o => [Number(o.id), o]));
  const sinOrden = sueltas.map(id => docDe.get(id)).filter(Boolean)
    .map(factura => ({ factura, obra: obraDe.get(Number(factura.obra_id)) || null, ...deLa(Number(factura.id)) }));
  return { porOrden, sinOrden };
}
