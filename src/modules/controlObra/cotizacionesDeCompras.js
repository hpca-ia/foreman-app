import { supabase } from "../../lib/supabase";
import { codigoODC } from "../../lib/trazabilidad.js";

// LAS COTIZACIONES QUE YA ESTÁN EN COMPRAS, PARA LEERLAS EN DIFERENCIAS.
//
// Un pedido de compra nace con su cotización adjunta: el papel ya está en
// FOREMAN. Para compararlo contra el presupuesto había que bajarlo del pedido a
// la computadora y volver a subirlo en Diferencias, que es el mismo archivo
// yendo y viniendo —y en el teléfono, directamente no se hacía—.
//
// Acá se listan las cotizaciones de los pedidos de la obra y se baja la que se
// elija como un archivo igual al que alguien subiría a mano: lo que sigue —la
// lectura, el emparejamiento, la comparación— no sabe de dónde vino.

const BUCKET = "task-files";

// Por si el nombre guardado no trae extensión: el lector decide cómo leer por
// el tipo del archivo, y un PDF sin ".pdf" ni tipo se leería como texto.
const TIPOS = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  heic: "image/heic", gif: "image/gif", csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xlsm: "application/vnd.ms-excel.sheet.macroEnabled.12", xls: "application/vnd.ms-excel",
};
const extension = s => (/\.([a-z0-9]{2,5})$/i.exec(String(s || "")) || [])[1]?.toLowerCase() || "";

/**
 * El nombre con el que se le entrega el archivo al lector: el que le pusieron
 * al subirlo, con la extensión de donde está guardado si no traía ninguna.
 */
export function nombreDelArchivo(adjunto) {
  const nombre = String(adjunto?.nombre || "").trim() || "cotizacion";
  if (extension(nombre) && TIPOS[extension(nombre)]) return nombre;
  const ext = extension(adjunto?.storage_path);
  return ext ? `${nombre}.${ext}` : nombre;
}

/** El tipo del archivo: el que diga el almacenamiento, y si no, el de su extensión. */
export function tipoDelArchivo(nombre, tipoGuardado = "") {
  const generico = !tipoGuardado || tipoGuardado === "application/octet-stream";
  return generico ? (TIPOS[extension(nombre)] || tipoGuardado || "") : tipoGuardado;
}

/**
 * Las cotizaciones adjuntas a los pedidos de compra de la obra, de la más
 * nueva a la más vieja. Los pedidos se buscan por la obra y también por el
 * proyecto: muchos se piden antes de que la obra exista y quedan atados solo
 * al proyecto.
 */
export async function cotizacionesDeCompras(obra) {
  if (!obra?.id) return { cotizaciones: [] };
  let q = supabase.from("compras_solicitudes").select("id,descripcion,proveedor,estado,created_at,obra_id,lead_id,proforma_id");
  q = obra.lead_id ? q.or(`obra_id.eq.${obra.id},lead_id.eq.${obra.lead_id}`) : q.eq("obra_id", obra.id);
  const { data: pedidos, error } = await q;
  if (error) return { cotizaciones: [], error: error.message };
  if (!pedidos?.length) return { cotizaciones: [] };
  // Y LA FACTURA, SI YA LLEGÓ (Hernán, 16/12/2026: «primero trae el documento
  // equivocado, una cotización que la lee mal; debería traer la factura que ya
  // está subida»). La factura es lo que costó de verdad: va primero y se dice.
  const { data: todos, error: e2 } = await supabase.from("compras_adjuntos").select("*")
    .in("solicitud_id", pedidos.map(p => p.id)).in("tipo", ["cotizacion", "respaldo"]).order("created_at", { ascending: false });
  if (e2) return { cotizaciones: [], error: e2.message };
  const esFactura = a => a.es_factura === true;
  const adjuntos = (todos || []).filter(a => a.tipo === "cotizacion" || esFactura(a))
    .sort((a, b) => Number(esFactura(b)) - Number(esFactura(a)));
  const conFactura = new Set(adjuntos.filter(esFactura).map(a => a.solicitud_id));
  const porId = new Map(pedidos.map(p => [p.id, p]));
  return {
    cotizaciones: adjuntos.map(a => {
      const p = porId.get(a.solicitud_id) || {};
      return {
        id: a.id, storage_path: a.storage_path, nombre: nombreDelArchivo(a),
        esFactura: esFactura(a), yaLlegoLaFactura: !esFactura(a) && conFactura.has(a.solicitud_id),
        // El descuento del pie, que los renglones leídos no traen.
        descuento: Number(a.lectura?.descuento) > 0 ? Number(a.lectura.descuento) : 0,
        pedido: p.descripcion || "", pedidoId: a.solicitud_id, estado: p.estado || "",
        proveedor: a.proveedor || p.proveedor || "", fecha: String(a.created_at || "").slice(0, 10),
        // La proforma con la que se compra, cuando la orden de compra tiene varias (059).
        elegida: p.proforma_id != null && Number(p.proforma_id) === Number(a.id),
      };
    }),
  };
}

/** El archivo de una cotización de Compras, como si alguien lo acabara de elegir. */
export async function bajarCotizacion(cotizacion) {
  const { data, error } = await supabase.storage.from(BUCKET).download(cotizacion.storage_path);
  if (error || !data) {
    // El depósito contesta en inglés («Object not found») cuando el archivo no está.
    const noEsta = !error || /not found|no such|404/i.test(error.message || "");
    return { error: noEsta
      ? "El archivo de esa cotización no está guardado en FOREMAN: subilo a mano."
      : `No se pudo traer el archivo del pedido: ${error.message}` };
  }
  const tipo = tipoDelArchivo(cotizacion.nombre, data.type);
  return { file: new File([data], cotizacion.nombre, { type: tipo }) };
}

// LAS COTIZACIONES DE LAS ÓRDENES DE COMPRA, PARA ARMAR UNA ORDEN DE CAMBIO.
//
// Hernán, 10/12/2026: «Poder jalar cotizaciones de las ODC hacia las OC para
// no estar guardando, bajando y subiendo… desde las aprobadas o cotizadas de
// ODC las subimos y NOVA las lee, ajustamos cantidad o precio».
//
// Es la misma lista que usa Diferencias, con dos datos más: el código de la
// orden de compra (ODC6) y si NOVA ya leyó sus renglones (migración 208). Lo
// leído entra a la orden de cambio sin volver a leer el papel; lo que no, NOVA
// lo lee en ese momento. Las anuladas no se ofrecen: no se compró nada.

/**
 * Los renglones de una cotización que pasan a la orden de cambio.
 *
 * Si quien dio el visto decidió renglón por renglón, pasan los que aprobó: lo
 * que no se aprobó no se compra, y cobrarlo sería cobrar algo que no se hace.
 * Si nadie decidió por renglón, pasan todos.
 *
 * @returns { items, fuera } — `fuera`: cuántos no se aprobaron y quedaron afuera
 */
export function renglonesQueSeTraen(renglones = []) {
  const todos = (renglones || []).filter(r => r && String(r.descripcion || "").trim());
  const seDecidio = todos.some(r => r.aprobado === true || r.aprobado === false);
  const items = (seDecidio ? todos.filter(r => r.aprobado === true) : todos).map(r => ({
    descripcion: r.descripcion, cantidad: Number(r.cantidad) || 0, unidad: r.unidad || "",
    monto: Number(r.monto) || 0,
  }));
  return { items, fuera: todos.length - (seDecidio ? todos.filter(r => r.aprobado === true).length : todos.length) };
}

/**
 * Las cotizaciones de las órdenes de compra de la obra, sin las anuladas, con
 * su código y cuántos renglones ya leyó NOVA.
 */
export async function cotizacionesParaLaOrden(obra) {
  const r = await cotizacionesDeCompras(obra);
  if (r.error) return r;
  const vivas = (r.cotizaciones || []).filter(c => c.estado !== "anulada");
  if (!vivas.length) return { cotizaciones: [] };
  const { data, error } = await supabase.from("compras_items")
    .select("adjunto_id,aprobado").in("adjunto_id", vivas.map(c => c.id));
  // Sin la 208 se ofrecen igual: NOVA las lee al traerlas.
  const leidos = new Map();
  if (!error) for (const x of data || []) leidos.set(x.adjunto_id, (leidos.get(x.adjunto_id) || 0) + 1);
  return {
    cotizaciones: vivas.map(c => ({ ...c, codigo: codigoODC(c.pedidoId), leidos: leidos.get(c.id) || 0 })),
  };
}

/** Los renglones que NOVA ya leyó de una cotización de Compras, en el orden del papel. */
export async function renglonesDeLaCotizacion(adjuntoId) {
  const { data, error } = await supabase.from("compras_items")
    .select("orden,descripcion,cantidad,unidad,unitario,monto,aprobado").eq("adjunto_id", adjuntoId).order("orden");
  if (error) return { renglones: [] };
  return { renglones: data || [] };
}

// LAS YA COMPRADAS, PRIMERO Y A LA VISTA.
//
// Hernán, 10/12/2026: «no veo las que ya están compradas… deberían también
// estar a pesar de que ya se ejecutó la compra». Estaban, pero mezcladas por
// fecha con las que esperan el visto, y en una lista de treinta se perdían.
// Una orden de cambio casi siempre cobra algo que ya se compró: van primero,
// con su título, y después lo aprobado sin comprar y lo que espera el visto.
const GRUPOS = [
  ["compradas", "Ya compradas", ["comprada", "recibida"], ["ya comprada", "ya compradas"]],
  ["aprobadas", "Aprobadas, sin comprar todavía", ["aprobada"], ["aprobada sin comprar", "aprobadas sin comprar"]],
  ["por_aprobar", "Esperando el visto o devueltas", ["pendiente_aprobacion", "requiere_info", "borrador"],
    ["esperando el visto o devuelta", "esperando el visto o devueltas"]],
];

/**
 * Las cotizaciones en sus grupos, cada grupo de la más nueva a la más vieja.
 * Un estado que no está en ninguno va al final, para que nada desaparezca.
 * @returns [{ clave, titulo, resumen, cotizaciones }] — sin los grupos vacíos; `resumen`: «2 ya compradas»
 */
export function cotizacionesPorGrupo(cotizaciones = []) {
  const conocidos = new Set(GRUPOS.flatMap(([, , estados]) => estados));
  // LOS PAPELES DE CADA ORDEN, JUNTOS Y CON LA FACTURA ARRIBA (Hernán,
  // 16/12/2026: «trae la cotización, debería traer la factura, que es el
  // último documento; ¿alguna manera de consultar cuál es el que debe
  // traer?»). Las órdenes, de la del papel más nuevo a la más vieja; adentro
  // de cada una, primero la factura y después sus cotizaciones.
  const deLaOrden = c => String(c.pedidoId ?? `papel-${c.id}`);
  const ultimo = new Map(), primero = new Map();
  (cotizaciones || []).forEach((c, i) => {
    const k = deLaOrden(c), f = String(c.fecha || "");
    if (!(ultimo.get(k) >= f)) ultimo.set(k, f);
    if (!primero.has(k)) primero.set(k, i);
  });
  const nuevaPrimero = (a, b) => {
    const ka = deLaOrden(a), kb = deLaOrden(b);
    return ultimo.get(kb).localeCompare(ultimo.get(ka)) || primero.get(ka) - primero.get(kb)
      || Number(!!b.esFactura) - Number(!!a.esFactura) || String(b.fecha || "").localeCompare(String(a.fecha || ""));
  };
  const grupos = GRUPOS.map(([clave, titulo, estados, palabras]) => ({
    clave, titulo, palabras, cotizaciones: (cotizaciones || []).filter(c => estados.includes(c.estado)).sort(nuevaPrimero),
  }));
  grupos.push({ clave: "otras", titulo: "Otras", palabras: ["en otro estado", "en otro estado"],
    cotizaciones: (cotizaciones || []).filter(c => !conocidos.has(c.estado)).sort(nuevaPrimero) });
  return grupos.filter(g => g.cotizaciones.length).map(({ palabras, ...g }) => ({
    ...g, resumen: `${g.cotizaciones.length} ${palabras[g.cotizaciones.length === 1 ? 0 : 1]}`,
  }));
}

/** ¿Esta cotización es la que se busca? Por código (ODC30 o 30), proveedor, pedido o nombre del archivo. */
export function coincideLaCotizacion(c, busca = "") {
  const t = String(busca || "").trim().toLowerCase();
  if (!t) return true;
  return [c.codigo, c.proveedor, c.pedido, c.nombre, String(c.pedidoId ?? "")]
    .some(x => String(x || "").toLowerCase().includes(t));
}
