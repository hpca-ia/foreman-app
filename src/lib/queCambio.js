// QUÉ CAMBIÓ, DICHO PARA LEERLO (migración 204).
//
// Hernán, 28/11/2026: «¿qué pasa si tienes toda la TR y te equivocaste en la
// asignación, o en algo? ¿Se puede editar la TR?». Se puede; lo que faltaba
// era que el cambio dejara huella. Acá se compara lo de antes con lo de
// después y se dice, campo por campo, de qué a qué. No consulta nada.

const texto = v => (v == null ? "" : String(v).trim());
const numero = v => Math.round((Number(v) || 0) * 100) / 100;
const plata = v => `$${numero(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Los campos de un documento del control que vale la pena anotar. */
export const CAMPOS_DE_FACTURA = {
  total: { etiqueta: "total", plata: true },
  subtotal_0: { etiqueta: "base 0%", plata: true },
  subtotal_5: { etiqueta: "base 5%", plata: true },
  subtotal_15: { etiqueta: "base 15%", plata: true },
  iva: { etiqueta: "IVA", plata: true },
  fecha: { etiqueta: "fecha" },
  clase: { etiqueta: "clase de documento", siFalta: "factura" },
  numero_factura: { etiqueta: "número" },
  ruc: { etiqueta: "RUC" },
  razon_social: { etiqueta: "proveedor" },
  detalle: { etiqueta: "detalle" },
  tipo: { etiqueta: "tipo de gasto", siFalta: "material" },
  archivo_url: { etiqueta: "papel", archivo: true },
};

/** Lo que mueve el número de una planilla: en una cerrada no se toca. */
export const CAMPOS_DEL_MONTO = ["total", "subtotal_0", "subtotal_5", "subtotal_15", "iva"];

/** Los de un gasto de caja chica. */
export const CAMPOS_DE_GASTO = {
  monto: { etiqueta: "monto", plata: true },
  fecha: { etiqueta: "fecha" },
  tipo: { etiqueta: "tipo de documento" },
  numero_factura: { etiqueta: "número" },
  ruc: { etiqueta: "RUC" },
  proveedor: { etiqueta: "proveedor" },
  descripcion: { etiqueta: "descripción" },
  archivo_url: { etiqueta: "papel", archivo: true },
};

/**
 * Los campos que cambiaron, cada uno con su antes y su después.
 * @returns [{ campo, etiqueta, antes, despues }] — vacío si no cambió nada.
 */
export function queCambio(antes = {}, despues = {}, campos = CAMPOS_DE_FACTURA) {
  const out = [];
  for (const [campo, c] of Object.entries(campos)) {
    if (!(campo in (despues || {}))) continue;
    // Lo que la base guarda vacío y la pantalla escribe con su valor de
    // siempre no es un cambio: «factura», «material».
    const a = c.plata ? numero(antes?.[campo]) : texto(antes?.[campo]) || c.siFalta || "";
    const d = c.plata ? numero(despues[campo]) : texto(despues[campo]) || c.siFalta || "";
    if (a === d) continue;
    out.push({
      campo, etiqueta: c.etiqueta,
      antes: c.plata ? plata(a) : c.archivo ? (a ? "con papel" : "sin papel") : a || "vacío",
      despues: c.plata ? plata(d) : c.archivo ? (d ? (a ? "otro papel" : "con papel") : "sin papel") : d || "vacío",
    });
  }
  return out;
}

/** «total: de $100,00 a $120,00 · proveedor: de KYWI a COMERCIAL KYWI S.A.» */
export const enUnaLinea = cambios => cambios.map(c => `${c.etiqueta}: de ${c.antes} a ${c.despues}`).join(" · ");

/**
 * La asignación a rubros, como texto comparable: «3.2 Estructura $100,00 +
 * Cubierta $50,00». `nombreDe(fila)` dice a qué va cada renglón.
 */
export function asignacionEnTexto(filas = [], nombreDe = () => "") {
  const partes = (filas || []).filter(f => numero(f.monto) !== 0)
    .map(f => ({ a: texto(nombreDe(f)) || "sin nombre", m: numero(f.monto) }))
    .sort((x, y) => x.a.localeCompare(y.a) || x.m - y.m);
  return partes.length ? partes.map(p => `${p.a} ${plata(p.m)}`).join(" + ") : "sin asignar";
}

/**
 * ¿Se puede anular este documento del control? Las reglas de Hernán
 * (28/11/2026): en una planilla cerrada, bloqueado; lo que nació en caja chica
 * o en el rol se corrige donde nació, para que los dos lados digan lo mismo.
 *
 * @returns { ok: true } o { ok: false, motivo }
 */
export function puedeAnularse(factura, { planilla = null, pagos = [] } = {}) {
  if (!factura) return { ok: false, motivo: "No hay documento." };
  if (factura.anulada_at) return { ok: false, motivo: "Ya está anulado." };
  if (planilla?.estado === "cerrada") {
    return { ok: false, motivo: `Está en ${planilla.nombre || `la planilla N° ${planilla.numero}`}, que está cerrada. Para anularlo hay que reabrir la planilla.` };
  }
  if (factura.origen === "caja_chica" || factura.caja_gasto_id) {
    return { ok: false, motivo: "Vino de caja chica: se corrige o se quita desde su gasto, en la caja, para que la caja y la obra digan lo mismo." };
  }
  if (factura.origen === "rol") {
    return { ok: false, motivo: "Es un pago del rol de mano de obra: se corrige desde el rol." };
  }
  const suyos = (pagos || []).filter(p => Number(p.factura_id) === Number(factura.id));
  if (suyos.length) {
    return { ok: false, motivo: `Tiene ${suyos.length === 1 ? "un pago registrado" : `${suyos.length} pagos registrados`} por ${plata(suyos.reduce((t, p) => t + numero(p.monto), 0))}. Primero se quitan sus pagos en Proveedores: un pago no puede quedar sobre un documento que no cuenta.` };
  }
  return { ok: true };
}

/** Sin los anulados: lo que suma. */
export const vivas = (facturas = []) => (facturas || []).filter(f => !f?.anulada_at);
