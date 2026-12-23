// LA CONSTANCIA DE UN MATERIAL Y LA LISTA DE UN PROYECTO, EN PDF.
//
// jsPDF y su tabla se cargan recién acá: pesan, y solo hacen falta cuando
// alguien baja un PDF. Qué va escrito lo decide reglas.js →
// constanciaDeMaterial y listaDeMateriales; acá solo se dibuja.
import { constanciaDeMaterial, listaDeMateriales } from "./reglas.js";

// El color del título de cada bloque, según lo que dijo quien lo revisa.
const TINTA = { bien: [21, 128, 61], ojo: [109, 40, 217], mal: [185, 28, 28] };
const VERDE_HCARQ = [15, 61, 62];

/** Arma la constancia de un material. @returns { doc, archivo } */
export async function armarConstanciaDeMaterial(datos) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const k = constanciaDeMaterial(datos);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const margen = 16, ancho = 210 - margen * 2, fondo = 280;
  let y = 20;
  // Si lo que sigue no entra en la hoja, pasa a la siguiente.
  const lugar = alto => { if (y + alto > fondo) { doc.addPage(); y = 20; } };
  const renglones = (texto, paso) => { for (const l of doc.splitTextToSize(String(texto || ""), ancho)) { lugar(paso); doc.text(l, margen, y); y += paso; } };

  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...VERDE_HCARQ);
  doc.text(String(datos.organizacion || "FOREMAN").toUpperCase(), margen, y);
  y += 8;
  doc.setFontSize(16); doc.setTextColor(20, 20, 20);
  doc.text(k.titulo, margen, y);
  y += 4;
  autoTable(doc, {
    startY: y, margin: { left: margen, right: margen }, theme: "plain",
    styles: { fontSize: 10, cellPadding: { top: 1.2, bottom: 1.2, left: 0, right: 2 }, textColor: [40, 40, 40] },
    columnStyles: { 0: { cellWidth: 32, fontStyle: "bold", textColor: [110, 110, 110] } },
    body: k.datos,
  });
  y = doc.lastAutoTable.finalY + 8;

  // Cada presentación y su respuesta, en orden.
  for (const b of k.bloques) {
    lugar(16);
    doc.setFont("helvetica", "bold"); doc.setFontSize(10.5);
    doc.setTextColor(...(TINTA[b.tono] || VERDE_HCARQ));
    doc.text(String(b.titulo || "").toUpperCase(), margen, y);
    y += 4.6;
    if (b.firma) {
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(120, 120, 120);
      renglones(b.firma, 4);
      y += 1;
    }
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(30, 30, 30);
    if (b.texto) renglones(b.texto, 4.8);
    if (b.archivos?.length) {
      doc.setFontSize(8.5); doc.setTextColor(120, 120, 120);
      renglones(`${b.archivos.length === 1 ? "Archivo" : "Archivos"}: ${b.archivos.join(", ")}`, 4);
    }
    y += 5;
  }

  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(120, 120, 120);
  y += 2;
  renglones(k.pie, 4);
  return { doc, archivo: k.archivo };
}

/** Baja la constancia a la computadora. */
export async function bajarConstanciaDeMaterial(datos) {
  const { doc, archivo } = await armarConstanciaDeMaterial(datos);
  doc.save(archivo);
}

/** Arma la lista de materiales de un proyecto, acostada. @returns { doc, archivo } */
export async function armarListaDeMateriales(datos) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const k = listaDeMateriales(datos);
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const margen = 14, ancho = 297 - margen * 2;
  let y = 16;
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...VERDE_HCARQ);
  doc.text(String(datos.organizacion || "FOREMAN").toUpperCase(), margen, y);
  y += 7;
  doc.setFontSize(15); doc.setTextColor(20, 20, 20);
  doc.text(k.titulo, margen, y);
  y += 5.5;
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(90, 90, 90);
  if (k.subtitulo) { doc.text(k.subtitulo, margen, y); y += 5; }
  if (k.resumen) { doc.setFontSize(9.5); doc.setTextColor(40, 40, 40); for (const l of doc.splitTextToSize(k.resumen, ancho)) { doc.text(l, margen, y); y += 4.6; } }
  autoTable(doc, {
    startY: y + 1, margin: { left: margen, right: margen, bottom: 14 }, theme: "grid",
    head: [k.columnas], body: k.filas,
    styles: { fontSize: 8.5, cellPadding: 1.6, textColor: [30, 30, 30], lineColor: [215, 215, 215], lineWidth: 0.1, valign: "top", overflow: "linebreak" },
    headStyles: { fillColor: VERDE_HCARQ, textColor: [255, 255, 255], fontStyle: "bold", fontSize: 8.5 },
    columnStyles: { 0: { cellWidth: 30, fontStyle: "bold" }, 2: { cellWidth: 26 }, 3: { cellWidth: 46 }, 4: { cellWidth: 44 }, 5: { cellWidth: 28, halign: "right" } },
  });
  y = doc.lastAutoTable.finalY + 6;
  if (y > 196) { doc.addPage(); y = 16; }
  doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(120, 120, 120);
  for (const l of doc.splitTextToSize(k.pie, ancho)) { doc.text(l, margen, y); y += 3.8; }
  return { doc, archivo: k.archivo };
}

/** Baja la lista a la computadora. */
export async function bajarListaDeMateriales(datos) {
  const { doc, archivo } = await armarListaDeMateriales(datos);
  doc.save(archivo);
}
