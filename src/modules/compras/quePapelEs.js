// QUÉ PAPEL ES, EN LA ORDEN DE COMPRA (migración 233).
//
// Hernán, 16/12/2026: «Lo que dice "es la factura" es confuso. NOVA debe saber
// que es una cotización y que es una factura o nota de venta».
//
// NOVA lo lee al subir el papel y queda dicho con su nombre en la fila. Quien
// lo ve lo cambia si NOVA se equivocó. Los papeles de antes de la 233 no tienen
// `papel_es`: ahí manda la marca vieja, `es_factura` (212).
//
// Las claves son las del control de obra (`nota_venta`, `recibo`), para que una
// nota de venta entre al control como nota de venta.

export const PAPELES = [
  ["cotizacion", "Cotización"],
  ["factura", "Factura"],
  ["nota_venta", "Nota de venta"],
  ["recibo", "Recibo"],
];

const NOMBRES = Object.fromEntries(PAPELES);
const CON_ARTICULO = { cotizacion: "una cotización", factura: "una factura", nota_venta: "una nota de venta", recibo: "un recibo" };

/** Qué es el papel: lo dicho (233), o lo que dice su marca de antes. */
export const papelDe = a => (a?.papel_es && NOMBRES[a.papel_es] ? a.papel_es : a?.es_factura ? "factura" : "cotizacion");

/** «Factura», «Nota de venta»… */
export const nombreDelPapel = clave => NOMBRES[clave] || NOMBRES.cotizacion;

/** «una nota de venta», para escribirlo en una frase. */
export const papelConArticulo = clave => CON_ARTICULO[clave] || CON_ARTICULO.cotizacion;

/** Un papel ya emitido —factura, nota de venta o recibo—: el que se paga y entra al control. */
export const esDeVenta = clave => !!NOMBRES[clave] && clave !== "cotizacion";

/**
 * Lo que leyó NOVA, en una de las cuatro claves. Si no dijo nada que se
 * entienda, cuenta su marca de antes; y si tampoco, es una cotización.
 */
export function papelLeido(p = {}) {
  const t = String(p.papel || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]+/g, "_").replace(/^_|_$/g, "");
  if (NOMBRES[t]) return t;
  if (/nota.*venta/.test(t)) return "nota_venta";
  if (/factura/.test(t)) return "factura";
  if (/recibo/.test(t)) return "recibo";
  if (/cotiza|proforma|presupuesto/.test(t)) return "cotizacion";
  return p.es_factura === true ? "factura" : "cotizacion";
}

/**
 * Con qué papel queda lo que se sube: lo que leyó NOVA cuando ve un papel
 * emitido; si no, lo que dijo quien lo subió («Subir la factura» o la
 * cotización). Una factura subida como factura que NOVA ve como cotización
 * queda como factura: se avisa, y quien la subió la cambia si hace falta.
 */
export function papelAlSubir({ comoFactura = false, leido = null } = {}) {
  const dice = leido && !leido.error ? leido.papel : null;
  if (esDeVenta(dice)) return dice;
  return comoFactura ? "factura" : "cotizacion";
}
