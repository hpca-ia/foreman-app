/**
 * Lo que NOVA lee de un documento de compra, en limpio, y la lista de rubros
 * que se le pasa para que proponga el de cada renglón. Sin red y sin base:
 * se prueba sola (pruebas/datosDelDocumento.test.mjs).
 */
import { montoDe } from "../lectura/aritmetica.js";

/** La lista de rubros que va al final del pedido a NOVA, con su capítulo. */
export function listaDeRubros(rubros = []) {
  const lista = (rubros || []).slice(0, 220)
    .map(r => `${r.id}:${[r.capitulo, r.numero, r.descripcion].filter(Boolean).join(" · ")}`).join(" | ");
  return lista ? `\n\nRubros de la obra (número:capítulo · rubro): ${lista}` : "";
}

/**
 * Lo que NOVA devolvió, en limpio. Sin red: se prueba sola.
 *
 * El rubro de un renglón se queda solo si existe en la obra: un número
 * inventado mandaría plata a un rubro que nadie puede encontrar.
 */
/**
 * Los 49 dígitos de la autorización, como los leyó NOVA: solo si son 49. Un
 * número a medias no sirve para preguntarle al SRI, y guardarlo haría creer que
 * el papel se puede revisar.
 */
export function claveLeida(v) {
  const c = String(v ?? "").replace(/\D/g, "");
  return c.length === 49 ? c : "";
}

export function datosDelDocumento(p = {}, rubros = []) {
  const clases = ["factura", "nota_venta", "recibo", "proforma"];
  const hay = new Set((rubros || []).map(r => Number(r.id)));
  const c2 = v => Math.round((Number(v) || 0) * 100) / 100;
  return {
    clase: clases.includes(p.clase) ? p.clase : "factura",
    proveedor: (p.proveedor || "").trim(),
    ruc: String(p.ruc || "").replace(/\D/g, "").slice(0, 13),
    numero: (p.numero || "").trim().slice(0, 40),
    // Con esto se le pregunta al SRI (sriDelPapel.js).
    clave: claveLeida(p.clave_acceso),
    // Solo si es una fecha de verdad: "15 de marzo" guardado como fecha
    // rompe la planilla, y vacío se completa a mano en dos segundos.
    fecha: /^\d{4}-\d{2}-\d{2}$/.test(p.fecha || "") ? p.fecha : "",
    // La suma la hace el código, no NOVA. Ver montoDe.
    monto: montoDe(p),
    subtotal: p.subtotal == null ? null : Number(p.subtotal) || null,
    iva: p.iva == null ? null : Number(p.iva) || null,
    detalle: (p.detalle || "").trim(),
    // Los renglones, para poder repartir la factura entre varios rubros:
    // una de ferretería trae cemento, varilla y alambre, y eso es
    // albañilería, estructura e instalaciones.
    items: (Array.isArray(p.items) ? p.items : [])
      .filter(x => x && (String(x.descripcion || "").trim() || Number(x.monto)))
      .map(x => ({
        descripcion: String(x.descripcion || "").trim().slice(0, 90),
        cantidad: Number(x.cantidad) || 0,
        unidad: String(x.unidad || "").trim().slice(0, 10),
        unitario: c2(x.unitario),
        monto: c2(x.monto),
        rubro_id: x.rubro_id != null && hay.has(Number(x.rubro_id)) ? Number(x.rubro_id) : null,
      })),
  };
}
