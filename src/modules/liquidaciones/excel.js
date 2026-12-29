// LA PLANILLA DE LIQUIDACIÓN EN EXCEL: lo mismo que la hoja impresa (hoja.js),
// con los números como números para que se puedan sumar.
import { hojaDeLiquidacion } from "./hoja.js";

/** Las filas de la hoja de Excel. Aparte, para poder probarlas sin armar el archivo. */
export function filasDeExcel(d, { proyecto = "" } = {}) {
  const h = hojaDeLiquidacion(d, { proyecto });
  const f = [];
  f.push([h.titulo]);
  for (const [a, b] of h.cabecera) f.push([`${a}:`, b]);
  f.push([]);
  const nCols = h.columnas.length;
  f.push(["N°", "DESCRIPCIÓN DEL RUBRO", "UNIDAD", "CANTIDAD CONTRATADA", "PRECIO UNITARIO",
    "CANTIDAD EJECUTADA", ...Array(nCols + 1).fill(""), "SALDO", "VALOR EJECUTADO", ...Array(nCols + 1).fill("")]);
  f.push(["", "", "", "", "", ...h.columnas, h.actual, "TOTAL", "", ...h.columnas, h.actual, "TOTAL"]);
  for (const r of h.filas) {
    if (r.titulo) { f.push(["", r.titulo]); continue; }
    f.push([r.numero, r.descripcion, r.unidad, r.contratado, r.precio, ...r.cantidades, r.cantidadActual, r.cantidadTotal, r.saldo,
      ...r.valores, r.valorActual, r.valorTotal]);
  }
  f.push(["", "TOTAL", "", "", "", ...Array(nCols + 2).fill(""), "", ...h.totalValores, h.totalActual, h.totalAcumulado]);
  if (h.adicionales.length) {
    f.push([]);
    f.push(["", "TRABAJOS ADICIONALES"]);
    f.push(["N°", "DESCRIPCIÓN", "UNIDAD", "CANTIDAD", "PRECIO UNITARIO", "VALOR", `IVA ${h.iva}`, "TOTAL"]);
    for (const a of h.adicionales) f.push([a.numero, a.descripcion, a.unidad, a.cantidad, a.precio, a.valor, a.iva, a.total]);
  }
  if (h.descuentos.length) {
    f.push([]);
    f.push(["", "DESCUENTOS DEL PERÍODO"]);
    for (const x of h.descuentos) f.push([x.numero, x.descripcion, "", "", "", "", "", x.valor]);
  }
  if (h.saldos.length) {
    f.push([]);
    f.push(["", "SALDO DE PAGO DE PLANILLAS ANTERIORES"]);
    for (const x of h.saldos) f.push([x.numero, x.descripcion, "", "", "", "", "", x.valor]);
  }
  f.push([]);
  f.push(["", "DESCRIPCIÓN", ...h.resumenColumnas]);
  for (const r of h.resumen) f.push(["", r.texto, ...r.valores]);
  for (const [t, v] of h.finales) f.push(["", t, ...Array(h.resumenColumnas.length - 1).fill(""), v]);
  f.push(["", h.totalAPagar.texto, ...Array(h.resumenColumnas.length - 1).fill(""), h.totalAPagar.valor]);
  if (h.garantia) { f.push([]); f.push(["", "RESUMEN DEL FONDO DE GARANTÍA"]); for (const [a, b] of h.garantia) f.push(["", a, b]); }
  if (h.anticipo) {
    f.push([]); f.push(["", "RESUMEN DEL ANTICIPO"]); for (const [a, b] of h.anticipo) f.push(["", a, b]);
    if (h.comoSeAmortiza) f.push(["", h.comoSeAmortiza]);
  }
  if (h.anticipos.length) {
    f.push([]);
    f.push(["", "ANTICIPOS ENTREGADOS"]);
    f.push(["N°", "FECHA", "DE DÓNDE SALE", "A NOMBRE DE", "QUÉ ES", "MONTO"]);
    for (const a of h.anticipos) f.push([a.numero, a.fecha, a.deDonde, a.aNombreDe, a.detalle, a.monto]);
  }
  if (h.anexos.length) {
    f.push([]);
    f.push(["", "ANEXOS DE LA PLANILLA"]);
    f.push(["N°", "ARCHIVO", "RESPALDA A", "NOTA"]);
    for (const a of h.anexos) f.push([a.numero, [a.nombre, a.tr].filter(Boolean).join(" · "), a.para, a.nota]);
  }
  f.push([]);
  f.push(["", "PLANILLA", "A PAGAR", "PAGADO", "ESTADO"]);
  for (const r of h.planillas) f.push(["", ...r]);
  f.push([]);
  f.push(["", "ACTIVIDADES EJECUTADAS:", h.actividades]);
  f.push(["", "OBSERVACIONES:", h.observaciones]);
  f.push([]);
  for (const x of h.firmas) f.push(["", x.rol, x.nombre, x.cuando]);
  f.push([]);
  f.push(["", h.nota]);
  return { filas: f, archivo: h.archivo, columnas: 10 + 2 * nCols };
}

/** Baja la planilla en Excel. */
export async function bajarExcelDeLiquidacion(d, opciones) {
  const { filas, archivo, columnas } = filasDeExcel(d, opciones);
  const { exportarExcel } = await import("../../lib/exportar");
  const anchos = [5, 48, 8, ...Array(Math.max(0, columnas - 3)).fill(14)];
  await exportarExcel(archivo, [{ nombre: `Planilla ${d.planilla.numero}`, filas, anchos }]);
}
