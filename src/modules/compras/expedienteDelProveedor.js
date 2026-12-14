// EL EXPEDIENTE PARA EL PROVEEDOR: lo que se le manda a él, y nada más.
//
// Hernán, 14/12/2026: «el expediente es un documento nuestro, que es el
// historial. Me gustaría un expediente al proveedor, que eso es lo que le
// llegaría por correo o le enviamos para despacho. Este expediente solo tiene
// la cotización original, el listado de lo aprobado y el comprobante de pago».
//
// Y A DÓNDE SE DESPACHA, desde su respuesta del mismo día: «sí, lugar de
// entrega o despacho, a dónde».
//
// SOLO TIENE ESO. No lleva la historia, los comentarios, quién pidió, para qué,
// a qué rubro va, el proyecto, lo que falta pagar ni nuestros códigos: el
// nuestro (lib/armarExpediente.js) sí, y por eso son dos documentos.
//
// Y NUNCA LA COTIZACIÓN DE OTRO. Una orden guarda las de todos los que
// cotizaron: si no se sabe cuál es la suya, no va ninguna y se dice.
//
// Acá no se consulta nada ni se dibuja nada; eso, en expedienteDelProveedorEnLaBase.js.

import { compraDeLaOrden, cuadroDeLaCompra, dichoDeLoQueSeCompra, tituloDeLaCotizacion, plata } from "./porRenglones.js";
import { montoDelVisto } from "./montoDelVisto.js";

const limpio = v => String(v ?? "").trim();
const dia = v => {
  const s = limpio(v);
  if (!s) return "";
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T12:00:00-05:00` : s);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-EC", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Guayaquil" });
};

export const estaAutorizada = o => !!o && !["anulada", "rechazada"].includes(o.estado)
  && (!!o.aprobado_at || ["aprobada", "comprada", "recibida"].includes(o.estado));

/** Dónde se guarda el que se manda. El servidor acepta solo este nombre, y solo en la carpeta de esa orden. */
export const rutaDelExpediente = (ordenId, ahora = Date.now()) => `compra-${ordenId}/expediente-proveedor-${ahora}.pdf`;
export const esExpediente = ruta => /\/expediente-proveedor-\d+\.pdf$/.test(limpio(ruta));

const PORQUE = {
  varias: n => `La orden tiene ${n} cotizaciones y no dice con cuál se compra: elegila en la orden. Este documento sale sin ninguna.`,
  otro: () => "La cotización de la orden tiene el nombre de otro proveedor: elegila en la orden si es la suya. Este documento sale sin ella.",
  ninguna: () => "La orden no tiene una cotización cargada: este documento sale sin ella.",
};

/**
 * La cotización de ESE proveedor: la que se eligió para comprar o, si hay una
 * sola, esa, mientras no tenga el nombre de otro.
 *
 * @returns { papel } o { porque }
 */
export function suCotizacion(orden, adjuntos = [], nucleo = limpio) {
  const todas = (adjuntos || []).filter(a => (a.tipo || "cotizacion") === "cotizacion" && !a.es_factura);
  if (orden?.proforma_id != null) {
    const elegida = todas.find(a => Number(a.id) === Number(orden.proforma_id));
    return elegida ? { papel: elegida } : { porque: PORQUE.ninguna() };
  }
  if (!todas.length) return { porque: PORQUE.ninguna() };
  if (todas.length > 1) return { porque: PORQUE.varias(todas.length) };
  const suyo = limpio(orden?.proveedor), otro = limpio(todas[0].proveedor);
  if (suyo && otro && nucleo(suyo) !== nucleo(otro)) return { porque: PORQUE.otro() };
  return { papel: todas[0] };
}

/**
 * @param h  { orden, adjuntos, renglones, pagos, entrega }
 *   pagos: los del control con su comprobante, si se registraron allá
 * @returns { vacio, porque } si todavía no está aprobada, o
 *   { titulo, nombreArchivo, subtitulo, resumen, bloques, papeles, pie, sinCotizacion }
 *   papeles: [{ ruta, titulo, que: "cotizacion" | "comprobante" }]
 */
export function armarExpedienteDelProveedor({ orden, adjuntos = [], renglones = [], pagos = [], entrega = "" } = {}, { nucleo } = {}) {
  if (!orden?.id) return { vacio: true, porque: "No se encontró la orden." };
  if (!estaAutorizada(orden)) return { vacio: true, porque: "La orden todavía no está aprobada: no hay nada que mandarle al proveedor." };

  const { papel, porque } = suCotizacion(orden, adjuntos, nucleo);
  // El estimado de quien pidió es nuestro: no es un valor acordado con nadie.
  const delVisto = montoDelVisto(orden, papel ? [papel] : []);
  const valor = delVisto && delVisto.de !== "estimado" ? delVisto.monto : null;

  // LO APROBADO, RENGLÓN POR RENGLÓN. Si la cotización no se eligió expresamente,
  // sus renglones valen solo cuando suman lo que dice la orden: si la orden es
  // por menos, se compra una parte y acá no se sabe cuál.
  let compra = papel ? compraDeLaOrden({ ...orden, proforma_id: papel.id }, [papel], renglones) : null;
  if (compra && orden.proforma_id == null && !(compra.cuenta.total != null && valor != null && Math.abs(compra.cuenta.total - valor) <= 0.02)) compra = null;
  if (compra && !compra.renglones.length) compra = null;

  const proveedor = limpio(orden.proveedor) || limpio(papel?.proveedor);
  const corregido = !!compra && (compra.noVan.length > 0 || compra.renglones.some(r => r.delPapel));
  const bloque = compra ? {
    titulo: "Lo aprobado", ...cuadroDeLaCompra(compra),
    nota: [`${dichoDeLoQueSeCompra(compra)} Sin IVA en cada renglón.`, compra.nota,
      // Detrás va su cotización entera: que no despache todo lo que ofreció.
      corregido ? "Se despacha y se factura solo lo de esta lista, con estas cantidades." : ""].filter(Boolean).join(" "),
  } : {
    titulo: "Lo aprobado", columnas: ["Qué", "Valor aprobado"],
    filas: [[limpio(orden.descripcion) || "Orden de compra", valor != null ? plata(valor) : "—"]],
    anchos: { 1: { cellWidth: 110, halign: "right" } },
    nota: papel ? "El detalle está en su cotización, que va detrás." : "",
  };

  const papeles = [], vistos = new Set();
  const poner = (ruta, titulo, que) => { const r = limpio(ruta); if (!r || vistos.has(r)) return; vistos.add(r); papeles.push({ ruta: r, titulo, que }); };
  if (papel) poner(papel.storage_path, tituloDeLaCotizacion(papel, compra), "cotizacion");
  (adjuntos || []).filter(a => a.tipo === "pago")
    .forEach(a => poner(a.storage_path, `Comprobante de pago${Number(a.monto) > 0 ? ` — ${plata(a.monto)}` : ""}`, "comprobante"));
  (pagos || []).filter(p => p.archivo_url && !p.nota_credito_id)
    .forEach(p => poner(p.archivo_url, `Comprobante de pago${p.fecha ? ` del ${dia(p.fecha)}` : ""} — ${plata(p.monto)}`, "comprobante"));
  const comprobantes = papeles.filter(p => p.que === "comprobante").length;

  const titulo = `Orden de compra N° ${orden.id}`;
  return {
    titulo, nombreArchivo: titulo, subtitulo: "HCA Studio",
    resumen: [
      ...(proveedor ? [{ label: "Proveedor", valor: proveedor }] : []),
      ...(dia(orden.aprobado_at) ? [{ label: "Aprobada el", valor: dia(orden.aprobado_at) }] : []),
      ...(valor != null ? [{ label: "Valor aprobado", valor: plata(valor) }] : []),
      ...(comprobantes ? [{ label: comprobantes === 1 ? "Comprobante de pago" : "Comprobantes de pago", valor: comprobantes === 1 ? "Va detrás" : `${comprobantes}, van detrás` }] : []),
    ],
    // A dónde va, antes que el listado: es lo primero que mira quien despacha.
    bloques: [...(limpio(entrega) ? [{ titulo: "Lugar de entrega", columnas: ["Dónde y quién recibe"], filas: [[limpio(entrega)]] }] : []), bloque], papeles, sinCotizacion: porque || null,
    pie: { elemento: titulo, proyecto: "" },
  };
}
