import { cargarPDF, money, pegarSustentos, cerrarConSustentos } from "../../lib/exportar";
import { pieDePdf } from "../../lib/piePdf";
import { medible } from "../../lib/textoDelPdf.js";
import { PLANTILLAS } from "../presupuestos/documentoPresupuesto";
import { codigoDe, totales, totalDeLinea, lineasQueValen, valeHasta, fechaLarga } from "./cotizacionSimple.js";

// La cotización simple, en PDF: lo que recibe el cliente.
//
// SALE CON EL MISMO DISEÑO «MINIMALISTA» CON QUE SE MANDAN LOS PRESUPUESTOS
// (Hernán, 29/12/2026): el logo y el texto junto al logo, el título sin
// rellenos, los datos, el cuadro de líneas finas, el total con una raya
// arriba, las notas numeradas y las firmas. Los colores son los de esa
// plantilla (PLANTILLAS.minimalista, en Presupuestos), no una copia: si allá
// cambia, acá también. Las medidas son las de pdfPresupuesto.
//
// El logo, el texto junto al logo y quién firma son los que la oficina guardó
// en Presupuestos → Exportar («así saldrán los presupuestos nuevos»): llegan
// en `estilo` y no se vuelven a preguntar acá.
//
// Dice «Cotización», no «Orden de cambio»: el cliente todavía no dijo que sí.
// Sale de los mismos datos y las mismas cuentas que la pantalla
// (cotizacionSimple.js), para que no digan dos cosas.

const pct = v => (Number(v) || 0).toLocaleString("es-EC", { maximumFractionDigits: 2 });
const cantidad = v => (Number(v) || 0).toLocaleString("es-EC", { maximumFractionDigits: 2 });
// Lo que las fuentes de jsPDF saben escribir: sin rayas ni comillas curvas.
const seguro = t => medible(t)
  .replace(/[\u2212\u2013\u2014]/g, "-").replace(/[\u2018\u2019\u2032]/g, "'").replace(/[\u201C\u201D\u00AB\u00BB]/g, '"').replace(/\u2026/g, "...");

async function logoDeLaCasa(url) {
  try {
    const [{ logoParaPDF }, { logoEmpresa }] = await Promise.all([import("../../lib/logos"), import("../../lib/marca")]);
    return await logoParaPDF(url || logoEmpresa());
  } catch { return null; }
}

/**
 * @param cotizacion  la fila, con su número, título, fecha, validez, IVA y nota
 * @param lineas      sus líneas
 * @param proyecto    el nombre del proyecto
 * @param estilo      cómo salen los presupuestos de la oficina:
 *                    { logoUrl, sinLogo, membrete: [renglones junto al logo], firma: { nombre, cargo }, aceptacion, ciudad }
 * @param anexos      [{ titulo, url, siFalta }] la foto referencial o el plano: van detrás, una hoja cada uno
 *                    (un PDF, una por cada hoja suya). Lo arma anexosParaElPdf.
 * @param onFalta     (anexo) se llama por cada anexo que no se pudo abrir: su hoja lo dice
 * @returns el PDF: el jsPDF o, si lleva un anexo en PDF, uno con sus mismas salidas (guardar, blob, base64)
 */
export async function pdfDeCotizacionSimple({ cotizacion: c, lineas = [], proyecto = "", estilo = {}, anexos = [], onFalta = null }) {
  const { jsPDF, autoTable } = await cargarPDF();
  const t = PLANTILLAS.minimalista;
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const M = 48;
  const tituloDoc = `Cotización ${codigoDe(c)}`;

  // ── Membrete: el logo a la izquierda, el texto de la oficina a la derecha ──
  const logo = estilo.sinLogo ? null : await logoDeLaCasa(estilo.logoUrl);
  let altoLogo = 0;
  if (logo) {
    const esc = Math.min(140 / logo.width, 50 / logo.height);
    try { doc.addImage(logo.dataUrl, "PNG", M, 40, logo.width * esc, logo.height * esc); altoLogo = logo.height * esc; } catch { /* sin logo, la hoja sale igual */ }
  }
  const lineasMembrete = (estilo.membrete || []).map(x => seguro(x || "").trim()).filter(Boolean);
  const nombreEmpresa = lineasMembrete[0] || "";
  if (nombreEmpresa) {
    doc.setFont(t.fuenteTitulo, "bold"); doc.setFontSize(10.5); doc.setTextColor(...t.primario);
    doc.text(nombreEmpresa, W - M, 50, { align: "right" });
  }
  doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...t.gris);
  const resto = lineasMembrete.slice(1);
  resto.forEach((l, i) => doc.text(l, W - M, 62 + i * 10, { align: "right" }));
  const finMembrete = Math.max(40 + altoLogo, nombreEmpresa ? 62 + resto.length * 10 : 40);

  // ── Título: qué es y su número; debajo, dónde y cuándo ──
  let y = finMembrete + 36;
  doc.setFont("helvetica", "normal"); doc.setFontSize(16); doc.setTextColor(...t.primario);
  doc.text(seguro(tituloDoc), M, y);
  y += 14;
  const ciudad = String(estilo.ciudad || "").split(",")[0].trim();
  doc.setFontSize(8.5); doc.setTextColor(...t.gris);
  doc.text(seguro(`${ciudad ? ciudad + ", " : ""}${fechaLarga(c.fecha)}`), M, y);
  y += 20;

  // ── Para quién y qué ──
  const hasta = valeHasta(c);
  const datos = [
    ["Proyecto", seguro(proyecto)],
    ["Cliente", seguro(c.para_quien || "")],
    ["Asunto", seguro(c.titulo || "")],
    hasta && ["Validez de la oferta", seguro(`Hasta el ${fechaLarga(hasta)}`)],
  ].filter(d => d && String(d[1]).trim());
  autoTable(doc, {
    startY: y, body: datos, theme: "plain", margin: { left: M, right: M },
    styles: { fontSize: 9, cellPadding: { top: 2.5, bottom: 2.5, left: 0, right: 6 }, textColor: t.texto },
    columnStyles: { 0: { cellWidth: 120, textColor: t.gris }, 1: { fontStyle: "bold" } },
  });
  y = (doc.lastAutoTable?.finalY || y) + 18;
  doc.setDrawColor(...t.linea); doc.setLineWidth(0.6); doc.line(M, y - 8, W - M, y - 8);
  y += 6;

  // ── Las líneas: el mismo cuadro del presupuesto detallado ──
  const valen = lineasQueValen(lineas);
  autoTable(doc, {
    startY: y, margin: { left: M, right: M, bottom: 56 },
    head: [["N°", seguro("Descripción"), "Unidad", "Cantidad", "P. unitario", "Total"]],
    body: valen.map((l, i) => [String(i + 1), seguro(l.descripcion), seguro(l.unidad || ""), cantidad(l.cantidad), money(l.precio_unitario), money(totalDeLinea(l))]),
    styles: { font: "helvetica", fontSize: 8, cellPadding: { top: 4.5, bottom: 4.5, left: 5, right: 5 }, textColor: t.texto,
      lineColor: t.linea, lineWidth: { bottom: 0.4 }, valign: "middle", overflow: "linebreak" },
    headStyles: { fillColor: false, textColor: t.cabeceraTexto, fontStyle: "bold", fontSize: 7.5, lineColor: t.primario, lineWidth: { top: 0.8, bottom: 0.8 } },
    alternateRowStyles: { fillColor: false },
    columnStyles: { 0: { cellWidth: 36 }, 2: { cellWidth: 44, halign: "center" }, 3: { cellWidth: 56, halign: "right" },
      4: { cellWidth: 66, halign: "right" }, 5: { cellWidth: 76, halign: "right" } },
    didParseCell: d => {
      if (d.section !== "head") return;
      if (d.column.index >= 3) d.cell.styles.halign = "right";
      if (d.column.index === 2) d.cell.styles.halign = "center";
    },
    // Si las líneas no entran en una hoja, el encabezado se repite en la que sigue.
    showHead: "everyPage", rowPageBreak: "avoid",
  });
  y = (doc.lastAutoTable?.finalY || y) + 12;

  // ── Totales, a la derecha: la última línea es la del total, con su raya arriba ──
  const tot = totales(lineas, c.iva_pct);
  const conIva = Number(c.iva_pct) > 0;
  const filas = [
    conIva && ["Subtotal", money(tot.subtotal)],
    conIva && [`IVA (${pct(c.iva_pct)} %)`, money(tot.iva)],
    ["TOTAL", `$ ${money(tot.total)}`],
  ].filter(Boolean);
  // No se parte: el TOTAL solo en la hoja siguiente no se encuentra.
  if (y > H - 70 - filas.length * 21) { doc.addPage(); y = 56; }
  autoTable(doc, {
    startY: y, body: filas, theme: "plain", margin: { left: W - M - 340, right: M },
    styles: { fontSize: 9, cellPadding: { top: 4, bottom: 4, left: 8, right: 5 }, textColor: t.texto },
    columnStyles: { 0: { halign: "right", textColor: t.gris }, 1: { halign: "right", cellWidth: 110 } },
    didParseCell: d => {
      if (d.row.index !== filas.length - 1) return;
      d.cell.styles.fontStyle = "bold"; d.cell.styles.fontSize = 10.5;
      d.cell.styles.textColor = t.totalTexto;
      d.cell.styles.lineWidth = { top: 1 }; d.cell.styles.lineColor = t.primario;
    },
  });
  y = (doc.lastAutoTable?.finalY || y) + 8;
  if (!conIva) {
    doc.setFont("helvetica", "italic"); doc.setFontSize(7.5); doc.setTextColor(...t.gris);
    doc.text("Los valores no incluyen IVA.", W - M, y + 4, { align: "right" });
    y += 10;
  }
  y += 16;

  // ── Notas y condiciones, numeradas: lo escrito en «Nota», un renglón por párrafo ──
  const lista = String(c.nota || "").split(/\n+/).map(x => seguro(x).trim()).filter(Boolean);
  if (lista.length) {
    if (y > H - 110) { doc.addPage(); y = 56; }
    doc.setFont(t.fuenteTitulo, "bold"); doc.setFontSize(9.5); doc.setTextColor(...t.acento);
    doc.text("NOTAS Y CONDICIONES", M, y, { charSpace: 1.2 });
    y += 14;
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.3);
    lista.forEach((texto, i) => {
      const partes = doc.splitTextToSize(texto, W - 2 * M - 18);
      if (y + partes.length * 10.5 > H - 64) { doc.addPage(); y = 56; }
      doc.setTextColor(...t.gris); doc.text(`${i + 1}.`, M, y);
      doc.setTextColor(...t.texto); doc.text(partes, M + 18, y);
      y += partes.length * 10.5 + 4;
    });
    y += 10;
  }

  // ── Los anexos se anuncian acá: quien lee la primera hoja sabe que hay más ──
  if (anexos.length) {
    if (y > H - 150) { doc.addPage(); y = 56; }
    doc.setFont(t.fuenteTitulo, "bold"); doc.setFontSize(9.5); doc.setTextColor(...t.acento);
    doc.text("ANEXOS", M, y, { charSpace: 1.2 });
    y += 14;
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.3); doc.setTextColor(...t.texto);
    anexos.forEach(a => {
      const partes = doc.splitTextToSize(seguro(a.titulo), W - 2 * M);
      if (y + partes.length * 10.5 > H - 64) { doc.addPage(); y = 56; }
      doc.text(partes, M, y);
      y += partes.length * 10.5 + 3;
    });
    y += 12;
  }

  // ── Firmas: quién la elabora y, si la oficina lo pide en sus presupuestos, el lugar para la del cliente ──
  const firma = estilo.firma || {};
  if (y + 86 > H - 50) { doc.addPage(); y = 70; }
  const yLinea = y + 42;
  doc.setDrawColor(...t.gris); doc.setLineWidth(0.5);
  const bloque = (x, rotulo, renglones) => {
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...t.gris);
    doc.text(rotulo.toUpperCase(), x, y);
    doc.line(x, yLinea, x + 190, yLinea);
    renglones.forEach(([txt, fuerte], k) => {
      doc.setFont("helvetica", fuerte ? "bold" : "normal"); doc.setFontSize(fuerte ? 9 : 8);
      doc.setTextColor(...(fuerte ? t.texto : t.gris));
      doc.text(seguro(txt), x, yLinea + 13 + k * 11);
    });
  };
  bloque(M, "Elaborado por", [
    [String(firma.nombre || "").trim() || " ", true],
    String(firma.cargo || "").trim() && [String(firma.cargo).trim(), false],
    nombreEmpresa && [nombreEmpresa, false],
  ].filter(Boolean));
  if (estilo.aceptacion !== false) {
    bloque(W - M - 190, seguro("Aceptación del cliente"), [
      [String(c.para_quien || "").trim() || "Nombre:", true],
      ["Fecha:", false],
    ]);
  }

  // ── Los anexos, detrás: cada uno en su hoja, con su título. Un plano acostado va acostado. ──
  const porIncrustar = anexos.length
    ? await pegarSustentos(doc, anexos.map(a => ({ ...a, titulo: seguro(a.titulo) })), { onFalta: a => onFalta?.(a) })
    : [];

  // ── Pie en cada página: qué es, de qué proyecto y cuándo se emitió ──
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    // Con el tamaño de cada hoja: la de un plano puede ir acostada.
    const w = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight();
    doc.setDrawColor(...t.linea); doc.setLineWidth(0.4); doc.line(M, h - 38, w - M, h - 38);
  }
  pieDePdf(doc, { elemento: tituloDoc, proyecto, margen: M * 25.4 / 72, abajo: 26 * 25.4 / 72, color: t.gris });
  // Con un anexo en PDF, sus hojas se dibujan al cerrar.
  return cerrarConSustentos(doc, porIncrustar);
}
