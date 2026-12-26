// «Revisar la TR» y la base: lo que la pantalla necesita y no trae Alertas, y
// el guardado de un reparto. La cuenta está en cuentaDeRevisarTR.js.

import { supabase } from "../../lib/supabase";
import { anotarCambio } from "../../lib/cambiosDeTR";

const unicos = xs => [...new Set((xs || []).filter(x => x != null).map(Number))];
const TANDA = 150;
async function enTandas(tabla, columnas, campo, ids) {
  const salida = [];
  for (let i = 0; i < ids.length; i += TANDA) {
    const { data, error } = await supabase.from(tabla).select(columnas).in(campo, ids.slice(i, i + TANDA));
    if (error) return { error };
    salida.push(...(data || []));
  }
  return { data: salida };
}

/**
 * Los renglones de la obra (con su destino, desde la 239), sus órdenes de
 * cambio con sus adiciones, y de las órdenes de compra con factura, sus
 * renglones con destino y sus papeles.
 *
 * @param solicitudes  las órdenes de compra de la obra (las tiene Alertas)
 */
export async function datosParaRevisar({ obra, solicitudes = [] } = {}) {
  const conFactura = unicos((solicitudes || []).filter(s => s.factura_id != null).map(s => s.id));
  const [rs, os, its, ads] = await Promise.all([
    // Con «*»: la columna del destino existe recién con la 239, y sin ella se lee igual.
    supabase.from("obra_factura_items").select("*").eq("obra_id", obra.id).order("factura_id").order("orden"),
    supabase.from("ordenes_cambio").select("id,codigo,numero,titulo,estado,anulada,reemplazada_at,revision_de").eq("obra_id", obra.id),
    enTandas("compras_items", "id,solicitud_id,adjunto_id,orden,item,descripcion,cantidad,unidad,monto,obra_rubro_id,obra_actividad_id,capitulo", "solicitud_id", conFactura),
    enTandas("compras_adjuntos", "id,solicitud_id,tipo,es_factura,papel_es", "solicitud_id", conFactura),
  ]);
  const error = rs.error || os.error || its.error || ads.error;
  if (error) return { error: "No se pudo traer lo de las TR: " + error.message };
  const ordenesOC = os.data || [];
  let lineasOC = [];
  if (ordenesOC.length) {
    const ls = await supabase.from("orden_cambio_lineas")
      .select("id,orden_id,tipo,item,descripcion,unidad,cantidad,precio_unitario,orden").in("orden_id", ordenesOC.map(o => o.id));
    if (ls.error) return { error: "No se pudo traer las órdenes de cambio: " + ls.error.message };
    lineasOC = ls.data || [];
  }
  return { renglones: rs.data || [], ordenesOC, lineasOC, comprasItems: its.data || [], adjuntos: ads.data || [] };
}

/**
 * EL DOCUMENTO OTRA VEZ, después de subirle un papel desde «Revisar la TR»
 * (Hernán, 26/12/2026): la factura que llegó cambia el documento, sus rubros y
 * sus renglones. Se lee lo de una sola factura, no la obra entera.
 *
 * @returns { factura, asignaciones, renglones } o { error }
 */
export async function volverALeerLaFactura(facturaId) {
  const [f, a, r] = await Promise.all([
    supabase.from("obra_facturas").select("*").eq("id", facturaId).maybeSingle(),
    supabase.from("obra_asignaciones").select("*").eq("factura_id", facturaId),
    supabase.from("obra_factura_items").select("*").eq("factura_id", facturaId).order("orden"),
  ]);
  const error = f.error || a.error || r.error;
  if (error || !f.data) return { error: `No pude volver a leer el documento${error ? `: ${error.message}` : ""}. Cerrá y volvé a abrir para verlo.` };
  return { factura: f.data, asignaciones: a.data || [], renglones: r.data || [] };
}

/** Los renglones de una factura, después de que NOVA los leyó. */
export async function renglonesDeLaFactura(facturaId) {
  const { data, error } = await supabase.from("obra_factura_items").select("*").eq("factura_id", facturaId).order("orden");
  return error ? { error: "No se pudieron traer los renglones: " + error.message } : { renglones: data || [] };
}

/**
 * GUARDAR UN REPARTO, sin perder el de antes si algo falla: primero entra lo
 * nuevo y después se va lo viejo. Si lo viejo no se puede sacar, se saca lo
 * nuevo, y queda como estaba.
 *
 * Después, el destino de cada renglón y la huella. Si eso falla —la 239 sin
 * correr— lo asignado ya quedó, y se avisa.
 *
 * @param guardar  lo de loQueSeGuarda: { filas, renglones, huella }
 * @param antes    las asignaciones de la factura que se reemplazan
 * @param texto    { antes, despues } la asignación en palabras, para la huella del cambio
 * @returns { error } o { asignaciones, renglones: bool, huella: bool, aviso }
 */
export async function guardarElReparto({ factura, guardar, antes = [], texto = null, quien = null }) {
  let nuevas = [];
  if (guardar.filas.length) {
    const { data, error } = await supabase.from("obra_asignaciones").insert(guardar.filas).select("*");
    if (error) return { error: "No se guardó: " + error.message };
    // Un insert que la base no deja pasar vuelve sin error y sin filas.
    if (!data?.length) return { error: "La base no dejó grabar la asignación." };
    nuevas = data;
  }
  const viejas = (antes || []).map(a => a.id).filter(id => id != null);
  if (viejas.length) {
    const { error } = await supabase.from("obra_asignaciones").delete().in("id", viejas);
    if (error) {
      if (nuevas.length) await supabase.from("obra_asignaciones").delete().in("id", nuevas.map(a => a.id));
      return { error: "No se pudo cambiar la asignación: " + error.message };
    }
  }

  let renglones = false, huella = false;
  const faltaLa239 = "Lo asignado se guardó, pero no a dónde va cada renglón: falta correr la migración 239.";
  if (guardar.renglones) {
    const grupos = new Map();
    guardar.renglones.forEach(r => { const k = r.destino || ""; grupos.set(k, [...(grupos.get(k) || []), r.id]); });
    renglones = true;
    for (const [k, ids] of grupos) {
      const { error } = await supabase.from("obra_factura_items").update({ destino: k || null }).in("id", ids);
      if (error) { renglones = false; break; }
    }
    if (!renglones) return { asignaciones: nuevas, renglones, huella, aviso: faltaLa239 };
  }
  const { error: eH } = await supabase.from("obra_facturas").update({ renglones_asignados: guardar.huella }).eq("id", factura.id);
  huella = !eH;

  // LA HUELLA DEL CAMBIO (Hernán, 28/11/2026): qué se cambió, de qué a qué, y quién.
  if (texto && texto.antes !== texto.despues) {
    await anotarCambio({ tr: factura.tr, facturaId: factura.id, tabla: "obra_asignaciones", filaId: factura.id,
      que: "Se cambió la asignación a rubros", nota: `de ${texto.antes} a ${texto.despues} · en «Revisar la TR»`, quien });
  }
  return { asignaciones: nuevas, renglones, huella, aviso: !huella && guardar.renglones ? faltaLa239 : "" };
}

/**
 * EL ✓ DE «REVISADA, ESTÁ BIEN ASÍ» (Hernán, 26/12/2026), o quitárselo.
 * `huella` es cómo está hoy (huellaDeRevision): si después cambia, el ✓ se va solo.
 *
 * @returns { error } o { fila: { revisada_at, revisada_por, revisada_huella } }
 */
export async function marcarRevisada({ factura, huella = null, quien = null, quitar = false }) {
  const fila = quitar
    ? { revisada_at: null, revisada_por: null, revisada_huella: null }
    : { revisada_at: new Date().toISOString(), revisada_por: quien?.name || null, revisada_huella: huella };
  const { data, error } = await supabase.from("obra_facturas").update(fila).eq("id", factura.id).select("id");
  if (error) {
    return { error: /revisada_/.test(error.message || "") ? "El ✓ no se guardó: falta correr la migración 240." : "El ✓ no se guardó: " + error.message };
  }
  // Un update que la base no deja pasar vuelve sin error y sin filas.
  if (!data?.length) return { error: "La base no dejó guardar el ✓." };
  await anotarCambio({ tr: factura.tr, facturaId: factura.id, tabla: "obra_facturas", filaId: factura.id,
    que: quitar ? "Se le quitó el ✓ de revisada" : "Se marcó como revisada", nota: "en «Revisar la TR»", quien });
  return { fila };
}

/** Los renglones de estos documentos, para ver si su ✓ sigue valiendo. Si la base no contesta, ninguno. */
export async function renglonesDeLasFacturas(ids = []) {
  const r = await enTandas("obra_factura_items", "*", "factura_id", unicos(ids));
  return r.error ? [] : r.data;
}
