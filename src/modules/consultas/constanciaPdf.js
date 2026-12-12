// LA CONSTANCIA DE UNA CONSULTA, EN PDF.
//
// jsPDF y su tabla se cargan recién acá: pesan, y solo hacen falta cuando
// alguien baja una constancia. Qué va escrito lo decide reglas.js →
// constanciaDeConsulta; acá solo se dibuja.
import { constanciaDeConsulta } from "./reglas.js";

/** Arma el PDF. @returns { doc, archivo } */
export async function armarConstanciaDeConsulta(datos) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const k = constanciaDeConsulta(datos);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const margen = 16, ancho = 210 - margen * 2, fondo = 280;
  let y = 20;
  // Si lo que sigue no entra en la hoja, pasa a la siguiente.
  const lugar = alto => { if (y + alto > fondo) { doc.addPage(); y = 20; } };
  const renglones = (texto, paso) => { for (const l of doc.splitTextToSize(String(texto || ""), ancho)) { lugar(paso); doc.text(l, margen, y); y += paso; } };

  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(15, 61, 62);
  doc.text(String(datos.organizacion || "FOREMAN").toUpperCase(), margen, y);
  y += 8;
  doc.setFontSize(16); doc.setTextColor(20, 20, 20);
  doc.text(k.titulo, margen, y);
  y += 4;
  autoTable(doc, {
    startY: y, margin: { left: margen, right: margen }, theme: "plain",
    styles: { fontSize: 10, cellPadding: { top: 1.2, bottom: 1.2, left: 0, right: 2 }, textColor: [40, 40, 40] },
    columnStyles: { 0: { cellWidth: 28, fontStyle: "bold", textColor: [110, 110, 110] } },
    body: k.datos,
  });
  y = doc.lastAutoTable.finalY + 8;

  // La pregunta y todo lo que se dijo después, en orden.
  for (const b of k.bloques) {
    lugar(16);
    doc.setFont("helvetica", "bold"); doc.setFontSize(10.5);
    if (b.vigente) doc.setTextColor(21, 128, 61); else doc.setTextColor(15, 61, 62);
    doc.text(String(b.titulo || "").toUpperCase(), margen, y);
    y += 4.6;
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(120, 120, 120);
    renglones(b.firma, 4);
    y += 1;
    doc.setFontSize(10); doc.setTextColor(30, 30, 30);
    renglones(b.texto, 4.8);
    if (b.archivos?.length) {
      doc.setFontSize(8.5); doc.setTextColor(120, 120, 120);
      renglones(`${b.archivos.length === 1 ? "Archivo" : "Archivos"}: ${b.archivos.join(", ")}`, 4);
    }
    y += 5;
  }

  if (k.impacto.length) {
    lugar(12 + k.impacto.length * 6);
    doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(15, 61, 62);
    doc.text("CON ESTA RESPUESTA", margen, y);
    autoTable(doc, {
      startY: y + 2, margin: { left: margen, right: margen }, theme: "plain",
      styles: { fontSize: 10, cellPadding: { top: 1.2, bottom: 1.2, left: 0, right: 2 }, textColor: [40, 40, 40] },
      columnStyles: { 0: { cellWidth: 40, fontStyle: "bold", textColor: [110, 110, 110] } },
      body: k.impacto,
    });
    y = doc.lastAutoTable.finalY + 7;
  }

  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(120, 120, 120);
  y += 2;
  renglones(k.pie, 4);
  return { doc, archivo: k.archivo };
}

/** Baja la constancia a la computadora. */
export async function bajarConstanciaDeConsulta(datos) {
  const { doc, archivo } = await armarConstanciaDeConsulta(datos);
  doc.save(archivo);
}
