import { cargarPDF } from "../../lib/exportar";
import { pieDePdf } from "../../lib/piePdf";
import { medible } from "../../lib/textoDelPdf.js";
import { codigoDe, totales, totalDeLinea, lineasQueValen, valeHasta, fechaLarga } from "./cotizacionSimple.js";

// La cotización simple, en PDF: una hoja con el membrete, las líneas y el total.
//
// Es lo que recibe el cliente. Dice «Cotización», no «Orden de cambio»: el
// cliente todavía no dijo que sí. Sale de los mismos datos y las mismas
// cuentas que la pantalla (cotizacionSimple.js), para que no digan dos cosas.

const TINTA = [15, 61, 62];
const GRIS = [107, 114, 128];

const plata = v => `$${(Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const numero = v => (Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = v => (Number(v) || 0).toLocaleString("es-EC", { maximumFractionDigits: 2 });
// Lo que las fuentes de jsPDF saben escribir: sin rayas ni comillas curvas.
const seguro = t => medible(t)
  .replace(/[\u2212\u2013\u2014]/g, "-").replace(/[\u2018\u2019\u2032]/g, "'").replace(/[\u201C\u201D\u00AB\u00BB]/g, '"').replace(/\u2026/g, "...");

async function logoDeLaCasa() {
  try {
    const [{ logoParaPDF }, { logoEmpresa }] = await Promise.all([import("../../lib/logos"), import("../../lib/marca")]);
    return await logoParaPDF(logoEmpresa());
  } catch { return null; }
}

/**
 * @param cotizacion  la fila, con su número, título, fecha, validez, IVA y nota
 * @param lineas      sus líneas
 * @param proyecto    el nombre del proyecto
 * @returns el jsPDF
 */
export async function pdfDeCotizacionSimple({ cotizacion: c, lineas = [], proyecto = "" }) {
  const { jsPDF, autoTable } = await cargarPDF();
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const ancho = doc.internal.pageSize.getWidth(), alto = doc.internal.pageSize.getHeight();
  const M = 44, util = ancho - M * 2;
  let y = 44;

  // ── El membrete: el logo a la izquierda, qué es y su número a la derecha ──
  const logo = await logoDeLaCasa();
  if (logo) {
    const h = 40, w = Math.min(150, h * logo.width / logo.height);
    try { doc.addImage(logo.dataUrl, "PNG", M, y - 6, w, w * logo.height / logo.width); } catch { /* sin logo, la hoja sale igual */ }
  }
  doc.setFont("helvetica", "bold").setFontSize(17).setTextColor(...TINTA);
  doc.text(seguro("COTIZACIÓN"), ancho - M, y + 8, { align: "right" });
  doc.setFontSize(11);
  doc.text(seguro(codigoDe(c)), ancho - M, y + 24, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(9.5).setTextColor(...GRIS);
  doc.text(seguro(fechaLarga(c.fecha)), ancho - M, y + 38, { align: "right" });
  y += 58;
  doc.setDrawColor(...TINTA).setLineWidth(1).line(M, y, ancho - M, y);
  y += 22;

  // ── Para quién, de qué proyecto y de qué es ──
  const dato = (rotulo, valor, negrita = false) => {
    if (!String(valor || "").trim()) return;
    doc.setFont("helvetica", "bold").setFontSize(8).setTextColor(...GRIS);
    doc.text(seguro(rotulo), M, y);
    doc.setFont("helvetica", negrita ? "bold" : "normal").setFontSize(negrita ? 12 : 10.5).setTextColor(17, 24, 39);
    const renglones = doc.splitTextToSize(seguro(valor), util - 70);
    doc.text(renglones, M + 70, y);
    y += renglones.length * (negrita ? 15 : 13.5) + 5;
  };
  dato("PARA", c.para_quien);
  dato("PROYECTO", proyecto);
  dato("ASUNTO", c.titulo, true);
  y += 8;

  // ── Las líneas ──
  const valen = lineasQueValen(lineas);
  autoTable(doc, {
    startY: y, margin: { left: M, right: M }, theme: "plain",
    head: [["N°", seguro("DESCRIPCIÓN"), "UND", "CANTIDAD", "P. UNITARIO", "TOTAL"]],
    body: valen.map((l, i) => [String(i + 1), seguro(l.descripcion), seguro(l.unidad || ""), numero(l.cantidad), plata(l.precio_unitario), plata(totalDeLinea(l))]),
    styles: { font: "helvetica", fontSize: 9.5, cellPadding: { top: 6, bottom: 6, left: 5, right: 5 }, textColor: [17, 24, 39], lineColor: [229, 231, 235], lineWidth: { bottom: 0.6 }, overflow: "linebreak" },
    headStyles: { fillColor: TINTA, textColor: [255, 255, 255], fontSize: 8, fontStyle: "bold", lineWidth: 0 },
    columnStyles: {
      0: { cellWidth: 26, halign: "center", textColor: GRIS }, 2: { cellWidth: 40 },
      3: { cellWidth: 62, halign: "right" }, 4: { cellWidth: 78, halign: "right" }, 5: { cellWidth: 82, halign: "right", fontStyle: "bold" },
    },
    didParseCell: d => { if (d.section === "head" && d.column.index >= 3) d.cell.styles.halign = "right"; },
    // Si las líneas no entran en una hoja, el encabezado se repite en la que sigue.
    showHead: "everyPage", rowPageBreak: "avoid",
  });
  y = (doc.lastAutoTable?.finalY || y) + 14;

  // ── El total, a la derecha ──
  const t = totales(lineas, c.iva_pct);
  const conIva = Number(c.iva_pct) > 0;
  const altoDelTotal = (conIva ? 2 : 0) * 16 + 30;
  if (y + altoDelTotal > alto - 70) { doc.addPage(); y = 60; }
  const x1 = ancho - M - 220, x2 = ancho - M;
  const renglon = (rotulo, valor) => {
    doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...GRIS);
    doc.text(seguro(rotulo), x1 + 8, y);
    doc.setTextColor(17, 24, 39);
    doc.text(plata(valor), x2 - 8, y, { align: "right" });
    y += 16;
  };
  if (conIva) { renglon("Subtotal", t.subtotal); renglon(`IVA ${pct(c.iva_pct)} %`, t.iva); }
  doc.setFillColor(...TINTA).rect(x1, y - 11, x2 - x1, 24, "F");
  doc.setFont("helvetica", "bold").setFontSize(11.5).setTextColor(255, 255, 255);
  doc.text("TOTAL", x1 + 8, y + 5);
  doc.text(plata(t.total), x2 - 8, y + 5, { align: "right" });
  y += 36;

  // ── Hasta cuándo vale, y lo que haya que aclarar ──
  const hasta = valeHasta(c);
  const parrafo = (texto, opciones = {}) => {
    const renglones = doc.splitTextToSize(seguro(texto), util);
    if (y + renglones.length * 13 > alto - 50) { doc.addPage(); y = 60; }
    doc.setFont("helvetica", opciones.negrita ? "bold" : "normal").setFontSize(9.5).setTextColor(...(opciones.color || [55, 65, 81]));
    doc.text(renglones, M, y);
    y += renglones.length * 13 + 6;
  };
  if (!conIva) parrafo("Los precios no incluyen IVA.", { color: GRIS });
  if (hasta) parrafo(`Esta cotización vale hasta el ${fechaLarga(hasta)}.`, { negrita: true });
  if (String(c.nota || "").trim()) { y += 4; String(c.nota).split(/\n+/).filter(x => x.trim()).forEach(p => parrafo(p)); }

  pieDePdf(doc, { elemento: `Cotización ${codigoDe(c)}`, proyecto, margen: 15, abajo: 8 });
  return doc;
}
