// LA CONSTANCIA DE UN ENVÍO, EN PDF.
//
// jsPDF y su tabla se cargan recién acá: pesan, y solo hacen falta cuando
// alguien baja una constancia (lo mismo que hace el presupuesto al exportar).
// Qué va escrito lo decide envios.js → constanciaDe; acá solo se dibuja.
import { constanciaDe } from "./envios.js";

/** Arma el PDF. @returns { doc, archivo } */
export async function armarConstancia(datos) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const c = constanciaDe(datos);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const margen = 16;
  let y = 20;
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(15, 61, 62);
  doc.text(String(datos.organizacion || "FOREMAN").toUpperCase(), margen, y);
  y += 8;
  doc.setFontSize(16); doc.setTextColor(20, 20, 20);
  doc.text(c.titulo, margen, y);
  y += 4;
  autoTable(doc, {
    startY: y, margin: { left: margen, right: margen }, theme: "plain",
    styles: { fontSize: 10, cellPadding: { top: 1.2, bottom: 1.2, left: 0, right: 2 }, textColor: [40, 40, 40] },
    columnStyles: { 0: { cellWidth: 26, fontStyle: "bold", textColor: [110, 110, 110] } },
    body: c.datos,
  });
  y = doc.lastAutoTable.finalY + 6;
  autoTable(doc, {
    startY: y, margin: { left: margen, right: margen },
    head: [["N°", "Código", "Documento", "Rev.", "Emisión"]],
    body: c.filas,
    styles: { fontSize: 9.5, cellPadding: 2.2, textColor: [30, 30, 30], lineColor: [225, 225, 222], lineWidth: 0.1 },
    headStyles: { fillColor: [15, 61, 62], textColor: 255, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 10, halign: "center" }, 1: { cellWidth: 38, fontStyle: "bold" }, 3: { cellWidth: 14, halign: "center", fontStyle: "bold" }, 4: { cellWidth: 34 } },
  });
  y = doc.lastAutoTable.finalY + 7;
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(40, 40, 40);
  if (c.nota) {
    const lineas = doc.splitTextToSize(c.nota, 210 - margen * 2);
    doc.setFont("helvetica", "bold"); doc.text("Nota", margen, y); doc.setFont("helvetica", "normal");
    doc.text(lineas, margen, y + 5);
    y += 5 + lineas.length * 4.6 + 4;
  }
  doc.setFontSize(8.5); doc.setTextColor(120, 120, 120);
  doc.text(doc.splitTextToSize(c.pie, 210 - margen * 2), margen, Math.min(y + 2, 280));
  return { doc, archivo: c.archivo };
}

/** Baja la constancia a la computadora. */
export async function bajarConstancia(datos) {
  const { doc, archivo } = await armarConstancia(datos);
  doc.save(archivo);
}
