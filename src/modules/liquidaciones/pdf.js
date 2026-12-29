// LA PLANILLA DE LIQUIDACIÓN EN PDF, con el formato de Hernán (hoja.js decide
// qué va escrito; acá solo se dibuja). jsPDF y su tabla se cargan recién al
// bajarla: pesan, y solo hacen falta entonces.
//
// CON LOS ANEXOS DETRÁS (Hernán, 28/12/2026): el mismo PDF, y después cada
// dibujo, foto o factura en su hoja, entero, con su título. Lo pega
// lib/exportar.js, igual que la cotización detrás de la orden de compra.
import { hojaDeLiquidacion, dinero, cant, limpio } from "./hoja.js";

const VERDE_SUAVE = [231, 241, 239];
const AMBAR_SUAVE = [253, 243, 231];
const ROJO = [185, 28, 28];
const GRIS = [110, 110, 110];

async function logoDeLaCasa() {
  try {
    const [{ logoParaPDF }, { logoEmpresa }] = await Promise.all([import("../../lib/logos"), import("../../lib/marca")]);
    return await logoParaPDF(logoEmpresa());
  } catch { return null; }
}

/**
 * Arma el PDF.
 * @param conAnexos  true: después de la planilla van los anexos, cada uno en su hoja
 * @param enlaces    de dónde se baja cada anexo: en el mismo orden que d.archivos (lo arma `bajarPdfDeLiquidacion`)
 * @returns { doc, archivo, faltaron } · `faltaron`: los anexos que no se pudieron abrir
 */
export async function armarPdfDeLiquidacion(d, { proyecto = "", conAnexos = false, enlaces = [] } = {}) {
  const [{ jsPDF }, { default: autoTable }, { pieDePdf }] = await Promise.all([
    import("jspdf"), import("jspdf-autotable"), import("../../lib/piePdf"),
  ]);
  const h = hojaDeLiquidacion(d, { proyecto });
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const W = 297, M = 10, ancho = W - 2 * M, fondo = 196;
  let y = 10;
  const lugar = alto => { if (y + alto > fondo) { doc.addPage(); y = 12; } };
  const base = { font: "helvetica", fontSize: 7, cellPadding: 0.9, lineColor: [154, 154, 154], lineWidth: 0.15, textColor: [17, 17, 17], overflow: "linebreak" };
  const cab = { fillColor: VERDE_SUAVE, textColor: [17, 17, 17], fontStyle: "bold", halign: "center", valign: "middle", fontSize: 6.5 };
  const der = { halign: "right" };

  const logo = await logoDeLaCasa();
  if (logo) {
    try { doc.addImage(logo.dataUrl, "PNG", M, y, 30, 30 * logo.height / logo.width); } catch { /* sin logo, la hoja sale igual */ }
  }
  if (h.borrador) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...ROJO);
    doc.text("BORRADOR: TODAVÍA NO SE ENVIÓ A APROBACIÓN", W - M, y + 4, { align: "right" });
  }
  y += 10;
  // El título, en un recuadro, como en su formato.
  doc.setDrawColor(17, 17, 17); doc.setLineWidth(0.3);
  doc.rect(M, y, ancho, 8);
  doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(17, 17, 17);
  doc.text(limpio(h.titulo), W / 2, y + 5.4, { align: "center", maxWidth: ancho - 4 });
  y += 11;
  autoTable(doc, {
    startY: y, margin: { left: M, right: M }, theme: "plain",
    styles: { ...base, lineWidth: 0, fontSize: 8, cellPadding: 0.6 },
    columnStyles: { 0: { cellWidth: 26, fontStyle: "bold" } },
    body: h.cabecera.map(([a, b]) => [limpio(a + ":"), limpio(b)]),
  });
  y = doc.lastAutoTable.finalY + 3;

  // La tabla de rubros: cantidad y valor, una columna por planilla.
  const nCols = h.columnas.length;
  const head = [
    [
      { content: "N°", rowSpan: 2 }, { content: "DESCRIPCIÓN DEL RUBRO", rowSpan: 2 }, { content: "UNIDAD", rowSpan: 2 },
      { content: "CANTIDAD CONTRATADA", rowSpan: 2 }, { content: "PRECIO UNITARIO", rowSpan: 2 },
      { content: "CANTIDAD EJECUTADA", colSpan: nCols + 2 }, { content: "SALDO", rowSpan: 2 },
      { content: "VALOR EJECUTADO", colSpan: nCols + 2 },
    ],
    [...h.columnas, h.actual, "TOTAL", ...h.columnas, h.actual, "TOTAL"],
  ].map(f => f.map(x => (typeof x === "string" ? limpio(x) : { ...x, content: limpio(x.content) })));
  // La cantidad y el valor de esta planilla: N°, descripción, unidad, contratado y precio son 5; después las
  // cantidades (anteriores, actual y total), el saldo, y los valores (anteriores, actual y total).
  const columnasActual = [5 + nCols, 5 + (nCols + 2) + 1 + nCols];
  const body = h.filas.map(f => f.titulo
    ? [{ content: limpio(f.titulo), colSpan: 8 + 2 * nCols + 2 - 1 + 1, styles: { fontStyle: "bold", fillColor: [243, 243, 241], halign: "left" } }]
    : [
      String(f.numero), limpio(f.descripcion), limpio(f.unidad), cant(f.contratado), dinero(f.precio),
      ...f.cantidades.map(cant), cant(f.cantidadActual), cant(f.cantidadTotal), cant(f.saldo),
      ...f.valores.map(v => (v ? dinero(v) : "-")), f.valorActual ? dinero(f.valorActual) : "-", dinero(f.valorTotal),
    ]);
  body.push([
    { content: "TOTAL", colSpan: 5 + nCols + 2 + 1, styles: { fontStyle: "bold", halign: "right" } },
    ...h.totalValores.map(v => ({ content: dinero(v), styles: { fontStyle: "bold" } })),
    { content: dinero(h.totalActual), styles: { fontStyle: "bold" } }, { content: dinero(h.totalAcumulado), styles: { fontStyle: "bold" } },
  ]);
  const columnStyles = { 0: { cellWidth: 6, halign: "center" }, 1: { cellWidth: 58 }, 2: { cellWidth: 11, halign: "center" } };
  for (let c = 3; c < 8 + 2 * nCols + 2; c++) if (!columnStyles[c]) columnStyles[c] = der;
  autoTable(doc, {
    startY: y, margin: { left: M, right: M }, theme: "grid", styles: base, headStyles: cab, columnStyles, head, body,
    didParseCell: data => {
      if (data.section !== "body") return;
      const f = h.filas[data.row.index];
      if (columnasActual.includes(data.column.index) && f && !f.titulo) data.cell.styles.fillColor = AMBAR_SUAVE;
      // Lo que pasa de lo contratado, en rojo: el acumulado y el saldo.
      if (f?.pasa && (data.column.index === 5 + nCols + 1 || data.column.index === 5 + nCols + 2)) {
        data.cell.styles.textColor = ROJO; data.cell.styles.fontStyle = "bold";
      }
    },
  });
  y = doc.lastAutoTable.finalY + 4;

  // Lo de abajo de su formato: adicionales con IVA, descuentos y el saldo de la anterior.
  const otras = [];
  if (h.adicionales.length) {
    otras.push([{ content: "TRABAJOS ADICIONALES", colSpan: 8, styles: { ...cab, halign: "left" } }]);
    otras.push(["N°", "DESCRIPCIÓN", "UNIDAD", "CANTIDAD", "PRECIO UNITARIO", "VALOR", `IVA ${h.iva}`, "TOTAL"].map(t => ({ content: limpio(t), styles: cab })));
    for (const a of h.adicionales) otras.push([String(a.numero), limpio(a.descripcion), limpio(a.unidad), cant(a.cantidad), dinero(a.precio), dinero(a.valor), dinero(a.iva), dinero(a.total)]);
  }
  if (h.descuentos.length) {
    otras.push([{ content: "DESCUENTOS DEL PERÍODO", colSpan: 8, styles: { ...cab, halign: "left" } }]);
    for (const x of h.descuentos) otras.push([String(x.numero), { content: limpio(x.descripcion), colSpan: 6 }, dinero(x.valor)]);
  }
  if (h.saldos.length) {
    otras.push([{ content: "SALDO DE PAGO DE PLANILLAS ANTERIORES", colSpan: 8, styles: { ...cab, halign: "left" } }]);
    for (const x of h.saldos) otras.push([String(x.numero), { content: limpio(x.descripcion), colSpan: 6 }, dinero(x.valor)]);
  }
  if (otras.length) {
    lugar(8 + otras.length * 5);
    autoTable(doc, {
      startY: y, margin: { left: M, right: M }, theme: "grid", styles: base, body: otras,
      columnStyles: { 0: { cellWidth: 8, halign: "center" }, 1: { cellWidth: 120 }, 2: { cellWidth: 16, halign: "center" }, 3: der, 4: der, 5: der, 6: der, 7: der },
    });
    y = doc.lastAutoTable.finalY + 4;
  }

  // Dos columnas: a la izquierda la garantía, el anticipo y las planillas; a la derecha el resumen.
  const izq = 105, derX = M + izq + 8, derAncho = ancho - izq - 8;
  lugar(70);
  const yInicio = y;
  let yIzq = y;
  const cuadro = (titulo, filas) => {
    autoTable(doc, {
      startY: yIzq, margin: { left: M, right: W - M - izq }, theme: "grid", styles: base, tableWidth: izq,
      head: [[{ content: limpio(titulo), colSpan: 2, styles: { ...cab, halign: "left" } }]],
      body: filas.map(([a, b]) => [limpio(a), { content: dinero(b), styles: der }]),
    });
    yIzq = doc.lastAutoTable.finalY + 3;
  };
  if (h.garantia) cuadro("RESUMEN DEL FONDO DE GARANTÍA", h.garantia);
  if (h.anticipo) {
    cuadro("RESUMEN DEL ANTICIPO", h.anticipo);
    if (h.comoSeAmortiza) {
      doc.setFont("helvetica", "normal"); doc.setFontSize(6.5); doc.setTextColor(...GRIS);
      const lineas = doc.splitTextToSize(limpio(h.comoSeAmortiza), izq);
      doc.text(lineas, M, yIzq);
      yIzq += lineas.length * 2.8 + 2;
    }
  }
  autoTable(doc, {
    startY: yIzq, margin: { left: M, right: W - M - izq }, theme: "grid", styles: base, tableWidth: izq, headStyles: cab,
    head: [["PLANILLA", "A PAGAR", "PAGADO", "ESTADO"]],
    body: h.planillas.map(([a, b, c, e]) => [{ content: a, styles: { halign: "center" } }, { content: b, styles: der }, { content: c, styles: der }, limpio(e)]),
    columnStyles: { 0: { cellWidth: 16 }, 1: { cellWidth: 22 }, 2: { cellWidth: 22 } },
  });
  yIzq = doc.lastAutoTable.finalY + 3;

  const filasResumen = h.resumen.map(r => [
    { content: limpio(r.texto), styles: r.fuerte ? { fontStyle: "bold" } : {} },
    ...r.valores.map(v => ({ content: dinero(v), styles: { ...der, ...(r.fuerte ? { fontStyle: "bold" } : {}) } })),
  ]);
  const anchoRes = h.resumenColumnas.length + 1;
  for (const [t, v] of h.finales) filasResumen.push([{ content: limpio(t), colSpan: anchoRes - 1 }, { content: dinero(v), styles: der }]);
  filasResumen.push([
    { content: limpio(h.totalAPagar.texto), colSpan: anchoRes - 1, styles: { fontStyle: "bold", fontSize: 9, fillColor: [234, 246, 238] } },
    { content: dinero(h.totalAPagar.valor), styles: { ...der, fontStyle: "bold", fontSize: 9, fillColor: [234, 246, 238] } },
  ]);
  autoTable(doc, {
    startY: yInicio, margin: { left: derX, right: M }, theme: "grid", styles: base, headStyles: cab, tableWidth: derAncho,
    head: [["DESCRIPCIÓN", ...h.resumenColumnas].map(limpio)], body: filasResumen,
    columnStyles: { 0: { cellWidth: 52 } },
  });
  let yDer = doc.lastAutoTable.finalY + 2;
  doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(...GRIS);
  doc.text(limpio(h.nota), derX, yDer + 2);
  y = Math.max(yIzq, yDer + 4) + 2;

  // Los anticipos entregados, pago por pago, y la lista de los anexos.
  if (h.anticipos.length) {
    lugar(14 + h.anticipos.length * 4.2);
    autoTable(doc, {
      startY: y, margin: { left: M, right: M }, theme: "grid", styles: base,
      head: [
        [{ content: limpio("ANTICIPOS ENTREGADOS"), colSpan: 6, styles: { ...cab, halign: "left" } }],
        ["N°", "FECHA", "DE DÓNDE SALE", "A NOMBRE DE", "QUÉ ES", "MONTO"].map(t => ({ content: limpio(t), styles: cab })),
      ],
      body: [
        ...h.anticipos.map(a => [String(a.numero), a.fecha, limpio(a.deDonde), limpio(a.aNombreDe), limpio(a.detalle), dinero(a.monto)]),
        [{ content: "TOTAL ENTREGADO", colSpan: 5, styles: { fontStyle: "bold", halign: "right" } }, { content: dinero(h.entregado), styles: { fontStyle: "bold" } }],
      ],
      columnStyles: { 0: { cellWidth: 8, halign: "center" }, 1: { cellWidth: 20 }, 2: { cellWidth: 42 }, 3: { cellWidth: 60 }, 5: { cellWidth: 26, halign: "right" } },
    });
    y = doc.lastAutoTable.finalY + 4;
  }
  if (h.anexos.length) {
    lugar(14 + h.anexos.length * 4.2);
    autoTable(doc, {
      startY: y, margin: { left: M, right: M }, theme: "grid", styles: base,
      head: [
        [{ content: limpio(conAnexos ? "ANEXOS DE LA PLANILLA: VAN DETRÁS, EN ESTE ORDEN" : "ANEXOS DE LA PLANILLA"), colSpan: 4, styles: { ...cab, halign: "left" } }],
        ["N°", "ARCHIVO", "RESPALDA A", "NOTA"].map(t => ({ content: limpio(t), styles: cab })),
      ],
      body: h.anexos.map(a => [String(a.numero), limpio([a.nombre, a.tr].filter(Boolean).join(" · ")), limpio(a.para), limpio(a.nota)]),
      columnStyles: { 0: { cellWidth: 8, halign: "center" }, 1: { cellWidth: 80 }, 2: { cellWidth: 80 } },
    });
    y = doc.lastAutoTable.finalY + 4;
  }

  // Actividades, observaciones y firmas.
  const texto = (rotulo, valor) => {
    const lineas = doc.splitTextToSize(limpio(valor || " "), ancho - 44);
    lugar(4 + lineas.length * 3.6);
    doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(17, 17, 17);
    doc.text(limpio(rotulo), M, y);
    doc.setFont("helvetica", "normal");
    doc.text(lineas, M + 44, y);
    y += Math.max(1, lineas.length) * 3.6 + 1.5;
  };
  texto("ACTIVIDADES EJECUTADAS:", h.actividades);
  texto("OBSERVACIONES:", h.observaciones);
  lugar(26);
  y += 14;
  const anchoFirma = 90, gap = (ancho - 2 * anchoFirma) / 3;
  h.firmas.forEach((f, j) => {
    const x = M + gap + j * (anchoFirma + gap);
    doc.setDrawColor(17, 17, 17); doc.setLineWidth(0.25);
    doc.line(x, y, x + anchoFirma, y);
    doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(17, 17, 17);
    doc.text(limpio(f.rol), x + anchoFirma / 2, y + 3.6, { align: "center" });
    doc.setFont("helvetica", "normal");
    if (f.nombre) doc.text(limpio(f.nombre), x + anchoFirma / 2, y + 7.2, { align: "center" });
    doc.setFontSize(6.8); doc.setTextColor(...GRIS);
    doc.text(limpio(f.cuando), x + anchoFirma / 2, y + (f.nombre ? 10.6 : 7.2), { align: "center" });
  });

  // Los anexos, detrás y enteros: cada foto en su hoja y cada hoja de un PDF en la suya.
  const faltaron = [];
  let porIncrustar = [];
  if (conAnexos && h.anexos.length) {
    const { pegarSustentos } = await import("../../lib/exportar");
    porIncrustar = await pegarSustentos(doc, h.anexos.map((a, i) => ({
      titulo: limpio(`Anexo ${a.numero} de ${h.anexos.length} · ${[a.nombre, a.tr].filter(Boolean).join(" · ")} · ${a.para}`),
      url: enlaces[i] || null,
      siFalta: "Este anexo no se pudo incluir: no se pudo abrir el archivo. Está cargado en FOREMAN, en la planilla.",
    })), { onFalta: adj => faltaron.push(adj.titulo) });
  }

  pieDePdf(doc, { elemento: `Planilla de liquidación N° ${d.planilla.numero} · ${d.contrato.codigo}`, proyecto, margen: M, abajo: 6 });
  if (porIncrustar.length) {
    const { cerrarConSustentos } = await import("../../lib/exportar");
    return { doc: await cerrarConSustentos(doc, porIncrustar), archivo: `${h.archivo} con anexos.pdf`, faltaron };
  }
  return { doc, archivo: conAnexos && h.anexos.length ? `${h.archivo} con anexos.pdf` : `${h.archivo}.pdf`, faltaron };
}

/**
 * Baja la planilla en PDF. Con `conAnexos`, lleva detrás los anexos.
 * @returns { faltaron }  los anexos que no se pudieron abrir, para decirlo en pantalla
 */
export async function bajarPdfDeLiquidacion(d, opciones = {}) {
  let enlaces = [];
  if (opciones.conAnexos && (d.archivos || []).length) {
    const { enlacesArchivos } = await import("../../lib/archivos");
    enlaces = await enlacesArchivos((d.archivos || []).map(a => a.storage_path));
  }
  const { doc, archivo, faltaron } = await armarPdfDeLiquidacion(d, { ...opciones, enlaces });
  const { mostrarPdf } = await import("../../lib/abrirPdf");
  mostrarPdf(doc, archivo, "bajar");
  return { faltaron };
}
